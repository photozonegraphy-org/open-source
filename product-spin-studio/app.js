"use strict";
(() => {
  const words = {
    title: ["360° Product Spin Studio", "360° 商品旋转工作室", "Estudio de producto 360°"],
    sub: [
      "Turn a sequence of photos into a product view your customers can rotate.",
      "将一组照片制作成可交互旋转的商品展示。",
      "Crea una vista giratoria de tu producto con una serie de fotos.",
    ],
    local: ["Processed on this device", "在此设备上处理", "Procesado en este dispositivo"],
    open: ["Open photos", "打开照片", "Abrir fotos"],
    add: ["Add frames", "添加帧", "Añadir fotos"],
    demo: ["Example", "示例", "Ejemplo"],
    undo: ["Undo", "撤销", "Deshacer"],
    redo: ["Redo", "重做", "Rehacer"],
    save: ["Export", "导出", "Exportar"],
    play: ["Play", "播放", "Reproducir"],
    pause: ["Pause", "暂停", "Pausar"],
    sequence: ["Sequence", "顺序", "Secuencia"],
    align: ["Align", "对齐", "Alinear"],
    style: ["Style", "样式", "Estilo"],
    controls: [
      "Drag to rotate · Use ← and → for one frame",
      "拖动旋转 · 用左右方向键逐帧查看",
      "Arrastra para girar · Usa ← y → para avanzar por fotos",
    ],
    order: ["Frame order", "帧顺序", "Orden de fotos"],
    sort: ["Sort by name", "按名称排序", "Ordenar por nombre"],
    reverse: ["Reverse", "反转", "Invertir"],
    first: ["Start here", "设为首帧", "Empezar aquí"],
    remove: ["Remove", "移除", "Quitar"],
    earlier: ["Move left", "左移", "Mover a la izquierda"],
    later: ["Move right", "右移", "Mover a la derecha"],
    help: [
      "Drag thumbnails to reorder. The first frame opens the viewer.",
      "拖动缩略图排序。第一帧为初始画面。",
      "Arrastra las miniaturas. La primera foto abre el visor.",
    ],
    loop: ["Playback", "播放设置", "Reproducción"],
    duration: ["Loop duration", "循环时长", "Duración"],
    bounce: ["Back and forth", "来回播放", "Ida y vuelta"],
    auto: ["Autoplay in exported viewer", "导出的查看器自动播放", "Reproducir al abrir el visor"],
    capture: [
      "Keep the camera still and turn the product in equal steps. Skip the final duplicate of the first angle.",
      "固定相机，等角度旋转商品，不要重复拍摄首帧。",
      "Fija la cámara y gira el producto a intervalos iguales. Evita repetir la primera foto al final.",
    ],
    individual: ["Current frame", "当前帧", "Foto actual"],
    dx: ["Horizontal", "水平", "Horizontal"],
    dy: ["Vertical", "垂直", "Vertical"],
    angle: ["Straighten", "校正角度", "Enderezar"],
    scale: ["Frame scale", "单帧缩放", "Escala de foto"],
    reset: ["Reset frame", "重置当前帧", "Restablecer foto"],
    grid: ["Center guides", "中心辅助线", "Guías centrales"],
    ghost: ["Overlay first frame", "叠加第一帧", "Superponer primera foto"],
    center: ["Center all products", "居中所有商品", "Centrar todos los productos"],
    sensitivity: ["Background tolerance", "背景容差", "Tolerancia de fondo"],
    centernote: [
      "For solid or transparent backgrounds. Replaces frame offsets. Check shadows and off-center designs before exporting.",
      "适用于纯色或透明背景。会替换帧偏移，导出前请检查阴影和偏心构图。",
      "Para fondos lisos o transparentes. Sustituye los desplazamientos. Revisa sombras y objetos asimétricos.",
    ],
    appearance: ["All frames", "全部帧", "Todas las fotos"],
    aspect: ["Canvas ratio", "画布比例", "Proporción"],
    fit: ["Fit inside", "完整显示", "Encajar"],
    fill: ["Fill canvas", "填满画布", "Rellenar"],
    zoom: ["Global zoom", "全局缩放", "Zoom general"],
    color: ["Canvas color", "画布颜色", "Color de fondo"],
    bright: ["Brightness", "亮度", "Brillo"],
    contrast: ["Contrast", "对比度", "Contraste"],
    label: ["Text watermark", "文字水印", "Marca de agua"],
    resetstyle: ["Reset style", "重置样式", "Restablecer estilo"],
    format: ["File type", "文件类型", "Formato"],
    html: ["HTML · Interactive spin", "HTML · 交互旋转", "HTML · Visor interactivo"],
    zip: ["ZIP · Edited frames", "ZIP · 处理后的帧", "ZIP · Fotos editadas"],
    png: ["PNG · Current frame", "PNG · 当前帧", "PNG · Foto actual"],
    width: ["Width", "宽度", "Ancho"],
    fps: ["Frames per second", "帧率", "Fotogramas por segundo"],
    quality: ["JPEG quality", "JPEG 质量", "Calidad JPEG"],
    download: ["Download", "下载", "Descargar"],
    offline: [
      "Send the HTML file directly or host it and embed it with an iframe. All edited frames are included.",
      "直接发送 HTML 文件，或托管后用 iframe 嵌入。包含全部编辑后的帧。",
      "Envía el HTML o publícalo en un iframe. Incluye todas las fotos editadas.",
    ],
    movie: [
      "One loop. Video support depends on your browser. GIF is limited to 640 px wide and 20 fps.",
      "导出一个循环。视频支持取决于浏览器。GIF 宽度上限 640 像素，最高 20 帧/秒。",
      "Un ciclo. El vídeo depende del navegador. GIF admite hasta 640 px de ancho y 20 fps.",
    ],
    clean: [
      "Guides and the first-frame overlay stay out of downloads.",
      "导出不包含辅助线和首帧叠加。",
      "Las guías y la superposición no se exportan.",
    ],
    cancel: ["Cancel", "取消", "Cancelar"],
    ready: [
      "Open or drop 2–72 photos. Numbers in filenames determine the starting order.",
      "打开或拖放 2–72 张照片。初始顺序按文件名中的数字排列。",
      "Abre o suelta de 2 a 72 fotos. Se ordenan por los números del nombre.",
    ],
    imported: [
      "Photos loaded. Drag to rotate and review the order.",
      "照片已加载。拖动旋转并检查顺序。",
      "Fotos cargadas. Arrastra para comprobar el orden.",
    ],
    reading: ["Preparing frames…", "正在处理帧…", "Preparando fotos…"],
    bad: [
      "No changes made. Choose 2–72 readable images, up to 24 MiB and 48 MP each, 240 MiB total.",
      "未作更改。请选择 2–72 张可读取的图片，每张不超过 24 MiB 和 4800 万像素，总计 240 MiB。",
      "Sin cambios. Elige de 2 a 72 imágenes de hasta 24 MiB y 48 MP cada una, 240 MiB en total.",
    ],
    failed: [
      "Export failed. Try a smaller width or a different format.",
      "导出失败，请尝试更小宽度或其他格式。",
      "Prueba con otro ancho o formato.",
    ],
    busy: ["Exporting…", "正在导出…", "Exportando…"],
    done: ["Download prepared.", "下载已准备好。", "Descarga preparada."],
    stop: ["Canceled.", "已取消。", "Cancelado."],
    centered: ["Frames centered", "已居中的帧", "Fotos centradas"],
    step: ["Average step", "平均角度", "Paso medio"],
    partial: [
      "Use back and forth for a partial turn.",
      "局部旋转可使用来回播放。",
      "Usa ida y vuelta para giros parciales.",
    ],
    few: [
      "Increase duration or frame rate to include every view.",
      "请增加时长或帧率以包含所有视角。",
      "Aumenta la duración o los fotogramas por segundo para incluir todas las vistas.",
    ],
  };
  const root = document.getElementById("spin"),
    $ = (k) => document.getElementById("sp-" + k),
    all = (q) => [...root.querySelectorAll(q)];
  const depth = new URL("../depth-motion-studio/", document.currentScript.src).href;
  const read = (k) => ($(k).type === "checkbox" ? $(k).checked : $(k).value),
    num = (k) => Number(read(k));
  const write = (k, v) => {
    $(k).type === "checkbox" ? ($(k).checked = v) : ($(k).value = v);
  };
  const button = (id, fn) => ($(id).onclick = fn),
    tag = (id, v) => ($(id).textContent = v);
  const board = $("scene"),
    tray = $("tray");
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const per = ["dx", "dy", "angle", "scale"],
    global = ["ratio", "fit", "color", "zoom", "bright", "contrast", "label", "duration", "auto", "bounce"];
  const defaults = global.map(read),
    fresh = { dx: 0, dy: 0, angle: 0, scale: 100 };
  let frames = [],
    index = 0,
    past = [],
    future = [],
    tab = "sequence",
    playing = false,
    last = 0,
    phase = 0,
    job,
    lang = 0,
    notice = "ready",
    extra = "",
    append = false,
    isDemo = true,
    dragIndex = null;
  const phrase = (k) => words[k][lang];
  function say(k, x = "") {
    notice = k;
    extra = x;
    tag("status", phrase(k) + x);
  }
  const ordered = () => spinSequence(frames.length, 0, false, read("bounce"));
  function panel(k) {
    tab = k;
    for (const el of all("[data-tab]")) el.setAttribute("aria-pressed", el.dataset.tab === k);
    for (const el of all("[data-panel]")) el.hidden = el.dataset.panel !== k;
    if (k === "align") pause();
    render();
  }
  function position(f, w, h) {
    const [a, b] = spinPosition(f.src, w, h, read("fit"), (num("zoom") * f.scale) / 10000);
    return [a, b, w * (0.5 + f.dx / 100), h * (0.5 + f.dy / 100)];
  }
  function paint(c, f, guide = false) {
    const g = c.getContext("2d"),
      w = c.width,
      h = c.height;
    g.fillStyle = read("color");
    g.fillRect(0, 0, w, h);
    function layer(item, alpha) {
      const [a, b, x, y] = position(item, w, h);
      g.save();
      g.globalAlpha = alpha;
      g.translate(x, y);
      g.rotate((item.angle * Math.PI) / 180);
      if (num("bright") !== 100 || num("contrast") !== 100)
        g.filter = "brightness(" + read("bright") + "%) contrast(" + read("contrast") + "%)";
      g.drawImage(item.src, -a / 2, -b / 2, a, b);
      g.restore();
    }
    layer(f, 1);
    if (guide && read("ghost") && index) layer(frames[0], 0.42);
    if (read("label")) {
      const size = Math.max(9, Math.round(Math.min(w, h) * 0.035));
      g.save();
      g.font = "600 " + size + "px system-ui";
      g.textAlign = "right";
      g.shadowColor = "#000";
      g.shadowBlur = size * 0.22;
      g.fillStyle = "#fff";
      g.fillText(read("label"), w * 0.96, h - size * 0.95, w * 0.92);
      g.restore();
    }
    if (guide && read("grid")) {
      g.save();
      g.lineWidth = 1.5;
      g.strokeStyle = "#167f8d";
      g.setLineDash([7, 5]);
      g.beginPath();
      g.moveTo(w / 2, 0);
      g.lineTo(w / 2, h);
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.stroke();
      g.restore();
    }
  }
  function render() {
    if (!frames.length) return;
    const ratio = num("ratio"),
      [w, h] = spinFormat(Math.round(Math.min(1, ratio) * 850), ratio);
    if (board.width !== w || board.height !== h) {
      board.width = w;
      board.height = h;
    }
    board.style.setProperty("--ratio", ratio);
    paint(board, frames[index], tab === "align");
    const n = frames.length;
    tag("degrees", read("bounce") ? "↔" : Math.round((index * 360) / n) + "°");
    tag("count", String(index + 1).padStart(2, "0") + " / " + n);
    tag("index", index + 1 + " / " + n);
    tag("name", frames[index].name);
    $("seek").max = n - 1;
    $("seek").value = index;
    for (const [i, b] of Array.from(tray.children).entries()) b.setAttribute("aria-pressed", i === index);
    const active = tray.children[index];
    if (active) {
      const left = active.offsetLeft - tray.scrollLeft;
      if (left < 0 || left + active.offsetWidth > tray.clientWidth)
        tray.scrollLeft = active.offsetLeft - (tray.clientWidth - active.offsetWidth) / 2;
    }
    $("earlier").disabled = $("first").disabled = !index;
    $("later").disabled = index === n - 1;
    $("remove").disabled = n <= 2;
    $("add").disabled = n >= 72;
    for (const k of per) write(k, frames[index][k]);
    outputs();
  }
  function outputs() {
    for (const k of [...per, "zoom", "contrast", "bright", "duration", "quality", "sensitivity"]) {
      tag(
        k + "Val",
        read(k) + (k === "duration" ? " s" : k === "angle" ? "°" : k === "sensitivity" ? "" : "%"),
      );
    }
  }
  function plan() {
    const type = read("format"),
      video = ["GIF", "MP4", "WebM"].includes(type),
      gif = type === "GIF",
      html = type === "html";
    const maxW = gif ? 640 : html ? 960 : video ? 1280 : 1600;
    for (const [k, limit] of [
      ["width", maxW],
      ["fps", gif ? 20 : 30],
    ]) {
      for (const opt of $(k).options)
        opt.disabled =
          Number(opt.value) > limit ||
          (k === "width" &&
            ((html && (Number(opt.value) ** 2 * frames.length) / num("ratio") > 47000000) ||
              (video && Number(opt.value) / num("ratio") > 1920)));
      if ($(k).selectedOptions[0].disabled)
        write(k, [...$(k).options].filter((o) => !o.disabled).pop().value);
    }
    const [w, h] = spinFormat(num("width"), num("ratio")),
      total = num("duration") * num("fps");
    $("fpsRow").hidden = !video;
    $("qualityRow").hidden = !(html || type === "zip");
    const few = video && total < ordered().length;
    tag("plan", w + " × " + h + " px" + (video ? " · " + total + " @ " + read("fps") + " fps" : ""));
    tag("detail", phrase(few ? "few" : html ? "offline" : video ? "movie" : "clean"));
    $("download").disabled = few || !frames.length;
    tag(
      "step",
      read("bounce") ? phrase("partial") : phrase("step") + " · " + (360 / frames.length).toFixed(1) + "°",
    );
  }
  function localize() {
    const code = read("lang");
    lang = ["en", "zh", "es"].indexOf(code);
    root.lang = code;
    for (const e of all("[data-sp]")) e.textContent = phrase(e.dataset.sp);
    for (const [selector, k] of [
      [".lm-h h1", "title"],
      [".lm-h p", "sub"],
      [".lm-h small", "local"],
    ]) {
      const e = document.querySelector(selector);
      if (e) {
        e.lang = code;
        e.lastChild.textContent = phrase(k);
      }
    }
    board.setAttribute("aria-label", phrase("controls"));
    tag("play", phrase(playing ? "pause" : "play"));
    say(notice, extra);
    plan();
  }
  function pause() {
    playing = false;
    tag("play", phrase("play"));
  }
  function go(i) {
    pause();
    index = ((i % frames.length) + frames.length) % frames.length;
    render();
  }
  function move(i, j) {
    if (i === null || i === j || !frames[j]) return;
    remember();
    frames = spinMove(frames, i, j);
    index = j;
    redraw();
  }
  function redraw() {
    pause();
    tray.replaceChildren(
      ...frames.map((f, i) => {
        const b = document.createElement("button"),
          canvas = make(116, 96),
          g = canvas.getContext("2d");
        b.type = "button";
        b.draggable = true;
        b.title = f.name;
        const scale = Math.min(116 / f.src.width, 96 / f.src.height),
          w = f.src.width * scale,
          h = f.src.height * scale;
        g.drawImage(f.src, (116 - w) / 2, (96 - h) / 2, w, h);
        b.append(canvas, String(i + 1));
        b.onclick = () => go(i);
        b.ondragstart = (e) => {
          dragIndex = i;
          e.dataTransfer.setData("text/plain", String(i + 1));
          e.dataTransfer.effectAllowed = "move";
        };
        b.ondragend = () => (dragIndex = null);
        b.ondrop = (e) => {
          if (dragIndex == null) return;
          e.preventDefault();
          e.stopPropagation();
          move(dragIndex, i);
          dragIndex = null;
        };
        return b;
      }),
    );
    $("undo").disabled = !past.length;
    $("redo").disabled = !future.length;
    render();
    plan();
  }
  function snapshot() {
    return { frames: frames.map((f) => ({ ...f })), index, style: global.map(read) };
  }
  function remember() {
    past.push(snapshot());
    if (past.length > 32) past.shift();
    future = [];
    $("undo").disabled = false;
    $("redo").disabled = true;
  }
  function restore(a, b) {
    if (!a.length) return;
    b.push(snapshot());
    const s = a.pop();
    frames = s.frames;
    index = s.index;
    global.forEach((k, i) => write(k, s.style[i]));
    redraw();
  }
  button("undo", () => restore(past, future));
  button("redo", () => restore(future, past));
  button("reverse", () => {
    remember();
    frames.reverse();
    index = 0;
    redraw();
  });
  button("first", () => {
    remember();
    frames = frames.slice(index).concat(frames.slice(0, index));
    index = 0;
    redraw();
  });
  button("remove", () => {
    if (frames.length > 2) {
      remember();
      frames.splice(index, 1);
      index = Math.min(index, frames.length - 1);
      redraw();
    }
  });
  const sort = (a, b) => a.name.localeCompare(b.name, "en", { numeric: true, sensitivity: "base" });
  button("sort", () => {
    remember();
    frames.sort(sort);
    index = 0;
    redraw();
  });
  button("earlier", () => move(index, index - 1));
  button("later", () => move(index, index + 1));
  button("reset", () => {
    remember();
    Object.assign(frames[index], fresh);
    render();
  });
  button("resetstyle", () => {
    remember();
    global.slice(0, 7).forEach((k, i) => write(k, defaults[i]));
    plan();
    render();
  });
  button("center", () => {
    pause();
    remember();
    let count = 0;
    for (const f of frames) {
      const a = make(150, 150),
        g = a.getContext("2d");
      g.drawImage(f.src, 0, 0, 150, 150);
      const center = spinCenter(g.getImageData(0, 0, 150, 150).data, 150, 150, num("sensitivity"));
      if (!center) continue;
      const [w, h] = position(f, board.width, board.height);
      const x = (0.5 - center.x) * w,
        y = (0.5 - center.y) * h,
        t = (f.angle * Math.PI) / 180;
      const limit = (v) => Math.round(Math.min(50, Math.max(-50, v)) * 10) / 10;
      f.dx = limit((100 * (x * Math.cos(t) - y * Math.sin(t))) / board.width);
      f.dy = limit((100 * (x * Math.sin(t) + y * Math.cos(t))) / board.height);
      count++;
    }
    say("centered", " · " + count + " / " + frames.length);
    render();
  });
  let gesture;
  board.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    pause();
    board.setPointerCapture(e.pointerId);
    gesture = [e.clientX, index];
  };
  board.onpointermove = (e) => {
    if (gesture && e.isPrimary)
      go(gesture[1] + Math.round(((gesture[0] - e.clientX) * frames.length) / board.clientWidth));
  };
  board.onlostpointercapture = board.onpointercancel = () => (gesture = null);
  board.onkeydown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      go(index + (e.key === "ArrowRight" ? 1 : -1));
    }
  };
  button("prev", () => go(index - 1));
  button("next", () => go(index + 1));
  $("seek").oninput = () => go(num("seek"));
  button("play", () => {
    if (playing) {
      pause();
      return;
    }
    phase = index / ordered().length;
    last = performance.now();
    playing = true;
    tag("play", phrase("pause"));
  });
  function tick(t) {
    if (playing && !job) {
      phase = (phase + Math.min(100, t - last) / (num("duration") * 1000)) % 1;
      const i = spinFrame(ordered(), phase);
      if (i !== index) {
        index = i;
        render();
      }
    }
    last = t;
    requestAnimationFrame(tick);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  for (const b of all("[data-tab]")) b.onclick = () => panel(b.dataset.tab);
  button("save", () => {
    panel("save");
    $("format").focus();
  });
  $("lang").onchange = localize;
  for (const k of [...per, ...global, "grid", "ghost", "quality", "width", "fps", "format", "sensitivity"]) {
    const el = $(k);
    let changed = false;
    el.oninput = () => {
      pause();
      if ((global.includes(k) || per.includes(k)) && !changed) {
        const previous = global.includes(k) ? el._old : null;
        remember();
        if (previous != null) past.at(-1).style[global.indexOf(k)] = previous;
        changed = true;
      }
      if (per.includes(k)) frames[index][k] = num(k);
      render();
      plan();
    };
    el.onchange = () => {
      changed = false;
      el._old = read(k);
    };
    el.onfocus = el.onpointerdown = () => {
      el._old = read(k);
    };
  }
  function busy(key) {
    pause();
    job = { cancel: false };
    $("work").inert = true;
    $("progress").value = 0;
    $("progress").hidden = $("cancel").hidden = false;
    say(key);
  }
  async function step(part) {
    $("progress").value = part;
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (job.cancel) throw Error();
  }
  function finish() {
    job = null;
    $("work").inert = false;
    $("progress").hidden = $("cancel").hidden = true;
  }
  button("cancel", () => {
    if (job) job.cancel = true;
  });
  function loadDemo() {
    const frame = sampleSpin();
    frames = Array.from({ length: 36 }, (_, i) => ({
      name: "Summit · " + String(i + 1).padStart(2, "0"),
      src: frame(i),
      bytes: 0,
      ...fresh,
    }));
    isDemo = true;
    index = 0;
    past = [];
    future = [];
    global.forEach((k, i) => write(k, defaults[i]));
    write("grid", false);
    write("ghost", false);
    redraw();
    panel("sequence");
    say("ready");
  }
  function scaled(src, size) {
    const w = src.naturalWidth || src.width,
      h = src.naturalHeight || src.height;
    const k = Math.min(1, size / Math.max(w, h));
    const c = make(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  async function load(files, add = false) {
    if (job || !files.length) return;
    busy("reading");
    try {
      const old = add && !isDemo ? frames : [],
        n = files.length + old.length;
      if (
        n < 2 ||
        n > 72 ||
        old.reduce((s, f) => s + f.bytes, 0) + files.reduce((s, f) => s + f.size, 0) > 240 * 1048576
      )
        throw Error();
      const size = Math.min(1600, Math.floor(Math.sqrt(30000000 / n)));
      const incoming = [];
      for (const [i, f] of files.sort(sort).entries()) {
        if (!f.size || f.size > 24 * 1048576 || /svg/i.test(f.type) || /\.svgz?$/i.test(f.name))
          throw Error();
        const url = URL.createObjectURL(f);
        try {
          const im = new Image();
          im.src = url;
          await im.decode();
          if (im.naturalWidth * im.naturalHeight > 48000000) throw Error();
          incoming.push({ ...fresh, name: f.name, bytes: f.size, src: scaled(im, size) });
        } finally {
          URL.revokeObjectURL(url);
        }
        await step((i + 1) / files.length);
      }
      frames = old
        .map((f) => (Math.max(f.src.width, f.src.height) > size ? { ...f, src: scaled(f.src, size) } : f))
        .concat(incoming);
      if (!old.length) {
        global.forEach((k, i) => write(k, defaults[i]));
        write("grid", false);
        write("ghost", false);
      }
      isDemo = false;
      past = [];
      future = [];
      index = old.length;
      redraw();
      panel("sequence");
      say("imported");
    } catch {
      say(job.cancel ? "stop" : "bad");
    } finally {
      finish();
    }
  }
  button("demo", loadDemo);
  for (const k of ["open", "add"])
    button(k, () => {
      append = k === "add";
      $("file").click();
    });
  $("file").onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    load(files, append);
  };
  root.ondragover = (e) => {
    e.preventDefault();
    if (dragIndex === null) root.classList.add("s-drop");
  };
  root.ondragleave = (e) => {
    if (!root.contains(e.relatedTarget)) root.classList.remove("s-drop");
  };
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("s-drop");
    load([...e.dataTransfer.files]);
  };
  function download(blob, ext) {
    if (!blob?.size || job.cancel) throw Error();
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.download = "product-spin." + ext;
    a.href = url;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  const encode = (c, type) =>
    new Promise((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(Error())), type, num("quality") / 100),
    );
  async function gif(c, render, s) {
    const lib = await import(depth + "vendor/encoder.mjs");
    const n = s.seconds * s.fps;
    const a = make(96, 96),
      g = a.getContext("2d", { willReadFrequently: true }),
      colors = new Uint8ClampedArray(96 * 96 * 4 * 12);
    for (let i = 0; i < 12; i++) {
      render(i / 12);
      g.drawImage(c, 0, 0, 96, 96);
      colors.set(g.getImageData(0, 0, 96, 96).data, i * 96 * 96 * 4);
    }
    const palette = lib.quantize(colors, 256),
      enc = lib.GIFEncoder(),
      cg = c.getContext("2d");
    let last = -1,
      indices;
    for (let i = 0; i < n; i++) {
      const current = render(i / n);
      if (last !== current)
        indices = lib.applyPalette(cg.getImageData(0, 0, c.width, c.height).data, palette);
      last = current;
      const delay = 10 * (Math.round(((i + 1) * 100) / s.fps) - Math.round((i * 100) / s.fps));
      enc.writeFrame(indices, c.width, c.height, { palette: i ? undefined : palette, repeat: 0, delay });
      if (i % 2 === 0) await step(i / n);
    }
    enc.finish();
    return new Blob([enc.bytes()], { type: "image/gif" });
  }
  button("download", async () => {
    if (job) return;
    busy("busy");
    try {
      await step(0);
      const format = read("format"),
        [w, h] = spinFormat(num("width"), num("ratio")),
        c = make(w, h);
      const s = { seconds: num("duration"), fps: num("fps"), format, rate: 31, colors: 256 };
      let blob;
      if (format === "png") {
        paint(c, frames[index]);
        blob = await encode(c, "image/png");
      } else if (format === "html" || format === "zip") {
        const imgs = [],
          entries = {};
        for (const [i, f] of frames.entries()) {
          paint(c, f);
          if (format === "html") imgs.push(c.toDataURL("image/jpeg", num("quality") / 100));
          else
            entries["spin-" + String(i + 1).padStart(3, "0") + ".jpg"] = new Uint8Array(
              await (await encode(c, "image/jpeg")).arrayBuffer(),
            );
          await step((i + 1) / frames.length);
        }
        blob =
          format === "html"
            ? spinHTML(imgs, {
                seconds: s.seconds,
                bounce: read("bounce"),
                auto: read("auto"),
                lang,
                bg: read("color"),
              })
            : new Blob([fflate.zipSync(entries, { level: 0 })], { type: "application/zip" });
      } else {
        const seq = ordered();
        let current = -1;
        const render = (t) => {
          const i = spinFrame(seq, t);
          if (i !== current) paint(c, frames[i]);
          current = i;
          return i;
        };
        blob =
          format === "GIF"
            ? await gif(c, render, s)
            : await depthEncode(depth, c, render, s, job, (i, n) => ($("progress").value = i / n));
      }
      download(blob, format.toLowerCase());
      say("done");
    } catch {
      say(job.cancel ? "stop" : "failed");
    } finally {
      finish();
    }
  });
  write("lang", { zh: "zh", es: "es" }[navigator.language.split("-")[0]] || "en");
  loadDemo();
  localize();
  requestAnimationFrame(tick);
})();
