import { surface, Take, demo } from "./render.mjs";
import { clamp, smooth, phase, match, pose, Hold } from "./engine.mjs";

const $ = (id) => document.getElementById(id),
  on = (id, fn) => ($(id).onclick = fn);
const stage = $("stage"),
  ctx = stage.getContext("2d"),
  video = $("input");
const W = 1280,
  H = 720,
  mw = 480,
  mh = 270;
const liveFrame = surface(W, H),
  small = surface(mw, mh),
  matte = surface(mw, mh),
  paint = surface(mw, mh),
  tinted = surface(mw, mh);
const pix = matte.getContext("2d", { willReadFrequently: true }),
  brush = paint.getContext("2d", { willReadFrequently: true });
const history = [],
  hold = new Hold(),
  defaults = {
    kind: "crow",
    count: 64,
    scale: 1.5,
    wind: 0,
    flap: 1,
    dim: 0.26,
    axis: "up",
    ending: "vanish",
    seed: 89,
    tint: "#0e1421",
    shake: false,
    duration: 4,
  };
let opts = { ...defaults },
  take,
  t = 0.36,
  playing = false,
  start = 0,
  loop = false,
  source = "demo",
  stream,
  objectUrl,
  frame,
  plate,
  customBG,
  baseMask,
  live = false,
  pen = "",
  stroke = null,
  recording = false,
  recordUrl,
  stopRecord;
let generation = 0,
  job = 0,
  worker,
  ready = false,
  hasHands = false,
  loading = false,
  busy = false,
  packet,
  clock = 0,
  lastDetection = 0,
  armed = false,
  learned,
  latest = [],
  learnAt = 0,
  countdown = null,
  facing = "user",
  queuedFreeze = false;
