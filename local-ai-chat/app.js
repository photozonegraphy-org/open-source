"use strict";
// The website and standalone edition use the same worker and pinned model files.
// This function runs in a dedicated blob worker so the two origins can share the module.
function localChatWorker() {
  let pipe,
    lib,
    stop,
    working = false;
  const emit = (type, fields = {}) => self.postMessage({ type, ...fields });
  async function initialize({ vendor, model, cache }) {
    lib = await import(vendor + "transformers.min.js");
    const { pipeline, env } = lib;
    env.allowLocalModels = false;
    env.useBrowserCache = false;
    env.backends.onnx.wasm.wasmPaths = vendor;
    env.backends.onnx.wasm.numThreads = 1;
    let saved = true;
    try {
      const store = await caches.open(cache);
      env.useCustomCache = true;
      env.customCache = {
        match: async (u) => {
          try {
            return await store.match(new URL(u, self.location.origin + "/").href);
          } catch (e) {
            saved = false;
          }
        },
        put: async (u, r) => {
          try {
            await store.put(new URL(u, self.location.origin + "/").href, r);
          } catch (e) {
            saved = false;
          }
        },
      };
    } catch (e) {
      saved = false;
    }
    let last = -1;
    pipe = await pipeline("text-generation", "onnx-community/" + model.id, {
      revision: model.rev,
      dtype: "q8",
      device: "wasm",
      progress_callback: (e) => {
        if (e.status === "progress" && e.file?.endsWith(".onnx")) {
          const percent = Math.min(100, Math.floor((e.loaded * 100) / model.bytes));
          if (percent !== last) {
            last = percent;
            emit("progress", { percent });
          }
        }
      },
    });
    emit("ready", { saved });
  }
  async function reply({ messages, tokens }) {
    const tokenizer = pipe.tokenizer;
    const ctx = messages.map((m) => ({ ...m, content: m.content.replaceAll("<|", "< |") }));
    const count = () =>
      tokenizer.apply_chat_template(ctx, { tokenize: true, add_generation_prompt: true, return_tensor: false })
        .length;
    let omitted = 0;
    while (ctx.length > 2 && count() > 2048) {
      ctx.splice(1, 2);
      omitted++;
    }
    if (count() > 2048) {
      emit("long");
      return;
    }
    emit("context", { omitted });
    const single = /\b(?:one|1|single)[ -]sentence\b/i.test(ctx.at(-1).content);
    const segmenter =
      single && typeof Intl.Segmenter === "function"
        ? new Intl.Segmenter(undefined, { granularity: "sentence" })
        : null;
    function requested(s) {
      if (!single) return s;
      return segmenter
        ? segmenter.segment(s)[Symbol.iterator]().next().value?.segment || ""
        : s.split(/(?<=[.!?])\s/)[0];
    }
    let text = "";
    stop = new lib.InterruptableStoppingCriteria();
    const streamer = new lib.TextStreamer(tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: (part) => {
        if (part) {
          const next = requested(text + part);
          if (next !== text + part) stop.interrupt();
          if (next.length > text.length) emit("chunk", { part: next.slice(text.length) });
          text = next;
        }
      },
    });
    const output = await pipe(ctx, {
      max_new_tokens: tokens,
      do_sample: false,
      repetition_penalty: 1.08,
      streamer,
      return_full_text: false,
      stopping_criteria: [stop],
    });
    const generated = output[0].generated_text;
    const final = typeof generated === "string" ? generated : generated?.at(-1)?.content;
    const answer = requested(final || text).trim();
    emit("done", { answer, limited: tokenizer.encode(answer).length >= tokens - 2 });
  }
  self.onmessage = async ({ data }) => {
    if (data.type === "stop") {
      stop?.interrupt();
      return;
    }
    if (working) return;
    working = true;
    try {
      if (data.type === "load") await initialize(data);
      else await reply(data);
    } catch (e) {
      emit("failed", { reason: String(e?.message || e).slice(0, 240) });
    } finally {
      working = false;
      stop = null;
    }
  };
}
(() => {
  const F = PhotoZoneChat,
    $ = (id) => document.getElementById("ac-" + id);
  const base = new URL("../certificate-maker/vendor/", document.currentScript.src).href;
  const stream = $("stream"),
    question = $("question"),
    thread = $("thread"),
    notes = $("notes");
  const turns = [];
  let worker = null,
    phase = "idle",
    strict = false,
    current = null,
    timer,
    queued = "",
    fileRev = 0;
  const model = () => F.models[$("model").selectedIndex];
  const show = (id, s, err = false) => {
    $(id).textContent = s;
    $(id).classList.toggle("ac-error", err);
  };
  const tell = (s, err) => show("feedback", s, err);
  const status = (s, err) => show("status", s, err);
  const bottom = () => (stream.scrollTop = stream.scrollHeight);
  function update() {
    const loading = phase === "loading",
      running = phase === "running",
      locked = loading || running || phase === "clearing";
    const m = model();
    show(
      "state",
      {
        idle: "Local tools ready",
        loading: "Loading model",
        ready: "Model ready",
        running: "Replying",
        clearing: "Removing files",
      }[phase],
    );
    $("dot").classList.toggle("ready", phase === "ready" || running);
    show("details", phase === "idle" ? "No model loaded" : m.label + " · CPU");
    $("model").disabled = phase !== "idle";
    $("load").disabled = locked;
    $("load").textContent =
      phase === "ready"
        ? "Unload model"
        : loading
          ? "Loading…"
          : (queued ? "Load & send · " : "Load model · ") + m.size;
    $("forget").disabled = locked;
    $("spec").textContent =
      m.label +
      " Instruct · " +
      (m === F.models[0]
        ? "For short everyday tasks. Start here if memory is limited."
        : "More capacity for longer explanations. Uses substantially more working memory.");
    $("progress").hidden = !loading;
    $("stop").hidden = !loading && !running;
    $("stop").textContent = loading ? "Cancel download" : "Stop";
    $("send").disabled = locked || !question.value.trim();
    $("send").firstChild.textContent = strict ? "Search " : "Send ";
    $("clear").disabled = locked || !(turns.length || notes.value || question.value);
    $("export").disabled = locked || turns.length === 0;
    $("welcome").hidden = !!turns.length || strict;
    $("source").hidden = !strict;
    $("chat").setAttribute("aria-pressed", String(!strict));
    $("notesTab").setAttribute("aria-pressed", String(strict));
    show("mode", strict ? "Keyword search · Exact excerpts" : "Local replies · No web browsing");
    question.placeholder = strict ? "Search for words in your notes…" : "Ask a question or describe a task…";
    question.readOnly = locked;
    show("count", question.value.length.toLocaleString("en-US") + " / 4,800");
    for (const id of ["chat", "notesTab", "style", "length", "import", "sample", "reset"])
      $(id).disabled = locked;
    for (const button of document.querySelectorAll("#ac-starters button,#ac-thread button"))
      button.disabled = locked;
  }
  function setMode(toNotes) {
    strict = toNotes;
    queued = "";
    tell(
      strict
        ? "Only matching lines from your notes are shown. Check the surrounding text."
        : "AI can be wrong. Verify important facts with a reliable source.",
    );
    update();
  }
  const node = (tag, cls, text = "") => {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    return el;
  };
  function startTurn(q, source) {
    const t = { question: q, source, text: "", complete: false };
    const row = node("div", "ac-turn"),
      ask = node("div", "ac-q", q),
      meta = node("div", "ac-meta"),
      who = node("span", "", source),
      answer = node("div", "ac-a"),
      detail = node("p", "");
    ask.dir = answer.dir = "auto";
    const action = (name, fn) => {
      const b = node("button", "", name);
      b.type = "button";
      b.onclick = fn;
      meta.append(b);
    };
    meta.append(who);
    action("Edit question", () => {
      setMode(t.source === "Notes only");
      question.value = t.question;
      update();
      question.focus();
    });
    action("Copy", async () => {
      try {
        await navigator.clipboard.writeText(t.text);
        tell("Copied reply.");
      } catch {
        tell("Select the text and copy it manually.", true);
      }
    });
    row.append(ask, meta, answer, detail);
    thread.append(row);
    current = { t, answer, detail, who };
    turns.push(t);
    question.value = "";
    queued = "";
    update();
    bottom();
  }
  function finish(text, info = "", complete = true) {
    const { t, answer, detail } = current;
    t.text = text;
    t.complete = complete;
    answer.textContent = text;
    detail.textContent = info;
    current = null;
    if (phase === "running") phase = worker ? "ready" : "idle";
    clearTimeout(timer);
    update();
    if (stream.scrollHeight - stream.clientHeight - stream.scrollTop < 200 || !t.source.startsWith("Qwen"))
      bottom();
    tell(
      complete
        ? "Reply ready. " + (info || "Check important details before use.")
        : "Reply interrupted. Edit the question to try again.",
      !complete,
    );
  }
  function unload() {
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
    phase = "idle";
    queued = "";
    update();
  }
  function fail(reason) {
    const running = !!current;
    const message = /memory|allocation|buffer/i.test(reason)
      ? "Memory unavailable. Close other apps or try Quick."
      : "The model could not run. Check your connection, storage and browser support. Try Quick or reload.";
    unload();
    if (running) finish(current.t.text || "No answer generated.", message, false);
    status(message, true);
    tell(message, true);
  }
  function watch(ms) {
    clearTimeout(timer);
    timer = setTimeout(() => fail("timeout"), ms);
  }
  function receive({ data: d }) {
    if (d.type === "failed") {
      fail(d.reason);
      return;
    }
    if (d.type === "progress") {
      watch(240000);
      $("progress").value = d.percent;
      status(d.percent === 100 ? "Preparing the model in memory…" : "Reading model files · " + d.percent + "%");
    }
    if (d.type === "ready") {
      clearTimeout(timer);
      phase = "ready";
      status(
        d.saved
          ? "Ready. Model files available in this browser cache."
          : "Ready. Storage limited, so a later load may download files again.",
      );
      const pending = queued;
      queued = "";
      update();
      if (pending && pending === question.value.trim()) send();
      else tell("Model ready. Ask a question below.");
      return;
    }
    if (!current) return;
    const { t, answer, detail } = current;
    watch(180000);
    if (d.type === "long") {
      question.value = t.question;
      finish("Your message exceeds the context limit. Try a shorter one.", "", false);
    }
    if (d.type === "context") {
      if (d.omitted || turns.filter((x) => x.complete && x.source !== "Notes only").length > 6)
        detail.textContent = "Only recent turns fit in this reply.";
    }
    if (d.type === "chunk") {
      const follow = stream.scrollHeight - stream.clientHeight - stream.scrollTop < 110;
      t.text += d.part;
      answer.textContent = t.text;
      if (follow) bottom();
    }
    if (d.type === "done") {
      const info = [
        detail.textContent,
        d.limited ? "Reply limit reached. Choose a longer reply or ask to continue." : "",
      ]
        .filter(Boolean)
        .join(" ");
      finish(d.answer || "No text returned. Try a shorter question.", info, !!d.answer);
    }
  }
  function load() {
    if (phase === "ready") {
      unload();
      status("Model unloaded. Chat history is still in this tab.");
      return;
    }
    if (phase !== "idle") return;
    phase = "loading";
    $("progress").removeAttribute("value");
    status("Starting local engine…");
    tell("Loading " + model().label + ". Keep this tab open.");
    update();
    try {
      const url = URL.createObjectURL(
        new Blob(["(" + localChatWorker.toString() + ")()"], { type: "text/javascript" }),
      );
      try {
        worker = new Worker(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      const active = worker;
      worker.onmessage = (e) => {
        if (worker === active) receive(e);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        if (worker === active) fail(e.message);
      };
      worker.postMessage({ type: "load", model: model(), vendor: base, cache: F.cache });
      watch(240000);
    } catch (e) {
      fail(e.message);
    }
  }
  function send() {
    if (!["ready", "idle"].includes(phase)) return;
    const q = question.value.trim();
    if (!q) return;
    if (turns.length >= 150) {
      tell("Save this conversation and start a new chat after 150 turns.", true);
      return;
    }
    if (strict && !notes.value.trim()) {
      tell("Paste notes or open a text file before searching.", true);
      notes.focus();
      return;
    }
    const direct = strict ? F.notes(notes.value, q) : F.quick(q);
    if (direct) {
      startTurn(q, direct.source);
      finish(direct.text, strict ? "Results reflect the notes at the time of search." : "");
      return;
    }
    if (!worker) {
      queued = q;
      update();
      tell(
        "For this question choose Load & send. The first load downloads about " +
          model().size +
          " from Hugging Face and PhotoZone.",
      );
      $("load").focus();
      return;
    }
    const messages = F.context(turns, q, $("style").value);
    phase = "running";
    startTurn(q, model().label + " · AI response");
    tell("Generating on this device…");
    current.answer.textContent = "Thinking…";
    watch(180000);
    worker.postMessage({ type: "reply", messages, tokens: +$("length").value });
  }

  $("stop").onclick = () => {
    if (phase === "loading") {
      unload();
      status("Download canceled.");
      tell("Your draft is still here.");
      return;
    }
    if (current) {
      unload();
      finish(current.t.text || "Stopped before the first word.", "Stopped. Model unloaded.", false);
      status("Model unloaded to stop generation immediately.");
    }
  };
  $("forget").onclick = async () => {
    unload();
    phase = "clearing";
    update();
    try {
      await caches.delete(F.cache);
      status("Removed this tool’s cached models from this site.");
    } catch {
      status("Cache unavailable. Check browser storage settings.", true);
    } finally {
      phase = "idle";
      update();
    }
  };
  $("load").onclick = load;
  $("model").onchange = () => {
    queued = "";
    status("Press Load to use this model.");
    update();
  };
  $("chat").onclick = () => setMode(false);
  $("notesTab").onclick = () => setMode(true);
  $("form").onsubmit = (e) => {
    e.preventDefault();
    send();
  };
  question.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    }
  };
  question.oninput = () => {
    queued = "";
    update();
  };
  function draft(text) {
    question.value = text;
    queued = "";
    update();
    question.focus();
  }
  document.querySelectorAll("#ac-starters [data-text]").forEach((b) => (b.onclick = () => draft(b.dataset.text)));
  function countNotes() {
    show(
      "sourceStatus",
      notes.value.length
        ? notes.value.split(/\r\n?|\n/).length + " lines · " + notes.value.length.toLocaleString() + " characters"
        : "Paste text or import up to 100,000 characters.",
    );
    update();
  }
  notes.oninput = () => {
    fileRev++;
    countNotes();
  };
  $("try").onclick = $("sample").onclick = () => {
    if (notes.value && !confirm("Replace the current notes with a sample brief?")) return;
    fileRev++;
    setMode(true);
    notes.value =
      "Portrait session brief\nMeet at the north entrance at 8 am.\nDeliver five edited portraits by Friday, 12 June.\nPrepare both color and monochrome copies.";
    countNotes();
    draft("Deliver portraits");
  };
  $("reset").onclick = () => {
    fileRev++;
    notes.value = "";
    countNotes();
    show("sourceStatus", "Notes cleared. Use New chat to remove previous excerpts too.");
  };
  $("import").onclick = () => $("file").click();
  $("file").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const id = ++fileRev;
    try {
      if (file.size > 400000 || !/\.(txt|md)$/i.test(file.name)) throw Error();
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (id !== fileRev) return;
      if (text.length > 100000 || !text.trim() || text.includes("\0")) throw Error();
      notes.value = text;
      countNotes();
    } catch {
      if (id === fileRev)
        show("sourceStatus", "Choose a nonempty UTF-8 TXT or MD file up to 100,000 characters.", true);
    }
  };
  $("clear").onclick = () => {
    if (!confirm("Clear the conversation, message draft and notes in this tab?")) return;
    fileRev++;
    thread.replaceChildren();
    turns.length = 0;
    notes.value = question.value = "";
    countNotes();
    setMode(false);
  };
  $("export").onclick = () => {
    const text = turns
      .map((t) => "You\n" + t.question + "\n\n" + t.source + (t.complete ? "" : " (interrupted)") + "\n" + t.text)
      .join("\n\n──────────\n\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.download = "photozone-chat.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  window.addEventListener("pagehide", () => {
    if (worker) {
      unload();
      if (current) finish(current.t.text || "Interrupted.", "", false);
      status("Model unloaded.");
    }
  });
  update();
})();
