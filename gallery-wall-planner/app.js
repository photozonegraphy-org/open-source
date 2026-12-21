"use strict";
(() => {
  const B = GalleryWall,
    $ = (id) => document.getElementById("gw-" + id),
    canvas = $("board"),
    root = new URL("../", document.currentScript.src);
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const initial = () => ({
    wall: { w: 420, h: 260 },
    room: null,
    scene: "studio",
    bg: "#d6dada",
    style: "auto",
    cols: 3,
    gap: 9,
    height: 34,
    shadow: true,
  });
  const finish = { rim: "#262728", paper: "#fcfaf6", edge: 1.6, mat: 5 };
  let state = initial(),
    items = [],
    index = 0,
    example = false,
    unit = "cm",
    panel = "layout",
    mode = "move",
    guide = false,
    mark = false,
    first,
    cursor,
    drag,
    lines = {},
    raf;
  let past = [],
    future = [],
    last = "",
    stamp = 0,
    job,
    version = 0,
    reference = 100;
  const selected = () => items[index],
    val = (v) => B.unit(v, unit),
    cm = (v) => v * B.factor(unit);
  const dim = (b) => val(b.w) + " × " + val(b.h) + " " + unit;
  function status(text, error = false) {
    $("message").textContent = text;
    $("message").classList.toggle("gw-bad", error);
  }
  function press(el, on) {
    el.setAttribute("aria-pressed", String(on));
  }
  function render() {
    raf = 0;
    const { w, h } = state.wall,
      k = 1800 / Math.max(w, h);
    const cw = Math.round(w * k),
      ch = Math.round(h * k);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    WallView.render(canvas, state, mark ? [] : items, index, { mark, first, cursor, guide, dim, ...lines });
  }
  function draw() {
    if (!raf) raf = requestAnimationFrame(render);
  }
  function snapshot() {
    return {
      state: { ...state, wall: { ...state.wall } },
      items: items.map((p) => ({ ...p })),
      index,
      example,
    };
  }
  function record(key) {
    if (!key || key !== last || Date.now() - stamp > 500) {
      past.push(snapshot());
      if (past.length > 40) past.shift();
    }
    last = key;
    stamp = Date.now();
    future = [];
  }
  function resetHistory() {
    past = [];
    future = [];
    last = "";
    drag = null;
    lines = {};
    mark = false;
  }
  function change(fn, key = "", rebuild = false) {
    if (job) return;
    record(key);
    fn();
    sync(rebuild);
  }
  function history(from, to) {
    if (!from.length || job) return;
    to.push(snapshot());
    ({ state, items, index, example } = from.pop());
    mark = false;
    lines = {};
    drag = null;
    last = "";
    sync(true);
    status("Previous layout restored.");
  }
  $("undo").onclick = () => history(past, future);
  $("redo").onclick = () => history(future, past);
  function arrange() {
    const { wall, style, cols, gap, height } = state;
    items = B.arrange(
      items,
      wall,
      style === "auto" ? "grid" : style,
      style === "auto" ? B.suggest(items, wall, gap) : cols,
      gap,
      height / 100,
    );
  }
  function choose(tab) {
    panel = tab;
    for (const t of ["layout", "frame", "room", "plan"]) {
      $(t + "Pane").hidden = tab !== t;
      press($(t + "Tab"), tab === t);
    }
  }
  for (const t of ["layout", "frame", "room", "plan"])
    $(t + "Tab").onclick = () => {
      if (mark) endMark();
      choose(t);
    };
  const layouts = {
    auto: [
      "Auto",
      [
        [0, 0, 19, 24],
        [22, 0, 14, 11],
        [22, 13, 14, 11],
      ],
    ],
    grid: [
      "Grid",
      [
        [0, 0, 17, 11],
        [19, 0, 17, 11],
        [0, 13, 17, 11],
        [19, 13, 17, 11],
      ],
    ],
    row: [
      "Row",
      [
        [0, 4, 10, 16],
        [13, 4, 10, 16],
        [26, 4, 10, 16],
      ],
    ],
    column: [
      "Column",
      [
        [11, 0, 14, 6],
        [11, 9, 14, 6],
        [11, 18, 14, 6],
      ],
    ],
  };
  for (const [key, [name, rects]] of Object.entries(layouts)) {
    const b = document.createElement("button");
    b.dataset.style = key;
    b.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 36 24" width="36" height="24">' +
      rects
        .map(
          ([x, y, w, h]) =>
            '<rect x="' +
            x +
            '" y="' +
            y +
            '" width="' +
            w +
            '" height="' +
            h +
            '" rx="1" fill="currentColor"/>',
        )
        .join("") +
      "</svg>" +
      name;
    b.onclick = () =>
      change(() => {
        state.style = key;
        arrange();
      });
    $("layouts").append(b);
  }
  for (const [name, color] of Object.entries({
    Black: "#262728",
    White: "#f9faf9",
    Oak: "#bd915e",
    Walnut: "#664331",
    Bronze: "#a98249",
    Slate: "#566976",
  })) {
    const button = document.createElement("button");
    button.textContent = name;
    const chip = document.createElement("span");
    chip.style.backgroundColor = color;
    button.prepend(chip);
    button.onclick = () => {
      if (items.length) change(() => items.forEach((p) => (p.rim = color)));
    };
    $("swatches").append(button);
  }
  for (let i = 1; i <= 16; i++) $("cols").add(new Option(i, i));
  function strip() {
    $("strip").replaceChildren();
    items.forEach((f, i) => {
      const b = document.createElement("button");
      b.title = f.name;
      b.setAttribute("aria-label", "Print " + (i + 1) + " · " + f.name);
      const c = make(120, 90),
        k = Math.max(120 / f.img.width, 90 / f.img.height),
        w = k * f.img.width,
        h = k * f.img.height;
      c.getContext("2d").drawImage(f.img, (120 - w) / 2, (90 - h) / 2, w, h);
      b.append(c, document.createTextNode(String(i + 1)));
      b.onclick = () => {
        select(i);
        choose("frame");
      };
      $("strip").append(b);
    });
  }
  function select(i) {
    if (mark) endMark();
    index = i;
    last = "";
    sync();
    const el = $("strip").children[i],
      parent = $("strip").getBoundingClientRect();
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.right > parent.right) $("strip").scrollLeft += r.right - parent.right + 5;
      if (r.left < parent.left) $("strip").scrollLeft += r.left - parent.left - 5;
    }
  }
  function measurements() {
    const { outside, overlap } = B.issues(items, state.wall);
    const problems = [];
    if (outside.length) problems.push("Outside the wall: " + outside.join(", "));
    if (overlap.length)
      problems.push(
        "Overlapping pairs: " +
          overlap
            .slice(0, 5)
            .map((pair) => pair.join(" & "))
            .join(", ") +
          (overlap.length > 5 ? "…" : ""),
      );
    $("alert").textContent = problems.join(" · ");
    const n = items.length;
    $("span").textContent = n ? "Group · " + dim(B.bounds(items)) : "";
    $("svg").disabled = $("csv").disabled = !n || !!problems.length || !!state.unscaled;
    if (state.unscaled) $("alert").textContent += " Set the wall scale before saving a plan.";
    const p = selected();
    if (p) {
      $("name").textContent = index + 1 + ". " + p.name;
      $("name").title = p.name;
      $("size").textContent = dim(p);
      $("opening").textContent = "Visible opening · " + dim(B.opening(p));
      for (const k of ["x", "y", "w", "h", "edge", "mat"]) $(k).value = val(p[k]);
    }
  }
  function sync(rebuild = false) {
    const n = items.length,
      p = selected();
    if (!p) {
      if (panel === "frame") choose("layout");
      mode = "move";
    }
    $("frameTab").disabled = $("crop").disabled = $("save").disabled = $("cloud").disabled = !n;
    $("bottom").hidden = !n;
    $("clear").disabled = !n && !state.room && !past.length;
    $("prev").disabled = !index;
    $("next").disabled = index === n - 1;
    $("undo").disabled = !past.length;
    $("redo").disabled = !future.length;
    $("count").textContent = (example && n ? "Example · " : "") + n + (n === 1 ? " print" : " prints");
    $("scale").textContent = dim(state.wall);
    $("ww").value = val(state.wall.w);
    $("wh").value = val(state.wall.h);
    $("distance").value = val(reference);
    $("bg").value = state.bg;
    $("shadow").checked = state.shadow;
    $("scene").querySelector('[value="photo"]').disabled = !state.room;
    $("scene").value = state.scene;
    $("bg").disabled = state.scene === "photo";
    $("calibrate").disabled = state.scene !== "photo";
    $("calibrate").textContent = mark ? "Cancel calibration" : "Mark two points";
    $("colLabel").hidden = state.style !== "grid";
    for (const k of ["cols", "height", "gap"]) $(k).value = state[k];
    $("confirm").hidden = state.scene !== "photo" || !state.unscaled;
    $("exact").value = val(state.gap);
    $("gapOut").textContent = val(state.gap) + " " + unit;
    $("heightOut").textContent = state.height + "%";
    for (const b of $("layouts").children) press(b, b.dataset.style === state.style);
    for (const b of $("swatches").children) b.disabled = !n;
    press($("guide"), guide);
    press($("move"), mode === "move");
    press($("crop"), mode === "crop");
    canvas.style.cursor = mark ? "crosshair" : mode === "crop" ? "grab" : "move";
    if (rebuild) strip();
    if (p) {
      for (const [i, b] of Array.from($("strip").children).entries()) press(b, index === i);
      $("current").textContent = "Frame " + (index + 1);
      $("zoom").value = Math.round(p.zoom * 100);
      $("zoomOut").textContent = $("zoom").value + "%";
      $("paper").value = p.paper;
      $("rim").value = p.rim;
      $("preset").value =
        Array.from($("preset").options).find((o) => o.value === p.w + "," + p.h)?.value || "";
    }
    measurements();
    draw();
  }
  $("unit").onchange = (e) => {
    unit = e.target.value;
    sync();
  };
  for (const k of ["cols", "height", "gap"])
    $(k).oninput = (e) =>
      change(() => {
        state[k] = +e.target.value;
        arrange();
      }, k);
  $("exact").onchange = (e) => {
    const n = cm(e.target.valueAsNumber);
    if (!(n >= 0 && n <= 60.01)) {
      sync();
      return status("Use a gap between 0 and " + val(60) + " " + unit + ".", true);
    }
    change(() => {
      state.gap = Math.min(60, n);
      arrange();
    });
  };
  $("arrange").onclick = () => change(arrange);
  $("guide").onclick = () => {
    guide = !guide;
    sync();
  };
  for (const k of ["move", "crop"])
    $(k).onclick = () => {
      if (mark) endMark();
      mode = k;
      if (k === "crop") choose("frame");
      sync();
      status(
        k === "move"
          ? "Drag to position a frame."
          : "Drag inside a photo to adjust its crop. Increase zoom for more room.",
      );
    };
  function customize(patch) {
    const p = selected(),
      q = { ...p, ...patch };
    if (!B.valid(q) || ![q.x, q.y].every(Number.isFinite)) {
      sync();
      return status(
        "Use 5–400 cm frames with a visible opening of at least 2 cm and borders up to 50 cm.",
        true,
      );
    }
    q.x += (p.w - q.w) / 2;
    q.y += (p.h - q.h) / 2;
    change(() => (items[index] = q));
    status("Frame updated. Reapply the layout to reset spacing.");
  }
  for (const k of ["w", "h", "x", "y", "edge", "mat"])
    $(k).onchange = (e) => customize({ [k]: cm(e.target.valueAsNumber) });
  $("turn").onclick = () => customize({ w: selected().h, h: selected().w });
  $("preset").onchange = (e) => {
    if (!e.target.value) return $("w").select();
    const [w, h] = e.target.value.split(",").map(Number);
    customize({ w, h });
  };
  $("apply").onclick = () =>
    change(() => {
      const { w, h, rim, paper, edge, mat } = selected();
      items.forEach((p) => Object.assign(p, { w, h, rim, paper, edge, mat }));
      arrange();
    });
  for (const k of ["rim", "paper", "zoom"])
    $(k).oninput = (e) =>
      change(() => {
        selected()[k] = k === "zoom" ? +e.target.value / 100 : e.target.value;
      }, k);
  $("reset").onclick = () => change(() => Object.assign(selected(), { zoom: 1, fx: 0.5, fy: 0.5 }));
  for (const [k, d] of [
    ["prev", -1],
    ["next", 1],
  ])
    $(k).onclick = () =>
      change(
        () => {
          const [p] = items.splice(index, 1);
          index += d;
          items.splice(index, 0, p);
          arrange();
        },
        "",
        true,
      );
  $("remove").onclick = () =>
    change(
      () => {
        items.splice(index, 1);
        index = Math.max(0, index - 1);
      },
      "",
      true,
    );
  $("clear").onclick = () => {
    version++;
    resetHistory();
    items = [];
    index = 0;
    example = false;
    state = initial();
    mode = "move";
    sync(true);
    status("Drop photos or choose Add prints.");
  };
  function setWall(wall) {
    const old = state.wall;
    for (const f of items) {
      f.x = ((f.x + f.w / 2) * wall.w) / old.w - f.w / 2;
      f.y = ((f.y + f.h / 2) * wall.h) / old.h - f.h / 2;
    }
    state.wall = wall;
  }
  for (const k of ["ww", "wh"])
    $(k).onchange = (e) => {
      const wall = { ...state.wall, [k[1]]: cm(e.target.valueAsNumber) };
      if (state.scene === "photo") {
        const ratio = state.room.img.width / state.room.img.height;
        if (k === "ww") wall.h = wall.w / ratio;
        else wall.w = wall.h * ratio;
      }
      if (![wall.w, wall.h].every((n) => n >= 30 && n <= 3000)) {
        sync();
        return status("Use wall dimensions between 30 and 3,000 cm.", true);
      }
      change(() => {
        setWall(wall);
        state.unscaled = false;
        if (state.scene === "photo") state.roomScale = wall;
      });
      status("Wall size updated. Check the frame positions.");
    };
  $("confirm").onclick = () => {
    if (mark) endMark();
    change(() => {
      state.roomScale = state.wall;
      state.unscaled = false;
    });
    status("Wall dimensions confirmed.");
  };
  $("scene").onchange = (e) =>
    change(() => {
      mark = false;
      state.scene = e.target.value;
      state.unscaled = state.scene === "photo" && !state.roomScale;
      if (state.scene === "photo")
        setWall(state.roomScale || baseWall(state.room.img.width / state.room.img.height));
    });
  $("bg").oninput = (e) => change(() => (state.bg = e.target.value), "bg");
  $("shadow").onchange = (e) => change(() => (state.shadow = e.target.checked));
  function baseWall(ratio) {
    const w = B.clamp(state.wall.w, Math.max(30, 30 * ratio), Math.min(3000, 3000 * ratio));
    return { w, h: w / ratio };
  }
  function endMark() {
    mark = false;
    first = null;
    cursor = null;
    sync();
    status("Calibration closed.");
  }
  $("distance").onchange = (e) => {
    const n = cm(e.target.valueAsNumber);
    if (n > 0 && n <= 4300) reference = n;
    else {
      e.target.value = val(reference);
      status("Enter a positive reference length.", true);
    }
  };
  $("calibrate").onclick = () => {
    if (mark) return endMark();
    mark = true;
    first = null;
    cursor = null;
    drag = null;
    sync();
    status("Select the first endpoint on the wall. Escape cancels.");
    canvas.scrollIntoView({ block: "nearest" });
  };
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: B.clamp((e.clientX - r.left) / r.width, 0, 1),
      y: B.clamp((e.clientY - r.top) / r.height, 0, 1),
    };
  }
  function move(start, dx, dy, snap) {
    const p = selected();
    if (mode === "crop") {
      const r = B.crop(start, start.img.width, start.img.height),
        b = B.opening(start);
      if (r.w > b.w + 0.0001) p.fx = B.clamp(start.fx - dx / (r.w - b.w), 0, 1);
      if (r.h > b.h + 0.0001) p.fy = B.clamp(start.fy - dy / (r.h - b.h), 0, 1);
    } else {
      lines = B.move(
        start,
        start.x + dx,
        start.y + dy,
        state.wall,
        items.filter((_, i) => i !== index),
        snap ? (state.wall.w * 5) / canvas.getBoundingClientRect().width : 0,
      );
      p.x = lines.x;
      p.y = lines.y;
    }
    measurements();
    draw();
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || drag || job) return;
    const a = point(e);
    if (mark) {
      if (!first) {
        first = a;
        status("Select the other end of the " + val(reference) + " " + unit + " reference.");
        draw();
        return;
      }
      try {
        const wall = B.scale(first, a, reference, state.room.img.width / state.room.img.height);
        endMark();
        change(() => {
          setWall(wall);
          state.unscaled = false;
          state.roomScale = wall;
          arrange();
        });
        status("Estimated wall view · " + dim(wall) + ". Verify the scale in person.");
      } catch (err) {
        status(err.message, true);
        first = null;
        cursor = null;
        draw();
      }
      return;
    }
    const x = a.x * state.wall.w,
      y = a.y * state.wall.h;
    let i = items.length - 1;
    while (i >= 0) {
      const f = items[i];
      if (x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h) break;
      i--;
    }
    if (i < 0) return;
    select(i);
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, start: { ...items[i] }, a };
  };
  canvas.onpointermove = (e) => {
    if (mark && first) {
      cursor = point(e);
      draw();
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    const a = point(e);
    if (!drag.moved) {
      record();
      drag.moved = true;
    }
    move(
      drag.start,
      (a.x - drag.a.x) * state.wall.w,
      (a.y - drag.a.y) * state.wall.h,
      $("snap").checked && !e.altKey,
    );
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      () => {
        if (drag) {
          drag = null;
          lines = {};
          sync();
        }
      };
  canvas.onkeydown = (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d || mark || !items.length) return;
    e.preventDefault();
    record("nudge");
    const step = cm(e.shiftKey ? 1 : 0.1);
    move({ ...selected() }, step * d[0], step * d[1], false);
    sync();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && mark) endMark();
  });
  function check() {
    if (job?.cancelled) throw Error("Cancelled.");
  }
  $("cancel").onclick = () => {
    job.cancelled = true;
    $("task").textContent = "Cancelling…";
  };
  $("busy").oncancel = (e) => {
    e.preventDefault();
    $("cancel").click();
  };
  async function run(n, action) {
    if (job) return;
    job = {};
    drag = null;
    version++;
    if (mark) endMark();
    $("progress").value = 0;
    $("progress").max = n;
    $("busy").showModal();
    try {
      await action();
    } catch (e) {
      status(e.message || "Please try a smaller image.", true);
    } finally {
      $("busy").close();
      job = null;
    }
  }
  async function read(file, max) {
    if (file.size > 40 * 1048576) throw Error("Use files up to 40 MiB each.");
    const sig = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
    if (!/^(?:\xff\xd8\xff|\x89PNG\r\n\x1a\n|RIFF....WEBP)/s.test(sig))
      throw Error("Choose JPEG, PNG or WebP.");
    const src = await PZPhotoInput.decode(file);
    try {
      const { width: w, height: h } = src;
      if (!w || !h || w * h > 32000000 || Math.max(w, h) > 12000)
        throw Error("Use up to 32 MP and 12,000 pixels per side.");
      const k = Math.min(1, max / Math.max(w, h)),
        img = make(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
      const g = img.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(src, 0, 0, img.width, img.height);
      return { name: file.name, img };
    } finally {
      src.close();
    }
  }
  function print(photo, width) {
    const ratio = photo.img.width / photo.img.height;
    const r = B.clamp(ratio, 0.67, 1.5),
      w = r >= 1 ? width : width * r,
      h = r >= 1 ? width / r : width;
    return {
      ...photo,
      ...finish,
      edge: Math.min(1.6, width * 0.035),
      mat: Math.min(5, width * 0.07),
      w: Math.round(w * 10) / 10,
      h: Math.round(h * 10) / 10,
      fx: 0.5,
      fy: 0.5,
      zoom: 1,
    };
  }
  async function files(batch, type = "files") {
    if (!batch.length || job) return;
    version++;
    const base = example ? [] : items;
    if (type === "files" && base.length + batch.length > 16)
      return status("Use up to 16 prints at a time.", true);
    await run(batch.length, async () => {
      const fresh = [];
      for (const file of batch) {
        check();
        $("task").textContent = "Opening " + (fresh.length + 1) + " of " + batch.length;
        try {
          fresh.push(await read(file, type === "room" ? 3200 : 1600));
        } catch (e) {
          throw Error(file.name + " · " + e.message + " Current layout kept.");
        }
        $("progress").value = fresh.length;
      }
      check();
      if (type === "room") {
        const room = fresh[0],
          ratio = room.img.width / room.img.height;
        if (ratio < 0.1 || ratio > 10) throw Error("Use a wall photo with a less extreme aspect ratio.");
        state.room = room;
        state.roomScale = null;
        state.scene = "photo";
        state.unscaled = true;
        setWall(baseWall(ratio));
        if (example) {
          items = [];
          example = false;
          index = 0;
        }
        choose("room");
        status("Enter the full width of the area shown or calibrate using a known distance.");
      } else if (type === "new") {
        Object.assign(selected(), fresh[0], { fx: 0.5, fy: 0.5, zoom: 1 });
        example = false;
        status("Replaced the selected print.");
      } else {
        const width = Math.max(
          9,
          Math.min(
            90,
            Math.round(Math.sqrt((state.wall.w * state.wall.h * 0.22) / (base.length + fresh.length))),
          ),
        );
        items = base.concat(fresh.map((f) => print(f, width)));
        index = base.length;
        example = false;
        arrange();
        status("Drag frames to move them. Select Crop to position a photo in its frame.");
      }
      resetHistory();
      sync(true);
    });
  }
  async function sample() {
    if (job) return;
    const ticket = ++version;
    status("Preparing example…");
    try {
      const photos = [];
      for (const path of [
        "sensor-dust-remover/assets/arch.jpg",
        "saliency-map-generator/assets/lake.jpg",
        "lens-correction/assets/station.jpg",
      ]) {
        const response = await fetch(new URL(path, root));
        if (!response.ok) throw Error();
        const file = new File([await response.blob()], path.split("/").pop(), { type: "image/jpeg" });
        if (version !== ticket) return;
        photos.push(await read(file, 1600));
      }
      if (ticket !== version) return;
      state = initial();
      items = photos.map((p, i) => ({ ...print(p, 80), w: i === 1 ? 108 : 64, h: 80 }));
      index = 1;
      example = true;
      resetHistory();
      mode = "move";
      guide = false;
      choose("layout");
      arrange();
      sync(true);
      status("Drop prints to replace this example or use a photo of your own wall.");
    } catch {
      if (version === ticket) status("Example unavailable. Add your own prints.", true);
    }
  }
  $("example").onclick = () => {
    if (
      example ||
      (!items.length && !state.room) ||
      confirm("Replace your current wall and prints with the example?")
    )
      sample();
  };
  for (const [button, field] of [
    ["add", "files"],
    ["wall", "room"],
    ["replace", "new"],
  ]) {
    $(button).onclick = () => $(field).click();
    $(field).onchange = (e) => {
      const batch = Array.from(e.target.files);
      e.target.value = "";
      files(batch, field);
    };
  }
  document.addEventListener("paste", (e) => {
    if (e.clipboardData?.files.length && !e.target.matches?.("input,textarea,[contenteditable]")) {
      e.preventDefault();
      files([...e.clipboardData.files]);
    }
  });
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      $("stage").classList.add("gw-drag");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) $("stage").classList.remove("gw-drag");
  });
  document.addEventListener("drop", (e) => {
    $("stage").classList.remove("gw-drag");
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      files([...e.dataTransfer.files]);
    }
  });
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  $("csv").onclick = () =>
    download(
      new Blob(
        [
          B.table(items, unit)
            .map((row) => row.join(","))
            .join("\r\n"),
        ],
        { type: "text/csv;charset=utf-8" },
      ),
      "wall-measurements.csv",
    );
  $("svg").onclick = () =>
    download(new Blob([B.svg(items, state.wall, unit)], { type: "image/svg+xml" }), "wall-plan.svg");
  function save(cloud) {
    if (!items.length) return;
    run(1, async () => {
      $("task").textContent = "Rendering room…";
      const k = +$("res").value / Math.max(state.wall.w, state.wall.h);
      const canvas = make(Math.round(state.wall.w * k), Math.round(state.wall.h * k));
      const fmt = $("format").value,
        mime = "image/" + fmt,
        name = "gallery-wall." + (fmt === "jpeg" ? "jpg" : fmt);
      let blob;
      try {
        WallView.render(canvas, state, items, index, null);
        blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.95));
      } finally {
        canvas.width = 0;
      }
      check();
      if (blob?.type !== mime || !blob.size) throw Error("Try PNG or select a smaller size.");
      if (cloud) {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download a mockup instead.");
        $("busy").close();
        await window.PZCCloudSave.save([{ blob, name }], { folder: "Tools/Gallery Walls" });
      } else download(blob, name);
      status(name + " · " + Math.ceil(blob.size / 1024).toLocaleString() + " KiB");
    });
  }
  $("save").onclick = () => save(false);
  $("cloud").onclick = () => save(true);
  window.addEventListener("resize", draw);
  choose("layout");
  sync(true);
  sample();
})();
