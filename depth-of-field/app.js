(() => {
  "use strict";
  const E = LensDOF,
    $ = (k) => document.getElementById("df-" + k),
    root = document.getElementById("lm");
  const live = document.createElement("div");
  live.id = "df-live";
  $("panel").prepend(live);
  const num = (k) => $(k).valueAsNumber;
  const preset = {
    land: [35, 4, 5000, 2000, 20000],
    portrait: [85, 1.8, 2400, 2150, 2700],
    street: [28, 8, 3200, 1600, 10000],
    group: [50, 5.6, 5500, 4600, 6800],
    tele: [400, 5.6, 20000, 17500, 24000],
  };
  let cabin = 5000;
  let mode = "manual",
    unit = "m",
    r = null,
    sensor,
    proposal,
    rows = [],
    pin = null,
    version = 0;
  const values = { distance: 5000, near: 2000, far: 20000 };
  const round = (x, n = 2) => String(+x.toFixed(n));
  function fmt(mm) {
    if (mm === Infinity) return "∞";
    const n = mm / E.factor(unit);
    if (n < 0.1 && n > 0) return +n.toPrecision(3) + " " + unit;
    return round(n, n < 1 ? 4 : n < 10 ? 3 : 2) + " " + unit;
  }
  function setDistance(k, v) {
    values[k] = v;
    $(k).value = Number.isFinite(v) ? +(v / E.factor(unit)).toPrecision(9) : "";
  }
  const renderUnits = () => {
    document.querySelectorAll("#lm .df-unit").forEach((b) => (b.textContent = unit));
    for (const k in values) setDistance(k, values[k]);
  };
  const setCustom = () => {
    $("preset").value = "custom";
  };
  const opts = E.formats
    .map(([label, w, h], i) => '<option value="' + i + '">' + label + " · " + w + " × " + h + " mm</option>")
    .join("");
  $("format").innerHTML = opts + '<option value="custom">Custom dimensions</option>';
  $("aperture").max = E.stops.length - 1;
  function loadPreset(k) {
    const [f, n, s, a, b] = preset[k];
    cabin = s;
    $("focal").value = f;
    $("fnumber").value = n;
    setDistance("distance", s);
    setDistance("near", a);
    setDistance("far", b);
    $("horizon").checked = ["land", "street"].includes(k);
    mode = "manual";
    render();
  }
  function measure() {
    const custom = $("format").value === "custom";
    $("custom").hidden = !custom;
    const [, width, height] = custom ? [null, num("width"), num("height")] : E.formats[+$("format").value];
    $("coc").disabled = $("auto").checked;
    const sf = E.sensor(width, height, $("auto").checked ? null : num("coc"));
    if ($("auto").checked) $("coc").value = round(sf.coc, 6);
    return sf;
  }
  function suggest() {
    proposal = null;
    $("apply").disabled = true;
    $("far").disabled = $("horizon").checked;
    try {
      const q = E.solve(num("focal"), sensor, values.near, $("horizon").checked ? Infinity : values.far);
      $("suggestion").textContent = q.stop
        ? "Focus at " + fmt(q.s) + " · f/" + q.stop + (q.stop >= 16 ? " · Check for diffraction." : "")
        : "Beyond f/64. Try a shorter focal length or focus stacking.";
      if (q.stop) {
        proposal = q;
        $("apply").disabled = false;
      }
    } catch (e) {
      $("suggestion").textContent = e.message;
    }
  }
  function manual(s) {
    mode = "manual";
    setDistance("distance", s);
    setCustom();
    render();
  }
  function focusScene() {
    const front = values.near;
    const center = cabin;
    const back = $("horizon").checked ? Infinity : values.far;
    const subjects = [
      ["Flowers", "flowers", front],
      ["Cabin", "cabin", center],
      ["Mountains", "mountain", back],
    ];
    const active = document.activeElement?.dataset.sub;
    $("subjects").innerHTML = subjects
      .map(([name, id, d], j) => {
        const valid = (d > r.f && d <= 1e10) || d === Infinity;
        const ratio = valid ? E.blur(r, d) / sensor.coc : 0;
        $(id).style.filter =
          "blur(" + Math.min(9, Math.max(0, Math.log2(Math.max(0.85, ratio)) + 0.22) * 1.8) + "px)";
        return (
          '<button data-sub="' +
          j +
          '" ' +
          (valid ? "" : "disabled") +
          ' aria-pressed="' +
          (d === r.s) +
          '"><b>' +
          name +
          "</b><span>" +
          (valid ? fmt(d) + " · " + (ratio <= 1 + 1e-10 ? "Sharp" : "Soft") : "Check distance") +
          "</span></button>"
        );
      })
      .join("");
    if (active !== undefined) $("subjects").children[+active]?.focus({ preventScroll: true });
    $("subjects")
      .querySelectorAll("button")
      .forEach(
        (b, i) =>
          (b.onclick = () => {
            const d = subjects[i][2];
            if (d === Infinity) {
              mode = "inf";
              setCustom();
              render();
            } else manual(d);
          }),
      );
  }
  for (const [i, id] of ["flowers", "cabin", "mountain"].entries()) {
    $(id).style.cursor = "pointer";
    $(id).onclick = () => $("subjects").children[i]?.click();
  }
  function pairs(items) {
    return items
      .map(
        ([title, v]) =>
          "<div><span>" +
          title +
          "</span><strong" +
          (title === "Near limit" ? ' id="df-summary"' : "") +
          ">" +
          v +
          "</strong></div>",
      )
      .join("");
  }
  function description(x, sf) {
    return x.f + " mm · f/" + x.n + " · Focus " + fmt(x.s) + " · " + sf.width + " × " + sf.height + " mm";
  }
  function compare() {
    rows = [...new Set([1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22, 32, r.n])]
      .sort((a, b) => a - b)
      .map((n) => E.optics(r.f, n, sensor, r.s));
    $("table").innerHTML = rows
      .map(
        (x) =>
          '<tr class="' +
          (x.n === r.n ? "df-active" : "") +
          '"><td><button data-n="' +
          x.n +
          '">f/' +
          x.n +
          "</button></td>" +
          [x.near, x.far, x.depth, x.hyper].map((v) => "<td>" + fmt(v) + "</td>").join("") +
          "</tr>",
      )
      .join("");
    $("pin").hidden = !pin;
    if (pin)
      $("pin").textContent =
        "Pinned · " +
        description(pin.r, pin.sensor) +
        " · Range " +
        fmt(pin.r.near) +
        " to " +
        fmt(pin.r.far);
  }
  function scale() {
    const low = Math.max(num("focal") * 1.05, 50);
    return { low, high: Math.max(100000, low * 500) };
  }
  function render() {
    $("distance").disabled = mode !== "manual";
    $("distance").placeholder = mode === "inf" ? "Infinity" : "";
    for (const k of ["inf", "hyper"]) $(k).setAttribute("aria-pressed", mode === k);
    const f = num("focal"),
      n = num("fnumber");
    $("far").disabled = $("horizon").checked;
    try {
      sensor = measure();
      r = E.optics(f, n, sensor, mode === "hyper" ? "hyper" : mode === "inf" ? Infinity : values.distance);
      $("error").textContent = "";
    } catch (e) {
      r = null;
      $("error").textContent = e.message;
    }
    for (const k of ["download", "csv", "print", "lock", "apply"]) $(k).disabled = !r;
    $("compare").hidden = !r;
    $("main").classList.toggle("df-invalid", !r);
    $("main").inert = !r;
    live.textContent = r ? "Sharp range · " + fmt(r.near) + " – " + fmt(r.far) : $("error").textContent;
    live.classList.toggle("df-bad", !r);
    if (!r) {
      $("stats").textContent = "Check camera settings";
      $("meta").textContent = "";
      $("subjects").textContent = "";
      $("suggestion").textContent = "Check the camera settings.";
      $("hint").textContent = "";
      return;
    }
    if (mode !== "manual") $("distance").value = mode === "inf" ? "" : +(r.s / E.factor(unit)).toPrecision(9);
    $("stats").innerHTML = pairs([
      ["Near limit", fmt(r.near)],
      ["Far limit", fmt(r.far)],
      ["Depth of field", fmt(r.depth)],
      ["Hyperfocal", fmt(r.hyper)],
    ]);
    $("meta").innerHTML = pairs([
      ["35 mm equivalent", round(r.equivalent, 1) + " mm"],
      ["Horizontal view at ∞", round(r.angle, 1) + "°"],
      ["Frame at focus", r.s === Infinity ? "—" : fmt(r.width) + " × " + fmt(r.height)],
      ["Blur threshold", round(sensor.coc, 5) + " mm"],
    ]);
    $("hint").textContent =
      mode === "inf"
        ? "Focused at infinity. Choose Infinity again for manual focus."
        : mode === "hyper"
          ? "Focus follows the hyperfocal distance as you change settings."
          : "Focus · " + fmt(r.s) + "   /   Crop factor · " + round(sensor.crop, 2) + "×";
    $("aperture").value = E.stops.reduce(
      (best, v, i) => (Math.abs(n - v) < Math.abs(n - E.stops[best]) ? i : best),
      0,
    );
    $("aperture").setAttribute("aria-valuetext", "f/" + n);
    const { low, high } = scale();
    $("slider").value = Number.isFinite(r.s) ? (1000 * Math.log(r.s / low)) / Math.log(high / low) : 1000;
    $("slider").setAttribute("aria-valuetext", fmt(r.s));
    $("scale").innerHTML = "<span>" + fmt(low) + "</span><span>" + fmt(high) + "</span>";
    for (const b of root.querySelectorAll("[data-f]")) b.setAttribute("aria-pressed", +b.dataset.f === f);
    suggest();
    focusScene();
    compare();
  }
  $("unit").onchange = () => {
    unit = $("unit").value;
    renderUnits();
    render();
  };
  $("preset").onchange = () => loadPreset($("preset").value);
  $("reset").onclick = () => {
    version++;
    pin = null;
    $("lock").textContent = "Pin current setup";
    $("unit").value = unit = "m";
    $("preset").value = "land";
    $("format").value = "0";
    $("auto").checked = true;
    $("message").textContent = "Default settings restored.";
    renderUnits();
    loadPreset("land");
  };
  for (const k of ["format", "width", "height", "horizon", "coc", "auto", "fnumber", "focal"])
    $(k).oninput = () => {
      setCustom();
      render();
    };
  for (const k in values)
    $(k).oninput = () => {
      values[k] = num(k) * E.factor(unit);
      setCustom();
      render();
    };
  $("aperture").oninput = () => {
    $("fnumber").value = E.stops[num("aperture")];
    setCustom();
    render();
  };
  $("slider").oninput = () => {
    const { low, high } = scale();
    manual(+(low * (high / low) ** (num("slider") / 1000)).toPrecision(5));
  };
  for (const k of ["hyper", "inf"])
    $(k).onclick = () => {
      mode = mode === k ? "manual" : k;
      if (mode === "manual") setDistance("distance", values.distance);
      setCustom();
      render();
    };
  for (const b of root.querySelectorAll("[data-f]"))
    b.onclick = () => {
      $("focal").value = b.dataset.f;
      setCustom();
      render();
    };
  $("apply").onclick = () => {
    $("fnumber").value = proposal.stop;
    manual(proposal.s);
    $("stats").scrollIntoView({ block: "nearest" });
  };
  $("table").onclick = (e) => {
    if (e.target.dataset.n) {
      $("fnumber").value = e.target.dataset.n;
      if (mode === "hyper") manual(r.s);
      else {
        setCustom();
        render();
      }
    }
  };
  $("lock").onclick = () => {
    pin = pin ? null : { r, sensor };
    $("lock").textContent = pin ? "Remove pin" : "Pin current setup";
    compare();
  };
  $("solve").onclick = () => {
    $("zone").scrollIntoView({ block: "center" });
    $("near").focus({ preventScroll: true });
  };
  $("print").onclick = () => window.print();
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $("csv").onclick = () => {
    const dist = (v) => (v === Infinity ? "Infinity" : +(v / E.factor(unit)).toPrecision(10));
    const lines = rows.map((x) =>
      [
        unit,
        x.f,
        x.n,
        sensor.width,
        sensor.height,
        sensor.coc,
        ...[x.s, x.near, x.far, x.depth, x.hyper].map(dist),
      ].join(","),
    );
    download(
      new Blob(
        [
          "Distance unit,Focal length mm,F-number,Sensor width mm,Sensor height mm,CoC mm,Focus,Near,Far,Depth,Hyperfocal\r\n" +
            lines.join("\r\n"),
        ],
        { type: "text/csv" },
      ),
      "aperture-comparison.csv",
    );
  };
  $("download").onclick = () => {
    const c = document.createElement("canvas");
    c.width = 1440;
    c.height = 960;
    const g = c.getContext("2d");
    function write(t, x, y, size, color = "#fff") {
      g.fillStyle = color;
      g.font = "600 " + size + "px system-ui";
      g.fillText(t, x, y, 1280);
    }
    g.fillStyle = "#112f40";
    g.fillRect(0, 0, c.width, c.height);
    write("PhotoZone Graphy    /    Depth of field", 70, 98, 38, "#94e8ca");
    write(description(r, sensor), 70, 215, 48);
    write("Blur threshold " + round(sensor.coc, 6) + " mm", 70, 285, 34, "#ccdae1");
    [
      ["Near limit", r.near],
      ["Far limit", r.far],
      ["Depth of field", r.depth],
      ["Hyperfocal", r.hyper],
    ].forEach(([title, value], i) => {
      const x = i % 2 ? 740 : 70,
        y = i > 1 ? 640 : 420;
      write(title, x, y, 35, "#94e8ca");
      write(fmt(value), x, y + 85, 62);
    });
    write("Thin-lens estimate · Check focus on location.", 70, 878, 34, "#ccdae1");
    c.toBlob((blob) => {
      if (blob) download(blob, "focus-field-card.png");
    });
  };
  async function open(file) {
    if (!file) return;
    const ticket = ++version;
    try {
      if (file.size > 64000000) throw Error("Choose a photo up to 64 MB.");
      $("message").textContent = "Reading EXIF on this device…";
      const bytes = await file.arrayBuffer();
      if (ticket !== version) return;
      const tags = ExifReader.load(bytes, { expanded: true });
      if (ticket !== version) return;
      const { f, n, s } = E.settings(tags.exif);
      const updated = [];
      if (f) {
        $("focal").value = f;
        updated.push("focal length");
      }
      if (n) {
        $("fnumber").value = n;
        updated.push("aperture");
      }
      if (s && s > num("focal")) {
        cabin = s;
        mode = "manual";
        setDistance("distance", s);
        updated.push("subject distance");
      }
      if (!updated.length) throw Error("No usable lens settings found. Enter them manually.");
      setCustom();
      render();
      $("message").textContent =
        "Read " + updated.join(", ") + ". Verify the sensor and any settings not recorded in the file.";
    } catch (e) {
      if (ticket === version)
        $("message").textContent =
          e.message.startsWith("Choose a photo") || e.message.startsWith("No usable")
            ? e.message
            : "Could not read EXIF. Try an original JPEG or enter settings manually.";
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    open(e.target.files[0]);
    e.target.value = "";
  };
  root.ondragover = (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      root.classList.add("lm-drop");
    }
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      root.classList.remove("lm-drop");
      open(e.dataTransfer.files[0]);
    }
  };
  render();
})();
