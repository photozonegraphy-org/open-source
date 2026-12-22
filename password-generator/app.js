/* PhotoZone Password Generator | MIT */
(() => {
  "use strict";
  const $ = (id) => document.getElementById("pw-" + id),
    root = document.getElementById("lm");
  const P = window.PZPasswords;
  const modes = { password: "password", phrase: "passphrase", pin: "PIN" };
  let mode = "password",
    secret = "",
    revealed = false,
    expires = 0,
    revision = 0,
    plan = null;
  function status(message, bad = false) {
    $("status").textContent = message;
    $("status").dataset.error = String(bad);
  }
  function display() {
    $("result").textContent = !secret ? "Ready to generate" : revealed ? secret : "•••• •••• •••• ••••";
    $("result").scrollTop = 0;
    $("show").textContent = revealed ? "Hide" : "Reveal";
    $("show").setAttribute("aria-pressed", String(revealed));
    for (const id of ["show", "clear", "copy"]) $(id).disabled = !secret;
    $("generate").textContent = (secret ? "Replace " : "Generate ") + modes[mode];
  }
  function clear(message) {
    revision++;
    secret = "";
    revealed = false;
    expires = 0;
    $("clock").textContent = "";
    display();
    if (message) status(message);
  }
  function tick() {
    if (!secret) return false;
    const left = Math.ceil((expires - Date.now()) / 1000);
    if (left <= 0 || document.hidden) {
      clear("Result cleared. Generate a new one when ready.");
      return false;
    }
    $("clock").textContent = "Clears in " + left + "s";
    return true;
  }
  function configure() {
    const changed = !!secret;
    clear();
    const n = Number($("length").value);
    if (n >= 8 && n <= 128) $("slider").value = n;
    for (const b of root.querySelectorAll("[data-length]"))
      b.setAttribute("aria-pressed", String(+b.dataset.length === n));
    for (const b of root.querySelectorAll("[data-mode]")) {
      const active = b.dataset.mode === mode;
      b.setAttribute("aria-pressed", String(active));
      $(b.dataset.mode).hidden = !active;
    }
    $("result-label").textContent = "Your " + modes[mode];
    $("word-note").textContent =
      $("separator").value === "-"
        ? "With hyphens, the four hyphenated words are excluded to keep word boundaries clear."
        : "The separator and capitalization are fixed. Only random choices add randomness.";
    for (const id of ["symbols", "basic", "all"]) $(id).disabled = !$("special").checked;
    try {
      const opts = { mode, length: n, pin: +$("pinlength").value, words: +$("words").value };
      for (const id of [
        "lower",
        "upper",
        "digits",
        "special",
        "require",
        "lookalikes",
        "first",
        "nozero",
        "number",
        "title",
      ])
        opts[id] = $(id).checked;
      for (const id of ["symbols", "exclude", "separator"]) opts[id] = $(id).value;
      if (!window.crypto?.getRandomValues || !P)
        throw Error("Web Crypto or the generator failed to load. Try a current browser and reload.");
      plan = P.configure(opts, window.EFFWords);
      $("pool").textContent = plan.size.toLocaleString("en-US") + " " + plan.unit;
      $("bits").textContent = plan.bits + " bits";
      $("advice").textContent =
        mode === "pin"
          ? "A short PIN has few possible values. Use only where attempts are limited."
          : mode === "password" && n < 15
            ? "For an account password used on its own, choose at least 15 characters."
            : plan.bits < 70
              ? "Consider a longer " + modes[mode] + " to increase the number of possible results."
              : "Use a different " + modes[mode] + " for each account. Keep it in a trusted password manager.";
      status(changed ? "Settings changed. Previous result cleared." : "Your result starts hidden.");
    } catch (e) {
      plan = null;
      $("pool").textContent = "—";
      $("bits").textContent = "—";
      $("advice").textContent = "";
      status(e.message, true);
    }
    $("generate").disabled = !plan;
  }
  for (const b of root.querySelectorAll("[data-mode]"))
    b.onclick = () => {
      if (mode === b.dataset.mode) return;
      mode = b.dataset.mode;
      configure();
    };
  for (const b of root.querySelectorAll("[data-length]"))
    b.onclick = () => {
      $("length").value = b.dataset.length;
      configure();
    };
  $("reset").onclick = () => {
    for (const el of root.querySelectorAll("input")) {
      if (el.type === "checkbox") el.checked = el.defaultChecked;
      else el.value = el.defaultValue;
    }
    for (const el of root.querySelectorAll("select"))
      el.selectedIndex = Math.max(
        0,
        [...el.options].findIndex((o) => o.defaultSelected),
      );
    root.querySelector("details").open = false;
    mode = "password";
    $("symbols").value = P?.symbols || "";
    configure();
  };
  for (const [id, key] of [
    ["basic", "symbols"],
    ["all", "punctuation"],
  ])
    $(id).onclick = () => {
      $("symbols").value = P[key];
      configure();
    };
  root.addEventListener("input", (e) => {
    if (e.target === $("slider")) $("length").value = $("slider").value;
    configure();
  });
  $("generate").onclick = () => {
    clear();
    try {
      if (!plan || document.hidden) return;
      secret = plan.generate();
      expires = Date.now() + Number($("time").value) * 1000;
      display();
      tick();
      status("Generated on this device. Reveal or copy when ready.");
    } catch {
      clear();
      status("Generation failed. Check your browser and try again.", true);
    }
  };
  $("show").onclick = () => {
    if (tick()) {
      revealed = !revealed;
      display();
    }
  };
  $("clear").onclick = () => clear("Result cleared from the page.");
  $("copy").onclick = async () => {
    if (!tick()) return;
    const id = revision;
    try {
      await navigator.clipboard.writeText(secret);
      if (id !== revision || !tick()) return;
      if ($("after").checked) clear("Copied. Result cleared from this page.");
      else {
        revealed = false;
        display();
        status("Copied to the clipboard.");
      }
    } catch {
      if (id === revision) status("Clipboard blocked. Reveal and select the result to copy it manually.", true);
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && secret) clear("Result cleared while the tab was hidden.");
  });
  window.addEventListener("pagehide", () => clear());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && secret) clear("Result cleared from the page.");
  });
  setInterval(tick, 250);
  if (parent !== window && document.body.classList.contains("pw-frame")) {
    const report = () =>
      parent.postMessage(
        { type: "pz-password-size", height: Math.ceil(root.getBoundingClientRect().height) },
        "https://photozonegraphy.com",
      );
    new ResizeObserver(report).observe(root);
    report();
  }
  $("reset").click();
})();
