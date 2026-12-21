"use strict";
(() => {
  const labels = {
    title: ["3D Lithophane Studio", "3D 透光浮雕工作室", "Estudio de litofanías 3D"],
    sub: [
      "Make a photo glow through a 3D print. Shape the panel and preview the light.",
      "将照片制作成 3D 打印透光浮雕，调整形状并预览背光。",
      "Crea una imagen que aparece al iluminar la impresión por detrás.",
    ],
    local: ["Processed on this device", "在此设备上处理", "Procesado en este dispositivo"],
    open: ["Open photo", "打开照片", "Abrir foto"],
    lake: ["Moraine Lake", "梦莲湖", "Lago Moraine"],
    cat: ["Portrait", "肖像", "Retrato"],
    examples: ["Examples", "示例", "Ejemplos"],
    reset: ["Reset", "重置", "Restablecer"],
    lit: ["Backlit", "背光", "Con luz"],
    solid: ["Surface", "表面", "Superficie"],
    home: ["Front view", "正视图", "Vista frontal"],
    zoom: ["Zoom", "缩放", "Zoom"],
    panel: ["Panel", "面板", "Panel"],
    photo: ["Photo", "照片", "Foto"],
    export: ["Export", "导出", "Exportar"],
    shape: ["Shape", "形状", "Forma"],
    flat: ["Flat", "平面", "Plana"],
    arc: ["Curved", "弧形", "Curva"],
    tube: ["Cylinder", "圆筒", "Cilindro"],
    width: ["Width", "宽度", "Ancho"],
    arcwidth: ["Inner arc length", "内侧弧长", "Longitud de arco interior"],
    circ: ["Inner circumference", "内周长", "Circunferencia interior"],
    pair: ["Repeat photo on both sides", "正反两侧重复照片", "Repetir en ambos lados"],
    border: ["Frame width", "边框宽度", "Ancho del marco"],
    angle: ["Bend angle", "弯曲角度", "Ángulo de curva"],
    wall: ["Wall thickness", "壁厚", "Grosor de pared"],
    min: ["Thin", "最薄", "Mínimo"],
    max: ["Thick", "最厚", "Máximo"],
    meaning: [
      "Bright pixels become thinner. The frame uses the thick setting.",
      "亮部较薄，边框采用最大厚度。",
      "Las zonas claras son más finas. El marco usa el grosor máximo.",
    ],
    light: ["Preview light", "预览灯光", "Luz de vista previa"],
    warm: ["Warm", "暖白", "Cálida"],
    day: ["Daylight", "日光", "Natural"],
    cool: ["Cool", "冷白", "Fría"],
    power: ["Intensity", "强度", "Intensidad"],
    simulation: [
      "Light is simulated. Material, printer and light source affect the result.",
      "背光为模拟效果，实际结果取决于材料、打印机和光源。",
      "Luz simulada. El resultado depende del material, la impresora y la fuente de luz.",
    ],
    tone: ["Photo adjustments", "照片调整", "Ajustes de foto"],
    turn: ["Rotate 90°", "旋转 90°", "Girar 90°"],
    mirror: ["Mirror", "镜像", "Reflejar"],
    invert: ["Invert tones", "反转色调", "Invertir tonos"],
    contrast: ["Contrast", "对比度", "Contraste"],
    brightness: ["Brightness", "亮度", "Brillo"],
    gamma: ["Gamma", "伽马", "Gamma"],
    smooth: ["Smoothing", "平滑", "Suavizado"],
    crop: ["Crop zoom", "裁剪缩放", "Ampliación"],
    panX: ["Horizontal position", "水平位置", "Posición horizontal"],
    panY: ["Vertical position", "垂直位置", "Posición vertical"],
    print: ["Print file", "打印文件", "Archivo de impresión"],
    pitch: ["Target sample spacing", "目标采样间距", "Espaciado deseado"],
    effective: ["Actual spacing", "实际间距", "Espaciado real"],
    faces: ["Triangles", "三角面数", "Triángulos"],
    dimensions: ["Model size", "模型尺寸", "Tamaño del modelo"],
    estimate: ["STL size", "STL 大小", "Tamaño STL"],
    save: ["Download", "下载", "Descargar"],
    cancel: ["Cancel", "取消", "Cancelar"],
    png: ["PNG · Current view", "PNG · 当前视图", "PNG · Vista actual"],
    map: ["PNG · Thickness map", "PNG · 厚度图", "PNG · Mapa de grosor"],
    note: [
      "3MF includes units. Import STL in millimeters. Inspect the model in a slicer and test a small print before printing full size.",
      "3MF 包含单位。STL 请按毫米导入。先检查切片并进行小样测试。",
      "3MF incluye unidades. Importa STL en milímetros. Revisa el modelo en el laminador y haz una prueba pequeña.",
    ],
    limit: [
      "Fine spacing increases file size. Very dense meshes are capped automatically.",
      "更小的间距会增加文件大小。网格密度有自动上限。",
      "Un espaciado menor aumenta el tamaño. La densidad máxima se limita automáticamente.",
    ],
    drag: [
      "Drag to rotate · Scroll to zoom",
      "拖动旋转 · 滚动缩放",
      "Arrastra para girar · Rueda para acercar",
    ],
    ready: [
      "Open, drop or paste a photo. Review the print dimensions before exporting.",
      "选择、拖放或粘贴照片。导出前请检查打印尺寸。",
      "Abre, suelta o pega una foto. Revisa las medidas antes de exportar.",
    ],
    loading: ["Preparing…", "正在处理…", "Preparando…"],
    failed: [
      "Cannot read the picture. Try a JPEG, PNG or WebP up to 32 MiB and 48 MP.",
      "无法读取图片。请尝试 32 MiB 和 4800 万像素以内的 JPEG、PNG 或 WebP。",
      "Prueba con JPEG, PNG o WebP de hasta 32 MiB y 48 MP.",
    ],
    error: [
      "Export failed. Try wider spacing or STL.",
      "导出失败。请增大间距或尝试 STL。",
      "Prueba con mayor espaciado o con STL.",
    ],
    done: ["Download prepared.", "下载已准备好。", "Descarga preparada."],
    cancelled: ["Export canceled.", "导出已取消。", "Exportación cancelada."],
    diam: ["Inner diameter", "内径", "Diámetro interior"],
    height: ["Height", "高度", "Altura"],
    sample: [
      "Drag the preview or use the arrow keys to inspect the panel.",
      "拖动预览或使用方向键查看模型。",
      "Arrastra la vista o usa las flechas para inspeccionar el panel.",
    ],
    mapnote: [
      "White is thick, black is thin. Light settings only affect the preview.",
      "白色较厚，黑色较薄。灯光设置仅影响预览。",
      "Blanco indica más grosor. La luz solo afecta la vista previa.",
    ],
    invalid: [
      "Check the highlighted dimensions. Thin must be below thick.",
      "请检查尺寸，最薄值须小于最厚值。",
      "Revisa las medidas. El mínimo debe ser menor que el máximo.",
    ],
  };
  const root = document.getElementById("litho"),
    $ = (k) => document.getElementById("li-" + k);
  const shared = new URL("../", document.currentScript.src).href;
  const get = (k) => $(k).value,
    num = (k) => Number(get(k)),
    on = (k, fn) => ($(k).onclick = fn);
  const board = $("scene");
  let sampleName,
    lang = 0,
    notice = "loading",
    image,
    turn = 0,
    shape = "arc",
    lit = true,
    yaw = -12,
    pitch = 9,
    request = 0,
    job,
    loading = false;
  let mesh,
    map,
    plan,
    gray,
    pending = 0,
    dirty = true;
  const tr = (k) => labels[k][lang];
  function say(k) {
    notice = k;
    $("status").textContent = tr(k);
  }
  function tag(k, value) {
    $(k).textContent = value;
  }
  function radio(k, b) {
    $(k).setAttribute("aria-pressed", String(b));
  }
  function tab(k) {
    for (const e of root.querySelectorAll("[data-panel]")) e.hidden = e.dataset.panel !== k;
    for (const e of root.querySelectorAll("[data-tab]"))
      e.setAttribute("aria-pressed", String(e.dataset.tab === k));
  }
  for (const el of root.querySelectorAll("[data-tab]")) el.onclick = () => tab(el.dataset.tab);
  on("export", () => {
    tab("print");
    $("format").focus();
  });
  function localize() {
    const code = get("lang");
    lang = ["en", "zh", "es"].indexOf(code);
    root.lang = code;
    for (const e of root.querySelectorAll("[data-li]")) e.textContent = tr(e.dataset.li);
    for (const [selector, k] of [
      [".lm-h h1", "title"],
      [".lm-h p", "sub"],
      [".lm-h small", "local"],
    ]) {
      const e = document.querySelector(selector);
      if (e) {
        e.lang = code;
        e.lastChild.textContent = tr(k);
      }
    }
    board.setAttribute("aria-label", tr("sample"));
    if (sampleName) tag("name", tr(sampleName));
    say(notice);
    sync();
    queue();
  }
  function valid() {
    return (
      ["width", "min", "max"].every((k) => $(k).validity.valid && get(k) !== "") && num("min") < num("max")
    );
  }
  function sync() {
    const ok = valid();
    for (const k of ["width", "min", "max"])
      $(k).setAttribute(
        "aria-invalid",
        String(!$(k).validity.valid || !get(k) || (k !== "width" && num("min") >= num("max"))),
      );
    $("angleRow").hidden = shape !== "arc";
    $("pairRow").hidden = $("diam").hidden = shape !== "tube";
    tag("sizeText", tr(shape === "arc" ? "arcwidth" : shape === "tube" ? "circ" : "width"));
    if (ok && shape === "tube") tag("diam", tr("diam") + " · " + (num("width") / Math.PI).toFixed(1) + " mm");
    for (const k of ["arc", "tube", "flat"]) radio(k, k === shape);
    radio("lit", lit);
    radio("solid", !lit);
    for (const k of [
      "angle",
      "border",
      "pitch",
      "brightness",
      "contrast",
      "gamma",
      "smooth",
      "crop",
      "panX",
      "panY",
      "power",
    ]) {
      tag(
        k + "Val",
        get(k) +
          (["pitch", "border"].includes(k)
            ? " mm"
            : k === "angle"
              ? "°"
              : ["smooth", "gamma"].includes(k)
                ? ""
                : "%"),
      );
    }
    $("work").inert = !!job;
    $("cancel").hidden = $("progress").hidden = !job;
    $("save").disabled = !image || !ok || loading;
    if (image && !ok) say("invalid");
    else if (notice === "invalid") say("ready");
  }
  function settings() {
    return {
      shape,
      width: num("width"),
      pitch: num("pitch"),
      min: num("min"),
      max: num("max"),
      border: num("border"),
      angle: num("angle"),
      pair: $("pair").checked,
      brightness: num("brightness") / 100,
      contrast: num("contrast") / 100,
      gamma: num("gamma"),
      invert: $("invert").checked,
      mirror: $("mirror").checked,
    };
  }
  function aspect() {
    return turn % 2 ? image.height / image.width : image.width / image.height;
  }
  function prepare() {
    const original = aspect(),
      target = Math.max(0.4, Math.min(2.5, original));
    const w = turn % 2 ? image.height : image.width,
      h = turn % 2 ? image.width : image.height;
    const sw = (Math.min(w, h * target) * 100) / num("crop"),
      sh = (Math.min(h, w / target) * 100) / num("crop");
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(850 * Math.min(1, target));
    canvas.height = Math.round(850 * Math.min(1, 1 / target));
    const g = canvas.getContext("2d");
    g.scale(canvas.width / sw, canvas.height / sh);
    g.translate(w / 2 - ((w - sw) * num("panX")) / 100, h / 2 - ((h - sh) * num("panY")) / 100);
    g.rotate((turn * Math.PI) / 2);
    g.imageSmoothingQuality = "high";
    g.drawImage(image, -image.width / 2, -image.height / 2);
    const px = g.getImageData(0, 0, canvas.width, canvas.height).data;
    const data = new Float32Array(px.length / 4);
    for (let i = 0; i < data.length; i++)
      data[i] = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
    const { width, height } = canvas;
    if (num("smooth")) {
      const r = num("smooth"),
        temp = new Float32Array(data.length);
      for (let j = 0; j < height; j++)
        for (let i = 0; i < width; i++) {
          let sum = 0;
          for (let a = -r; a <= r; a++) sum += data[j * width + Math.max(0, Math.min(width - 1, i + a))];
          temp[j * width + i] = sum / (2 * r + 1);
        }
      for (let j = 0; j < height; j++)
        for (let i = 0; i < width; i++) {
          let sum = 0;
          for (let a = -r; a <= r; a++) sum += temp[Math.max(0, Math.min(height - 1, j + a)) * width + i];
          data[j * width + i] = sum / (2 * r + 1);
        }
    }
    gray = { width, height, data };
  }
  function view(target = board) {
    if (!mesh) return;
    drawLitho(target, mesh, map, {
      lit,
      yaw,
      pitch,
      zoom: num("zoom") / 100,
      power: num("power") / 100,
      tint: { warm: [255, 214, 155], day: [246, 248, 244], cool: [183, 221, 255] }[get("tint")],
    });
  }
  function rebuild() {
    if (!image || !valid()) return;
    if (!gray) prepare();
    const s = settings();
    plan = Litho.plan(s, aspect());
    const p = Litho.plan(s, aspect(), 208);
    map = Litho.thickness(s, p, gray);
    mesh = Litho.build(s, p, map);
    tag("height", plan.h.toFixed(1) + " mm");
    const full = Litho.bounds(plan, Litho.thickness(s, plan, gray));
    tag("dimensions", full.max.map((a, i) => (a - full.min[i]).toFixed(1)).join(" × ") + " mm");
    tag("effective", plan.spacing.toFixed(3) + " mm");
    tag("faces", plan.faces.toLocaleString(root.lang));
    tag("estimate", ((84 + 50 * plan.faces) / 1048576).toFixed(1) + " MiB");
  }
  function queue(update = false) {
    dirty = dirty || update;
    if (pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      if (dirty) rebuild();
      dirty = false;
      view();
    });
  }
  function change(k) {
    if (["crop", "panX", "panY", "smooth"].includes(k)) gray = null;
    if (k === "power" || k === "tint") lit = true;
    if (notice === "done" || notice === "cancelled") say("ready");
    sync();
    queue(!["power", "zoom", "tint", "format"].includes(k));
  }
  for (const el of root.querySelectorAll("input:not([type=file]),select:not(#li-lang,#li-example)"))
    el.oninput = () => change(el.id.slice(3));
  for (const id of ["min", "max", "width"]) {
    $(id).required = true;
    $(id).onblur = () => {
      if (!get(id)) $(id).value = $(id).defaultValue;
      $(id).value = Math.min(+$(id).max, Math.max(+$(id).min, num(id))).toFixed(id === "width" ? 0 : 1);
      if (num("min") >= num("max")) {
        if (id === "min") $("max").value = (num("min") + 0.1).toFixed(1);
        else $("min").value = (num("max") - 0.1).toFixed(1);
      }
      change(id);
    };
  }
  for (const k of ["flat", "arc", "tube"])
    on(k, () => {
      shape = k;
      yaw = k === "flat" ? 0 : -12;
      pitch = k === "flat" ? 0 : 9;
      change(k);
    });
  for (const k of ["solid", "lit"])
    on(k, () => {
      lit = k === "lit";
      sync();
      queue();
    });
  on("turn", () => {
    turn = (turn + 1) % 4;
    gray = null;
    change("turn");
  });
  function home() {
    yaw = 0;
    pitch = 0;
    $("zoom").value = 100;
    queue();
  }
  on("home", home);
  function reset() {
    for (const el of root.querySelectorAll("input:not([type=file])")) {
      if (el.type === "checkbox") el.checked = el.defaultChecked;
      else el.value = el.defaultValue;
    }
    $("tint").value = "warm";
    turn = 0;
    lit = true;
    shape = "arc";
    yaw = -12;
    pitch = 9;
    gray = null;
    sync();
    queue(true);
  }
  on("reset", () => {
    reset();
    say("ready");
  });
  let drag;
  board.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    board.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY, yaw, pitch];
  };
  board.onpointermove = (e) => {
    if (!drag || !e.isPrimary) return;
    yaw = drag[2] + ((e.clientX - drag[0]) * 220) / board.clientWidth;
    pitch = clampPitch(drag[3] + ((e.clientY - drag[1]) * 140) / board.clientHeight);
    queue();
  };
  const clampPitch = (p) => Math.max(-88, Math.min(88, p));
  board.onpointercancel = board.onlostpointercapture = () => (drag = null);
  board.onkeydown = (e) => {
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    yaw += 5 * ((e.key === "ArrowRight") - (e.key === "ArrowLeft"));
    pitch = clampPitch(pitch + 5 * ((e.key === "ArrowDown") - (e.key === "ArrowUp")));
    queue();
  };
  board.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      $("zoom").value = num("zoom") - Math.sign(e.deltaY) * 5;
      queue();
    },
    { passive: false },
  );
  async function load(file) {
    if (!file || job) return;
    const token = ++request;
    loading = true;
    say("loading");
    sync();
    let url;
    try {
      const im = new Image();
      if (typeof file === "string") {
        im.crossOrigin = "anonymous";
        im.src =
          shared +
          (file === "lake" ? "depth-motion-studio/assets/lake.jpg" : "ai-image-enhancer/assets/chelsea.png");
      } else {
        if (!file.size || file.size > 33554432 || /svg/i.test(file.type) || /\.svgz?$/i.test(file.name))
          throw Error();
        im.src = url = URL.createObjectURL(file);
      }
      await im.decode();
      if (token !== request) return;
      const w = im.naturalWidth,
        h = im.naturalHeight;
      if (!w || !h || w * h > 48000000) throw Error();
      const scale = Math.min(1, 1920 / Math.max(w, h)),
        c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * scale));
      c.height = Math.max(1, Math.round(h * scale));
      const g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(im, 0, 0, c.width, c.height);
      sampleName = typeof file === "string" ? file : null;
      image = c;
      tag("name", typeof file === "string" ? tr(file) : file.name);
      reset();
      say("ready");
    } catch {
      if (token === request) say("failed");
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (token === request) {
        loading = false;
        sync();
      }
    }
  }
  on("open", () => $("file").click());
  $("file").onchange = (e) => {
    load(e.target.files[0]);
    e.target.value = "";
  };
  $("example").onchange = (e) => {
    load(e.target.value);
    e.target.value = "";
  };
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
    load(e.dataTransfer.files[0]);
  };
  document.addEventListener("paste", (e) => {
    if (e.clipboardData?.files.length && !e.target.closest("input,textarea,[contenteditable=true]"))
      load(e.clipboardData.files[0]);
  });
  function png(c) {
    return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(Error())), "image/png"));
  }
  function mapCanvas(s, v) {
    const c = document.createElement("canvas");
    c.width = plan.cols;
    c.height = plan.ny + 1;
    const g = c.getContext("2d"),
      pixels = g.createImageData(c.width, c.height);
    for (let i = 0; i < v.length; i++) {
      const k = 4 * i;
      pixels.data[k] = pixels.data[k + 1] = pixels.data[k + 2] = (255 * (v[i] - s.min)) / (s.max - s.min);
      pixels.data[k + 3] = 255;
    }
    g.putImageData(pixels, 0, 0);
    return c;
  }
  on("cancel", () => {
    if (job) job.cancel = true;
  });
  on("save", async () => {
    if (job || loading || !valid() || !image) return;
    const type = get("format"),
      s = settings();
    job = { cancel: false };
    sync();
    say("loading");
    async function step(p) {
      $("progress").value = p;
      await new Promise((r) => setTimeout(r, 0));
      if (job.cancel) throw Error();
    }
    try {
      await step(0);
      rebuild();
      let file;
      if (type === "png") {
        const c = document.createElement("canvas");
        c.width = 2000;
        c.height = 1400;
        view(c);
        file = await png(c);
      } else {
        const v = Litho.thickness(s, plan, gray);
        if (type === "map") file = await png(mapCanvas(s, v));
        else {
          const m = Litho.build(s, plan, v);
          await step(0.12);
          file =
            type === "3mf"
              ? await Litho.threeMF(m, fflate, (p) => step(0.12 + 0.86 * p))
              : new Blob([Litho.stl(m)], { type: "model/stl" });
        }
      }
      await step(1);
      const url = URL.createObjectURL(file),
        a = document.createElement("a");
      a.href = url;
      a.download = "lithophane-" + shape + (type === "map" ? "-map.png" : "." + type);
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      say("done");
    } catch {
      say(job.cancel ? "cancelled" : "error");
    } finally {
      job = null;
      sync();
    }
  });
  $("lang").value = { zh: "zh", es: "es" }[navigator.language.split("-")[0]] || "en";
  $("lang").onchange = localize;
  tab("panel");
  localize();
  load("lake");
})();
