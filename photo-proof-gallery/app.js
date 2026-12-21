"use strict";
(() => {
  const base = new URL("../", document.currentScript.src),
    root = document.getElementById("lm"),
    $ = (id) => document.getElementById("pg-" + id);
  let items = [],
    review = null,
    demo = false,
    busy = false;
  const say = (msg, error = false) => {
    $("message").textContent = msg;
    $("message").classList.toggle("pg-error", error);
  };
  const bytes = () => items.reduce((sum, x) => sum + x.file.size, 0);
  const picks = () => items.filter((x) => review?.get(x.id)?.pick);
  const label = (item, i) => ($("names").checked ? item.name : "Photo " + String(i + 1).padStart(3, "0"));
  function details() {
    return {
      title: $("title").value.trim() || "Photo selection",
      brand: $("brand").value.trim(),
      instructions: $("desc").value.trim(),
      limit: +$("limit").value,
      fit: $("fit").value,
      dark: $("theme").value === "dark",
    };
  }
  function mark(canvas) {
    Proofs.paint(canvas.getContext("2d"), $("mark").value.trim(), $("place").value, +$("alpha").value / 100);
  }
  function settings(repaint) {
    const config = details();
    $("titleview").textContent = config.title;
    $("brandview").textContent = config.brand;
    $("descview").textContent = config.instructions;
    $("stage").classList.toggle("pg-dark", config.dark);
    $("grid").style.setProperty("--fit", config.fit);
    $("opacity").textContent = $("alpha").value + "%";
    $("percent").textContent = $("quality").value + "%";
    if (repaint)
      for (const [i, card] of [...$("grid").children].entries()) {
        const canvas = card.querySelector("canvas"),
          item = items[i];
        canvas.getContext("2d").drawImage(item.thumb, 0, 0);
        mark(canvas);
        card.querySelector("b").textContent = label(item, i);
      }
  }
  function render() {
    const count = items.length;
    $("summary").textContent =
      count +
      " photo" +
      (count === 1 ? "" : "s") +
      " · " +
      (bytes() / 1e6).toFixed(1) +
      " MB" +
      (demo ? " · Example" : "");
    for (const key of ["preview", "clear", "download", "import"]) $(key).disabled = !count;
    $("sort").disabled = count < 2;
    $("demo").disabled = !!count && !demo;
    $("drop").hidden = !!count;
    $("csv").disabled = !review;
    $("zip").disabled = !picks().length;
    $("report").textContent = review
      ? picks().length + " of " + count + " picked. Feedback appears below each photo."
      : "";
    $("onlyrow").hidden = !review;
    if (!review) $("only").checked = false;
    $("grid").replaceChildren();
    for (const [i, item] of items.entries()) {
      const reply = review?.get(item.id),
        card = document.createElement("article");
      card.hidden = $("only").checked && !reply?.pick;
      card.innerHTML =
        "<canvas></canvas><b></b><small></small><div></div><footer><button>←</button><button>→</button><button>Remove</button></footer>";
      const canvas = card.querySelector("canvas");
      canvas.width = item.thumb.width;
      canvas.height = item.thumb.height;
      card.querySelector("small").textContent = item.name + " · " + item.dim;
      if (reply) {
        card.classList.toggle("pg-picked", reply.pick);
        card.querySelector("div").textContent =
          (reply.pick ? "✓ Picked" : "Unpicked") +
          (reply.rating ? " · ★ " + reply.rating + "/5" : "") +
          (reply.note ? "\n" + reply.note : "");
      }
      for (const [k, button] of [...card.querySelectorAll("button")].entries()) {
        button.setAttribute("aria-label", ["Move earlier", "Move later", "Remove"][k] + " " + item.name);
        const j = i + (k ? 1 : -1);
        button.disabled = k !== 2 && (j < 0 || j >= count || $("only").checked);
        button.onclick = () => {
          if (k === 2) {
            if (!discard()) return;
            items.splice(i, 1);
            review = null;
            if (!items.length) demo = false;
          } else [items[i], items[j]] = [items[j], items[i]];
          render();
          say("Gallery updated.");
        };
      }
      $("grid").append(card);
    }
    settings(true);
  }
  function discard() {
    return !review || confirm("Changing the photo set will clear the imported feedback. Continue?");
  }
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function run(task) {
    if (busy) return;
    busy = true;
    const controls = [...root.children].filter((x) => x !== $("message") && x !== $("dialog"));
    for (const node of controls) node.inert = true;
    try {
      await task();
    } catch (err) {
      say(err.message || "Unable to process this file.", true);
    } finally {
      busy = false;
      for (const node of controls) node.inert = false;
    }
  }
  async function resize(file, edge) {
    const image = await createImageBitmap(file);
    try {
      const { width: w, height: h } = image;
      if (w * h > 40000000 || !w || !h) throw Error("Over 40 megapixels or empty image");
      const c = document.createElement("canvas");
      [c.width, c.height] = Proofs.size(w, h, edge);
      const ctx = c.getContext("2d", { alpha: false });
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, c.width, c.height);
      return { canvas: c, dim: w + " × " + h };
    } finally {
      image.close();
    }
  }
  async function add(files, example = false) {
    if (!files.length || !discard()) return;
    if (!crypto.subtle || !window.createImageBitmap)
      throw Error("Open this editor over HTTPS or localhost in a current browser.");
    const next = demo || example ? [] : items.slice(),
      start = next.length;
    let size = start ? bytes() : 0,
      skipped = 0;
    const problems = new Set();
    for (const [i, file] of files.entries()) {
      if (next.length >= 100) {
        skipped += files.length - i;
        problems.add("100 photo limit");
        break;
      }
      say("Reading photo " + (i + 1) + " of " + files.length + "…");
      try {
        if (file.size > 4e7 || size + file.size > 3e8) throw Error("40 MB per photo, 300 MB total");
        const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
        const signature = String.fromCharCode(...head);
        if (!(
          (head[0] === 255 && head[1] === 216 && head[2] === 255) ||
          (head[0] === 137 && signature.slice(1, 4) === "PNG") ||
          (signature.startsWith("RIFF") && signature.endsWith("WEBP"))
        ))
          throw Error("Unsupported format");
        const id = Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())),
          (v) => v.toString(16).padStart(2, "0"),
        ).join("");
        if (next.some((x) => x.id === id)) throw Error("Duplicate");
        const { canvas: thumb, dim } = await resize(file, 416);
        next.push({ id, name: file.name, file, thumb, dim });
        size += file.size;
      } catch (e) {
        skipped++;
        problems.add(e.name === "Error" ? e.message : "Unreadable photo");
      }
    }
    if (next.length > start) {
      items = next;
      review = null;
      demo = example;
      render();
    }
    say(
      "Added " +
        (next.length - start) +
        "." +
        (skipped
          ? " Skipped " + skipped + " (" + [...problems].join(", ") + ")."
          : " Use the arrows to change the order."),
      !!skipped,
    );
  }
  $("open").onclick = $("drop").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    run(() => add(files));
  };
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = (e) => {
    if (!root.contains(e.relatedTarget)) root.classList.remove("lm-drop");
  };
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    const files = [...e.dataTransfer.files];
    run(() => add(files));
  };
  $("demo").onclick = () =>
    run(async () => {
      say("Loading three sample photos…");
      const files = await Promise.all(
        [
          "saliency-map-generator/assets/lake.jpg",
          "sensor-dust-remover/assets/arch.jpg",
          "lens-correction/assets/station.jpg",
        ].map(async (path) => {
          const res = await fetch(new URL(path, base));
          if (!res.ok) throw Error("Examples unavailable. Try adding local photos.");
          return new File([await res.blob()], path.split("/").pop(), { type: "image/jpeg" });
        }),
      );
      await add(files, true);
    });
  $("clear").onclick = () => {
    if (discard()) {
      items = [];
      demo = false;
      review = null;
      render();
      say("Gallery cleared.");
    }
  };
  $("sort").onclick = () => {
    items.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    render();
  };
  $("settings").oninput = (e) =>
    settings(["pg-names", "pg-place", "pg-alpha", "pg-mark"].includes(e.target.id));
  $("only").onchange = render;
  async function build(preview) {
    if (!$("limit").reportValidity()) return;
    const data = { ...details(), photos: [] };
    let total = 0;
    for (const [i, item] of items.entries()) {
      say("Creating proof " + (i + 1) + " of " + items.length + "…");
      const { canvas } = await resize(item.file, +$("edge").value);
      mark(canvas);
      const src = canvas.toDataURL("image/jpeg", +$("quality").value / 100);
      canvas.width = 0;
      if (!src.startsWith("data:image/jpeg;")) throw Error("Unable to encode " + item.name);
      total += src.length;
      if (total > 8e7) throw Error("Over 80 MB. Reduce the long edge, quality or photo count.");
      data.photos.push({ id: item.id, label: label(item, i), src });
    }
    const html = proofDocument(data),
      file = new Blob([html], { type: "text/html;charset=utf-8" });
    if (file.size > 8e7) throw Error("Over 80 MB. Reduce proof size or quality.");
    if (preview) {
      $("frame").srcdoc = html;
      $("dialog").showModal();
    } else download(file, "photo-proofs.html");
    say(
      (file.size / 1e6).toFixed(2) +
        " MB gallery. " +
        (preview ? "Preview selections are temporary." : "Send the HTML file to your client."),
    );
  }
  $("preview").onclick = () => run(() => build(true));
  $("download").onclick = () => run(() => build(false));
  $("close").onclick = () => $("dialog").close();
  $("dialog").onclose = () => $("frame").removeAttribute("srcdoc");
  $("import").onclick = () => $("json").click();
  $("json").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file)
      run(async () => {
        if (file.size > 500000) throw Error("Choose a shortlist under 500 KB.");
        const state = Proofs.validate(
          await file.text(),
          items.map((x) => x.id),
        );
        review = state;
        $("only").checked = false;
        render();
        say("Shortlist matched to " + items.length + " photos.");
      });
  };
  $("csv").onclick = () =>
    download(new Blob([Proofs.csv(items, review)], { type: "text/csv;charset=utf-8" }), "proof-feedback.csv");
  $("zip").onclick = () =>
    run(async () => {
      const zip = new JSZip();
      picks().forEach((item, i) => zip.file(Proofs.filename(item.name, i), item.file));
      const file = await zip.generateAsync(
        { type: "blob", compression: "STORE", streamFiles: true },
        (info) => say("Packing originals… " + Math.round(info.percent) + "%"),
      );
      download(file, "client-picks.zip");
      say("Picked originals packaged with original metadata.");
    });
  render();
})();
