"use strict";
// Loaded only by the loopback admin listener. Never send the dashboard token to another origin.
window.photoZoneLabClient = (() => {
  async function call(route, payload, signal) {
    const token = sessionStorage.getItem("owner");
    if (!token) throw Error("Open Prompt Lab from your private dashboard first.");
    const response = await fetch(route, {
      method: "POST",
      mode: "same-origin",
      redirect: "error",
      signal,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok)
      throw Object.assign(Error(result.error?.message || "Server error."), { status: response.status });
    return result;
  }
  function delay(signal) {
    return new Promise((resolve, reject) => {
      const cancel = () => {
        clearTimeout(id);
        reject(signal.reason);
      };
      const id = setTimeout(() => {
        signal.removeEventListener("abort", cancel);
        resolve();
      }, 5000);
      signal.addEventListener("abort", cancel, { once: true });
    });
  }
  return {
    async ready(signal) {
      const state = await call("/state", {}, signal);
      if (!state.available?.includes(state.config.model))
        throw Error("Start Ollama and install the selected model from the dashboard.");
      return state.config.model;
    },
    async send(text, signal, wait) {
      for (let attempt = 0; ; attempt++) {
        signal.throwIfAborted();
        const start = performance.now();
        try {
          const result = await call("/test", { text }, signal);
          return {
            text: result.choices[0].message.content,
            source: "Local",
            model: result.model,
            ms: Math.round(performance.now() - start),
            tokens: result.usage?.completion_tokens ?? null,
          };
        } catch (e) {
          if (e.status !== 429 || attempt >= 13) throw e;
          wait();
          await delay(signal);
        }
      }
    },
  };
})();
