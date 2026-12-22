"use strict";
(() => {
  const models = [
    ["qwen2.5:0.5b", "398 MB", "Short replies · lowest download", 2],
    ["qwen2.5:1.5b", "986 MB", "Everyday chat · lightweight", 3],
    ["qwen2.5:3b", "1.9 GB", "Writing and summaries", 5],
    ["qwen2.5:7b", "4.7 GB", "General assistant", 8],
    ["qwen2.5:14b", "9 GB", "Longer reasoning tasks", 14],
    ["qwen2.5:32b", "20 GB", "High-memory workstations", 28],
    ["qwen2.5-coder:1.5b", "986 MB", "Small code questions", 3],
    ["qwen2.5-coder:7b", "4.7 GB", "Programming and debugging", 8],
    ["qwen2.5-coder:14b", "9 GB", "Larger coding tasks", 14],
  ];
  const $ = (id) => document.getElementById("la-" + id);
  function refresh() {
    const [id, size, use, ram] = models.find((m) => m[0] === $("model").value);
    $("size").textContent = size;
    $("ram").textContent = "~" + ram + " GB";
    $("use").textContent = use + " · " + id;
    $("install").textContent =
      "In Model & test, select " +
      id +
      " and click Use model if needed. Choose Download model (" +
      size +
      "), then Send test. Review the model license before downloading.";
    for (const opt of $("output").options) opt.disabled = +opt.value > +$("context").value / 2;
    if ($("output").selectedOptions[0]?.disabled) $("output").value = String(+$("context").value / 2);
  }
  function mode(name) {
    for (const b of document.querySelectorAll("[data-mode]"))
      if (b.closest("#lm")) b.setAttribute("aria-pressed", b.dataset.mode === name);
    $("model").replaceChildren(
      ...models
        .filter((m) => m[0].includes("coder") === (name === "code"))
        .map((m) => new Option(m[0] + " · " + m[1], m[0])),
    );
    $("model").value = name === "code" ? "qwen2.5-coder:1.5b" : "qwen2.5:1.5b";
    $("temp").value = name === "code" ? "0.2" : "0.4";
    refresh();
  }
  for (const b of document.querySelectorAll("#lm [data-mode]")) b.onclick = () => mode(b.dataset.mode);
  $("model").onchange = $("context").onchange = refresh;
  $("os").onchange = () => {
    $("instructions").textContent = [
      "Double-click Start PhotoZone.cmd. Keep the window open. The private dashboard opens in your browser.",
      "Open start.command in the extracted folder, or use the terminal option below. Keep the launcher open.",
      "Run sh start.command from the extracted folder. Keep the launcher open. If the browser does not open, use the private link it prints.",
    ][$("os").selectedIndex];
  };
  $("download").onclick = async () => {
    const config = {
      model: $("model").value,
      context: +$("context").value,
      output: +$("output").value,
      rpm: +$("limit").value,
      temperature: +$("temp").value,
    };
    $("download").disabled = true;
    $("status").textContent = "Preparing your setup…";
    try {
      const z = await JSZip.loadAsync(photoZoneServerKit, { base64: true, checkCRC32: true });
      if (
        !z.file("gateway.cjs") ||
        !z.file("setup.json") ||
        !JSON.parse(await z.file("models.json").async("string")).some((m) => m[0] === config.model)
      )
        throw Error();
      z.file("setup.json", JSON.stringify(config, null, 2));
      const a = document.createElement("a");
      a.download = "PhotoZone-Local-AI-Server.zip";
      a.href = URL.createObjectURL(
        await z.generateAsync({ type: "blob", platform: "UNIX", compression: "DEFLATE" }),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      $("status").textContent = "ZIP prepared for " + config.model + ". Extract all files before launching.";
    } catch {
      $("status").textContent =
        "Could not customize the ZIP. Use Default ZIP and choose your settings in the local dashboard.";
    } finally {
      $("download").disabled = false;
    }
  };
  mode("chat");
})();
