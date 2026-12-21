"use strict";
(() => {
  const root = document.getElementById("vox"),
    shared = new URL("../", document.currentScript.src).href;
  const $ = (id) => document.getElementById("vx-" + id),
    read = (id) => $(id).value,
    num = (id) => Number(read(id));
  const words = {
    open: ["Open photo", "打开照片", "Abrir foto"],
    example: ["Village", "村庄", "Pueblo"],
    lake: ["Lake", "湖泊", "Lago"],
    reset: ["Reset", "重置", "Restablecer"],
    front: ["Front", "正面", "Frente"],
    angle: ["Angled", "斜视", "Oblicua"],
    play: ["Spin", "旋转", "Girar"],
    stop: ["Pause", "暂停", "Pausa"],
    source: ["Original", "原图", "Original"],
    drag: [
      "Drag or use arrow keys to orbit. Drop a photo here.",
      "拖动或用方向键旋转。将照片拖到这里。",
      "Arrastra o usa las flechas para girar. Suelta una foto aquí.",
    ],
    zoom: ["Zoom", "缩放", "Zoom"],
    blocks: ["Voxels", "体素", "Vóxeles"],
    colors: ["Colors", "颜色", "Colores"],
    grid: ["Longest side", "最长边", "Lado mayor"],
    layers: ["Max layers", "最大层数", "Capas máximas"],
    model: ["Build model", "模型", "Crear modelo"],
    view: ["Camera & lighting", "相机与光照", "Cámara e iluminación"],
    map: ["Depth map", "深度图", "Mapa de profundidad"],
    mode: ["Depth source", "深度来源", "Fuente de relieve"],
    light: ["Brightness", "亮度", "Luminosidad"],
    flat: ["Uniform thickness", "统一厚度", "Grosor uniforme"],
    invert: ["Invert depth", "反转深度", "Invertir relieve"],
    gamma: ["Depth curve", "深度曲线", "Curva de relieve"],
    add: ["Load depth map", "加载深度图", "Abrir mapa de profundidad"],
    alpha: ["Alpha cutoff", "透明度阈值", "Corte alfa"],
    white: ["Remove near-white pixels", "去除近白色像素", "Quitar blancos y casi blancos"],
    sat: ["Saturation", "饱和度", "Saturación"],
    bg: ["Backdrop", "背景", "Fondo"],
    yaw: ["Rotation", "旋转角度", "Rotación"],
    pitch: ["Elevation", "仰角", "Elevación"],
    shading: ["Shading", "明暗", "Sombreado"],
    speed: ["Seconds per turn", "每圈秒数", "Segundos por vuelta"],
    save: ["Download", "下载", "Descargar"],
    GLB: ["GLB · Color mesh", "GLB · 彩色网格", "GLB · Malla a color"],
    VOX: ["VOX · Voxel model", "VOX · 体素模型", "VOX · Modelo de vóxeles"],
    PNG: ["PNG · Current view", "PNG · 当前视图", "PNG · Vista actual"],
    GIF: ["GIF · Full rotation", "GIF · 旋转动画", "GIF · Giro completo"],
    glbHint: [
      "Colored mesh with 1 cm blocks. Camera and lighting apply to PNG and GIF only.",
      "每个方块边长 1 厘米。相机和光照仅用于 PNG 和 GIF。",
      "Malla con bloques de 1 cm. Cámara e iluminación solo para PNG y GIF.",
    ],
    voxHint: [
      "Solid blocks with an indexed palette for voxel editors.",
      "包含索引调色板的实心体素。",
      "Bloques sólidos con paleta indexada para editores de vóxeles.",
    ],
    transparent: ["Transparent PNG", "透明 PNG", "PNG transparente"],
    gifHint: [
      "480 × 480 px · 36 frames · looping",
      "480 × 480 像素 · 36 帧 · 循环",
      "480 × 480 px · 36 cuadros · en bucle",
    ],
    wait: ["Working…", "处理中…", "Procesando…"],
    bad: [
      "Choose a valid PNG, JPEG or WebP up to 24 MiB and 48 MP.",
      "请使用不超过 24 MiB 和 4800 万像素的 PNG、JPEG 或 WebP。",
      "Elige un PNG, JPEG o WebP válido de hasta 24 MiB y 48 MP.",
    ],
    size: [
      "Use a depth map with the same proportions as your photo.",
      "深度图与原图的宽高比应相同。",
      "Usa un mapa con las mismas proporciones que tu foto.",
    ],
    empty: [
      "No visible blocks. Lower alpha cutoff or keep white pixels.",
      "没有可见体素。请降低透明度阈值或保留白色。",
      "Sin bloques visibles. Baja el corte alfa o conserva los blancos.",
    ],
    fail: [
      "Download failed. Check your connection or try a smaller model.",
      "下载失败。请检查网络或尝试较小的模型。",
      "Error de descarga. Comprueba tu conexión o reduce el modelo.",
    ],
    format: ["Format", "格式", "Formato"],
    resolution: ["PNG size", "PNG 大小", "Tamaño PNG"],
    preview: ["Interactive 3D preview", "交互式三维预览", "Vista 3D interactiva"],
    color: ["Color & cutout", "颜色与抠图", "Color y recorte"],
    maphelp: [
      "Use a matching grayscale image. White comes forward.",
      "使用匹配的灰度图。白色部分向前突出。",
      "Usa una imagen de grises alineada. El blanco sobresale.",
    ],
    sample: ["Examples", "示例", "Ejemplos"],
    close: ["Clear", "清除", "Limpiar"],
    first: [
      "Open a photo or choose an example.",
      "打开照片或选择示例。",
      "Abre una foto o elige un ejemplo.",
    ],
  };
  const t = (k) => words[k][$("lang").selectedIndex];
  const canvas = $("preview"),
    ranges = [...root.querySelectorAll("[type=range]")];
  let source,
    map,
    model,
    name = "",
    sample = "",
    isOriginal = false,
    playing = false,
    busy = false,
    angle = 0,
    frame,
    lastTime = 0,
    drag = null;
  function notice(key = "") {
    $("notice").textContent = key ? t(key) : "";
    $("notice").hidden = !key;
  }
  function lock(flag) {
    busy = flag;
    for (const el of root.querySelectorAll("button,select,input")) el.disabled = flag;
    $("mode").querySelector("[value=map]").disabled = !map;
    for (const id of ["add", "source", "play", "close"]) $(id).disabled = flag || !source;
    $("save").disabled = flag || !model;
  }
  function canvasOf(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  function readGrid(img, w, h) {
    const g = canvasOf(w, h).getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, w, h);
    return g.getImageData(0, 0, w, h).data;
  }
  function showStats() {
    $("name").textContent = sample ? t(sample) : name;
    $("mapName").textContent = map ? map.fileName || t(sample) : "";
    $("dims").textContent = model ? [model.w, model.h, model.d].join(" × ") : "";
    $("stat").textContent = model
      ? model.count.toLocaleString() + " " + t("blocks") + " · " + model.colors.length + " " + t("colors")
      : "";
    $("palette").replaceChildren();
    if (model)
      for (const rgb of [...model.colors]
        .sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2])
        .filter((_, i) => i % Math.ceil(model.colors.length / 32) === 0)) {
        const el = document.createElement("i");
        el.style.background = "rgb(" + rgb.join(",") + ")";
        $("palette").append(el);
      }
  }
  function rebuild() {
    notice();
    const mode = read("mode");
    $("relief").hidden = mode === "flat";
    model = null;
    if (source) {
      const f = num("grid") / Math.max(source.width, source.height);
      const w = Math.max(1, Math.round(source.width * f)),
        h = Math.max(1, Math.round(source.height * f));
      model = VoxelPhoto.build(
        w,
        h,
        readGrid(source, w, h),
        {
          mode,
          layers: num("layers"),
          colors: num("colors"),
          alpha: num("alpha"),
          white: $("white").checked ? 245 : 0,
          saturation: num("sat") / 100,
          gamma: num("gamma"),
          invert: $("invert").checked,
        },
        mode === "map" ? readGrid(map, w, h) : null,
      );
    }
    if (!model) {
      spin(false);
      notice(source ? "empty" : "first");
    }
    showStats();
    lock(false);
    paint();
  }
  function settings() {
    return {
      yaw: angle,
      pitch: num("pitch"),
      zoom: num("zoom") / 100,
      light: num("shading") / 100,
      bg: read("bg"),
    };
  }
  function contain(c, img, margin = 1) {
    const g = c.getContext("2d");
    g.clearRect(0, 0, c.width, c.height);
    if (!img) return;
    const f = margin * Math.min(c.width / img.width, c.height / img.height);
    const w = f * img.width,
      h = f * img.height;
    g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
  }
  function paint() {
    $("stage").style.background = read("bg");
    if (!model || isOriginal) contain(canvas, isOriginal ? source : null, 0.91);
    else drawVoxel(canvas, model, settings());
  }
  new ResizeObserver(() => {
    const f = Math.min(devicePixelRatio || 1, 1.6, 1550 / Math.max(canvas.clientWidth, canvas.clientHeight));
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * f));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * f));
    paint();
  }).observe($("stage"));
  function update() {
    for (const el of ranges) $(el.id.slice(3) + "Val").textContent = el.value;
  }
  function turn(yaw, pitch) {
    angle = ((((yaw + 180) % 360) + 360) % 360) - 180;
    $("yaw").value = Math.round(angle);
    $("pitch").value = Math.round(pitch);
    update();
    paint();
  }
  function original(v) {
    isOriginal = v;
    $("source").setAttribute("aria-pressed", String(v));
    paint();
  }
  function tick(ms) {
    if (!playing) return;
    if (ms - lastTime >= 32) {
      turn(angle + (Math.min(120, ms - lastTime) * 0.36) / num("speed"), num("pitch"));
      lastTime = ms;
    }
    frame = requestAnimationFrame(tick);
  }
  function spin(active) {
    cancelAnimationFrame(frame);
    playing = active;
    $("play").setAttribute("aria-pressed", String(active));
    $("play").firstChild.textContent = t(active ? "stop" : "play");
    if (active) {
      original(false);
      lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function reset() {
    spin(false);
    isOriginal = false;
    $("source").setAttribute("aria-pressed", "false");
    for (const el of ranges) el.value = el.defaultValue;
    for (const id of ["invert", "white", "transparent"]) $(id).checked = false;
    $("bg").value = $("bg").defaultValue;
    $("mode").value = map ? "map" : "light";
    angle = num("yaw");
    update();
    rebuild();
  }
  function assign(img, depth, title, kind) {
    source?.close?.();
    map?.close?.();
    source = img;
    map = depth;
    name = title;
    sample = kind;
    contain($("thumb"), source);
    reset();
  }
  function demo() {
    assign(...voxelVillage(), "village", "example");
  }
  function loadImage(src) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = shared + "depth-motion-studio/assets/" + src;
    return img.decode().then(() => img);
  }
  async function load(file, asMap = false, lake = false) {
    if (busy || (!lake && !file)) return;
    spin(false);
    lock(true);
    notice("wait");
    try {
      if (lake) {
        const [photo, depth] = await Promise.all([loadImage("lake.jpg"), loadImage("lake-depth.png")]);
        assign(photo, depth, "lake", "lake");
        return;
      }
      if (file.size > 24 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type))
        throw Error();
      const img = await createImageBitmap(file);
      if (img.width * img.height > 48e6) {
        img.close();
        throw Error();
      }
      if (asMap) {
        if (!source || Math.abs((img.width * source.height) / (img.height * source.width) - 1) > 0.015) {
          img.close();
          notice("size");
          return;
        }
        map?.close?.();
        map = img;
        map.fileName = file.name;
        $("mode").value = "map";
        original(false);
        rebuild();
      } else assign(img, null, file.name, "");
    } catch {
      notice(lake ? "fail" : "bad");
    } finally {
      lock(false);
    }
  }
  function format() {
    const k = read("format");
    $("png").hidden = k !== "PNG";
    $("hint").textContent = k === "PNG" ? "" : t(k.toLowerCase() + "Hint");
  }
  $("lang").onchange = () => {
    root.lang = ["en", "zh-Hans", "es"][$("lang").selectedIndex];
    for (const el of root.querySelectorAll("[data-vx]")) el.textContent = t(el.dataset.vx);
    for (const id of ["preview", "format", "resolution", "mode"]) $(id).setAttribute("aria-label", t(id));
    spin(playing);
    showStats();
    format();
    notice(model ? "" : source ? "empty" : "first");
  };
  $("open").onclick = () => $("file").click();
  $("add").onclick = () => $("depth").click();
  for (const id of ["file", "depth"])
    $(id).onchange = () => {
      const file = $(id).files[0];
      $(id).value = "";
      load(file, id === "depth");
    };
  root.ondragover = (e) => e.preventDefault();
  root.ondrop = (e) => {
    e.preventDefault();
    load(e.dataTransfer.files[0]);
  };
  $("close").onclick = () => assign(null, null, "", "");
  $("example").onclick = demo;
  $("lake").onclick = () => load(null, false, true);
  $("reset").onclick = reset;
  $("play").onclick = () => spin(!playing);
  $("source").onclick = () => {
    spin(false);
    original(!isOriginal);
  };
  for (const id of ["front", "angle"])
    $(id).onclick = () => {
      spin(false);
      original(false);
      $("zoom").value = 100;
      turn(id === "front" ? 0 : 24, id === "front" ? 0 : 18);
    };
  $("format").onchange = format;
  for (const id of ["grid", "layers", "colors", "mode", "alpha", "sat", "gamma", "invert", "white"])
    $(id).oninput = () => {
      update();
      isOriginal = false;
      $("source").setAttribute("aria-pressed", "false");
      rebuild();
    };
  for (const id of ["yaw", "pitch", "zoom", "speed", "bg", "shading"])
    $(id).oninput = () => {
      if (id === "yaw") {
        spin(false);
        angle = num(id);
      }
      update();
      original(false);
    };
  canvas.onpointerdown = (e) => {
    if (!model || busy || !e.isPrimary || e.button !== 0) return;
    spin(false);
    original(false);
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, a: angle, b: num("pitch"), id: e.pointerId };
  };
  canvas.onpointermove = (e) => {
    if (!busy && drag?.id === e.pointerId)
      turn(drag.a + (e.clientX - drag.x) * 0.48, drag.b + (e.clientY - drag.y) * 0.48);
  };
  canvas.onlostpointercapture = () => (drag = null);
  canvas.onkeydown = (e) => {
    if (busy || !model || !e.key.startsWith("Arrow")) return;
    e.preventDefault();
    spin(false);
    original(false);
    const v = e.shiftKey ? 1 : 5;
    turn(
      angle + v * ((e.key === "ArrowRight") - (e.key === "ArrowLeft")),
      num("pitch") + v * ((e.key === "ArrowUp") - (e.key === "ArrowDown")),
    );
  };

  async function gif(s) {
    const lib = await import(shared + "depth-motion-studio/vendor/encoder.mjs");
    const c = canvasOf(480, 480),
      enc = lib.GIFEncoder(),
      g = c.getContext("2d", { willReadFrequently: true });
    const time = (i) => Math.round((i * num("speed") * 100) / 36) * 10;
    $("progress").hidden = false;
    $("progress").value = 0;
    for (let i = 0; i < 36; i++) {
      drawVoxel(c, model, { ...s, yaw: s.yaw + 10 * i });
      const data = g.getImageData(0, 0, 480, 480).data,
        palette = lib.quantize(data, 256);
      enc.writeFrame(lib.applyPalette(data, palette), 480, 480, {
        palette,
        repeat: 0,
        delay: time(i + 1) - time(i),
      });
      $("progress").value = i + 1;
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    enc.finish();
    return new Blob([enc.bytes()], { type: "image/gif" });
  }
  $("save").onclick = async () => {
    if (busy || !model) return;
    spin(false);
    original(false);
    lock(true);
    notice("wait");
    const format = read("format"),
      s = settings();
    try {
      await new Promise((resolve) => setTimeout(resolve, 30));
      let file;
      if (format === "PNG") {
        const f = num("resolution") / Math.max(canvas.width, canvas.height);
        const c = canvasOf(Math.round(canvas.width * f), Math.round(canvas.height * f));
        drawVoxel(c, model, { ...s, bg: $("transparent").checked ? null : s.bg });
        file = await new Promise((resolve) => c.toBlob(resolve));
      } else if (format === "GIF") file = await gif(s);
      else if (format === "GLB") file = new Blob([VoxelPhoto.glb(model)], { type: "model/gltf-binary" });
      else file = new Blob([VoxelPhoto.vox(model)], { type: "application/octet-stream" });
      const a = document.createElement("a");
      a.download = (name.replace(/\.[^.]+$/, "") || "photo") + "-voxel." + format.toLowerCase();
      a.href = URL.createObjectURL(file);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      notice();
    } catch {
      notice("fail");
    } finally {
      $("progress").hidden = true;
      lock(false);
    }
  };
  format();
  demo();
})();
