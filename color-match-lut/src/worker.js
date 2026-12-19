"use strict";
function colorWorker() {
  const E = colorStudioEngine();
  let source,
    reference,
    input,
    sourceStats,
    referenceStats,
    cacheKey = "",
    model,
    lut,
    existing;
  self.onmessage = ({ data: m }) => {
    try {
      if (m.action === "export") {
        if (!lut) throw Error("Wait for the look to finish.");
        if (m.type === "cube") return postMessage({ file: E.serialize(lut) });
        const result = E.apply(m.frame, lut);
        return postMessage({ result }, [result.data.buffer]);
      }
      if (m.source) source = m.source;
      if (m.reference) reference = m.reference;
      if (m.source || m.reference || m.cube) cacheKey = "";
      if (m.cube) input = E.parseCube(m.cube);
      const key = JSON.stringify([m.mode, m.from, m.to]);
      if (cacheKey !== key) {
        sourceStats = E.stats(source, m.from);
        referenceStats = reference && E.stats(reference, m.mode === "pair" ? m.from : m.to);
        const base = { mode: m.mode };
        if (m.mode === "lut") {
          if (!input) throw Error("Open a 3D .cube file first.");
          base.lut = input;
        } else if (m.mode === "pair") {
          if (!reference || !m.sameSize)
            throw Error("Choose the same photo before and after editing, with equal dimensions.");
          Object.assign(base, E.paired(source, reference, m.from));
        } else if (m.mode !== "manual") {
          if (!reference) throw Error("Choose a reference photo.");
          Object.assign(base, { from: sourceStats, to: referenceStats });
        }
        model = base;
        cacheKey = key;
        existing = "";
      }
      const signature = JSON.stringify([m.options, m.size]);
      if (signature !== existing) {
        lut = E.compute(model, m.options, m.size);
        existing = signature;
      }
      const result = E.apply(source, lut);
      const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
      let count = 0,
        change = 0;
      for (let i = 0; i < result.data.length; i += 4) {
        if (result.data[i + 3] < 128) continue;
        for (let c = 0; c < 3; c++) {
          hist[c][result.data[i + c]]++;
          change += Math.abs(result.data[i + c] - source.data[i + c]);
        }
        count++;
      }
      postMessage(
        {
          result,
          hist,
          change: change / (3 * Math.max(1, count)),
          from: E.palette(sourceStats),
          to: referenceStats ? E.palette(referenceStats) : null,
          graded: E.palette(E.stats(result, m.from)),
          correlation: model.correlation,
          inputSize: input?.size,
          flat: sourceStats.sd[0] < 0.025 || referenceStats?.sd[0] < 0.025,
        },
        [result.data.buffer],
      );
    } catch (err) {
      postMessage({ error: err.message || "Unable to process those images." });
    }
  };
}
