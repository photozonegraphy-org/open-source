"use strict";
(() => {
  const dict = {
    title: ["3D Photo Cube Studio", "3D 照片魔方", "Cubo de fotos 3D"],
    subtitle: [
      "Turn up to six photos into a rotating cube, a 3D model or a paper keepsake.",
      "将最多六张照片制作成旋转魔方、3D 模型或纸质纪念品。",
      "Convierte hasta seis fotos en un cubo giratorio, un modelo 3D o una figura de papel.",
    ],
    open: ["Open photos", "打开照片", "Abrir fotos"],
    demo: ["Example", "示例", "Ejemplo"],
    undo: ["Undo", "撤销", "Deshacer"],
    redo: ["Redo", "重做", "Rehacer"],
    local: ["Processed on this device", "在此设备上处理", "Procesado en este dispositivo"],
    save: ["Export", "导出", "Exportar"],
    face: ["Photos", "照片", "Fotos"],
    design: ["Appearance", "外观", "Diseño"],
    motion: ["Motion", "动画", "Movimiento"],
    which: ["Cube faces", "魔方表面", "Caras del cubo"],
    front: ["Front", "正面", "Frente"],
    right: ["Right", "右面", "Derecha"],
    back: ["Back", "背面", "Atrás"],
    left: ["Left", "左面", "Izquierda"],
    top: ["Top", "顶面", "Arriba"],
    base: ["Base", "底面", "Base"],
    swap: ["Swap with…", "交换…", "Cambiar con…"],
    replace: ["Replace", "替换", "Reemplazar"],
    copy: ["Use on all faces", "应用到所有面", "Usar en todas"],
    crop: ["Drag to frame the photo", "拖动调整位置", "Arrastra para encuadrar"],
    zoom: ["Photo zoom", "照片缩放", "Zoom de foto"],
    flip: ["Mirror", "镜像", "Reflejar"],
    reset: ["Reset crop", "重置裁剪", "Restablecer"],
    view: ["Face forward", "正对视图", "Ver de frente"],
    controls: [
      "Drag to rotate · Scroll to zoom",
      "拖动旋转 · 滚动缩放",
      "Arrastra para girar · Rueda para acercar",
    ],
    home: ["Reset view", "重置视图", "Restablecer vista"],
    play: ["Play", "播放", "Reproducir"],
    pause: ["Pause", "暂停", "Pausar"],
    angle: ["View", "视图", "Vista"],
    yaw: ["Turn", "水平旋转", "Giro"],
    pitch: ["Tilt", "俯仰", "Inclinación"],
    roll: ["Roll", "翻滚", "Rotación"],
    camera: ["Perspective", "透视", "Perspectiva"],
    scale: ["Cube size", "魔方大小", "Tamaño"],
    light: ["Shading", "明暗", "Sombreado"],
    bg: ["Background", "背景色", "Fondo"],
    border: ["Frame color", "边框颜色", "Color del marco"],
    width: ["Frame width", "边框宽度", "Ancho del marco"],
    shadow: ["Ground shadow", "地面阴影", "Sombra"],
    style: ["Finish", "效果", "Acabado"],
    paper: ["Gallery", "画廊", "Galería"],
    dark: ["Midnight", "午夜", "Noche"],
    plain: ["Borderless", "无边框", "Sin marco"],
    path: ["Animation", "动画方式", "Animación"],
    spin: ["Turntable", "水平旋转", "Giro horizontal"],
    flipmove: ["Vertical spin", "垂直旋转", "Giro vertical"],
    tumble: ["Tumble", "翻转", "Voltereta"],
    nod: ["Rock gently", "轻柔摇摆", "Balanceo"],
    seconds: ["Loop duration", "循环时长", "Duración"],
    reverse: ["Reverse", "反向", "Invertir"],
    format: ["File type", "文件类型", "Formato"],
    sheet: ["PNG · Cut and fold", "PNG · 剪纸模板", "PNG · Recortable"],
    png: ["PNG · Current view", "PNG · 当前视图", "PNG · Vista actual"],
    html: ["HTML · Interactive cube", "HTML · 交互魔方", "HTML · Cubo interactivo"],
    glb: ["GLB · 3D model", "GLB · 3D 模型", "GLB · Modelo 3D"],
    transparent: ["Transparent background", "透明背景", "Fondo transparente"],
    size: ["Output size", "输出尺寸", "Resolución"],
    fps: ["Frames per second", "帧率", "Fotogramas por segundo"],
    download: ["Download", "下载", "Descargar"],
    prepare: ["Preparing…", "处理中…", "Preparando…"],
    cancel: ["Cancel", "取消", "Cancelar"],
    cancelled: ["Canceled", "已取消", "Cancelado"],
    success: ["Download prepared.", "下载已准备好。", "Descarga preparada."],
    videoInfo: [
      "One loop. Video encoding depends on the browser. GIF is limited to 640 px and 20 fps.",
      "导出一个循环。视频编码取决于浏览器。GIF 最大为 640 像素和每秒 20 帧。",
      "Un ciclo. El vídeo depende del navegador. GIF admite hasta 640 px y 20 fps.",
    ],
    htmlInfo: [
      "A single file with all six cropped images. Open in a browser with JavaScript enabled to rotate offline.",
      "单个文件包含六张裁剪后的图片，可在支持 JavaScript 的浏览器中离线旋转。",
      "Archivo con seis imágenes recortadas. Ábrelo en un navegador con JavaScript para girar sin conexión.",
    ],
    glbInfo: [
      "A static model with six embedded PNG textures. The viewer controls lighting and camera.",
      "静态模型包含六个 PNG 纹理。光照和相机由查看器控制。",
      "Modelo estático con seis texturas PNG. El visor controla la luz y la cámara.",
    ],
    sheetInfo: [
      "Print in landscape. Cut solid lines, fold dashed lines and glue the seven tabs inside.",
      "横向打印。沿实线裁剪，沿虚线折叠，将七个粘贴片粘在里面。",
      "Imprime en horizontal. Corta las líneas continuas, dobla las discontinuas y pega las siete pestañas dentro.",
    ],
    pngInfo: [
      "Saves the current angle. Pause to choose the exact frame.",
      "保存当前角度。暂停以选择画面。",
      "Guarda el ángulo actual. Pausa para elegir el fotograma.",
    ],
    privacy: [
      "Shared files include your cropped photos. Only share pictures you have permission to use.",
      "共享文件包含裁剪后的照片，请仅分享已获授权的照片。",
      "Los archivos incluyen las fotos recortadas. Comparte solo fotos autorizadas.",
    ],
    bad: [
      "Could not open the selection. Try 1–6 JPEG, PNG or WebP images up to 24 MiB and 48 MP each.",
      "无法打开。请选择 1–6 张 JPEG、PNG 或 WebP，每张不超过 24 MiB 和 4800 万像素。",
      "Elige de 1 a 6 imágenes JPEG, PNG o WebP de hasta 24 MiB y 48 MP por foto.",
    ],
    failed: [
      "Export failed. Try a smaller size or a different format.",
      "导出失败，请尝试更小尺寸或其他格式。",
      "Prueba con otro formato o una resolución menor.",
    ],
    hint: [
      "Open or drop 1–6 photos. Fewer than six repeat to fill the cube.",
      "打开或拖放 1–6 张照片。不足六张时将重复使用。",
      "Abre o suelta de 1 a 6 fotos. Las fotos se repiten hasta completar el cubo.",
    ],
    ready: [
      "Select a face to adjust it. Drag thumbnails to swap photos.",
      "选择一个面进行调整，拖动缩略图交换照片。",
      "Elige una cara para editarla. Arrastra miniaturas para intercambiar fotos.",
    ],
  };
  const $ = (id) => document.getElementById("cu-" + id),
    root = document.getElementById("cube");
  const all = (q) => Array.from(root.querySelectorAll(q)),
    button = (id, fn) => ($(id).onclick = fn);
  const shared = new URL("../", document.currentScript.src).href,
    depth = shared + "depth-motion-studio/";
  const samples = [
    "depth-motion-studio/assets/lake.jpg",
    "sensor-dust-remover/assets/arch.jpg",
    "lens-correction/assets/station.jpg",
    "ai-image-enhancer/assets/chelsea.png",
    "focus-stacking/assets/butterfly.jpg",
    "depth-motion-studio/assets/earthrise.jpg",
  ];
  const engine = CubeGeometry(),
    scene = $("scene"),
    crop = $("crop"),
    draw = cubeScreen(scene);
  const thumb = all("[data-face]"),
    keys = ["front", "right", "back", "left", "top", "base"];
  const fields = [
    "yaw",
    "pitch",
    "roll",
    "scale",
    "camera",
    "width",
    "border",
    "bg",
    "light",
    "shadow",
    "seconds",
    "path",
    "reverse",
  ];
  const read = (k) =>
    $(k).type === "checkbox" ? $(k).checked : $(k).type === "range" ? Number($(k).value) : $(k).value;
  const write = (k, v) => ($(k).type === "checkbox" ? ($(k).checked = v) : ($(k).value = v));
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const wrap = (x) => Math.round(((((x + 180) % 360) + 360) % 360) - 180);
  const canvas = (size) => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    return c;
  };
  let faces = [],
    active = 0,
    language = 0,
    notice = "prepare",
    job,
    loading = false,
    request = 0,
    replaceOne = false,
    swapFrom = null;
  let past = [],
    future = [],
    textures = [],
    phase = 0,
    playing = false,
    last = 0,
    example = true;
  const tr = (k) => dict[k][language];
  const say = (k) => {
    notice = k;
    $("status").textContent = tr(k);
  };
  const fresh = (src) => ({ src, x: 0.5, y: 0.5, turn: 0, mirror: false, zoom: 100 });
  const config = () => ({
    yaw: read("yaw"),
    pitch: read("pitch"),
    roll: read("roll"),
    zoom: read("scale") / 100,
    distance: 14 - read("camera") * 0.1,
    light: read("light") / 100,
    bg: read("bg"),
    shadow: read("shadow"),
    reverse: read("reverse"),
    seconds: read("seconds"),
    path: read("path"),
  });
  function tab(k) {
    for (const e of all("[data-panel]")) e.hidden = e.dataset.panel !== k;
    for (const e of all("[data-tab]")) e.setAttribute("aria-pressed", String(e.dataset.tab === k));
  }
  for (const e of all("[data-tab]")) e.onclick = () => tab(e.dataset.tab);
  button("save", () => {
    tab("save");
    $("format").focus();
  });
  function localize() {
    const lang = read("lang");
    language = ["en", "zh", "es"].indexOf(lang);
    root.lang = lang;
    for (const e of all("[data-cu]")) e.textContent = tr(e.dataset.cu);
    for (const [q, k] of [
      [".lm-h h1", "title"],
      [".lm-h p", "subtitle"],
      [".lm-h small", "local"],
    ]) {
      const el = document.querySelector(q);
      if (el) {
        el.lang = lang;
        el.lastChild.textContent = tr(k);
      }
    }
    say(notice);
    sync();
    plan();
  }
  $("lang").onchange = localize;
  function state() {
    return { active, faces: faces.map((f) => ({ ...f })), settings: fields.map(read), example };
  }
  function remember() {
    if (!faces.length) return;
    past.push(state());
    if (past.length > 25) past.shift();
    future = [];
  }
  function history(from, to) {
    if (!from.length) return;
    to.push(state());
    const s = from.pop();
    active = s.active;
    faces = s.faces;
    example = s.example;
    fields.forEach((k, i) => write(k, s.settings[i]));
    phase = 0;
    refresh();
    say(example ? "hint" : "ready");
  }
  button("undo", () => history(past, future));
  button("redo", () => history(future, past));
  function sync() {
    $("play").textContent = tr(playing ? "pause" : "play");
    $("name").textContent = tr(keys[active]);
    $("work").inert = !!job;
    root.querySelector(".c-body").inert = loading || !faces.length;
    $("undo").disabled = loading || !past.length;
    $("redo").disabled = loading || !future.length;
    $("save").disabled = loading || !faces.length;
    $("progress").hidden = $("cancel").hidden = !job;
    if (faces.length) {
      $("zoom").value = faces[active].zoom;
      $("flip").setAttribute("aria-pressed", faces[active].mirror);
    }
    for (const el of thumb) el.setAttribute("aria-pressed", +el.dataset.face === active);
    for (const opt of $("swap").options) opt.disabled = opt.value !== "" && +opt.value === active;
    $("swap").value = "";
    for (const k of ["zoom", "scale", "width", "light", "camera", "seconds", "yaw", "pitch", "roll"]) {
      $(k + "Val").textContent =
        read(k) + (k === "seconds" ? " s" : ["yaw", "pitch", "roll"].includes(k) ? "°" : "%");
    }
    $("stage").style.background = read("bg");
  }
  function paintFace(f, size, framed = true) {
    const c = canvas(size),
      g = c.getContext("2d"),
      { src } = f;
    const m = framed ? Math.round((size * read("width")) / 100) : 0;
    const w = size - m * 2;
    g.fillStyle = read("border");
    g.fillRect(0, 0, size, size);
    g.translate(size / 2, size / 2);
    g.scale(f.mirror ? -1 : 1, 1);
    g.rotate((f.turn * Math.PI) / 2);
    const a = (Math.min(src.width, src.height) * 100) / f.zoom;
    g.imageSmoothingQuality = "high";
    g.drawImage(src, (src.width - a) * f.x, (src.height - a) * f.y, a, a, -w / 2, -w / 2, w, w);
    return c;
  }
  function blit(c, src) {
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
  }
  function update(i) {
    const c = paintFace(faces[i], 512);
    textures[i] = c.getContext("2d").getImageData(0, 0, 512, 512);
    blit(thumb[i].firstElementChild, c);
    if (i === active) blit(crop, paintFace(faces[i], 320, false));
  }
  function refresh(single = false) {
    if (single) update(active);
    else faces.forEach((_, i) => update(i));
    sync();
    render();
  }
  function render() {
    if (!faces.length) return;
    const s = config();
    draw(textures, s, phase);
    $("time").value = Math.round(phase * 1000);
    $("clock").textContent = (phase * s.seconds).toFixed(2) + " s";
    $("angles").textContent = engine
      .pose(s, phase)
      .map((a) => wrap(a) + "°")
      .join(" / ");
  }
  function animate(t) {
    if (playing && !job && !loading && t - last >= 40) {
      phase = (phase + Math.min(100, t - last) / (1000 * read("seconds"))) % 1;
      last = t;
      render();
    }
    requestAnimationFrame(animate);
  }
  function pause() {
    playing = false;
    const [a, b, c] = engine.pose(config(), phase);
    phase = 0;
    write("yaw", wrap(a));
    write("pitch", wrap(b));
    write("roll", wrap(c));
    sync();
  }
  button("play", () => {
    playing = !playing;
    last = performance.now();
    sync();
  });
  $("time").oninput = () => {
    playing = false;
    phase = read("time") / 1000;
    sync();
    render();
  };
  function orient(yaw, pitch) {
    playing = false;
    phase = 0;
    write("yaw", yaw);
    write("pitch", pitch);
    write("roll", 0);
    sync();
    render();
  }
  button("home", () => {
    write("scale", 94);
    write("camera", 55);
    orient(-34, 22);
  });
  button("view", () => orient(...engine.views[active]));
  function swap(i, j) {
    if (i == null || i === j || !faces[i] || !faces[j]) return;
    remember();
    [faces[i], faces[j]] = [faces[j], faces[i]];
    active = j;
    refresh();
  }
  $("swap").onchange = () => swap(active, +read("swap"));
  thumb.forEach((b, i) => {
    b.onclick = () => {
      active = i;
      sync();
      blit(crop, paintFace(faces[i], 320, false));
    };
    b.ondragstart = (e) => {
      swapFrom = i;
      e.dataTransfer.setData("text/plain", String(i));
      e.dataTransfer.effectAllowed = "move";
    };
    b.ondragend = () => (swapFrom = null);
    b.ondrop = (e) => {
      if (swapFrom == null) return;
      e.preventDefault();
      e.stopPropagation();
      swap(swapFrom, i);
      swapFrom = null;
    };
  });
  for (const id of ["turn", "flip", "reset", "copy"])
    button(id, () => {
      remember();
      const f = faces[active];
      if (id === "turn") f.turn = (f.turn + 1) % 4;
      if (id === "flip") f.mirror = !f.mirror;
      if (id === "reset") faces[active] = fresh(f.src);
      if (id === "copy") faces = faces.map(() => ({ ...f }));
      refresh(id !== "copy");
    });
  function pan(dx, dy) {
    const f = faces[active],
      a = (Math.min(f.src.width, f.src.height) * 100) / f.zoom;
    const t = (f.turn * Math.PI) / 2;
    if (f.mirror) dx = -dx;
    if (f.src.width - a > 0.01)
      f.x = clamp(f.x - ((dx * Math.cos(t) + dy * Math.sin(t)) * a) / (f.src.width - a), 0, 1);
    if (f.src.height - a > 0.01)
      f.y = clamp(f.y - ((dy * Math.cos(t) - dx * Math.sin(t)) * a) / (f.src.height - a), 0, 1);
    refresh(true);
  }
  function drag(el, isCrop) {
    let hold;
    el.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      if (isCrop) remember();
      else pause();
      hold = [e.clientX, e.clientY, read("yaw"), read("pitch")];
    };
    el.onpointermove = (e) => {
      if (!hold || !e.isPrimary) return;
      const dx = (e.clientX - hold[0]) / el.clientWidth,
        dy = (e.clientY - hold[1]) / el.clientHeight;
      if (isCrop) {
        pan(dx, dy);
        hold[0] = e.clientX;
        hold[1] = e.clientY;
      } else {
        write("yaw", wrap(hold[2] + dx * 180));
        write("pitch", wrap(hold[3] + dy * 180));
        sync();
        render();
      }
    };
    el.onlostpointercapture = el.onpointercancel = () => (hold = null);
    el.onkeydown = (e) => {
      if (!e.key.startsWith("Arrow")) return;
      e.preventDefault();
      const x = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft"),
        y = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
      if (isCrop) {
        remember();
        pan(x * 0.04, y * 0.04);
      } else {
        pause();
        write("yaw", wrap(read("yaw") + x * 5));
        write("pitch", wrap(read("pitch") + y * 5));
        sync();
        render();
      }
    };
  }
  drag(scene, false);
  drag(crop, true);
  scene.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      write("scale", clamp(read("scale") - Math.sign(e.deltaY) * 4, 55, 125));
      sync();
      render();
    },
    { passive: false },
  );
  let previous;
  for (const k of [...fields, "zoom"]) {
    const input = $(k);
    input.addEventListener("focus", () => {
      previous = state();
    });
    input.addEventListener("pointerdown", () => {
      previous = state();
    });
    input.addEventListener("input", () => {
      if (!faces.length) return;
      if (k === "zoom") {
        faces[active].zoom = read(k);
        refresh(true);
      } else if (["border", "width"].includes(k)) refresh();
      else {
        if (["yaw", "pitch", "roll"].includes(k)) {
          phase = 0;
          playing = false;
        }
        sync();
        render();
      }
    });
    input.addEventListener("change", () => {
      if (previous) {
        remember();
        past[past.length - 1] = previous;
        previous = state();
        sync();
      }
    });
  }
  for (const [id, bg, border, width, light] of [
    ["paper", "#e4ebf2", "#ffffff", 2, 75],
    ["dark", "#142032", "#10171f", 2.5, 60],
    ["plain", "#fafafa", "#ffffff", 0, 35],
  ]) {
    button(id, () => {
      remember();
      write("bg", bg);
      write("border", border);
      write("width", width);
      write("light", light);
      refresh();
    });
  }
  async function decode(file) {
    let url;
    try {
      const im = new Image();
      if (typeof file === "string") {
        im.crossOrigin = "anonymous";
        im.src = shared + file;
      } else {
        if (!file.size || file.size > 24 * 1048576 || /svg/i.test(file.type) || /\.svgz?$/i.test(file.name))
          throw Error();
        im.src = url = URL.createObjectURL(file);
      }
      await im.decode();
      const w = im.naturalWidth,
        h = im.naturalHeight;
      if (!w || !h || w * h > 48000000) throw Error();
      const ratio = Math.min(1, 1536 / Math.max(w, h));
      const c = canvas(Math.max(1, Math.round(w * ratio)));
      c.height = Math.max(1, Math.round(h * ratio));
      const g = c.getContext("2d");
      g.fillStyle = "white";
      g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = "high";
      g.drawImage(im, 0, 0, c.width, c.height);
      return c;
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  }
  async function load(files, one = false, sample = false) {
    if (job || !files.length) return;
    if (files.length > (one ? 1 : 6)) {
      say("bad");
      return;
    }
    const id = ++request;
    loading = true;
    sync();
    say("prepare");
    try {
      const images = sample ? await Promise.all(files.map(decode)) : [];
      if (id !== request) return;
      if (!sample)
        for (const file of files) {
          images.push(await decode(file));
          if (id !== request) return;
        }
      if (one && faces.length) {
        remember();
        faces[active] = fresh(images[0]);
      } else {
        past = [];
        future = [];
        previous = null;
        active = 0;
        playing = false;
        phase = 0;
        faces = Array.from({ length: 6 }, (_, i) => fresh(images[i % images.length]));
        orientInitial();
      }
      example = sample;
      refresh();
      tab("face");
      say(sample ? "hint" : "ready");
    } catch {
      if (id !== request) return;
      if (!faces.length) {
        faces = keys.map((_, i) => {
          const c = canvas(512),
            g = c.getContext("2d");
          g.fillStyle = ["#0d6b68", "#23476e", "#8e3f34", "#6e5386", "#b66b33", "#466843"][i];
          g.fillRect(0, 0, 512, 512);
          g.font = "bold 160px system-ui";
          g.textAlign = "center";
          g.fillStyle = "white";
          g.fillText(i + 1, 256, 316);
          return fresh(c);
        });
        refresh();
      }
      say("bad");
    } finally {
      if (id === request) {
        loading = false;
        sync();
      }
    }
  }
  function orientInitial() {
    write("scale", 94);
    write("camera", 55);
    write("yaw", -34);
    write("pitch", 22);
    write("roll", 0);
  }
  for (const k of ["open", "replace"])
    button(k, () => {
      replaceOne = k === "replace";
      $("files").multiple = !replaceOne;
      $("files").click();
    });
  $("files").onchange = (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    load(files, replaceOne);
  };
  button("demo", () => load(samples, false, true));
  root.ondragover = (e) => {
    e.preventDefault();
    if (swapFrom === null) root.classList.add("c-drop");
  };
  root.ondragleave = (e) => {
    if (!root.contains(e.relatedTarget)) root.classList.remove("c-drop");
  };
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("c-drop");
    load([...e.dataTransfer.files]);
  };
  document.addEventListener("paste", (e) => {
    if (e.clipboardData?.files.length && !e.target.closest("input,textarea,[contenteditable=true]"))
      load([...e.clipboardData.files]);
  });
  function plan() {
    const type = read("format"),
      video = ["MP4", "WebM", "GIF"].includes(type),
      cap = type === "GIF" ? 640 : video ? 1280 : 1920;
    $("sizeRow").hidden = !video && type !== "PNG";
    $("fpsRow").hidden = !video;
    $("alpha").hidden = type !== "PNG";
    for (const [k, max] of [
      ["size", cap],
      ["fps", type === "GIF" ? 20 : 30],
    ]) {
      for (const opt of $(k).options) opt.disabled = Number(opt.value) > max;
      if (Number(read(k)) > max) write(k, max);
    }
    $("info").textContent = tr(video ? "videoInfo" : type.toLowerCase() + "Info");
  }
  $("format").onchange = plan;
  function png(c) {
    return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(Error())), "image/png"));
  }
  function save(blob, ext) {
    if (!blob?.size) throw Error();
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.download = "photo-cube." + ext;
    a.href = url;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  button("cancel", () => {
    if (job) job.cancelled = true;
  });
  // Sample the whole turn so that faces hidden at the start have colors in the GIF palette.
  async function gifLoop(c, pixels, s, frame, offset, fps) {
    const lib = await import(depth + "vendor/encoder.mjs");
    const sample = canvas(112),
      preview = cubeScreen(sample),
      g = sample.getContext("2d");
    const colors = new Uint8ClampedArray(12 * 112 * 112 * 4);
    for (let j = 0; j < 12; j++) {
      preview(pixels, s, (offset + j / 12) % 1);
      colors.set(g.getImageData(0, 0, 112, 112).data, j * 112 * 112 * 4);
    }
    const palette = lib.quantize(colors, 256),
      encoder = lib.GIFEncoder();
    const n = s.seconds * fps,
      ctx = c.getContext("2d");
    for (let i = 0; i < n; i++) {
      if (job.cancelled) throw Error();
      frame(pixels, s, (offset + i / n) % 1);
      const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
      const delay = 10 * (Math.round(((i + 1) * 100) / fps) - Math.round((i * 100) / fps));
      encoder.writeFrame(lib.applyPalette(rgba, palette), c.width, c.height, {
        palette: i ? undefined : palette,
        delay,
        repeat: 0,
      });
      $("progress").value = (i + 1) / n;
      if (i % 2 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    encoder.finish();
    return new Blob([encoder.bytes()], { type: "image/gif" });
  }
  button("download", async () => {
    if (job || loading || !faces.length) return;
    job = { cancelled: false };
    sync();
    say("prepare");
    $("progress").value = 0;
    const type = read("format"),
      size = Number(read("size")),
      s = config();
    const tick = async (i) => {
      $("progress").value = ["GIF", "MP4", "WebM"].includes(type) ? 0 : i / 7;
      await new Promise((r) => setTimeout(r, 0));
      if (job.cancelled) throw Error();
    };
    try {
      await tick(0);
      let blob;
      const side = ["GLB", "SHEET"].includes(type) ? 768 : type === "HTML" ? 512 : Math.min(1024, size);
      const images = [];
      for (let i = 0; i < 6; i++) {
        images.push(paintFace(faces[i], side));
        await tick(i + 1);
      }
      if (type === "GLB") {
        const bytes = [];
        for (const c of images) {
          if (job.cancelled) throw Error();
          bytes.push(new Uint8Array(await (await png(c)).arrayBuffer()));
        }
        blob = cubeGLB(bytes);
      } else if (type === "HTML")
        blob = cubeHTML(
          { ...s, phase },
          images.map((c) => c.toDataURL("image/png")),
        );
      else if (type === "SHEET") blob = await png(cubeSheet(images));
      else {
        const c = canvas(size),
          frame = cubeScreen(c),
          pixels = images.map((im) => im.getContext("2d").getImageData(0, 0, side, side));
        if (type === "PNG") {
          frame(pixels, s, phase, read("transparent"));
          blob = await png(c);
        } else if (type === "GIF") blob = await gifLoop(c, pixels, s, frame, phase, +read("fps"));
        else
          blob = await depthEncode(
            depth,
            c,
            (t) => frame(pixels, s, (phase + t) % 1),
            { format: type, seconds: s.seconds, fps: +read("fps"), rate: 32, colors: 256 },
            job,
            (i, n) => ($("progress").value = i / n),
          );
      }
      if (job.cancelled) throw Error();
      save(blob, type === "SHEET" ? "net.png" : type.toLowerCase());
      say("success");
    } catch {
      say(job.cancelled ? "cancelled" : "failed");
    } finally {
      job = null;
      sync();
    }
  });
  tab("face");
  $("lang").value = { zh: "zh", es: "es" }[navigator.language.split("-")[0]] || "en";
  localize();
  load(samples, false, true);
  requestAnimationFrame(animate);
})();
