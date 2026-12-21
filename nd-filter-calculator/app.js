(() => {
  "use strict";
  const E = NDExposure,
    root = document.getElementById("lm"),
    $ = (id) => document.getElementById("nd-" + id);
  const number = (id) => $(id).valueAsNumber;
  const round = (n, d = 3) => String(+n.toFixed(d));
  const sig = (n) => String(+n.toPrecision(6));
  const presets = {
    coast: ["1/30", 8, 100, 10],
    falls: ["1/125", 8, 100, 6],
    city: ["1/4", 5.6, 400, 4],
    cloud: ["1/15", 11, 100, 12],
  };
  const filterList = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20];
  let data,
    result,
    rows = [],
    solution = null,
    version = 0,
    timer = null,
    interval = null,
    audio;
  $("shutter").innerHTML =
    E.shutters.map((s) => '<option value="' + s + '">' + s + " s</option>").join("") +
    '<option disabled value="other">Custom time</option>';
  const mobile = document.createElement("button");
  mobile.id = "nd-mobile";
  mobile.onclick = () => $("timer").scrollIntoView({ block: "center" });
  $("panel").prepend(mobile);
  const stats = (items) =>
    items
      .map(([name, value]) => "<div><span>" + name + "</span><strong>" + value + "</strong></div>")
      .join("");
  function filter(n) {
    $("unit").value = "stops";
    $("nd").value = n;
  }
  function replaceStack(n) {
    $("extra").value = "0";
    filter(n);
    change();
  }
  function load(k) {
    const [s, n, i, stops] = presets[k];
    $("base").value = s;
    $("fromN").value = n;
    $("fromISO").value = i;
    filter(stops);
    $("extra").value = 0;
    $("ev").value = 0;
    $("link").checked = true;
    $("example").value = k;
    render();
  }
  function read() {
    const inputs = { base: $("base").value, nd: E.stops(number("nd"), $("unit").value) };
    for (const k of ["fromN", "toN", "fromISO", "toISO", "extra", "ev"]) inputs[k] = number(k);
    return inputs;
  }
  function solve() {
    solution = null;
    $("apply").disabled = true;
    if (!result) {
      $("advice").textContent = "Check your test shot settings.";
      return;
    }
    try {
      const q = E.solve(result, $("target").value);
      if (q.required < -1e-10) {
        $("advice").textContent = "Already too slow without a filter. Increase ISO or open the aperture.";
        return;
      }
      if (q.rounded > 30) {
        $("advice").textContent = "Requires " + round(q.required) + " stops. Enter a stack manually.";
        return;
      }
      $("advice").textContent =
        round(Math.max(0, q.required)) +
        " stops needed · " +
        q.rounded +
        " stops gives " +
        E.display(q.seconds);
      solution = q;
      $("apply").disabled = false;
    } catch (e) {
      $("advice").textContent = e.message;
    }
  }
  function table() {
    rows = [...new Set([...filterList, result.filter])]
      .sort((a, b) => a - b)
      .map((n) => {
        const f = 2 ** n;
        return { n, f, d: n * Math.LOG10E * Math.LN2, t: 100 / f, s: result.unfiltered * f };
      });
    $("table").innerHTML = rows
      .map(
        (x) =>
          '<tr class="' +
          (x.n === result.filter ? "nd-active" : "") +
          '"><td><button data-stops="' +
          x.n +
          '">' +
          round(x.n) +
          "</button></td><td>" +
          sig(x.f) +
          "×</td><td>" +
          round(x.d) +
          "</td><td>" +
          sig(x.t) +
          "%</td><td>" +
          E.display(x.s) +
          "</td></tr>",
      )
      .join("");
  }
  function idle() {
    if (timer) return;
    const ok = result && result.seconds >= 1 && result.seconds <= 86400;
    $("start").disabled = !ok;
    $("stop").disabled = true;
    $("delay").disabled = false;
    $("clock").textContent = ok ? E.clock(result.seconds, true) : "– – : – – : – –";
    $("progress").value = 0;
    $("phase").textContent = ok
      ? "Ready"
      : result
        ? "Timer range · 1 second to 24 hours"
        : "Check the settings";
  }
  function render() {
    const match = $("link").checked;
    for (const k of ["N", "ISO"]) {
      $("to" + k).disabled = match;
      if (match) $("to" + k).value = $("from" + k).value;
    }
    $("shutter").value = E.shutters.includes($("base").value) ? $("base").value : "other";
    for (const b of root.querySelectorAll("[data-nd]"))
      b.setAttribute("aria-pressed", $("unit").value === "stops" && number("nd") === +b.dataset.nd);
    try {
      data = read();
      result = E.calculate(data);
      $("error").textContent = "";
    } catch (e) {
      result = null;
      $("error").textContent = e.message;
    }
    for (const k of ["download", "print", "csv", "pin"]) $(k).disabled = !result;
    for (const k of ["bracket", "compare", "stats"]) $(k).hidden = !result;
    solve();
    idle();
    mobile.textContent = result
      ? "Shutter · " + E.display(result.seconds) + "   ↓ Timer"
      : $("error").textContent;
    mobile.disabled = !result;
    if (!result) {
      $("summary").textContent = "—";
      $("detail").textContent = "Enter valid settings";
      return;
    }
    const r = result;
    $("summary").textContent = E.display(r.seconds);
    $("detail").textContent =
      "f/" + data.toN + "   ·   ISO " + data.toISO + "   ·   " + round(r.filter) + " stops";
    $("stats").innerHTML = stats([
      ["Filter factor", sig(r.factor) + "×"],
      ["Optical density", round(r.density)],
      ["Light through", sig(r.transmission) + "%"],
      ["Net change", (r.change > 0 ? "+" : "") + round(r.change) + " stops"],
    ]);
    $("bracket").innerHTML = stats([
      ["−1 EV", E.display(r.seconds / 2)],
      ["Calculated", E.display(r.seconds)],
      ["+1 EV", E.display(2 * r.seconds)],
    ]);
    const softness = Math.max(0, Math.min(1, (Math.log2(r.seconds) + 5) / 12));
    $("smear").setAttribute("stdDeviation", softness * 18 + " " + softness * 1.8);
    table();
  }
  function change() {
    $("example").value = "custom";
    render();
  }
  for (const k of ["base", "fromN", "fromISO", "toN", "toISO", "ev", "nd", "extra", "unit", "link"])
    $(k).oninput = change;
  $("shutter").onchange = () => {
    $("base").value = $("shutter").value;
    change();
  };
  $("example").onchange = () => load($("example").value);
  $("none").onclick = () => replaceStack(0);
  $("solve").onclick = () => {
    $("zone").scrollIntoView({ block: "center" });
    $("target").focus({ preventScroll: true });
  };
  $("target").oninput = solve;
  $("apply").onclick = () => {
    replaceStack(solution.rounded);
    $("hero").scrollIntoView({ block: "nearest" });
  };
  $("table").onclick = (e) => {
    if (e.target.dataset.stops !== undefined) replaceStack(+e.target.dataset.stops);
  };
  for (const b of root.querySelectorAll("[data-nd]")) {
    b.setAttribute("aria-label", b.dataset.nd + " stops");
    b.onclick = () => {
      filter(+b.dataset.nd);
      change();
    };
  }
  $("pin").onclick = () => {
    const saved = $("saved");
    saved.hidden = !saved.hidden;
    $("pin").textContent = saved.hidden ? "Pin current setup" : "Remove pin";
    saved.textContent =
      "Pinned · " +
      data.base +
      " s at f/" +
      data.fromN +
      ", ISO " +
      data.fromISO +
      " → " +
      $("summary").textContent +
      " at " +
      $("detail").textContent +
      " · " +
      data.ev +
      " EV";
  };
  $("reset").onclick = () => {
    version++;
    if (!timer) $("delay").value = "0";
    if (!$("saved").hidden) $("pin").click();
    $("target").value = "30";
    $("message").textContent = timer
      ? "Calculator reset. The active timer is unchanged."
      : "Example settings restored.";
    load("coast");
  };
  function enableAudio() {
    if (!$("sound").checked) return;
    try {
      audio ??= new AudioContext();
      audio.resume().catch(() => {
        $("message").textContent = "Audio unavailable. Follow the visual countdown.";
      });
    } catch {
      $("message").textContent = "Audio unavailable. Follow the visual countdown.";
    }
  }
  function beep(high) {
    if (!audio || !$("sound").checked) return;
    const osc = audio.createOscillator(),
      gain = audio.createGain(),
      t = audio.currentTime;
    osc.frequency.value = high ? 1040 : 660;
    gain.gain.setValueAtTime(0.13, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.56);
  }
  $("sound").onchange = enableAudio;
  function stop() {
    clearInterval(interval);
    timer = null;
    $("timer").classList.remove("nd-running");
    idle();
  }
  function tick() {
    if (!timer) return;
    const x = E.timer(timer.seconds, timer.delay, timer.start, Date.now());
    if (x.phase === "finished") {
      stop();
      beep(true);
      $("phase").textContent = "Time up · Close shutter";
      $("progress").value = 1;
      $("clock").textContent = E.clock(0);
      return;
    }
    if (timer.phase !== x.phase) {
      timer.phase = x.phase;
      $("phase").textContent = x.phase === "delay" ? "Get ready" : "Exposing · " + E.display(timer.seconds);
      if (x.phase === "running") beep(false);
    }
    $("clock").textContent = E.clock(Math.max(0.1, x.left));
    $("progress").value = Math.max(0, x.progress);
  }
  $("start").onclick = () => {
    if (timer || !result || result.seconds < 1 || result.seconds > 86400) return;
    enableAudio();
    timer = { start: Date.now(), seconds: result.seconds, delay: +$("delay").value };
    $("start").disabled = true;
    $("stop").disabled = false;
    $("delay").disabled = true;
    $("timer").classList.add("nd-running");
    interval = setInterval(tick, 60);
    tick();
  };
  $("stop").onclick = stop;
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) tick();
  });
  function save(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $("csv").onclick = () => {
    const lines = rows.map((x) =>
      [
        E.parse(data.base),
        data.fromN,
        data.fromISO,
        data.toN,
        data.toISO,
        data.ev,
        x.n,
        x.f,
        x.d,
        x.t,
        x.s,
      ].join(","),
    );
    save(
      new Blob(
        [
          "Base shutter seconds,Base f-number,Base ISO,Final f-number,Final ISO,EV adjustment,Stops,Factor,Optical density,Transmission percent,Shutter seconds\r\n" +
            lines.join("\r\n"),
        ],
        { type: "text/csv" },
      ),
      "nd-filter-chart.csv",
    );
  };
  $("download").onclick = () => {
    const c = document.createElement("canvas");
    c.width = 1440;
    c.height = 1100;
    const g = c.getContext("2d");
    function write(s, x, y, size, color = "#ffffff", max = 1300) {
      g.fillStyle = color;
      g.font = "600 " + size + "px system-ui";
      g.fillText(s, x, y, max);
    }
    g.fillStyle = "#102c3d";
    g.fillRect(0, 0, c.width, c.height);
    write("PhotoZone Graphy   /   Long exposure", 70, 92, 40, "#a2efd9");
    write(E.display(result.seconds), 70, 230, 100);
    write("Test   " + data.base + " s   ·   f/" + data.fromN + "   ·   ISO " + data.fromISO, 70, 322, 38);
    write(
      "Final   f/" +
        data.toN +
        "   ·   ISO " +
        data.toISO +
        "   ·   " +
        round(result.filter) +
        " stops   ·   " +
        data.ev +
        " EV",
      70,
      394,
      38,
    );
    write("Filter stops", 70, 508, 34, "#a2efd9");
    write("Shutter time", 720, 508, 34, "#a2efd9");
    [3, 6, 8, 10, 12, 15].forEach((n, i) => {
      write(n, 70, 584 + 75 * i, 38);
      write(E.display(result.unfiltered * 2 ** n), 720, 584 + 75 * i, 38);
    });
    write("Comparison rows replace the full stack. Light assumed constant.", 70, 1040, 32, "#b9cdda");
    c.toBlob((blob) => {
      if (blob) save(blob, "long-exposure.png");
    });
  };
  $("print").onclick = () => window.print();
  async function open(file) {
    if (!file) return;
    const ticket = ++version;
    try {
      if (file.size > 64000000) {
        $("message").textContent = "Choose a photo up to 64 MB.";
        return;
      }
      $("message").textContent = "Reading photo settings locally…";
      const bytes = await file.arrayBuffer();
      if (ticket !== version) return;
      const tags = ExifReader.load(bytes, { expanded: true });
      const { shutter, n, iso } = E.settings(tags.exif);
      const found = [];
      if (shutter) {
        const d = 1 / shutter;
        $("base").value =
          d > 1 && Math.abs(d - Math.round(d)) < 1e-8
            ? "1/" + Math.round(d)
            : String(+shutter.toPrecision(12));
        found.push("shutter");
      }
      if (n) {
        $("fromN").value = n;
        found.push("aperture");
      }
      if (iso) {
        $("fromISO").value = iso;
        found.push("ISO");
      }
      if (!found.length) throw Error();
      change();
      $("message").textContent =
        "Read " + found.join(", ") + ". Other settings remain unchanged. Check the test shot before timing.";
    } catch {
      if (ticket === version)
        $("message").textContent =
          "No usable EXIF found. Try an original camera JPEG or enter the test settings manually.";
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
  load("coast");
})();