let settings = { cut: 50, soft: 22, radius: 14, hold: 620, tolerance: 0.22 };
const names = {
  crow: "Crow flight",
  plume: "Feathers",
  shard: "Fragments",
  ember: "Embers",
  vortex: "Vortex",
  sand: "Sand",
  echo: "Echo",
};
const status = (text, error = false) => {
  $("status").textContent = text;
  $("status").classList.toggle("error", error);
};
const report = (e) => status(e.message || String(e), true);
function panel(name) {
  for (const button of document.querySelectorAll("[data-panel]")) {
    const active = button.dataset.panel === name;
    button.setAttribute("aria-pressed", active);
    $(button.dataset.panel).hidden = !active;
  }
  if (name !== "matte") overlay(false);
}
document.querySelectorAll("[data-panel]").forEach((b) => (b.onclick = () => panel(b.dataset.panel)));
function sliders(group, rows) {
  const container = $(group);
  container.className = "thumbs";
  for (const [id, label, min, max, step, suffix] of rows) {
    const el = document.createElement("label"),
      v = document.createElement("output"),
      r = document.createElement("input");
    r.id = id;
    r.type = "range";
    r.min = min;
    r.max = max;
    r.step = step;
    r.setAttribute("aria-label", label);
    el.append(label, v, r);
    container.append(el);
    const option = id in defaults;
    function refresh() {
      r.value = option ? opts[id] : settings[id];
      v.textContent = Number(r.value) + suffix;
    }
    refresh();
    r.refresh = refresh;
    r.oninput = () => {
      if (recording) return;
      if (option) opts[id] = +r.value;
      else settings[id] = +r.value;
      refresh();
      if (id === "count") take?.refresh();
      if (["cut", "soft"].includes(id)) {
        rebuild();
        overlay(true);
      }
      if (id === "duration") start = performance.now() - t * opts.duration * 1000;
      draw();
    };
  }
}
sliders("sliders", [
  ["duration", "Duration", 1.5, 10, 0.25, " s"],
  ["count", "Flock size", 8, 110, 1, ""],
  ["scale", "Size", 0.35, 2.5, 0.05, "×"],
  ["wind", "Wind", -1.5, 1.5, 0.05, ""],
  ["flap", "Wing speed", 0.3, 2.4, 0.1, "×"],
  ["dim", "Scene darkening", 0, 0.85, 0.01, ""],
]);
sliders("maskSliders", [
  ["radius", "Brush width", 3, 80, 1, " px"],
  ["cut", "Threshold", 10, 90, 1, "%"],
  ["soft", "Edge blend", 2, 60, 1, "%"],
]);
sliders("triggerSliders", [
  ["hold", "Hold time", 200, 2000, 50, " ms"],
  ["tolerance", "Custom pose tolerance", 0.08, 0.45, 0.01, ""],
]);
function syncOptions() {
  document.querySelectorAll(".thumbs input").forEach((r) => r.refresh());
  for (const k of ["ending", "axis", "tint"]) $(k).value = opts[k];
  $("shake").checked = opts.shake;
  $("effect").textContent = names[opts.kind];
  $("flap").parentElement.hidden = opts.kind !== "crow";
  $("count").parentElement.firstChild.data = opts.kind === "crow" ? "Flock size" : "Particle groups";
  $("inkLabel").hidden = ["echo", "ember", "sand"].includes(opts.kind);
  for (const b of $("effects").children) b.setAttribute("aria-pressed", b.dataset.kind === opts.kind);
}
for (const id of ["axis", "ending", "tint", "shake"]) {
  $(id).oninput = () => {
    opts[id] = id === "shake" ? $(id).checked : $(id).value;
    if (id === "axis") take?.refresh();
    draw();
  };
}
on("reset", () => {
  Object.assign(opts, defaults, { kind: opts.kind });
  syncOptions();
  take?.refresh();
  draw();
});
on("remix", () => {
  opts.seed++;
  take?.refresh();
  draw();
});
function fit(c, im, flip = false, cover = false) {
  const w = c.width,
    h = c.height,
    b = c.getContext("2d");
  const iw = im.videoWidth || im.width,
    ih = im.videoHeight || im.height;
  if (!iw || !ih) return;
  const s = (cover ? Math.max : Math.min)(w / iw, h / ih);
  b.save();
  b.clearRect(0, 0, w, h);
  if (flip) {
    b.translate(w, 0);
    b.scale(-1, 1);
  }
  b.drawImage(im, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s);
  b.restore();
  c.region = [(1 - (iw * s) / w) / 2, (1 - (ih * s) / h) / 2, (iw * s) / w, (ih * s) / h];
}
function copy(im, w = W, h = H) {
  const result = surface(w, h);
  result.getContext("2d").drawImage(im, 0, 0, w, h);
  result.region = im.region;
  return result;
}
function thumbs() {
  const scene = demo(300, 169);
  for (const [id, name] of Object.entries(names)) {
    const b = document.createElement("button"),
      preview = surface(252, 142);
    b.dataset.kind = id;
    b.append(preview, name);
    $("effects").append(b);
    new Take(scene.frame, scene.actor, scene.plate, { ...defaults, kind: id, scale: 1.75, seed: 17 }).draw(
      preview.getContext("2d"),
      0.39,
    );
    b.onclick = () => {
      opts.kind = id;
      syncOptions();
      panel("motion");
      if (!live) {
        pause();
        t = 0.37;
        draw();
      }
    };
  }
}
function background() {
  switch ($("back").value) {
    case "alpha":
      return null;
    case "custom":
      return customBG;
    case "auto":
      if (plate) return plate;
      break;
  }
  const c = surface(W, H),
    g = c.getContext("2d");
  g.fillStyle = $("solid").value;
  g.fillRect(0, 0, W, H);
  return c;
}
function backdrop() {
  if (take) take.bg = background();
  draw();
}
$("back").onchange = backdrop;
$("solid").oninput = () => {
  $("back").value = "color";
  backdrop();
};
on("uploadBG", () => $("bgFile").click());
$("bgFile").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    const img = await createImageBitmap(f);
    customBG = surface(W, H);
    fit(customBG, img, false, true);
    img.close();
    $("back").querySelector("[value=custom]").disabled = false;
    $("back").value = "custom";
    backdrop();
  } catch {
    status("Choose a readable JPG, PNG or WebP backdrop.", true);
  }
};
function rebuild(previewOnly = false) {
  if (!baseMask || !frame) return;
  const p = pix.createImageData(mw, mh),
    data = brush.getImageData(0, 0, mw, mh).data;
  for (let i = 0; i < baseMask.length; i++) {
    const k = i * 4;
    const a = smooth(((baseMask[i] / 255 - settings.cut / 100) * 100) / settings.soft + 0.5);
    const override = data[k + 3] / 255;
    p.data[k] = p.data[k + 1] = p.data[k + 2] = 255;
    p.data[k + 3] = 255 * a * (1 - override) + data[k] * override;
  }
  pix.putImageData(p, 0, 0);
  const g = tinted.getContext("2d");
  g.clearRect(0, 0, mw, mh);
  g.drawImage(matte, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = "#62ffc4";
  g.fillRect(0, 0, mw, mh);
  g.globalCompositeOperation = "source-over";
  if (!previewOnly) take = new Take(frame, matte, background(), opts);
}
function resetPaint() {
  brush.clearRect(0, 0, mw, mh);
  history.length = 0;
  stroke = null;
}
function overlay(show) {
  $("maskView").checked = show;
  if (show) pause();
  else pen = "";
  stage.classList.toggle("paint", !!pen);
  for (const b of document.querySelectorAll("[data-brush]"))
    b.setAttribute("aria-pressed", pen === b.dataset.brush);
  draw();
}
$("maskView").onchange = () => overlay($("maskView").checked);
for (const b of document.querySelectorAll("[data-brush]"))
  b.onclick = () => {
    if (live || !frame) return status("Freeze a frame before painting.", true);
    pen = b.dataset.brush;
    overlay(true);
  };
function paintMove(e) {
  const rect = stage.getBoundingClientRect(),
    x = ((e.clientX - rect.left) * mw) / rect.width,
    y = ((e.clientY - rect.top) * mh) / rect.height;
  brush.lineCap = "round";
  brush.strokeStyle = pen === "add" ? "white" : "black";
  brush.lineWidth = settings.radius;
  brush.beginPath();
  brush.moveTo(stroke.x ?? x, stroke.y ?? y);
  brush.lineTo(x + 0.01, y);
  brush.stroke();
  stroke = { x, y };
  rebuild(true);
  draw();
}
stage.onpointerdown = (e) => {
  if (!pen || live || recording || !frame) return;
  e.preventDefault();
  stage.setPointerCapture(e.pointerId);
  history.push(brush.getImageData(0, 0, mw, mh));
  if (history.length > 16) history.shift();
  stroke = {};
  paintMove(e);
};
stage.onpointermove = (e) => {
  if (stroke && pen) paintMove(e);
};
stage.onpointerup =
  stage.onpointercancel =
  stage.onlostpointercapture =
    () => {
      if (stroke) {
        stroke = null;
        rebuild();
        draw();
      }
    };
on("undo", () => {
  if (history.length) {
    brush.putImageData(history.pop(), 0, 0);
    rebuild();
    draw();
  }
});
on("clearMask", () => {
  resetPaint();
  rebuild();
  draw();
});
function setFrame(image, mask, position = 0) {
  frame = image;
  baseMask = mask;
  live = false;
  t = position;
  pause();
  resetPaint();
  rebuild();
  overlay(false);
  controls();
}
function display() {
  $("scrub").value = t * 1000;
  $("time").value = (t * opts.duration).toFixed(2) + "s";
  $("total").value = opts.duration.toFixed(2) + "s";
  $("play").textContent = playing ? "Ⅱ" : "▶";
  $("play").setAttribute("aria-label", playing ? "Pause effect" : "Play effect");
}
function draw() {
  if (live || !take) return;
  if ($("maskView").checked) {
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(frame, 0, 0, W, H);
    ctx.globalAlpha = 0.52;
    ctx.drawImage(tinted, 0, 0, W, H);
    ctx.globalAlpha = 1;
  } else take.draw(ctx, t);
  display();
}
function pause() {
  playing = false;
  display();
}
function good() {
  if (!take || live) {
    status("Freeze a frame first.", true);
    return false;
  }
  if (!take.alpha.some((a) => a > 100)) {
    status("No subject yet. Use Mask to paint one or load AI cutout.", true);
    panel("matte");
    overlay(true);
    return false;
  }
  return true;
}
function play(restart = false) {
  if (!good()) return;
  overlay(false);
  if (restart || t >= 1) t = 0;
  start = performance.now() - t * opts.duration * 1000;
  playing = true;
  draw();
}
on("play", () => (playing ? pause() : play()));
on("run", () => (live ? freeze(true) : play(true)));
$("scrub").oninput = (e) => {
  t = +e.target.value / 1000;
  pause();
  overlay(false);
};
on("loop", () => {
  $("loop").setAttribute("aria-pressed", (loop = !loop));
});
on("full", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $("viewer").requestFullscreen();
  } catch {
    status("Full screen unavailable.", true);
  }
});
document.onkeydown = (e) => {
  if (
    recording ||
    /INPUT|SELECT|BUTTON|TEXTAREA/.test(e.target.tagName) ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey
  )
    return;
  if (live) {
    if (e.code === "Space") {
      e.preventDefault();
      freeze(true);
    }
    return;
  }
  if (e.code === "Space") {
    e.preventDefault();
    $("play").click();
  }
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    pause();
    t = clamp(t + (e.key === "ArrowLeft" ? -1 : 1) / (opts.duration * 30));
    overlay(false);
  }
};
function controls() {
  const moving = source === "camera" || source === "video";
  $("liveBar").hidden = !moving;
  $("videoBar").hidden = source !== "video";
  $("stop").textContent = source === "camera" ? "Close camera" : "Close source";
  $("retake").disabled = live;
  $("freeze").disabled = !live;
  $("plate").disabled = !live;
  $("play").disabled = $("scrub").disabled = $("loop").disabled = live;
  $("run").textContent = live ? "Capture & play" : "Play effect";
  $("detect").disabled = loading || hasHands;
  $("detect").textContent = hasHands ? "Hands enabled" : "Enable hand tracking";
  $("segment").disabled = loading || live || source === "demo";
  $("segment").textContent = ready ? "Recalculate cutout" : "Load AI cutout";
  $("flip").disabled = source !== "camera";
  $("arm").textContent = armed ? "Disarm" : "Arm gesture";
  $("arm").setAttribute("aria-pressed", armed);
  $("res").textContent = live ? "Live input" : "1280 × 720";
}
function disarm() {
  armed = false;
  learnAt = 0;
  $("holdProgress").value = hold.reset();
  $("armed").hidden = true;
  controls();
}
function cancelPending() {
  generation++;
  packet = null;
  busy = false;
  queuedFreeze = false;
  latest = [];
  lastDetection = 0;
  disarm();
  clearInterval(countdown);
  countdown = null;
  $("counter").hidden = true;
}
function closeSource() {
  cancelPending();
  pause();
  live = false;
  video.pause();
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  video.srcObject = null;
  video.removeAttribute("src");
  video.load();
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  plate = null;
  frame = null;
  take = null;
  baseMask = null;
  source = "none";
  $("back").value = "auto";
  resetPaint();
  overlay(false);
  liveFrame.getContext("2d").clearRect(0, 0, W, H);
  ctx.clearRect(0, 0, W, H);
  controls();
}
function sample() {
  closeSource();
  source = "demo";
  $("source").textContent = "Illustrated demo";
  const scene = demo(W, H);
  plate = scene.plate;
  const data = copy(scene.actor, mw, mh).getContext("2d").getImageData(0, 0, mw, mh).data;
  setFrame(
    scene.frame,
    Uint8Array.from({ length: mw * mh }, (_, i) => data[i * 4 + 3]),
    0.293,
  );
  status("Scrub the timeline or press play to explore the demo.");
}
on("sample", sample);
function returnLive() {
  if (!["camera", "video"].includes(source)) return;
  cancelPending();
  pause();
  overlay(false);
  live = true;
  take = null;
  frame = null;
  controls();
  status("Freeze a pose or open Trigger to use a hand sign.");
}
on("retake", returnLive);
function shutdown() {
  if (!live && frame) {
    cancelPending();
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    video.pause();
    video.srcObject = null;
    video.removeAttribute("src");
    video.load();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    source = "still";
    $("source").textContent = "Captured frame";
    controls();
    status("Source closed. Current frame retained.");
  } else {
    sample();
    status("Source closed.");
  }
}
on("stop", shutdown);
async function camera() {
  closeSource();
  const token = generation;
  try {
    if (!navigator.mediaDevices?.getUserMedia)
      throw Error("Camera access requires HTTPS or localhost. You can also open a file.");
    status("Waiting for camera permission…");
    const feed = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: { ideal: facing } },
      audio: false,
    });
    if (token !== generation) {
      feed.getTracks().forEach((track) => track.stop());
      return;
    }
    stream = feed;
    video.srcObject = feed;
    await video.play();
    if (token !== generation) return;
    source = "camera";
    $("source").textContent = "Camera";
    returnLive();
    feed.getVideoTracks()[0].onended = () => {
      if (stream === feed) shutdown();
    };
    status("For a clean disappearance capture the empty scene first. Capture & play loads the AI cutout.");
  } catch (e) {
    if (generation === token) {
      sample();
      status("Camera unavailable. " + e.message, true);
    }
  }
}
on("camera", camera);
on("flip", () => {
  facing = facing === "user" ? "environment" : "user";
  $("mirror").checked = facing === "user";
  camera();
});
$("mirror").onchange = () => {
  if (source === "camera") {
    plate = null;
    returnLive();
    status("Mirror changed. Capture the empty scene again.");
  }
};
on("import", () => $("file").click());
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  closeSource();
  const token = generation;
  $("source").textContent = f.name;
  status("Opening locally…");
  try {
    if (f.type.startsWith("video/")) {
      objectUrl = URL.createObjectURL(f);
      await new Promise((resolve, reject) => {
        video.onloadeddata = resolve;
        video.onerror = () => reject(Error("Unsupported video. Try an MP4 or WebM."));
        video.src = objectUrl;
      });
      if (token !== generation) return;
      video.onloadeddata = video.onerror = null;
      source = "video";
      video.loop = true;
      // Some decoders report loadeddata before the first image can be copied.
      await video.play().catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (token !== generation) return;
      video.pause();
      returnLive();
      $("videoPlay").textContent = "Play source";
      status("Seek to a pose and freeze it. Video export animates that frame only.");
    } else {
      const im = await createImageBitmap(f);
      if (token !== generation) {
        im.close();
        return;
      }
      source = "still";
      const c = surface(W, H);
      fit(c, im);
      im.close();
      const bytes = copy(c, mw, mh).getContext("2d").getImageData(0, 0, mw, mh).data;
      setFrame(
        c,
        Uint8Array.from({ length: mw * mh }, (_, i) => bytes[i * 4 + 3]),
      );
      panel("matte");
      status("Choose Load AI cutout for a person, or animate the whole picture. Add a backdrop under Mask.");
    }
  } catch (e) {
    if (token === generation) {
      sample();
      report(e);
    }
  }
};
on("videoPlay", async () => {
  if (!live) returnLive();
  if (video.paused) await video.play().catch(report);
  else video.pause();
  $("videoPlay").textContent = video.paused ? "Play source" : "Pause source";
});
$("seek").oninput = (e) => {
  if (!live) returnLive();
  video.pause();
  $("videoPlay").textContent = "Play source";
  if (Number.isFinite(video.duration)) video.currentTime = (video.duration * +e.target.value) / 1000;
};
function updateInput() {
  if (video.readyState < 2 || video.seeking) return false;
  fit(liveFrame, video, source === "camera" && $("mirror").checked);
  if (source === "video") {
    $("seek").value = (1000 * video.currentTime) / (video.duration || 1);
    $("videoTime").textContent = video.currentTime.toFixed(2) + "s";
  }
  return true;
}
on("plate", () => {
  if (countdown) {
    clearInterval(countdown);
    countdown = null;
    $("counter").hidden = true;
    status("Capture cancelled.");
    return;
  }
  disarm();
  function capture() {
    if (!updateInput()) return status("Wait until the camera or video is ready.", true);
    plate = copy(liveFrame);
    $("back").value = "auto";
    status("Empty scene saved. Step into position and hold still for the trigger.");
  }
  if (source === "video") return capture();
  let seconds = 4;
  $("counter").hidden = false;
  $("counter").textContent = seconds;
  status("Step out of frame. Click Capture empty scene again to cancel.");
  countdown = setInterval(() => {
    $("counter").textContent = --seconds;
    if (!seconds) {
      clearInterval(countdown);
      countdown = null;
      $("counter").hidden = true;
      capture();
    }
  }, 1000);
});
function trackingError(message) {
  const fallback = packet?.still || queuedFreeze?.image;
  worker?.terminate();
  worker = null;
  busy = loading = hasHands = ready = false;
  packet = null;
  queuedFreeze = false;
  disarm();
  controls();
  $("hands").textContent = "Tracking off";
  if (fallback && live) manual(fallback);
  status("Tracking unavailable. " + message + " Use Freeze frame and paint the mask manually.", true);
}
function enable(hands) {
  if (loading) return;
  if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap || !window.isSecureContext)
    return trackingError("Use a current browser over HTTPS.");
  if (!worker) {
    worker = new Worker("./tracking.js");
    worker.onerror = (e) => trackingError(e.message || "Worker could not start.");
    worker.onmessage = ({ data }) => {
      if (data.error) return trackingError(data.error);
      if (data.ready) {
        ready = true;
        loading = false;
        hasHands = data.hands;
        controls();
        $("hands").textContent = hasHands ? "Ready" : "Tracking off";
        status(hasHands ? "Hand tracking ready. Choose a sign and arm the gesture." : "Cutout ready.");
        if (queuedFreeze) submit(queuedFreeze.image, queuedFreeze.play);
        return;
      }
      if (packet?.id !== data.id) return;
      const pending = packet;
      packet = null;
      busy = false;
      if (data.mask.length !== data.width * data.height) return trackingError("Unexpected mask dimensions.");
      const [left, top, width, height] = pending.image.region || [0, 0, 1, 1];
      const mapped = new Uint8Array(mw * mh);
      for (let y = 0; y < mh; y++) {
        const v = Math.floor((((y + 0.5) / mh - top) * data.height) / height);
        if (v < 0 || v >= data.height) continue;
        for (let x = 0; x < mw; x++) {
          const u = Math.floor((((x + 0.5) / mw - left) * data.width) / width);
          if (u >= 0 && u < data.width) mapped[y * mw + x] = data.mask[v * data.width + u];
        }
      }
      data.mask = mapped;
      for (const hand of data.points)
        for (const p of hand) {
          p.x = left + p.x * width;
          p.y = top + p.y * height;
        }
      if (pending.still) finishFrame(pending.still, data.mask, pending.play);
      else if (live && hasHands) gestureResult(data.points, data.mask, pending.image);
    };
  }
  loading = true;
  controls();
  status(
    "Loading " +
      (hands ? "hand tracking and person cutout" : "person cutout") +
      " locally. First use downloads the runtime and models…",
  );
  worker.postMessage({ init: true, hands });
}
async function submit(image, play) {
  if (!ready || loading) {
    queuedFreeze = { image, play };
    if (!loading) enable(false);
    return;
  }
  queuedFreeze = false;
  const id = ++job;
  busy = true;
  const picture = image || copy(liveFrame);
  packet = { id, image: picture, still: image, play };
  const [x, y, w, h] = picture.region || [0, 0, 1, 1];
  const factor = Math.min(1, 640 / Math.max(w * W, h * H));
  const tw = Math.max(1, Math.round(w * W * factor)),
    th = Math.max(1, Math.round(h * H * factor));
  if (small.width !== tw || small.height !== th) {
    small.width = tw;
    small.height = th;
  }
  const b = small.getContext("2d");
  b.clearRect(0, 0, tw, th);
  b.drawImage(picture, x * W, y * H, w * W, h * H, 0, 0, tw, th);
  try {
    const bitmap = await createImageBitmap(small);
    if (packet?.id !== id) {
      bitmap.close();
      return;
    }
    worker.postMessage(
      { frame: bitmap, id, hands: hasHands && !image, stamp: Math.max(performance.now(), clock + 1) },
      [bitmap],
    );
    clock = performance.now();
  } catch (e) {
    if (id === packet?.id) trackingError(e.message);
  }
}
function manual(img) {
  cancelPending();
  video.pause();
  setFrame(img, new Uint8Array(mw * mh));
  panel("matte");
  pen = "add";
  overlay(true);
}
function finishFrame(picture, mask, autoplay) {
  cancelPending();
  video.pause();
  $("videoPlay").textContent = "Play source";
  setFrame(picture, mask);
  if (!mask.some((a) => a > 140)) {
    panel("matte");
    pen = "add";
    overlay(true);
    status("No person detected. Paint the subject or retake the shot.", true);
    return;
  }
  status(
    plate
      ? "Frame captured. Check the edges under Mask."
      : "Frame captured. Choose a backdrop under Mask or retake with an empty scene.",
  );
  if (autoplay) play(true);
  else {
    panel("matte");
    overlay(true);
  }
}
function freeze(autoplay) {
  if (!live || countdown || !updateInput()) return status("Wait for capture to finish.", true);
  const still = copy(liveFrame);
  disarm();
  video.pause();
  $("videoPlay").textContent = "Play source";
  if (!ready && !autoplay && !loading) {
    manual(still);
    status("Load AI cutout or paint the person with Add. The green area will transform.");
    return;
  }
  submit(still, autoplay);
}
on("freeze", () => freeze(false));
on("segment", () => {
  if (frame) submit(frame, false);
});
on("detect", () => enable(true));
on("purge", async () => {
  trackingError("Models unloaded.");
  try {
    await caches.delete("pz-motion-models-v1");
    status("Local model cache cleared. The browser may retain runtime files.");
  } catch {
    status("Models unloaded. Browser storage is unavailable.");
  }
});
function gestureResult(points, mask, picture) {
  latest = points;
  lastDetection = performance.now();
  $("hands").textContent = points.length + " hands";
  if (learnAt && lastDetection >= learnAt) {
    learned = points.length ? pose(points, mw / mh) : learned;
    learnAt = 0;
    if (points.length) {
      $("gesture").value = "custom";
      $("signNote").textContent =
        "Saved a " + points.length + "-hand sign in this tab. Adjust tolerance for a closer match.";
      status("Sign learned. Release the pose, then arm the gesture.");
    } else status("No hands visible. Try learning again.", true);
  }
  if (!armed) return;
  $("armed").hidden = false;
  const ok = match(points, mw / mh, $("gesture").value, learned, settings.tolerance);
  $("holdProgress").value = hold.update(ok, lastDetection, settings.hold);
  $("armed").textContent = ok
    ? "Hold · " + Math.round($("holdProgress").value * 100) + "%"
    : "Armed · " + points.length + " hands";
  if ($("holdProgress").value >= 1) finishFrame(picture, mask, true);
}
function canTrack() {
  if (!live || countdown) {
    status("Start or resume a camera or video first.", true);
    return false;
  }
  if (!hasHands) {
    enable(true);
    return false;
  }
  return true;
}
on("learn", () => {
  if (canTrack()) {
    disarm();
    learnAt = performance.now() + 3000;
    status("Hold your sign now. Sampling in three seconds…");
  }
});
on("forget", () => {
  learned = null;
  disarm();
  $("signNote").textContent = "Custom sign removed.";
});
$("gesture").onchange = disarm;
on("arm", () => {
  if (armed) {
    disarm();
    status("Gesture disarmed.");
    return;
  }
  if (!canTrack()) return;
  if ($("gesture").value === "custom" && !learned) return status("Learn a custom sign first.", true);
  learnAt = 0;
  armed = true;
  hold.reset();
  controls();
  status("Armed. Hold your sign until the meter fills.");
});
const formats = [
  ["video/webm;codecs=vp8", "WebM · VP8"],
  ["video/webm;codecs=vp9", "WebM · VP9"],
  window.MediaRecorder?.isTypeSupported("video/mp4;codecs=avc3.42001f")
    ? ["video/mp4;codecs=avc3.42001f", "MP4 · H.264"]
    : ["video/mp4", "MP4 · native"],
];
for (const [type, label] of formats) {
  if (window.MediaRecorder?.isTypeSupported(type) && stage.captureStream)
    $("format").add(new Option(label, type));
}
if (!$("format").length) {
  $("record").disabled = true;
  $("exportInfo").textContent = "Video recording unavailable. Try a recent Chrome browser or save PNG.";
}
function download(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function output(opaque = false) {
  const w = +$("size").value,
    h = Math.round((w * 9) / 32) * 2;
  const canvas = surface(w, h),
    g = canvas.getContext("2d", { alpha: !opaque });
  const clip = new Take(copy(frame, w, h), matte, background(), { ...opts });
  return { canvas, draw: (value) => clip.draw(g, value) };
}
on("png", () => {
  if (!good()) return;
  pause();
  overlay(false);
  const out = output();
  out.draw(t);
  out.canvas.toBlob((blob) =>
    blob ? download(blob, "photozone-motion.png") : status("Could not encode PNG.", true),
  );
});
function lock(flag) {
  recording = flag;
  for (const c of document.querySelectorAll("input,select,button")) {
    if (c.id === "record") continue;
    if (flag) {
      c.dataset.was = c.disabled ? "1" : "0";
      c.disabled = true;
    } else c.disabled = c.dataset.was === "1";
  }
  $("record").textContent = flag ? "Cancel" : "Save video";
  if (!flag) controls();
}
on("record", () => {
  if (recording) return stopRecord?.(true);
  if (!good()) return;
  cancelPending();
  pause();
  overlay(false);
  panel("output");
  const fps = +$("fps").value,
    type = $("format").value,
    duration = opts.duration * 1000;
  let media,
    recorder,
    abort = false,
    done = false,
    timer,
    raf;
  const chunks = [];
  function clean() {
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    media?.getTracks().forEach((track) => track.stop());
    lock(false);
    stopRecord = null;
    draw();
  }
  try {
    const out = output(true);
    out.draw(0);
    media = out.canvas.captureStream(fps);
    recorder = new MediaRecorder(media, { mimeType: type, videoBitsPerSecond: +$("rate").value * 1e6 });
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onerror = () => {
      abort = true;
      status("Encoder failed. Try 720p, 24 fps or another codec.", true);
      if (!done) {
        done = true;
        clean();
      }
    };
    recorder.onstop = async () => {
      if (abort) {
        clean();
        return;
      }
      if (!chunks.length) {
        clean();
        return status("No frames recorded. Try another codec.", true);
      }
      const blob = new Blob(chunks, { type: recorder.mimeType || type });
      const test = document.createElement("video"),
        temp = URL.createObjectURL(blob);
      test.muted = true;
      test.playsInline = true;
      status("Checking the complete video before download…");
      const decoded = await new Promise((resolve) => {
        const finish = (success) => {
          clearTimeout(timeout);
          test.onended = test.onerror = null;
          resolve(success);
        };
        const timeout = setTimeout(() => finish(false), duration + 7000);
        stopRecord = () => { abort = true; finish(false); };
        test.onended = () => finish(test.videoWidth === out.canvas.width &&
          test.videoHeight === out.canvas.height && test.currentTime >= duration / 1000 - 0.3);
        test.onerror = () => finish(false);
        test.src = temp;
        test.playbackRate = 3;
        test.play().catch(() => finish(false));
      });
      test.pause();
      test.removeAttribute("src");
      test.load();
      URL.revokeObjectURL(temp);
      clean();
      if (abort) return status("Recording cancelled.");
      if (!decoded)
        return status(
          "Your browser could not decode that recording. Choose another format or a lower resolution.",
          true,
        );
      if (recordUrl) URL.revokeObjectURL(recordUrl);
      recordUrl = URL.createObjectURL(blob);
      const a = $("link");
      a.href = recordUrl;
      a.download = "photozone-motion." + (type.includes("mp4") ? "mp4" : "webm");
      a.hidden = false;
      a.click();
      status("Silent clip ready · " + (blob.size / 1e6).toFixed(2) + " MB. Download again from Export.");
    };
    stopRecord = (cancel) => {
      if (done) return;
      done = true;
      abort = cancel;
      if (abort) status("Recording cancelled.");
      if (recorder.state !== "inactive") recorder.stop();
      else clean();
    };
    lock(true);
    recorder.start();
    const begin = performance.now();
    function step(now) {
      if (done) return;
      t = clamp((now - begin) / duration);
      out.draw(t);
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(out.canvas, 0, 0, W, H);
      display();
      status("Recording locally · " + Math.floor(t * 100) + "%");
      if (t >= 1) timer = setTimeout(() => stopRecord(false), Math.ceil(1000 / fps) + 30);
      else
        timer = setTimeout(
          () => {
            raf = requestAnimationFrame(step);
          },
          Math.max(0, 1000 / fps - (performance.now() - now) - 12),
        );
    }
    step(begin);
  } catch (e) {
    clean();
    status("Could not start recording. Try a different codec or lower resolution. " + e.message, true);
  }
});
function tick(now) {
  requestAnimationFrame(tick);
  if (document.hidden || recording) return;
  if (live && updateInput()) {
    ctx.fillStyle = "#121820";
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(liveFrame, 0, 0);
    if (
      hasHands &&
      !busy &&
      !loading &&
      !countdown &&
      now - clock > 80 &&
      (armed || learnAt || !$("trigger").hidden)
    )
      submit();
    if (hasHands && now - lastDetection < 340) {
      for (const hand of latest) {
        ctx.strokeStyle = "#a6f395";
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (const group of [
          [0, 1, 2, 3, 4],
          [0, 5, 6, 7, 8],
          [5, 9, 10, 11, 12],
          [9, 13, 14, 15, 16],
          [13, 17, 18, 19, 20],
          [17, 0],
        ]) {
          group.forEach((i, k) => ctx[k ? "lineTo" : "moveTo"](hand[i].x * W, hand[i].y * H));
        }
        ctx.stroke();
      }
    }
    if (learnAt) status("Hold your pose · " + Math.max(0, (learnAt - now) / 1000).toFixed(1) + " s");
  } else if (playing && now - clockDraw > 1000 / 61) {
    clockDraw = now;
    t = clamp((now - start) / (opts.duration * 1000));
    if (t === 1) {
      if (loop) {
        start = now;
        t = 0;
      } else playing = false;
    }
    draw();
  }
}
let clockDraw = 0;
function leave() {
  stopRecord?.(true);
  pause();
  cancelPending();
  if (stream) shutdown();
  else video.pause();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) leave();
});
window.addEventListener("pagehide", leave);
if (window.parent !== window) {
  document.body.classList.add("embed");
  new ResizeObserver(() => parent.postMessage({ pzMotionHeight: document.body.offsetHeight }, "*")).observe(
    document.body,
  );
}
thumbs();
syncOptions();
sample();
requestAnimationFrame(tick);
