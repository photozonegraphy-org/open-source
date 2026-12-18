function astroWorker(root) {
  const A = buildAstro(fastNet),
    codec = astroCodec(),
    nets = {};
  const hashes = {
    small: "8f77b41977c271ae837c27f67c24bb25427a5af9b6ba20f5130eef29be4461c7",
    medium: "459a1f2888dfddf34472eca40cf7462e034a62bd605e834fd6d537b3e0ce32cc",
    advanced: "99985fc98a33e4803a7c2ee34bcc712e574b4a05e480bbc68a36db9981ec9773",
  };
  async function model(name) {
    if (name === "classic") return null;
    if (!Object.hasOwn(hashes, name)) throw Error("Unknown network");
    if (nets[name]) return nets[name];
    const resp = await fetch(root + "models/" + name + ".json", {
      credentials: "omit",
      signal: AbortSignal.timeout(20000),
    });
    if (!resp.ok) throw Error("Model unavailable. Try Wavelet.");
    const bytes = await resp.arrayBuffer();
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    if (hash !== hashes[name]) throw Error("Model integrity check failed. Try Wavelet.");
    return (nets[name] = A.compile(JSON.parse(new TextDecoder().decode(bytes)), name));
  }
  function demo() {
    const w = 1312,
      h = 848,
      src = new Uint8ClampedArray(w * h * 4),
      light = new Float32Array(w * h);
    let seed = 5321;
    const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const noise = () => rand() + rand() + rand() + rand() + rand() + rand() - 3;
    for (let j = 0; j < 3900; j++) {
      const x = Math.floor(rand() * w),
        y = Math.floor(rand() * h),
        mag = rand() ** 6;
      const size = 0.45 + rand() * 0.75 + mag * 0.6;
      for (let v = -6; v <= 6; v++)
        for (let u = -6; u <= 6; u++) {
          if (x + u < 0 || x + u >= w || y + v < 0 || y + v >= h) continue;
          light[(y + v) * w + x + u] += (18 + 240 * mag) * Math.exp(-(u * u + v * v) / (2 * size * size));
        }
    }
    const lattice = Float32Array.from({ length: 65536 }, () => noise());
    function cloud(x, y) {
      const X = Math.floor(x),
        Y = Math.floor(y);
      const a = x - X,
        b = y - Y;
      const k = (X + Y * 263) & 65535;
      return (
        (1 - b) * ((1 - a) * lattice[k] + a * lattice[(k + 1) & 65535]) +
        b * ((1 - a) * lattice[(k + 263) & 65535] + a * lattice[(k + 264) & 65535])
      );
    }
    for (let j = 0, p = 0; j < h; j++)
      for (let i = 0; i < w; i++, p++) {
        let f = 0;
        for (let s = 256; s >= 4; s /= 2) f += cloud(i / s, j / s) * (s / 256) ** 0.4;
        const t = (i - w * 0.5) * 0.47 + j - h * 0.5 + f * 48;
        const dust = Math.max(0, (44 + f * 19) * Math.exp((-t * t) / 30000));
        const star = light[p],
          grain = noise() * 9,
          base = 20 + star + grain;
        src[4 * p] = base + dust * (i / w + 0.4) + noise() * 8;
        src[4 * p + 1] = base + 4 + dust * 0.7 + noise() * 8;
        src[4 * p + 2] = base + 14 + dust * (1.45 - (i / w) * 0.55) + noise() * 8;
        src[4 * p + 3] = 255;
      }
    return { w, h, src, format: "Simulated star field" };
  }
  const wait = () => new Promise((r) => setTimeout(r, 0));
  let src,
    w,
    h,
    scale,
    stats,
    out,
    protection,
    mask,
    cache,
    cacheKey,
    latest,
    queued,
    running = false,
    ready;
  function display(data) {
    if (scale === 1) return new Uint8ClampedArray(data);
    const a = new Uint8ClampedArray(data.length);
    for (let i = 0; i < a.length; i++) a[i] = data[i] / scale;
    return a;
  }
  let onDecision;
  function offerResize(width, height, w, h) {
    return new Promise((resolve) => {
      onDecision = resolve;
      postMessage({ type: "resize", width, height, w, h });
    });
  }
  async function load(file) {
    const im = file ? await codec.decode(file, offerResize) : demo();
    ({ w, h, src } = im);
    scale = src.BYTES_PER_ELEMENT === 2 ? 257 : 1;
    stats = A.estimate(src, w, h, scale);
    const rgba = display(src);
    postMessage({ type: "source", w, h, wide: scale === 257, stats, format: im.format, rgba }, [rgba.buffer]);
  }
  async function render({ opt, id }) {
    const start = performance.now();
    const key = [opt.model, opt.sigma, opt.threshold, opt.detail, opt.hot].join("/");
    if (key !== cacheKey) {
      postMessage({
        type: "progress",
        id,
        value: 0,
        label: opt.model === "classic" ? "Separating scales" : "Preparing network",
      });
      const net = await model(opt.model);
      if (latest !== id) return;
      cacheKey = null;
      cache ??= new Float32Array(src.length);
      let last = performance.now();
      for (let y = 0; y < h; y += 192)
        for (let x = 0; x < w; x += 256) {
          const tw = Math.min(256, w - x),
            th = Math.min(192, h - y);
          A.analyze(src, w, h, scale, stats, opt, net, cache, x, y, tw, th);
          if (performance.now() - last > 75) {
            postMessage({
              type: "progress",
              id,
              label: "Analyzing full resolution",
              value: Math.floor((90 * (y * w + (x + tw) * th)) / (w * h)),
            });
            await wait();
            if (latest !== id) return;
            last = performance.now();
          }
        }
      cacheKey = key;
    }
    out ??= new src.constructor(src.length);
    protection ??= new Uint8Array(w * h);
    A.mix(src, scale, cache, out, mask, protection, opt);
    const rgba = display(out),
      protect = protection.slice();
    const hist = new Uint32Array(256);
    let changed = 0,
      visible = 0,
      sum = 0,
      diff = 0,
      n = 0,
      clipped = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      if (!rgba[i + 3]) continue;
      if (src[i] !== out[i] || src[i + 1] !== out[i + 1] || src[i + 2] !== out[i + 2]) changed++;
      if (
        Math.round(src[i] / scale) !== rgba[i] ||
        Math.round(src[i + 1] / scale) !== rgba[i + 1] ||
        Math.round(src[i + 2] / scale) !== rgba[i + 2]
      )
        visible++;
      const l = (rgba[i] + 2 * rgba[i + 1] + rgba[i + 2]) >> 2;
      hist[l]++;
      sum += protect[i / 4];
      n++;
      if (l === 255) clipped++;
      diff +=
        Math.abs(src[i] - out[i]) + Math.abs(src[i + 1] - out[i + 1]) + Math.abs(src[i + 2] - out[i + 2]);
    }
    const after = A.estimate(out, w, h, scale);
    ready = id;
    postMessage(
      {
        type: "result",
        id,
        rgba,
        protect,
        hist,
        after,
        changed,
        visible,
        pixels: n,
        change: diff / (3 * (n || 1) * scale),
        held: sum / (255 * (n || 1)),
        clipped,
        elapsed: Math.round(performance.now() - start),
      },
      [rgba.buffer, protect.buffer],
    );
  }
  async function cycle() {
    if (running) return;
    running = true;
    try {
      while (queued) {
        const job = queued;
        queued = null;
        try {
          await render(job);
        } catch (e) {
          if (latest === job.id) postMessage({ type: "error", id: job.id, message: e.message });
        }
      }
    } finally {
      running = false;
    }
  }
  async function save({ id, format, quality }) {
    if (id !== ready) throw Error("Wait for the current preview.");
    let blob;
    if (format === "mask") blob = await codec.encode(protection, w, h, true);
    else if (format === "png") blob = await codec.encode(out, w, h);
    else {
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext("2d", { alpha: format !== "jpeg" });
      const rgba = display(out);
      if (format === "jpeg")
        for (let i = 0; i < rgba.length; i += 4) {
          const a = rgba[i + 3] / 255;
          for (let k = 0; k < 3; k++) rgba[i + k] *= a;
          rgba[i + 3] = 255;
        }
      ctx.putImageData(new ImageData(rgba, w, h), 0, 0);
      blob = await canvas.convertToBlob({ type: "image/" + format, quality: quality / 100 });
      if (blob.type !== "image/" + format) throw Error("Encoder unavailable. Choose PNG.");
    }
    postMessage({ type: "file", id, blob, format });
  }
  self.onmessage = async ({ data: d }) => {
    try {
      if (d.type === "resize") onDecision?.(d.ok);
      if (d.type === "load") await load(d.file);
      if (d.type === "sample") {
        const size = Math.min(96, w, h),
          x = Math.min(w - size, Math.max(0, d.x - (size >> 1))),
          y = Math.min(h - size, Math.max(0, d.y - (size >> 1)));
        const samples = new src.constructor(size * size * 4);
        for (let j = 0; j < size; j++) {
          const i = ((y + j) * w + x) * 4;
          samples.set(src.subarray(i, i + 4 * size), j * size * 4);
        }
        postMessage({ type: "sample", size, sigma: A.estimate(samples, size, size, scale)[0] });
      }
      if (d.type === "render") {
        if ("mask" in d) mask = d.mask;
        latest = d.id;
        queued = d;
        await cycle();
      }
      if (d.type === "save") await save(d);
    } catch (e) {
      postMessage({ type: "error", message: e.message, id: d.id });
    }
  };
}
