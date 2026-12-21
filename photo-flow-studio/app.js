"use strict";
(() => {
  const dict = {
    title: ["Photo Flow Studio", "照片流动工作室", "Estudio de movimiento"],
    sub: [
      "Draw motion into a still photo. Keep the rest perfectly still.",
      "为静态照片绘制运动方向，让其他区域保持静止。",
      "Dibuja movimiento sobre una foto y deja el resto inmóvil.",
    ],
    local: ["Processed on this device", "在此设备上处理", "Procesado en este dispositivo"],
    open: ["Open photo", "打开照片", "Abrir foto"],
    lake: ["Lake example", "湖泊示例", "Ejemplo del lago"],
    undo: ["Undo", "撤销", "Deshacer"],
    redo: ["Redo", "重做", "Rehacer"],
    clear: ["Clear edits", "清除编辑", "Borrar cambios"],
    drop: ["Drop or paste a photo here", "拖放或粘贴照片", "Suelta o pega una foto aquí"],
    play: ["Play", "播放", "Reproducir"],
    pause: ["Pause", "暂停", "Pausar"],
    original: ["Original", "原图", "Original"],
    marks: ["Show edits", "显示编辑", "Ver trazos"],
    panel: ["Paint motion", "绘制运动", "Dibujar movimiento"],
    arrow: ["Motion arrow", "运动箭头", "Flecha"],
    hold: ["Freeze", "冻结", "Congelar"],
    release: ["Unfreeze", "解冻", "Descongelar"],
    erase: ["Erase motion", "擦除运动", "Borrar movimiento"],
    size: ["Brush radius", "画笔半径", "Radio del pincel"],
    draw: [
      "Drag an arrow along the direction of motion. Radius controls how far it reaches.",
      "沿运动方向拖动画出箭头。半径控制影响范围。",
      "Arrastra una flecha en la dirección del movimiento. El radio controla su alcance.",
    ],
    lock: [
      "Paint over objects to hold them in place. Frozen areas appear in coral.",
      "涂抹需要保持静止的物体。冻结区域以珊瑚色显示。",
      "Pinta sobre lo que debe quedar fijo. El color coral indica las zonas congeladas.",
    ],
    thaw: [
      "Brush away the coral mask to restore motion.",
      "擦除珊瑚色蒙版以恢复运动。",
      "Borra la máscara coral para recuperar el movimiento.",
    ],
    remove: [
      "Brush to erase motion without changing the freeze mask.",
      "擦除运动，不改变冻结蒙版。",
      "Borra el movimiento sin alterar la máscara.",
    ],
    quick: ["Quick start", "快速开始", "Inicio rápido"],
    water: ["Water", "水面", "Agua"],
    sky: ["Sky", "天空", "Cielo"],
    wind: ["Breeze", "微风", "Brisa"],
    preset: [
      "Presets replace the strokes. Undo restores them.",
      "预设会替换笔画。可撤销。",
      "Los ajustes sustituyen los trazos. Puedes deshacerlos.",
    ],
    motion: ["Loop settings", "循环设置", "Ajustes del bucle"],
    flow: ["Continuous flow", "持续流动", "Flujo continuo"],
    wave: ["Water ripples", "水波纹", "Ondas de agua"],
    swing: ["Sway", "摇摆", "Vaivén"],
    strength: ["Travel", "位移", "Recorrido"],
    duration: ["Duration", "时长", "Duración"],
    reverse: ["Reverse", "反向", "Invertir"],
    export: ["Export", "导出", "Exportar"],
    format: ["Format", "格式", "Formato"],
    res: ["Long edge", "长边", "Lado mayor"],
    fps: ["Frames per second", "每秒帧数", "Fotogramas por segundo"],
    save: ["Download", "下载", "Descargar"],
    cancel: ["Cancel", "取消", "Cancelar"],
    assist: [
      "GIF is limited to 640 px and 20 fps. Video support depends on your browser.",
      "GIF 最大为 640 像素和每秒 20 帧。视频支持取决于浏览器。",
      "GIF admite hasta 640 px y 20 fps. El vídeo depende de tu navegador.",
    ],
    loading: ["Opening image…", "正在打开图片…", "Abriendo imagen…"],
    fail: [
      "Cannot read image. Try a JPEG, PNG or WebP up to 32 MiB and 64 MP.",
      "无法读取。请使用不超过 32 MiB 和 6400 万像素的 JPEG、PNG 或 WebP。",
      "Prueba con un JPEG, PNG o WebP de hasta 32 MiB y 64 MP.",
    ],
    empty: [
      "Draw a motion arrow or choose a preset to begin.",
      "请绘制运动箭头或选择预设。",
      "Dibuja una flecha o elige un ajuste para empezar.",
    ],
    short: [
      "Drag farther to set a direction.",
      "请拖动更长距离以设置方向。",
      "Arrastra más para marcar la dirección.",
    ],
    limit: [
      "Stroke limit reached. Undo an edit or clear edits.",
      "已达到笔画上限。请撤销或清除编辑。",
      "Límite de trazos alcanzado. Deshaz un cambio o borra los trazos.",
    ],
    ready: ["Ready", "就绪", "Listo"],
    busy: ["Rendering…", "渲染中…", "Procesando…"],
    saved: ["Download prepared", "下载已准备好", "Descarga preparada"],
    err: [
      "Export failed. Try GIF or a smaller size.",
      "导出失败，请尝试 GIF 或较小的尺寸。",
      "Error al exportar. Prueba con GIF o un tamaño menor.",
    ],
    canceled: ["Export canceled", "已取消导出", "Exportación cancelada"],
    position: ["Playback position", "播放位置", "Posición de reproducción"],
    reduced: [
      "Preview paused for reduced motion. Press Play to animate.",
      "已根据减少动态效果设置暂停预览。点击播放。",
      "Vista pausada por movimiento reducido. Pulsa Reproducir.",
    ],
    photo: ["Your photo", "你的照片", "Tu foto"],
    frame: ["PNG · current frame", "PNG · 当前帧", "PNG · fotograma actual"],
    region: ["Moving area", "运动区域", "Área en movimiento"],
    lang: ["Language", "语言", "Idioma"],
    flowmode: ["Motion style", "运动风格", "Estilo de movimiento"],
    still: [
      "No movement. Draw an arrow and increase travel.",
      "没有运动。请绘制箭头并增加位移。",
      "Sin movimiento. Dibuja una flecha y aumenta el recorrido.",
    ],
    lakeName: ["Moraine Lake · Canada", "梦莲湖 · 加拿大", "Lago Moraine · Canadá"],
    map: ["Motion map", "运动图", "Mapa de movimiento"],
    recipe: ["Motion presets", "运动预设", "Ajustes de movimiento"],
    loadRecipe: ["Load preset", "加载预设", "Cargar ajuste"],
    saveRecipe: ["Save preset", "保存预设", "Guardar ajuste"],
    recipeHint: [
      "Reuse your strokes and settings on another photo. The JSON file contains no image.",
      "将笔画和设置应用到其他照片。JSON 文件不包含图像。",
      "Reutiliza tus trazos y ajustes en otra foto. El archivo JSON no contiene la imagen.",
    ],
    badRecipe: [
      "Invalid motion preset. Choose a Photo Flow JSON file.",
      "请选择有效的照片流动预设 JSON 文件。",
      "Selecciona un archivo JSON de Photo Flow válido.",
    ],
    mapHelp: [
      "Teal moves. Coral stays still.",
      "青色区域运动，珊瑚色区域静止。",
      "El turquesa se mueve. El coral permanece fijo.",
    ],
  };
  const root = document.getElementById("flow"),
    $ = (id) => document.getElementById("fl-" + id);
  const assets = new URL("../depth-motion-studio/", document.currentScript.src).href;
  const { dimensions, field, prepare } = PhotoFlow;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let lang = 0,
    tool = "arrow",
    image,
    example = true,
    strokes = [],
    history = [],
    future = [],
    gesture,
    hover,
    map,
    engine,
    frameData,
    source,
    phase = 0;
  let running = !reduced,
    last = 0,
    token = 0,
    job,
    notice = "loading",
    opening = false;
  const words = (k) => dict[k][lang];
  const msg = (k) => {
    notice = k;
    $("status").textContent = words(k);
  };
  const button = (id, fn) => ($(id).onclick = fn);
  const num = (k) => Number($(k).value);
  const canvas = $("c"),
    o = $("overlay"),
    ctx = canvas.getContext("2d"),
    g = o.getContext("2d");
  function make(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  const iconTips = { arrow: "draw", hold: "lock", release: "thaw", erase: "remove" };
  function localize() {
    const l = $("lang").value;
    lang = ["en", "zh", "es"].indexOf(l);
    root.lang = l;
    for (const e of root.querySelectorAll("[data-key]")) e.textContent = words(e.dataset.key);
    for (const [selector, k] of [
      [".lm-h h1", "title"],
      [".lm-h p", "sub"],
      [".lm-h small", "local"],
    ]) {
      const e = document.querySelector(selector);
      if (e) {
        e.lang = l;
        e.lastChild.textContent = words(k);
      }
    }
    for (const [id, k] of [
      ["mode", "flowmode"],
      ["pos", "position"],
      ["lang", "lang"],
      ["overlay", "panel"],
    ])
      $(id).setAttribute("aria-label", words(k));
    $("name").textContent = image ? words(example ? "lakeName" : "photo") : words("drop");
    $("tip").textContent = words(iconTips[tool]);
    msg(notice);
    sync();
  }
  function sync() {
    $("toggle").textContent = words(running ? "pause" : "play");
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    $("clear").disabled = !strokes.length;
    $("rv").textContent = num("radius") + "%";
    $("av").textContent = num("amount") + "%";
    $("dv").textContent = num("seconds") + " s";
    $("work").inert = !!job;
    $("progress").hidden = $("cancel").hidden = !job;
    for (const k of ["toggle", "water", "sky", "wind", "saveRecipe", "loadRecipe"])
      $(k).disabled = !image || opening;
    const s = settings(),
      png = s.format === "PNG";
    $("fps").disabled = png;
    for (const [k, cap] of [
      ["max", 640],
      ["fps", 20],
    ])
      for (const opt of $(k).options) opt.disabled = s.format === "GIF" && Number(opt.value) > cap;
    $("download").disabled = !image || opening || (!png && (!engine?.count || !num("amount")));
    if (image) {
      const [w, h] = dimensions(image.width, image.height, s.max);
      $("plan").textContent =
        w +
        " × " +
        h +
        " px" +
        (png
          ? ""
          : " · " + s.seconds * s.fps + " " + (lang === 1 ? "帧" : lang === 2 ? "fotogramas" : "frames"));
      $("resolution").textContent = image.width + " × " + image.height + " px";
      $("area").textContent = ((engine.count / (canvas.width * canvas.height)) * 100).toFixed(1) + "%";
    }
  }
  function settings() {
    const format = $("format").value,
      gif = format === "GIF";
    return {
      format,
      seconds: num("seconds"),
      fps: gif ? Math.min(20, num("fps")) : num("fps"),
      max: gif ? Math.min(640, num("max")) : num("max"),
      rate: 28,
      colors: 256,
    };
  }
  function build() {
    if (!image) return;
    const [w, h] = dimensions(image.width, image.height, 340);
    map = field(w, h, strokes);
    mask();
    engine = prepare(source.data, canvas.width, canvas.height, map);
    frameData = new ImageData(
      engine.frame(phase, $("mode").value, num("amount"), $("reverse").checked),
      canvas.width,
      canvas.height,
    );
    sync();
    render();
    overlay();
  }
  function render() {
    if (!image) return;
    if ($("original").checked) ctx.putImageData(source, 0, 0);
    else {
      engine.frame(phase, $("mode").value, num("amount"), $("reverse").checked);
      ctx.putImageData(frameData, 0, 0);
    }
    $("pos").value = Math.round(phase * 1000);
    $("time").textContent = (phase * num("seconds")).toFixed(2) + " s";
  }
  function animate(t) {
    if (running && image && !job && !opening && !$("original").checked && t - last >= 1000 / 30 - 1) {
      phase = (phase + Math.min(100, t - last) / (num("seconds") * 1000)) % 1;
      last = t;
      if (engine.count && num("amount")) render();
    }
    requestAnimationFrame(animate);
  }
  function arrow(a, b) {
    const x = a[0] * o.width,
      y = a[1] * o.height,
      u = b[0] * o.width,
      v = b[1] * o.height;
    const t = Math.atan2(v - y, u - x);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(u, v);
    for (const s of [-1, 1]) {
      g.moveTo(u, v);
      g.lineTo(u - 12 * Math.cos(t + s * 0.52), v - 12 * Math.sin(t + s * 0.52));
    }
    g.strokeStyle = "#102937bb";
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = "#ffdf78";
    g.lineWidth = 3;
    g.stroke();
    g.beginPath();
    g.arc(x, y, 4, 0, Math.PI * 2);
    g.fillStyle = "#fff";
    g.fill();
  }
  function overlay() {
    g.clearRect(0, 0, o.width, o.height);
    if (!image || $("original").checked) return;
    g.lineJoin = g.lineCap = "round";
    if ($("map").checked) {
      g.globalAlpha = 0.44;
      g.drawImage(motionCanvas, 0, 0, o.width, o.height);
      g.globalAlpha = 1;
    }
    if ($("marks").checked) {
      for (const s of strokes) if (s.type === "arrow") arrow(...s.points);
      g.save();
      g.globalCompositeOperation = "destination-in";
      g.drawImage(motionCanvas, 0, 0, o.width, o.height);
      g.restore();
      g.drawImage(maskCanvas, 0, 0, o.width, o.height);
    }
    if (gesture) {
      const pts = gesture.points;
      if (gesture.type === "arrow") arrow(pts[0], pts[1] || pts[0]);
      else {
        g.beginPath();
        for (const [x, y] of pts) g.lineTo(x * o.width, y * o.height);
        g.lineWidth = 2 * gesture.radius * Math.min(o.width, o.height);
        g.strokeStyle = gesture.type === "hold" ? "#ff606583" : "#ffffff70";
        g.stroke();
      }
    }
    if (hover) {
      g.beginPath();
      g.arc(
        hover[0] * o.width,
        hover[1] * o.height,
        num("radius") * 0.01 * Math.min(o.width, o.height),
        0,
        Math.PI * 2,
      );
      g.lineWidth = 3;
      g.strokeStyle = "#102734aa";
      g.stroke();
      g.lineWidth = 1.5;
      g.strokeStyle = "white";
      g.stroke();
    }
  }
  const maskCanvas = make(1, 1),
    motionCanvas = make(1, 1);
  function mask() {
    maskCanvas.width = map.w;
    maskCanvas.height = map.h;
    const m = maskCanvas.getContext("2d"),
      pixels = m.createImageData(map.w, map.h);
    for (let i = 0; i < map.mask.length; i++) {
      const k = i * 4;
      pixels.data[k] = 255;
      pixels.data[k + 1] = 72;
      pixels.data[k + 2] = 79;
      pixels.data[k + 3] = Math.round(155 * map.mask[i]);
    }
    m.putImageData(pixels, 0, 0);
    motionCanvas.width = map.w;
    motionCanvas.height = map.h;
    for (let i = 0; i < map.x.length; i++) {
      const k = 4 * i;
      pixels.data[k] = 15;
      pixels.data[k + 1] = 253;
      pixels.data[k + 2] = 201;
      pixels.data[k + 3] = Math.round(Math.hypot(map.x[i], map.y[i]) * (1 - map.mask[i]) * 255);
    }
    motionCanvas.getContext("2d").putImageData(pixels, 0, 0);
  }
  function refresh() {
    gesture = hover = null;
    build();
    msg(engine.count && num("amount") ? (running ? "ready" : reduced ? "reduced" : "ready") : "empty");
  }
  const snapshot = () => ({
    strokes,
    mode: $("mode").value,
    seconds: num("seconds"),
    amount: num("amount"),
    reverse: $("reverse").checked,
  });
  function applySettings(s) {
    $("amount").value = s.amount;
    $("seconds").value = s.seconds;
    $("reverse").checked = s.reverse;
  }
  function edit(next, mode = $("mode").value) {
    if (!image || opening || job) return;
    history.push(snapshot());
    if (history.length > 40) history.shift();
    future = [];
    strokes = next;
    $("mode").value = mode;
    $("original").checked = false;
    refresh();
  }
  function restore(a, b) {
    if (!a.length || opening || job) return;
    b.push(snapshot());
    const s = a.pop();
    strokes = s.strokes;
    $("mode").value = s.mode;
    applySettings(s);
    refresh();
  }
  button("undo", () => restore(history, future));
  button("redo", () => restore(future, history));
  button("clear", () => edit([]));
  const preset = (k) => {
    const line = (x, y, u, v, r) => ({
      type: "arrow",
      radius: r,
      points: [
        [x, y],
        [u, v],
      ],
    });
    if (k === "water")
      return [[line(0.04, 0.84, 0.93, 0.84, 0.164), line(0.12, 0.96, 0.82, 0.96, 0.09)], "wave"];
    if (k === "sky") return [[line(0.05, 0.08, 0.95, 0.08, 0.17)], "flow"];
    return [[line(0.32, 0.72, 0.48, 0.29, 0.32), line(0.65, 0.72, 0.8, 0.29, 0.33)], "swing"];
  };
  for (const k of ["water", "wind", "sky"]) button(k, () => edit(...preset(k)));
  const tools = [...root.querySelectorAll("[data-tool]")];
  function select(k) {
    tool = k;
    for (const b of tools) b.setAttribute("aria-pressed", String(b.dataset.tool === k));
    $("tip").textContent = words(iconTips[k]);
  }
  for (const b of tools) b.onclick = () => select(b.dataset.tool);
  const point = (e) => {
    const r = o.getBoundingClientRect(),
      bound = (x) => Math.min(1, Math.max(0, x));
    return [bound((e.clientX - r.left) / r.width), bound((e.clientY - r.top) / r.height)];
  };
  o.onpointerdown = (e) => {
    if (!image || job || opening || !e.isPrimary || e.button !== 0) return;
    if (strokes.length >= 80) {
      msg("limit");
      return;
    }
    o.setPointerCapture(e.pointerId);
    $("original").checked = false;
    $("marks").checked = true;
    render();
    gesture = { id: e.pointerId, type: tool, radius: num("radius") * 0.01, points: [point(e)] };
    overlay();
  };
  function extend(e) {
    hover = point(e);
    if (gesture && gesture.id === e.pointerId) {
      const p = gesture.points,
        l = p[p.length - 1];
      if (gesture.type === "arrow") p[1] = hover;
      else if (p.length < 400 && Math.hypot(l[0] - hover[0], l[1] - hover[1]) > 0.003) p.push(hover);
    }
  }
  o.onpointermove = (e) => {
    if (e.isPrimary) {
      extend(e);
      overlay();
    }
  };
  o.onpointerleave = () => {
    hover = null;
    overlay();
  };
  o.onpointerup = (e) => {
    if (!gesture || e.pointerId !== gesture.id) return;
    extend(e);
    const { type, points, radius } = gesture;
    gesture = hover = null;
    if (type === "arrow" && Math.hypot(points[1][0] - points[0][0], points[1][1] - points[0][1]) < 0.02) {
      msg("short");
      overlay();
      return;
    }
    edit([...strokes, { type, points, radius }]);
  };
  o.onlostpointercapture = o.onpointercancel = () => {
    gesture = hover = null;
    overlay();
  };
  async function load(file) {
    if (job) return;
    const i = ++token;
    opening = true;
    sync();
    msg("loading");
    let url;
    try {
      if (file && (file.size > 33554432 || /svg/i.test(file.type) || /\.svgz?$/i.test(file.name)))
        throw Error();
      const im = new Image();
      if (file) im.src = url = URL.createObjectURL(file);
      else {
        im.crossOrigin = "anonymous";
        im.src = assets + "assets/lake.jpg";
      }
      await im.decode();
      if (i !== token) return;
      const x = im.naturalWidth,
        y = im.naturalHeight;
      if (!x || !y || x * y > 64000000 || Math.max(x / y, y / x) > 8 || Math.min(x, y) < 16) throw Error();
      const original = make(...dimensions(x, y, 1920)),
        a = original.getContext("2d");
      a.fillStyle = "white";
      a.fillRect(0, 0, original.width, original.height);
      a.drawImage(im, 0, 0, original.width, original.height);
      const [w, h] = dimensions(original.width, original.height, 840);
      const c = make(w, h),
        b = c.getContext("2d");
      b.drawImage(original, 0, 0, w, h);
      source = b.getImageData(0, 0, w, h);
      image = original;
      example = !file;
      o.width = canvas.width = w;
      o.height = canvas.height = h;
      canvas.parentElement.style.setProperty("--aspect", w / h);
      history = [];
      future = [];
      phase = 0;
      $("name").textContent = words(example ? "lakeName" : "photo");
      $("original").checked = false;
      $("marks").checked = true;
      $("reverse").checked = false;
      $("amount").value = example ? "4" : "6";
      $("seconds").value = "3";
      strokes = example ? preset("water")[0] : [];
      $("mode").value = example ? "wave" : "flow";
      select("arrow");
      refresh();
    } catch {
      if (i === token) msg("fail");
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (i === token) {
        opening = false;
        sync();
      }
    }
  }
  button("open", () => $("file").click());
  $("file").onchange = (e) => {
    if (e.target.files[0]) load(e.target.files[0]);
    e.target.value = "";
  };
  button("example", () => load());
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("dropping");
  };
  root.ondragleave = (e) => {
    if (!root.contains(e.relatedTarget)) root.classList.remove("dropping");
  };
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("dropping");
    if (e.dataTransfer.files.length) load(e.dataTransfer.files[0]);
  };
  document.addEventListener("paste", (e) => {
    if (e.clipboardData?.files.length && !e.target.closest("input,textarea,[contenteditable=true]"))
      load(e.clipboardData.files[0]);
  });
  $("lang").onchange = localize;
  button("toggle", () => {
    running = !running;
    $("original").checked = false;
    last = performance.now();
    sync();
    render();
    overlay();
    msg(engine.count ? "ready" : "empty");
  });
  $("pos").oninput = () => {
    running = false;
    phase = num("pos") / 1000;
    $("original").checked = false;
    render();
    overlay();
    sync();
  };
  for (const k of [
    "original",
    "marks",
    "map",
    "mode",
    "radius",
    "amount",
    "seconds",
    "reverse",
    "format",
    "max",
    "fps",
  ]) {
    $(k).oninput = () => {
      if (k === "format" && $("format").value === "GIF") {
        $("max").value = String(Math.min(num("max"), 640));
        $("fps").value = String(Math.min(num("fps"), 20));
      }
      if (k === "map") {
        if ($("map").checked) $("marks").checked = true;
        msg($("map").checked ? "mapHelp" : "ready");
      }
      if (k === "amount") msg(num("amount") && engine?.count ? "ready" : "still");
      sync();
      render();
      overlay();
    };
  }
  function save(blob, ext) {
    if (!blob || !blob.size) throw Error();
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "photo-flow." + ext.toLowerCase();
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  button("saveRecipe", () => {
    save(new Blob([JSON.stringify({ version: 1, ...snapshot() })], { type: "application/json" }), "json");
  });
  button("loadRecipe", () => $("json").click());
  $("json").onchange = async (e) => {
    const f = e.target.files[0],
      current = token;
    e.target.value = "";
    if (!f) return;
    try {
      if (f.size > 2000000) throw Error();
      const s = validateFlowPreset(JSON.parse(await f.text()));
      if (current !== token || job || opening) return;
      edit(s.strokes, s.mode);
      applySettings(s);
      sync();
      render();
    } catch {
      msg("badRecipe");
    }
  };
  button("cancel", () => {
    if (job) job.cancelled = true;
  });
  button("download", async () => {
    if (!image || job || opening) return;
    const s = settings();
    if (s.format !== "PNG" && (!engine.count || !num("amount"))) {
      msg("still");
      return;
    }
    job = { cancelled: false };
    $("progress").value = 0;
    sync();
    msg("busy");
    try {
      await new Promise((r) => setTimeout(r, 20));
      const c = make(...dimensions(image.width, image.height, s.max)),
        a = c.getContext("2d", { willReadFrequently: true });
      a.drawImage(image, 0, 0, c.width, c.height);
      const renderer = prepare(a.getImageData(0, 0, c.width, c.height).data, c.width, c.height, map);
      const data = new ImageData(renderer.frame(0, "flow", 0), c.width, c.height);
      const draw = (p) => {
        renderer.frame(p, $("mode").value, num("amount"), $("reverse").checked);
        a.putImageData(data, 0, 0);
      };
      let blob;
      if (s.format === "PNG") {
        draw(phase);
        blob = await new Promise((r) => c.toBlob(r));
      } else blob = await depthEncode(assets, c, draw, s, job, (i, n) => ($("progress").value = i / n));
      if (!job.cancelled) {
        save(blob, s.format);
        msg("saved");
      } else msg("canceled");
    } catch {
      msg(job.cancelled ? "canceled" : "err");
    } finally {
      job = null;
      sync();
    }
  });
  $("lang").value = { zh: "zh", es: "es" }[navigator.language.split("-")[0]] || "en";
  select("arrow");
  localize();
  load();
  requestAnimationFrame(animate);
})();
