"use strict";
function cullingEngine() {
  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  // The signature is a grid of average luminance, independent of scan dimensions.
  function analyze({ data, width: w, height: h }) {
    if (w < 8 || h < 8 || data.length !== 4 * w * h)
      throw Error("Choose a photograph at least 8 × 8 pixels.");
    const Y = new Float32Array(w * h),
      bins = new Float32Array(256),
      weights = new Uint32Array(256);
    const hist = new Uint32Array(256),
      rgb = [0, 0, 0],
      tile = new Float32Array(64),
      areas = new Uint32Array(64);
    let n = 0,
      dark = 0,
      bright = 0,
      sum = 0;
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        const p = i * 4,
          alpha = data[p + 3] / 255;
        const light = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
        Y[i] = light * alpha + 128 * (1 - alpha);
        const k = Math.floor((y * 16) / h) * 16 + Math.floor((x * 16) / w);
        bins[k] += Y[i];
        weights[k]++;
        if (alpha < 0.5) continue;
        hist[Math.round(light)]++;
        sum += light;
        n++;
        for (let c = 0; c < 3; c++) rgb[c] += data[p + c];
        if (light <= 4) dark++;
        if (light >= 251) bright++;
      }
    if (!n) throw Error("No opaque pixels to analyze.");
    let mean = 0;
    for (let i = 0; i < 256; i++) {
      bins[i] = weights[i] ? bins[i] / weights[i] : 128;
      mean += bins[i] / 256;
    }
    let power = 0;
    for (let i = 0; i < 256; i++) {
      bins[i] -= mean;
      power += bins[i] ** 2;
    }
    const sd = Math.sqrt(power / 256);
    for (let i = 0; i < 256; i++) bins[i] /= Math.max(0.001, sd);
    // Compare narrow and wide edge responses. Cap single-pixel outliers.
    let fine = 0,
      coarse = 0,
      noise = 0,
      samples = 0;
    for (let y = 3; y < h - 3; y++)
      for (let x = 3; x < w - 3; x++) {
        const i = y * w + x;
        if (data[4 * i + 3] < 128) continue;
        const gx = 2 * (Y[i + 1] - Y[i - 1]) + Y[i - w + 1] - Y[i - w - 1] + Y[i + w + 1] - Y[i + w - 1];
        const gy = 2 * (Y[i + w] - Y[i - w]) + Y[i + w - 1] - Y[i - w - 1] + Y[i + w + 1] - Y[i - w + 1];
        const f = Math.min(120, Math.sqrt(gx * gx + gy * gy) * 0.25);
        const c = Math.min(160, Math.hypot(Y[i + 3] - Y[i - 3], Y[i + w * 3] - Y[i - w * 3]));
        const floor = Math.abs(Y[i] - Y[i + 1] - Y[i + w] + Y[i + w + 1]);
        const energy = Math.max(0, f - 4) ** 2;
        fine += energy;
        coarse += Math.max(0, c - 4) ** 2;
        noise += Math.min(18, floor);
        samples++;
        const k = Math.floor((y * 8) / h) * 8 + Math.floor((x * 8) / w);
        tile[k] += energy;
        areas[k]++;
      }
    const cells = Array.from(tile, (v, i) => Math.sqrt(v / Math.max(1, areas[i])));
    const top =
      cells
        .slice()
        .sort((a, b) => b - a)
        .slice(0, 8)
        .reduce((a, b) => a + b, 0) / 8;
    const ratio = Math.sqrt(fine / (coarse + Math.max(1, samples) * 4)),
      grain = noise / Math.max(1, samples);
    const detail =
      100 * clamp(0.62 * (1 - Math.exp(-top / 23)) + 0.38 * clamp((ratio - 0.22) / 0.8) - 0.005 * grain);
    return {
      bins,
      sd,
      mean,
      hist,
      detail,
      light: sum / n,
      dark: dark / n,
      bright: bright / n,
      rgb: rgb.map((x) => x / n),
      cells,
      ratio: w / h,
    };
  }
  function similarity(a, b) {
    if (a.hash && a.hash === b.hash) return 1;
    if (Math.min(a.sd, b.sd) < 4 || Math.abs(Math.log(a.ratio / b.ratio)) > 0.13) return 0;
    const signal = a.bins,
      other = b.bins;
    let corr = 0;
    for (let i = 0; i < 256; i++) corr += signal[i] * other[i];
    corr /= 256;
    if (corr < 0.5) return 0;
    // Test nearby translations for small camera motion. Penalize missing image borders.
    let best = corr;
    if (corr < 0.97)
      for (let y = -1; y <= 1; y++)
        for (let x = -1; x <= 1; x++) {
          if (!x && !y) continue;
          let cross = 0,
            p = 0,
            q = 0;
          for (let j = 1; j < 15; j++)
            for (let i = 1; i < 15; i++) {
              const u = signal[j * 16 + i],
                v = other[(j + y) * 16 + i + x];
              cross += u * v;
              p += u * u;
              q += v * v;
            }
          best = Math.max(best, cross / Math.sqrt(Math.max(1, p * q)) - 0.026 * (Math.abs(x) + Math.abs(y)));
        }
    const chroma = Math.hypot(...a.rgb.map((v, i) => v - a.light - b.rgb[i] + b.light));
    return clamp(best - 0.0013 * chroma - 0.00045 * Math.abs(a.light - b.light), 0, 0.9999);
  }
  function rank(row) {
    let score = row.detail;
    if (row.useFaces !== false && row.faces?.length) score = 0.42 * score + 0.58 * row.faceDetail;
    return (
      score -
      (row.warning ? 1000 : 0) -
      20 * Math.min(1, row.bright + row.dark) -
      Math.max(0, Math.abs(row.light - 128) - 83) * 0.17
    );
  }
  function group(rows, threshold = 0.875, seconds = 0) {
    // Each member must match the anchor. This avoids long chains of drifting near matches.
    const groups = [],
      hashes = new Map();
    for (const r of rows) {
      let winner = hashes.get(r.hash),
        best = winner ? 1 : 0;
      if (!winner && threshold < 1)
        for (const g of groups) {
          const a = g.items[0];
          if (seconds && (!a.time || !r.time || Math.abs(a.time - r.time) > seconds * 1000)) continue;
          const score = similarity(r, a);
          if (score >= threshold && score > best) {
            winner = g;
            best = score;
          }
        }
      if (!winner) {
        winner = { id: groups.length + 1, items: [] };
        groups.push(winner);
      }
      winner.items.push(r);
      if (r.hash) hashes.set(r.hash, winner);
    }
    for (const g of groups) {
      g.order = g.items.slice().sort((a, b) => rank(b) - rank(a) || a.id - b.id);
      g.best = g.order.find((r) => !r.warning) || null;
    }
    return groups;
  }
  function suggest(groups, limit) {
    const chosen = [],
      seen = new Set();
    const unique = groups.map((g) => {
      const files = g.order.filter((r) => r.flag !== "reject" && (!r.warning || r.flag === "pick"));
      for (const r of files)
        if (r.flag === "pick") {
          chosen.push(r);
          seen.add(r.hash);
        }
      return files.sort((a, b) => b.rating - a.rating);
    });
    const indices = unique.map((a) => a.filter((r) => r.flag === "pick").length);
    // Spread choices over different scenes before suggesting additional frames.
    while (chosen.length < limit) {
      const candidates = unique
        .map((a, i) => ({ r: a.find((r) => !seen.has(r.hash) && r.flag !== "reject"), i }))
        .filter((z) => z.r);
      if (!candidates.length) break;
      candidates.sort(
        (a, b) =>
          indices[a.i] - indices[b.i] || b.r.rating - a.r.rating || rank(b.r) - rank(a.r) || a.r.id - b.r.id,
      );
      const { r, i } = candidates[0];
      chosen.push(r);
      seen.add(r.hash);
      indices[i]++;
    }
    return chosen.filter((r) => r.flag !== "pick");
  }
  const escape = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c],
    );
  function xmp(r) {
    const rating = r.flag === "reject" ? -1 : r.rating || (r.flag === "pick" ? 1 : 0);
    return (
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
      '<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:Rating="' +
      rating +
      '"' +
      (r.label ? ' xmp:Label="' + escape(r.label) + '"' : "") +
      "/></rdf:RDF></x:xmpmeta>\n"
    );
  }
  function csv(rows) {
    function field(value) {
      let v = String(value ?? "");
      if (typeof value === "string" && /^[\s\u0000-\u001f]*[=+\-@]/.test(v)) v = "'" + v;
      return '"' + v.replace(/"/g, '""') + '"';
    }
    return (
      "\ufeff" +
      [
        [
          "File",
          "Bytes",
          "Decision",
          "Stars",
          "Label",
          "Detail",
          "Low %",
          "High %",
          "Camera",
          "Lens",
          "Taken",
          "Note",
          "Group",
          "Identical files",
          "Faces",
          "Decode warning",
        ],
        ...rows.map((r) => [
          r.name,
          r.size,
          r.flag,
          r.rating,
          r.label,
          r.detail.toFixed(1),
          (r.dark * 100).toFixed(2),
          (r.bright * 100).toFixed(2),
          r.camera,
          r.lens,
          r.taken,
          r.note,
          r.group?.id,
          r.copies,
          r.faces?.length,
          r.warning ? "Check RAW source" : "",
        ]),
      ]
        .map((row) => row.map(field).join(","))
        .join("\r\n") +
      "\r\n"
    );
  }
  function project(rows) {
    return JSON.stringify(
      {
        format: "photozone-cull-1",
        frames: rows.map(({ hash, name, flag, rating, label, note }) => ({
          hash,
          name,
          flag,
          rating,
          label,
          note,
        })),
      },
      null,
      2,
    );
  }
  function restore(rows, text) {
    const p = JSON.parse(text);
    if (p?.format !== "photozone-cull-1" || !Array.isArray(p.frames) || p.frames.length > 500)
      throw Error("Invalid review file.");
    const used = new Set(),
      changes = [];
    for (const rec of p.frames) {
      if (
        !rec ||
        typeof rec.hash !== "string" ||
        !rec.hash ||
        !["pick", "reject", "open"].includes(rec.flag) ||
        !Number.isInteger(rec.rating) ||
        rec.rating < 0 ||
        rec.rating > 5 ||
        typeof rec.note !== "string" ||
        rec.note.length > 500 ||
        !["", "Red", "Yellow", "Green", "Blue", "Purple"].includes(rec.label)
      )
        throw Error("Invalid review data.");
      const r = rows.find((x) => x.hash === rec.hash && x.name === rec.name && !used.has(x));
      if (r) {
        used.add(r);
        changes.push([r, { flag: rec.flag, rating: rec.rating, label: rec.label, note: rec.note }]);
      }
    }
    return changes;
  }
  return { analyze, similarity, rank, group, suggest, xmp, csv, project, restore, clamp };
}
if (typeof module !== "undefined") module.exports = cullingEngine();
