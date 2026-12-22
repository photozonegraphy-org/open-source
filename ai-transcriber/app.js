"use strict";
function speechWorker() {
  let asr;
  self.onmessage = async ({ data: { samples, model, vendor, cache } }) => {
    try {
      if (!asr) {
        const { pipeline, env } = await import(vendor + "transformers.min.js");
        env.allowLocalModels = false;
        env.useBrowserCache = false;
        env.backends.onnx.wasm.wasmPaths = vendor;
        env.backends.onnx.wasm.numThreads = 1;
        let cached = true;
        try {
          const store = await caches.open(cache);
          env.useCustomCache = true;
          env.customCache = {
            match: async (u) => {
              try {
                return await store.match(new URL(u, self.location.origin + "/").href);
              } catch {
                cached = false;
              }
            },
            put: async (u, r) => {
              try {
                await store.put(new URL(u, self.location.origin + "/").href, r);
              } catch {
                cached = false;
              }
            },
          };
        } catch {
          cached = false;
        }
        let last = 0;
        const sizes = new Map();
        asr = await pipeline("automatic-speech-recognition", "onnx-community/" + model.id, {
          revision: model.rev,
          device: "wasm",
          dtype: "q8",
          progress_callback: (e) => {
            if (e.status === "progress" && e.loaded) {
              sizes.set(e.file, e.loaded);
              const percent = Math.min(
                100,
                Math.floor(([...sizes.values()].reduce((a, b) => a + b, 0) * 100) / model.bytes),
              );
              if (percent > last) {
                last = percent;
                postMessage({ percent });
              }
            }
          },
        });
        postMessage({ ready: true, cached });
      }
      const data = await asr(samples, { return_timestamps: true, do_sample: false, max_new_tokens: 380 });
      postMessage({ data });
    } catch (e) {
      postMessage({ error: String(e.message || e).slice(0, 180) });
    }
  };
}
(() => {
  const F = Transcriber,
    S = Subtitles,
    $ = (id) => document.getElementById("tr-" + id);
  const vendor = new URL("../certificate-maker/vendor/", document.currentScript.src).href;
  const cache = "pz-transcriber-v1",
    audio = $("audio"),
    canvas = $("canvas"),
    g = canvas.getContext("2d");
  const bound = F.clamp,
    clock = (t) => S.clock(Math.round(t)).replace(/^00:/, "");
  const el = (tag, cls, text = "") => {
    const n = document.createElement(tag);
    n.className = cls;
    n.textContent = text;
    return n;
  };
  const info = (s, bad = false) => {
    $("message").textContent = s;
    $("message").classList.toggle("tr-bad", bad);
  };
  const model = () => F.models[$("model").selectedIndex];
  let samples = null,
    duration = 0,
    name = "",
    url = null,
    peaks = [],
    phase = "",
    rec = null,
    cues = [],
    history = [],
    future = [],
    page = 0,
    review = false,
    until = 0,
    anim = 0;
  let worker = null,
    ready = false,
    job = null,
    watch = 0;
  const now = () => bound(Math.round(audio.currentTime * 1000), 0, duration);
  const range = () => [$("from"), $("to")].map((e) => Math.round(e.valueAsNumber * 1000));
  function matches() {
    const query = $("query").value.trim().toLowerCase();
    return cues
      .map((_, i) => i)
      .filter((i) => (!review || F.flags(cues[i]).length) && cues[i].text.toLowerCase().includes(query));
  }
  function controls() {
    const lock = !!phase;
    for (const n of document.querySelectorAll("#lm button,#lm input,#lm textarea,#lm select")) n.disabled = lock;
    $("record").hidden = phase === "recording";
    $("stop").hidden = phase !== "recording";
    $("stop").disabled = false;
    $("cancel").hidden = phase !== "transcribing";
    $("cancel").disabled = false;
    $("progress").hidden = phase !== "transcribing";
    $("run").textContent = phase === "transcribing" ? "Transcribing…" : "Transcribe";
    $("review").setAttribute("aria-pressed", String(review));
    $("drop").hidden = !!samples || phase === "recording";
    $("seek").hidden = !samples;
    $("play").textContent = audio.paused ? "Play" : "Pause";
    $("modelInfo").textContent =
      (model() === F.models[0]
        ? "Fastest option for clear voice notes."
        : "Larger model for harder recordings.") + " About 23 MB extra for the runtime on first use.";
    if (lock) return;
    for (const id of [
      "play",
      "prev",
      "next",
      "seek",
      "wav",
      "clear",
      "boost",
      "gate",
      "from",
      "to",
      "all",
      "in",
      "out",
      "run",
      "add",
      "speed",
    ])
      $(id).disabled = !samples;
    for (const id of ["download", "copy", "format"]) $(id).disabled = !cues.length;
    $("unload").disabled = !worker;
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    $("earlier").disabled = page === 0;
    $("later").disabled = (page + 1) * 25 >= matches().length;
    for (const n of $("list").querySelectorAll("[data-last]")) n.disabled = true;
  }
  function summarize() {
    const words = cues.reduce((n, c) => n + (c.text.trim() ? c.text.trim().split(/\s+/).length : 0), 0);
    $("stats").textContent = words + " words · " + cues.filter((c) => F.flags(c).length).length + " to review";
  }
  function analyze() {
    peaks = [];
    if (!samples) return;
    const step = Math.max(1, Math.ceil(samples.length / 600));
    for (let i = 0; i < samples.length; i += step) {
      let max = 0;
      for (let j = i; j < Math.min(samples.length, i + step); j++) max = Math.max(max, Math.abs(samples[j]));
      peaks.push(max);
    }
  }
  function paint() {
    const t = now(),
      w = canvas.width,
      h = canvas.height;
    $("clock").textContent = clock(t) + " / " + clock(duration);
    $("seek").value = t;
    if (!samples) {
      g.clearRect(0, 0, w, h);
      return;
    }
    const x = (n) => Math.round((n * w) / duration),
      [a, b] = range();
    g.fillStyle = "#122534";
    g.fillRect(0, 0, w, h);
    if (b > a) {
      g.fillStyle = "#1b3f4b";
      g.fillRect(x(a), 0, x(b) - x(a), h);
    }
    for (const [i, p] of peaks.entries()) {
      const left = Math.floor((i * w) / peaks.length),
        v = Math.max(1, Math.sqrt(p) * h * 0.41);
      g.fillStyle = left <= x(t) ? "#6ee4c7" : "#a1c4d7";
      g.fillRect(left, h * 0.46 - v, 2, 2 * v);
    }
    g.fillStyle = "#93e5ce";
    for (const c of cues) g.fillRect(x(c.start), h - 18, Math.max(1, x(c.end) - x(c.start) - 4), 10);
    g.fillStyle = "#ffe49e";
    g.fillRect(x(t) - 2, 0, 4, h);
    for (const n of $("list").querySelectorAll("[data-i]")) {
      const c = cues[n.dataset.i];
      n.classList.toggle("tr-active", !!c && c.start <= t && t < c.end);
    }
  }
  function pause() {
    cancelAnimationFrame(anim);
    audio.pause();
    until = 0;
    $("play").textContent = "Play";
  }
  function seek(t) {
    pause();
    audio.currentTime = bound(t, 0, duration) / 1000;
    paint();
  }
  function play(end = 0) {
    if (now() >= duration - 1) seek(0);
    until = end;
    audio.play().catch((e) => {
      if (e.name !== "AbortError") info("Playback unavailable. Try opening the recording again.", true);
    });
  }
  audio.onplay = () => {
    $("play").textContent = "Pause";
    cancelAnimationFrame(anim);
    function tick() {
      if (until && now() >= until) {
        seek(until);
        return;
      }
      paint();
      if (!audio.paused) anim = requestAnimationFrame(tick);
    }
    tick();
  };
  audio.onended = () => {
    pause();
    paint();
  };
  $("play").onclick = () => (audio.paused ? play() : pause());
  $("prev").onclick = () => seek(now() - 5000);
  $("next").onclick = () => seek(now() + 5000);
  $("speed").onchange = () => (audio.playbackRate = +$("speed").value);
  $("seek").oninput = (e) => seek(+e.target.value);
  $("from").oninput = $("to").oninput = paint;
  $("all").onclick = () => {
    $("from").value = 0;
    $("to").value = duration / 1000;
    paint();
  };
  $("in").onclick = () => {
    $("from").value = now() / 1000;
    paint();
  };
  $("out").onclick = () => {
    $("to").value = now() / 1000;
    paint();
  };
  function reset() {
    pause();
    audio.removeAttribute("src");
    audio.load();
    if (url) URL.revokeObjectURL(url);
    samples = url = null;
    name = "";
    duration = 0;
    peaks = [];
    cues = [];
    history = [];
    future = [];
    $("name").textContent = "No recording selected";
    $("to").value = "";
    $("from").value = 0;
    resetFilter();
    render();
  }
  function confirmReplace() {
    return !cues.length || confirm("Replace this transcript? Save a copy first if you need it.");
  }
  async function open(file, recorded = false) {
    if (!file || phase || (!recorded && !confirmReplace())) return;
    pause();
    phase = "decoding";
    controls();
    info("Reading the audio track…");
    try {
      if (!file.size || file.size > 150 * 1024 ** 2) throw Error("Choose a nonempty file up to 150 MiB.");
      const ctx = new OfflineAudioContext(1, 1, F.rate);
      const decoded = await ctx.decodeAudioData(await file.arrayBuffer()).catch(() => null);
      if (!decoded || decoded.duration < 0.15)
        throw Error("No playable audio. Try a WAV or MP3 with at least 0.15 seconds of sound.");
      if (decoded.duration > 1200) throw Error("Choose a recording up to 20 minutes long.");
      const data = new Float32Array(decoded.length);
      for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
        const channel = decoded.getChannelData(ch);
        for (let i = 0; i < data.length; i++) data[i] += channel[i] / decoded.numberOfChannels;
      }
      const source = URL.createObjectURL(new Blob([F.wav(data)], { type: "audio/wav" }));
      reset();
      url = source;
      audio.src = url;
      audio.playbackRate = +$("speed").value;
      samples = data;
      duration = Math.floor(samples.length / 16);
      name =
        file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[^\p{L}\p{N}_-]/gu, "_")
          .slice(0, 80) || "recording";
      $("name").textContent = file.name;
      $("to").value = duration / 1000;
      $("seek").max = duration;
      $("from").max = $("to").max = duration / 1000;
      analyze();
      info("Audio ready · " + clock(duration) + " · Play to check the sound or press Transcribe.");
    } catch (e) {
      info(e.message, true);
    } finally {
      phase = "";
      render();
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    open(f);
  };
  $("clear").onclick = () => {
    if (!confirmReplace()) return;
    reset();
    info("Recording and transcript cleared.");
  };
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      $("wave").classList.add("tr-hover");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) $("wave").classList.remove("tr-hover");
  });
  document.addEventListener("drop", (e) => {
    $("wave").classList.remove("tr-hover");
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    if (!phase) open(e.dataTransfer.files[0]);
  });
  function stopMic() {
    if (rec && rec.state !== "inactive") rec.stop();
  }
  $("stop").onclick = stopMic;
  $("record").onclick = async () => {
    if (!confirmReplace()) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      return info("Microphone recording needs HTTPS or localhost and a compatible browser.", true);
    pause();
    phase = "requesting";
    controls();
    info("Allow microphone access to record.");
    let stream, timer;
    const release = () => {
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
      rec = null;
      phase = "";
      controls();
    };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      rec = new MediaRecorder(stream);
      const pieces = [],
        started = Date.now(),
        mime = rec.mimeType;
      let failed = false;
      rec.ondataavailable = (e) => {
        if (e.data.size) pieces.push(e.data);
      };
      rec.onerror = () => {
        failed = true;
        release();
        info("Recording interrupted. Try another input.", true);
      };
      rec.onstop = () => {
        if (failed) return;
        release();
        open(new File(pieces, "Voice note." + (mime.includes("mp4") ? "m4a" : "webm"), { type: mime }), true);
      };
      rec.start(1000);
      phase = "recording";
      controls();
      timer = setInterval(() => {
        const elapsed = Date.now() - started;
        info("Recording · " + clock(elapsed) + " · Stops automatically before 20 minutes.");
        if (elapsed >= 1198000) stopMic();
      }, 250);
    } catch {
      release();
      info("Microphone unavailable. Check input permissions or open a file.", true);
    }
  };

  function resetFilter(i = 0) {
    $("query").value = "";
    review = false;
    page = Math.floor(Math.max(0, i) / 25);
  }
  function remember() {
    history.push(JSON.stringify(cues));
    while (history.length > 60 || history.reduce((n, s) => n + s.length, 0) > 4000000) history.shift();
    future = [];
  }
  function edit(next, i = 0) {
    F.validate(next, duration);
    remember();
    cues = next;
    resetFilter(i);
    render();
    info("Transcript updated. Undo to revert.");
  }
  function revert(a, b) {
    if (!a.length) return;
    b.push(JSON.stringify(cues));
    cues = JSON.parse(a.pop());
    resetFilter();
    render();
    info("Transcript restored.");
  }
  function attempt(fn) {
    try {
      fn();
    } catch (e) {
      info(e.message, true);
    }
  }
  function render() {
    const ids = matches();
    page = bound(page, 0, Math.max(0, Math.ceil(ids.length / 25) - 1));
    $("pages").hidden = ids.length <= 25;
    $("count").textContent = "Page " + (page + 1) + " of " + Math.ceil(ids.length / 25);
    const list = $("list");
    list.replaceChildren();
    if (!ids.length)
      list.append(
        el(
          "p",
          "tr-empty",
          cues.length
            ? "No matching segments."
            : "Timed text appears here. You can also add and edit lines manually.",
        ),
      );
    for (const i of ids.slice(page * 25, page * 25 + 25)) {
      const c = cues[i],
        row = el("div", "tr-segment"),
        bar = el("div", "tr-row"),
        body = el("textarea", "tr-text"),
        flag = el("span", "tr-flags", F.flags(c).join(" · "));
      row.dataset.i = i;
      function button(label, fn) {
        const b = el("button", "", label);
        b.setAttribute("aria-label", label + " · Segment " + (i + 1));
        b.onclick = () => attempt(fn);
        bar.append(b);
        return b;
      }
      button("▶ " + clock(c.start), () => {
        seek(Math.max(0, c.start - 150));
        play(Math.min(duration, c.end + 200));
      });
      for (const key of ["start", "end"]) {
        const input = el("input", "tr-time");
        input.type = "number";
        input.step = ".001";
        input.min = 0;
        input.max = duration / 1000;
        input.title = key === "start" ? "Start (seconds)" : "End (seconds)";
        input.setAttribute("aria-label", "Segment " + (i + 1) + " " + key + " in seconds");
        input.value = c[key] / 1000;
        input.onchange = () =>
          attempt(() => {
            const value = Math.round(input.valueAsNumber * 1000);
            input.value = c[key] / 1000;
            edit(
              cues.map((x) => (x === c ? { ...x, [key]: value } : x)),
              i,
            );
            seek(value);
          });
        bar.append(input);
      }
      button("Split", () =>
        edit(
          cues.flatMap((x) => (x === c ? F.split(c, now(), body.selectionStart) : [x])),
          i,
        ),
      );
      const merge = button("Merge", () => {
        const b = cues[i + 1];
        edit(
          [...cues.slice(0, i), { ...c, end: b.end, text: (c.text + " " + b.text).trim() }, ...cues.slice(i + 2)],
          i,
        );
      });
      if (i === cues.length - 1) merge.dataset.last = "true";
      button("Delete", () =>
        edit(
          cues.filter((x) => x !== c),
          i,
        ),
      );
      bar.append(flag);
      body.value = c.text;
      body.maxLength = 1000;
      body.rows = Math.min(7, Math.max(2, Math.ceil(c.text.length / 75)));
      body.dir = "auto";
      body.spellcheck = false;
      body.autocomplete = "off";
      body.setAttribute("aria-label", "Segment " + (i + 1) + " text");
      let typing = false;
      body.oninput = () => {
        if (!typing) {
          remember();
          typing = true;
        }
        c.text = body.value;
        flag.textContent = F.flags(c).join(" · ");
        summarize();
        $("undo").disabled = false;
        $("redo").disabled = true;
      };
      body.onblur = () => (typing = false);
      row.append(bar, body);
      list.append(row);
    }
    summarize();
    controls();
    paint();
  }
  $("add").onclick = () =>
    attempt(() => {
      const start = now();
      if (start >= duration || cues.some((c) => c.start <= start && start < c.end))
        throw Error("Seek to a gap, or split the current segment.");
      const end = Math.min(duration, start + 3000, cues.find((c) => c.start > start)?.start ?? duration);
      const item = { start, end, text: "" },
        next = [...cues, item].sort((a, b) => a.start - b.start),
        i = next.indexOf(item);
      edit(next, i);
      $("list")
        .querySelector('[data-i="' + i + '"] textarea')
        .focus();
    });
  $("query").oninput = () => {
    page = 0;
    render();
  };
  $("review").onclick = () => {
    page = 0;
    review = !review;
    render();
  };
  $("earlier").onclick = () => {
    page--;
    render();
  };
  $("later").onclick = () => {
    page++;
    render();
  };
  $("undo").onclick = () => revert(history, future);
  $("redo").onclick = () => revert(future, history);
  function unload() {
    clearTimeout(watch);
    worker?.terminate();
    worker = null;
    ready = false;
    if (job) {
      phase = "";
      job = null;
    }
    controls();
  }
  $("model").onchange = $("unload").onclick = () => {
    unload();
    info("Model unloaded. Press Transcribe to load the selected model.");
  };
  $("delete").onclick = async () => {
    unload();
    phase = "clearing";
    controls();
    try {
      await caches.delete(cache);
      $("cache").textContent = "Named cache removed on this site.";
      info("Model cache removed.");
    } catch {
      info("Cache unavailable. Check browser storage settings.", true);
    } finally {
      phase = "";
      controls();
    }
  };
  $("cancel").onclick = () => {
    unload();
    info("Canceled. The previous transcript is unchanged.");
  };
  function fail(error) {
    unload();
    info(error, true);
  }
  function waiting() {
    clearTimeout(watch);
    watch = setTimeout(() => fail("No response from the model. Check your connection or try Tiny."), 240000);
  }
  function step() {
    const { chunks, index } = job;
    const clip = F.clip(samples, chunks[index], $("boost").checked);
    info(
      ready
        ? "Transcribing section " + (index + 1) + " of " + chunks.length + "…"
        : "Loading " + model().name + " on this device…",
    );
    $("progress").value = (100 * index) / chunks.length;
    worker.postMessage({ samples: clip, model: model(), vendor, cache }, [clip.buffer]);
    waiting();
  }
  function receive({ data: d }) {
    if (!job) return;
    waiting();
    if (d.error) {
      fail("Recognition failed. Check the model download and available memory. Try Tiny or a shorter interval.");
      return;
    }
    if (d.percent !== undefined) {
      info("Reading " + model().name + " model · " + d.percent + "%");
      $("progress").value = d.percent;
      return;
    }
    if (d.ready) {
      ready = true;
      $("cache").textContent = d.cached
        ? "Model loaded. Your browser may cache it for reuse."
        : "Loaded without a full cache. The next session may need a new download.";
      info("Transcribing section 1 of " + job.chunks.length + "…");
      $("progress").value = 0;
      return;
    }
    if (!d.data) return;
    const { chunks, items, index, keep } = job;
    items.push(...F.segments(d.data, chunks[index]));
    if (++job.index < chunks.length) {
      step();
      return;
    }
    clearTimeout(watch);
    job = null;
    phase = "";
    controls();
    if (!items.length) {
      info("No speech recognized. Previous text is unchanged. Try another interval or model.", true);
      return;
    }
    const next = [...keep, ...items].sort((a, b) => a.start - b.start);
    edit(next, next.indexOf(items[0]));
    seek(items[0].start);
    info(
      "Added " +
        items.length +
        (items.length === 1 ? " segment" : " segments") +
        ". Replay to check names, numbers and timing.",
    );
  }
  $("run").onclick = () =>
    attempt(() => {
      const [a, b] = range();
      if (!(a >= 0 && b <= duration && b - a >= 150))
        throw Error("Select at least 0.15 seconds within this recording.");
      const chunks = F.regions(samples, a, b, numberGate());
      if (!chunks.length)
        throw Error("No sound above the silence threshold. Try Sensitive or check the recording.");
      const keep = cues.filter((c) => c.end <= a || c.start >= b);
      if (
        keep.length < cues.length &&
        !confirm("Replace " + (cues.length - keep.length) + " entire overlapping segments? You can undo this.")
      )
        return;
      pause();
      job = { chunks, index: 0, items: [], keep };
      phase = "transcribing";
      controls();
      try {
        if (!worker) {
          const path = URL.createObjectURL(
            new Blob(["(" + speechWorker.toString() + ")()"], { type: "text/javascript" }),
          );
          try {
            worker = new Worker(path);
          } finally {
            URL.revokeObjectURL(path);
          }
          const active = worker;
          worker.onmessage = (e) => {
            if (worker !== active) return;
            try {
              receive(e);
            } catch (error) {
              fail(error.message);
            }
          };
          worker.onerror = (e) => {
            e.preventDefault();
            if (worker === active) fail("Cannot run the model. Try a current desktop browser over HTTPS.");
          };
        }
        step();
      } catch (e) {
        fail("Unable to start recognition in this browser.");
      }
    });
  function numberGate() {
    return Number($("gate").value);
  }
  function exportText() {
    const kind = $("format").value;
    S.validate(cues);
    if (cues.some((c) => !S.clean(c.text))) throw Error("Fill or delete empty segments before export.");
    if (kind === "json") return JSON.stringify(cues, null, 2);
    if (kind === "timed") return cues.map((c) => "[" + S.clock(c.start) + "] " + c.text.trim()).join("\n");
    return S.serialize(cues, kind);
  }
  function download(href, ext) {
    const a = document.createElement("a");
    a.href = href;
    a.download = name + "." + ext;
    a.click();
  }
  $("download").onclick = () =>
    attempt(() => {
      const kind = $("format").value;
      const href = URL.createObjectURL(
        new Blob([exportText()], {
          type: kind === "json" ? "application/json" : kind === "vtt" ? "text/vtt" : "text/plain;charset=utf-8",
        }),
      );
      download(href, kind === "timed" ? "txt" : kind);
      setTimeout(() => URL.revokeObjectURL(href), 60000);
    });
  $("wav").onclick = () => download(url, "wav");
  $("copy").onclick = () =>
    attempt(() => {
      if (!navigator.clipboard) throw Error("Clipboard unavailable. Download a file instead.");
      navigator.clipboard.writeText(exportText()).then(
        () => info("Transcript copied."),
        () => info("Copy unavailable. Download instead.", true),
      );
    });
  window.addEventListener("pagehide", () => {
    stopMic();
    unload();
    pause();
  });
  render();
})();
