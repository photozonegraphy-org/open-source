"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  const token = location.hash.slice(1) || sessionStorage.getItem("owner");
  history.replaceState(null, "", "/");
  if (token) sessionStorage.setItem("owner", token);
  let state,
    timer,
    keyTimer,
    testing,
    seq = 0;
  const message = (s, error = false) => {
    $("notice").textContent = s;
    $("notice").className = error ? "error" : "";
  };
  async function call(route, body = {}, signal) {
    const response = await fetch("/" + route, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error?.message || "Server unavailable");
    return data;
  }
  const report = (e) =>
    message(
      e.name === "AbortError"
        ? "Test stopped."
        : e.message === "Failed to fetch"
          ? "Gateway unavailable. Check the launcher."
          : e.message,
      true,
    );
  function action(id, fn) {
    $(id).onclick = async () => {
      $(id).disabled = true;
      try {
        await fn();
      } catch (e) {
        report(e);
      } finally {
        $(id).disabled = false;
        buttons();
      }
    };
  }
  function hide() {
    clearTimeout(keyTimer);
    $("raw").textContent = "";
    $("secret").hidden = true;
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hide();
  });
  window.addEventListener("pagehide", hide);
  function tab(id) {
    hide();
    for (const el of document.querySelectorAll("section")) el.hidden = el.id !== id;
    for (const el of document.querySelectorAll("[data-tab]"))
      el.setAttribute("aria-pressed", el.dataset.tab === id);
  }
  for (const el of document.querySelectorAll("[data-tab],[data-go]"))
    el.onclick = () => tab(el.dataset.tab || el.dataset.go);
  const numbers = ["context", "output", "temperature", "rpm", "maxChars", "parallel", "keep", "timeout"];
  function buttons() {
    if (!state) return;
    const ready = state.available?.includes(state.config.model);
    $("ask").disabled = !ready || !!testing;
    $("stop").hidden = !testing;
    $("pull").disabled = !state.available || state.job?.running || $("model").value !== state.config.model;
    $("pull").textContent = ready ? "Check for model updates" : "Download model";
    $("disable").disabled = !state.host;
    $("cancel").hidden = !state.job?.running;
  }
  function describe() {
    const [id, size, desc, ram] = state.models.find((m) => m[0] === $("model").value);
    $("description").textContent =
      desc +
      " · " +
      size +
      " download. Plan for roughly " +
      ram +
      " GB free memory at modest context. " +
      (state.available?.includes(id) ? "Already installed." : "");
    buttons();
  }
  function keyList() {
    $("list").replaceChildren();
    if (!state.keys.length) $("list").textContent = "No keys yet.";
    for (const k of state.keys) {
      const row = document.createElement("div"),
        label = document.createElement("div"),
        info = document.createElement("small"),
        btn = document.createElement("button");
      row.className = "key";
      label.textContent = k.label;
      info.textContent =
        (k.remote ? "Domain + local" : "Local only") +
        " · " +
        (k.expires <= Date.now() ? "Expired" : "Expires " + new Date(k.expires).toLocaleDateString());
      btn.textContent = "Revoke";
      btn.onclick = async () => {
        if (!confirm("Revoke this key and stop its active requests?")) return;
        hide();
        try {
          await call("revoke", { id: k.id });
          await refresh();
          message("Key revoked.");
        } catch (e) {
          report(e);
        }
      };
      label.append(info);
      row.append(label, btn);
      $("list").append(row);
    }
  }
  async function refresh() {
    clearTimeout(timer);
    const id = ++seq,
      next = await call("state");
    if (id !== seq) return;
    const initial = !state;
    state = next;
    const { available, models, config, job, stats, host, paused } = state;
    if (initial) {
      $("model").replaceChildren(...models.map(([name, size]) => new Option(name + " · " + size, name)));
      $("model").value = config.model;
      for (const n of numbers) $(n).value = config[n];
      $("prompt").value = config.prompt;
      $("guard").checked = config.guard;
      $("denied").value = config.blocked;
      $("domain").value = host;
    }
    $("endpoint").textContent = paused ? "API paused" : state.local;
    $("runtime").textContent = available ? "Connected" : "Offline";
    $("help").hidden = !!available;
    $("completed").textContent = stats.completed;
    $("blocked").textContent = stats.blocked + " / " + stats.failed;
    $("tokens").textContent = stats.tokens;
    $("active").textContent = state.active;
    $("pause").textContent = paused ? "Resume API" : "Pause API";
    $("chosen").textContent =
      config.model +
      " · " +
      (!available ? "Open Ollama" : available.includes(config.model) ? "Ready" : "Download required");
    $("job").textContent = job
      ? job.model + " · " + job.status + (job.percent != null ? " · " + job.percent + "%" : "")
      : "";
    $("meter").hidden = !job?.running;
    if (job?.percent == null) $("meter").removeAttribute("value");
    else $("meter").value = job.percent;
    $("domainState").textContent = host ? "Allowed until restart · " + host : "Local access only";
    const target = $("target").value;
    $("target").replaceChildren(new Option(state.local, state.local));
    if (host) {
      const u = "https://" + host + "/v1";
      $("target").add(new Option(u, u));
      if (target === u) $("target").value = u;
    }
    keyList();
    describe();
    snippet();
    if (job?.running) timer = setTimeout(() => refresh().catch(report), 1150);
    if (initial) message("Private dashboard connected. Keep the launcher window open.");
  }
  $("model").onchange = describe;
  action("refresh", async () => {
    await refresh();
    message("Status refreshed. Unsaved inputs preserved.");
  });
  action("device", async () => {
    const d = await call("device"),
      free = d.free / 1e9;
    const best = state.models.filter((x) => x[3] <= free * 0.8 && !x[0].includes("coder")).at(-1);
    $("hardware").textContent =
      d.cores +
      " logical CPUs · " +
      free.toFixed(1) +
      " GB free of " +
      (d.total / 1e9).toFixed(1) +
      " GB. " +
      (best
        ? "Suggested starting model based on free memory: " + best[0] + ". GPU memory is excluded."
        : "Free some memory before loading a model.");
  });
  action("choose", async () => {
    await call("save", { ...state.config, model: $("model").value });
    await refresh();
    message("Model selected. Prompt and limit edits are saved separately.");
  });
  action("pull", async () => {
    if (
      !confirm(
        "Download or update " + $("model").value + " using Ollama? Check disk space and model license first.",
      )
    )
      return;
    await call("pull", { model: $("model").value });
    await refresh();
    message("Model download requested.");
  });
  action("cancel", async () => {
    await call("cancel");
    await refresh();
  });
  action("pause", async () => {
    await call("pause", { paused: !state.paused });
    await refresh();
    message(state.paused ? "API paused. Restarting the launcher resumes local access." : "API resumed.");
  });
  $("preset").onchange = () => {
    const samples = [
      "",
      "Answer support questions from the information provided. Ask for missing details. Never invent product policies.",
      "Review code for correctness and maintainability. Explain specific issues and suggest focused tests.",
      "Edit the supplied text for clarity. Preserve names, facts, and the author’s intent.",
    ];
    if ($("preset").selectedIndex) $("prompt").value = samples[$("preset").selectedIndex];
  };
  action("save", async () => {
    const cfg = {
      ...state.config,
      prompt: $("prompt").value,
      guard: $("guard").checked,
      blocked: $("denied").value,
    };
    for (const n of numbers) {
      if (!$(n).reportValidity() || !$(n).value) throw Error("Check the value for " + n);
      cfg[n] = +$(n).value;
    }
    await call("save", cfg);
    await refresh();
    message("Prompt and limits saved to this device.");
  });
  action("ask", async () => {
    testing = new AbortController();
    buttons();
    $("reply").textContent = "Generating…";
    const start = performance.now();
    try {
      const reply = await call("test", { text: $("question").value }, testing.signal);
      $("reply").textContent = reply.choices[0].message.content;
      message(
        "Test finished in " +
          ((performance.now() - start) / 1000).toFixed(1) +
          " s · " +
          reply.usage.completion_tokens +
          " output tokens.",
      );
    } catch (e) {
      $("reply").textContent = "No reply.";
      throw e;
    } finally {
      testing = null;
      await refresh();
    }
  });
  $("stop").onclick = () => testing?.abort();
  $("clear").onclick = () => {
    testing?.abort();
    $("question").value = "";
    $("reply").textContent = "";
  };
  action("create", async () => {
    hide();
    const result = await call("key", {
      label: $("label").value,
      days: +$("days").value,
      remote: $("remote").checked,
    });
    $("raw").textContent = result.key;
    $("secret").hidden = false;
    keyTimer = setTimeout(hide, 60000);
    $("label").value = "";
    $("remote").checked = false;
    await refresh();
    message("Key created. Store it privately now.");
  });
  $("hide").onclick = hide;
  action("copy", async () => {
    await navigator.clipboard.writeText($("raw").textContent);
    message("Copied. Clear clipboard history after use.");
  });
  action("enable", async () => {
    const { file } = await call("domain", {
      host: $("domain").value.trim() || " ",
      confirm: $("consent").checked,
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([file], { type: "text/plain" }));
    a.download = "Caddyfile";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    $("consent").checked = false;
    await refresh();
    message("Host allowed for this session. Configure DNS and Caddy separately.");
  });
  action("disable", async () => {
    await call("domain", { host: "" });
    await refresh();
    message("Domain disabled.");
  });
  function snippet() {
    const url = $("target").value + "/chat/completions";
    const payload = JSON.stringify({ model: "photozone", messages: [{ role: "user", content: "Hello" }] });
    const examples = [
      'const r = await fetch("' +
        url +
        '", {\n  method: "POST",\n  headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.PZ_API_KEY },\n  body: JSON.stringify(' +
        payload +
        ")\n})\nconsole.log(await r.json())",
      'import os, urllib.request\nr = urllib.request.Request("' +
        url +
        "\", data=b'" +
        payload +
        '\', headers={"Authorization": "Bearer "+os.environ["PZ_API_KEY"], "Content-Type": "application/json"})\nprint(urllib.request.urlopen(r).read().decode())',
      'curl "' +
        url +
        '" -H "Authorization: Bearer $PZ_API_KEY" -H "Content-Type: application/json" -d \'' +
        payload +
        "'",
      'Invoke-RestMethod -Method Post -Uri "' +
        url +
        '" -Headers @{Authorization="Bearer $env:PZ_API_KEY"} -ContentType "application/json" -Body \'' +
        payload +
        "'",
      "POST " +
        url +
        "\nAuthorization: Bearer {{$processEnv PZ_API_KEY}}\nContent-Type: application/json\n\n" +
        payload,
    ];
    $("snippet").textContent = examples[$("language").selectedIndex];
  }
  $("language").onchange = $("target").onchange = snippet;
  action("copyCode", async () => {
    await navigator.clipboard.writeText($("snippet").textContent);
    message("Example copied.");
  });
  tab("start");
  refresh().catch(report);
})();
