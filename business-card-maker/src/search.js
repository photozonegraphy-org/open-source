"use strict";
function cardAssistant() {
  self.onmessage = async ({ data: { root, prompt, groups } }) => {
    try {
      const runtime = root + "vendor/";
      postMessage({ status: "Loading the design model…" });
      if (!self.ort) importScripts(runtime + "ort.wasm.min.js");
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      ort.env.wasm.wasmPaths = runtime;
      async function asset(file, hash) {
        const url = new URL("../certificate-maker/vendor/" + file, root);
        const res = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
        if (!res.ok) throw Error("Could not load MiniLM. Use keyword search or check hosting.");
        const bytes = await res.arrayBuffer();
        const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (x) =>
          x.toString(16).padStart(2, "0"),
        ).join("");
        if (digest !== hash) throw Error("Model verification failed.");
        return bytes;
      }
      const vocab = (self.words ||= new Map(
        new TextDecoder()
          .decode(await asset("vocab.txt", "07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3"))
          .split(/\r?\n/)
          .map((w, i) => [w, i]),
      ));
      function tokenize(str) {
        const out = [101];
        for (const word of str
          .toLowerCase()
          .normalize("NFD")
          .replace(/\p{M}/gu, "")
          .match(/[\p{L}\p{N}]+|[^\p{L}\p{N}\s]/gu) || []) {
          let start = 0,
            t = [];
          while (start < word.length) {
            let end = word.length,
              id;
            for (; end > start; end--) {
              id = vocab.get((start ? "##" : "") + word.slice(start, end));
              if (id !== undefined) break;
            }
            if (end === start) {
              t = [100];
              break;
            }
            t.push(id);
            start = end;
          }
          out.push(...t);
        }
        return [...out.slice(0, 95), 102];
      }
      const model = (self.model ||= await ort.InferenceSession.create(
        new Uint8Array(
          await asset("minilm.onnx", "759c3cd2b7fe7e93933ad23c4c9181b7396442a2ed746ec7c1d46192c469c46e"),
        ),
        { executionProviders: ["wasm"] },
      ));
      postMessage({ status: "Matching the brief to layouts, typography and colors…" });
      async function embed(texts) {
        const tokens = texts.map(tokenize),
          length = Math.max(...tokens.map((t) => t.length)),
          shape = [tokens.length, length],
          feeds = {};
        for (const name of model.inputNames) {
          const data = new BigInt64Array(length * tokens.length);
          tokens.forEach((ts, i) =>
            ts.forEach(
              (t, j) =>
                (data[i * length + j] = BigInt(name === "input_ids" ? t : name === "attention_mask" ? 1 : 0)),
            ),
          );
          feeds[name] = new ort.Tensor("int64", data, shape);
        }
        const result = (await model.run(feeds))[model.outputNames[0]],
          dims = result.dims.at(-1);
        return tokens.map((ts, i) => {
          let v = new Float32Array(dims);
          for (let j = 0; j < ts.length; j++)
            for (let k = 0; k < dims; k++) v[k] += result.data[(i * length + j) * dims + k];
          const len = Math.hypot(...v);
          if (!len || !Number.isFinite(len)) throw Error("No usable embedding. Try another model.");
          return v.map((x) => x / len);
        });
      }
      const [target] = await embed([prompt]),
        texts = groups.flat(),
        features = self.features || [];
      for (let i = features.length; i < texts.length; i += 8) {
        postMessage({ status: "Comparing design options · " + i + " / " + texts.length });
        features.push(...(await embed(texts.slice(i, i + 8))));
      }
      self.features = features;
      let start = 0;
      const ranks = groups.map((g) => {
        const scores = g.map(() => features[start++].reduce((sum, x, k) => sum + x * target[k], 0));
        return scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
      });
      postMessage({ ranks });
    } catch (e) {
      postMessage({ error: e.message || "Model unavailable" });
    }
  };
}

let active = null;
window.cardSearch = async (root, prompt, status) => {
  if (!prompt.trim()) throw Error("Describe a card before starting AI search.");
  if (!active) {
    const u = URL.createObjectURL(new Blob([`(${cardAssistant.toString()})();`], { type: "text/javascript" }));
    active = new Worker(u);
    URL.revokeObjectURL(u);
  }
  const worker = active;
  return new Promise((ok, no) => {
    const stop = (message) => {
      worker.terminate();
      active = null;
      no(Error(message));
    };
    worker.onerror = () => stop("Search model unavailable. Keyword search still works.");
    worker.onmessage = ({ data }) => {
      if (data.status) {
        status(data.status);
        return;
      }
      if (data.error) {
        stop(data.error);
        return;
      }
      ok(data.ranks);
    };
    const labels = CardLibrary.labels;
    worker.postMessage({ root, prompt, groups: [labels[0], labels[2], labels[3]] });
  });
};
window.releaseCardSearch = () => {
  active?.terminate();
  active = null;
};
