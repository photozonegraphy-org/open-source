/* PhotoZone Link & QR Checker | MIT */
(() => {
  "use strict";
  const $ = (id) => document.getElementById("lc-" + id);
  const address = $("address"),
    expected = $("expected"),
    root = document.getElementById("lm");
  let version = 0,
    timer;
  function node(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }
  function status(text, error = false) {
    $("status").textContent = text;
    $("status").dataset.error = String(error);
  }
  function reset() {
    version++;
    clearTimeout(timer);
    $("results").hidden = true;
    $("empty").hidden = false;
    $("host").textContent = "Waiting for a link";
    $("match").textContent = "The hostname will appear as plain text.";
    for (const id of ["scheme", "port", "params", "tracking"]) $(id).textContent = "—";
    for (const id of ["reasons", "hosts", "verdict", "meta"]) $(id).replaceChildren();
    $("hostbox").dataset.level = "";
  }
  function clear() {
    reset();
    address.value = "";
    expected.value = "";
    $("sub").checked = false;
    $("file").value = "";
    status("Ready. No link will be opened.");
  }
  function show(report) {
    $("results").hidden = false;
    $("empty").hidden = true;
    $("hostbox").dataset.level = report.level;
    $("host").textContent = report.host;
    $("match").textContent = {
      exact: "Exact hostname match",
      subdomain: "Subdomain of " + report.target,
      mismatch: "Different from " + report.target,
      unchecked: "No expected hostname supplied",
    }[report.match];
    for (const id of ["scheme", "port", "params", "tracking"]) $(id).textContent = String(report[id]);
    $("verdict").textContent = {
      alert: "Stop and verify the address",
      review: "Review before proceeding",
      neutral: "No warning signs found in the address",
    }[report.level];
    for (const issue of report.issues) {
      const line = node("div", "");
      line.dataset.level = issue.level;
      line.append(node("strong", issue.title), node("p", issue.detail));
      $("reasons").append(line);
    }
    $("nested").hidden = !report.embedded.length;
    for (const item of report.embedded) {
      const line = node("div", "");
      line.append(
        node("small", "Level " + item.depth),
        node("strong", item.host),
        node("p", item.warnings.join(" · ") || "Same hostname"),
      );
      $("hosts").append(line);
    }
    $("meta").textContent =
      (report.fragment ? "Fragment present. " : "") +
      "The report omits paths, user information and parameter values.";
  }
  function run() {
    reset();
    try {
      show(PhotoZoneLinks.inspect(address.value, expected.value, $("sub").checked));
      status("Checked locally. No destination was contacted.");
      return true;
    } catch (e) {
      status(e.message, true);
      return false;
    }
  }
  function change() {
    reset();
    if (!address.value.trim()) {
      status("Ready. No link will be opened.");
      return;
    }
    status("Reading address…");
    timer = setTimeout(run, 260);
  }
  for (const el of [address, expected, $("sub")]) el.addEventListener("input", change);
  $("check").onclick = run;
  $("clear").onclick = () => {
    clear();
    address.focus();
  };
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") clear();
    if (e.key === "Enter" && (e.target === address || e.target === expected)) {
      e.preventDefault();
      run();
    }
  });
  const examples = [
    ["https://mail.example@other.test/login", "mail.example"],
    ["https://mail.example/go?utm_source=message&next=https%3A%2F%2Fother.test%2Flogin", "mail.example"],
    ["https://mail.example/inbox", "mail.example"],
  ];
  for (const b of root.querySelectorAll("[data-example]"))
    b.onclick = () => {
      clear();
      [address.value, expected.value] = examples[b.dataset.example];
      run();
    };
  async function scan(file) {
    reset();
    address.value = "";
    const current = version;
    status("Reading QR image on this device…");
    let image, canvas;
    try {
      if (!file || file.size > 12000000) throw Error("Choose an image up to 12 MB.");
      const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const magic = String.fromCharCode(...bytes);
      if (!(
        magic.startsWith("\x89PNG\r\n\x1a\n") ||
        magic.startsWith("\xff\xd8\xff") ||
        (magic.startsWith("RIFF") && magic.slice(8) === "WEBP")
      ))
        throw Error("Choose a PNG, JPEG or WebP screenshot.");
      if (current !== version) return;
      if (!window.jsQR) throw Error("QR reader unavailable. Reload the page or paste a web link.");
      try {
        image = await createImageBitmap(file);
      } catch {
        throw Error("Unable to read the image. Try a PNG screenshot.");
      }
      if (current !== version) return;
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(pixels.data, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" });
      if (!result?.data) throw Error("No readable QR found. Crop to one clear code with a margin.");
      try {
        PhotoZoneLinks.inspect(result.data);
      } catch {
        throw Error("This QR does not contain a supported web address. Its contents were discarded.");
      }
      address.value = result.data;
      if (run()) status("QR link inspected locally. No site was opened.");
    } catch (e) {
      if (current === version) status(e.message, true);
    } finally {
      image?.close();
      if (canvas) canvas.width = canvas.height = 0;
    }
  }
  $("upload").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) scan(f);
  };
  document.addEventListener("dragover", (e) => {
    e.preventDefault();
    $("drop").classList.add("over");
  });
  document.addEventListener("dragleave", () => $("drop").classList.remove("over"));
  document.addEventListener("drop", (e) => {
    e.preventDefault();
    $("drop").classList.remove("over");
    const f = e.dataTransfer.files[0];
    if (f) scan(f);
    else {
      const value = e.dataTransfer.getData("text/plain");
      if (value) {
        address.value = value;
        run();
      }
    }
  });
  document.addEventListener("paste", (e) => {
    const f = e.clipboardData?.files[0];
    if (f) {
      e.preventDefault();
      scan(f);
    }
  });
  window.addEventListener("pagehide", clear);
  if (parent !== window && document.body.classList.contains("lc-frame")) {
    const resize = () =>
      parent.postMessage(
        { type: "pz-link-size", height: Math.ceil(root.getBoundingClientRect().height) },
        "https://photozonegraphy.com",
      );
    new ResizeObserver(resize).observe(root);
    resize();
  }
  clear();
})();
