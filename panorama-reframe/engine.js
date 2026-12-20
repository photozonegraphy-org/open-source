"use strict";
function panoramaEngine() {
  const pi = Math.PI,
    rad = pi / 180,
    clamp = (v, a, b) => Math.max(a, Math.min(v, b));
  const wrap = (v) => v - 360 * Math.floor((v + 180) / 360);
  const faces = ["Front", "Right", "Back", "Left", "Top", "Bottom"];
  const limits = {
    perspective: [15, 155],
    planet: [60, 330],
    fisheye: [60, 360],
    cylinder: [45, 360],
    cube: [90, 90],
  };
  function defaults() {
    return {
      mode: "perspective",
      yaw: 0,
      pitch: 0,
      roll: 0,
      fov: 95,
      width: 1920,
      height: 1080,
      edge: 1024,
      exposure: 0,
      contrast: 100,
      sat: 100,
      warmth: 0,
      vignette: 0,
      sky: 0,
      ground: 0,
    };
  }
  function validate(s) {
    const o = defaults();
    if (!Object.hasOwn(limits, s.mode)) throw Error("Unknown projection.");
    const ranges = {
      yaw: [-180, 180],
      pitch: [-90, 90],
      roll: [-180, 180],
      fov: limits[s.mode],
      width: [32, 8192],
      height: [32, 8192],
      edge: [64, 1536],
      exposure: [-2, 2],
      contrast: [0, 200],
      sat: [0, 200],
      warmth: [-100, 100],
      vignette: [0, 100],
      sky: [0, 40],
      ground: [0, 40],
    };
    o.mode = s.mode;
    for (const [k, [a, b]] of Object.entries(ranges)) {
      const v = s[k];
      if (
        !Number.isFinite(v) ||
        v < a ||
        v > b ||
        (["width", "height", "edge"].includes(k) && !Number.isInteger(v))
      )
        throw Error("Invalid " + k + ". Use " + a + " to " + b + ".");
      o[k] = v;
    }
    if (o.width * o.height > 16000000) throw Error("Keep the output within 16 megapixels.");
    return o;
  }
  // Coordinates use +X right, +Y up and +Z forward. Use the same inverse projection for
  // previews, exports and the footprint drawn on the equirectangular source.
  function camera(s, w, h, face = -1) {
    const a = s.yaw * rad,
      b = s.pitch * rad,
      c = s.roll * rad;
    const ca = Math.cos(a),
      sa = Math.sin(a),
      cb = Math.cos(b),
      sb = Math.sin(b),
      cc = Math.cos(c),
      sc = Math.sin(c);
    const f = (s.fov * rad) / 2,
      t = Math.tan(f),
      k = 2 * Math.tan(f / 2),
      m = s.mode;
    const edge = face < 0 ? w / 3 : w;
    return function point(px, py, uv) {
      let u = (2 * px) / w - 1,
        v = (h - 2 * py) / w,
        x,
        y,
        z;
      if (m === "cube") {
        const i = face < 0 ? Math.min(2, Math.floor(px / edge)) : 0,
          j = face < 0 ? Math.min(1, Math.floor(py / edge)) : 0;
        u = 2 * (px / edge - i) - 1;
        v = 1 - 2 * (py / edge - j);
        switch (face < 0 ? i + 3 * j : face) {
          case 0:
            x = u;
            y = v;
            z = 1;
            break;
          case 1:
            x = 1;
            y = v;
            z = -u;
            break;
          case 2:
            x = -u;
            y = v;
            z = -1;
            break;
          case 3:
            x = -1;
            y = v;
            z = u;
            break;
          case 4:
            x = u;
            y = 1;
            z = -v;
            break;
          case 5:
            x = u;
            y = -1;
            z = v;
            break;
        }
      } else if (m === "cylinder") {
        x = Math.sin(u * f);
        z = Math.cos(u * f);
        y = v * f;
      } else if (m === "planet") {
        x = u * k;
        y = v * k;
        z = 1 - (x * x + y * y) * 0.25;
      } else if (m === "fisheye") {
        const r = Math.sqrt(u * u + v * v),
          theta = r * f;
        if (theta > pi) return false;
        const q = r ? Math.sin(theta) / r : 0;
        x = u * q;
        y = v * q;
        z = Math.cos(theta);
      } else {
        x = u * t;
        y = v * t;
        z = 1;
      }
      const xx = x * cc - y * sc,
        yy = y * cc + x * sc;
      const dz = z * cb - yy * sb,
        dy = yy * cb + z * sb;
      const dx = xx * ca + dz * sa,
        d = dz * ca - xx * sa;
      uv[0] = Math.atan2(dx, d) / (2 * pi) + 0.5;
      uv[1] = 0.5 - Math.atan2(dy, Math.sqrt(dx * dx + d * d)) / pi;
      return true;
    };
  }
  function renderer(src, s, w, h, face = -1) {
    const point = camera(s, w, h, face),
      uv = [0, 0],
      p = src.data,
      W = src.width,
      H = src.height;
    const ct = s.contrast / 100,
      sat = s.sat / 100,
      gain = 2 ** s.exposure,
      warm = s.warmth * 0.22,
      fall = s.mode === "cube" ? 0 : s.vignette / 100;
    // Optional feathered extensions replace unphotographed cap rows only.
    const topLimit = Math.ceil((s.sky * H) / 100),
      bottomLimit = H - 1 - Math.ceil((s.ground * H) / 100);
    // A triple-length prefix sum supports a growing, circular blur kernel without
    // a seam or a per-pixel loop over the missing pole's entire circumference.
    function prefix(row) {
      const sum = new Float64Array((W * 3 + 1) * 3);
      for (let x = 0; x < 3 * W; x++)
        for (let k = 0; k < 3; k++) sum[3 * x + 3 + k] = sum[3 * x + k] + p[(row * W + (x % W)) * 4 + k];
      return sum;
    }
    const sky = s.sky ? prefix(topLimit) : null,
      ground = s.ground ? prefix(bottomLimit) : null;
    // Wrap longitude, clamp latitude and bilinearly interpolate around source pixel centers.
    function sample(x, y, out, i) {
      if (!point(x, y, uv)) {
        out[i] = out[i + 1] = out[i + 2] = 0;
        return;
      }
      const a = uv[0] * W - 0.5,
        raw = clamp(uv[1] * H - 0.5, 0, H - 1),
        b = clamp(raw, topLimit, bottomLimit);
      const cap = raw < topLimit ? sky : raw > bottomLimit ? ground : null;
      const amount = cap
        ? raw < topLimit
          ? 1 - raw / topLimit
          : (raw - bottomLimit) / (H - 1 - bottomLimit)
        : 0;
      if (cap) {
        const span = 1 + (W - 1) * amount;
        const start = W + a + 0.5 - span * 0.5,
          end = start + span;
        const l = Math.floor(start),
          r = Math.floor(end),
          u = start - l,
          v = end - r;
        for (let channel = 0; channel < 3; channel++) {
          const i0 = 3 * l + channel,
            i1 = 3 * r + channel;
          const low = cap[i0] + u * (cap[i0 + 3] - cap[i0]),
            high = cap[i1] + v * (cap[i1 + 3] - cap[i1]);
          const avg = cap[3 * W + channel] / W;
          out[i + channel] = avg + ((high - low) / span - avg) * (1 - amount) ** 2;
        }
        return;
      }
      const l = Math.floor(a),
        top = Math.floor(b),
        tx = a - l,
        ty = b - top;
      const x0 = l < 0 ? W - 1 : l,
        x1 = x0 === W - 1 ? 0 : x0 + 1;
      const tl = (top * W + x0) * 4,
        tr = (top * W + x1) * 4,
        delta = top === H - 1 ? 0 : W * 4;
      for (let n = 0; n < 3; n++) {
        const a = tl + n,
          b = tr + n;
        out[i + n] =
          (p[a] * (1 - tx) + p[b] * tx) * (1 - ty) + (p[a + delta] * (1 - tx) + p[b + delta] * tx) * ty;
      }
    }
    const tmp = new Float64Array(12);
    return function rows(out, start, end, fine = false) {
      for (let y = start; y < end; y++)
        for (let x = 0; x < w; x++) {
          let j = 4 * (y * w + x);
          if (fine) {
            sample(x + 0.25, y + 0.25, tmp, 0);
            sample(x + 0.75, y + 0.25, tmp, 3);
            sample(x + 0.25, y + 0.75, tmp, 6);
            sample(x + 0.75, y + 0.75, tmp, 9);
            for (let i = 0; i < 3; i++) tmp[i] = (tmp[i] + tmp[i + 3] + tmp[i + 6] + tmp[i + 9]) * 0.25;
          } else sample(x + 0.5, y + 0.5, tmp, 0);
          const l = 0.2126 * tmp[0] + 0.7152 * tmp[1] + 0.0722 * tmp[2];
          const light =
            gain * (1 - fall * 0.5 * ((((x + 0.5) * 2) / w - 1) ** 2 + (((y + 0.5) * 2) / h - 1) ** 2));
          for (let i = 0; i < 3; i++)
            out[j + i] = ((l + (tmp[i] - l) * sat + (1 - i) * warm) * light - 127.5) * ct + 127.5;
          out[j + 3] = 255;
        }
    };
  }
  return { defaults, limits, validate, wrap, clamp, camera, renderer, faces };
}
if (typeof module !== "undefined") module.exports = panoramaEngine;
