"use strict";
function textEngine() {
  function pages(spec, total) {
    const set = new Set();
    if (!Number.isInteger(total) || total < 1 || total > 10000)
      throw Error("Use a document with 1–10,000 pages.");
    for (let token of (spec.trim().toLowerCase() || "all").split(",")) {
      token = token
        .trim()
        .replace(/[–—]/g, "-")
        .replace(/\blast\b/g, String(total));
      if (["all", "odd", "even"].includes(token)) {
        for (let i = token === "even" ? 2 : 1; i <= total; i += token === "all" ? 1 : 2) set.add(i);
        continue;
      }
      const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(token);
      if (!m || +m[1] < 1 || +(m[2] || m[1]) > total || +(m[2] || m[1]) < +m[1])
        throw Error("Use pages 1–" + total + ", such as 1, 3-5, last, odd or even.");
      for (let i = +m[1]; i <= +(m[2] || m[1]); i++) set.add(i);
    }
    if (!set.size) throw Error("The page range contains no pages.");
    return [...set].sort((a, b) => a - b);
  }
  // Keep a stream-order option for complex layouts. Project text runs into the rotated viewport.
  function extract(items, view) {
    const [a, b, c, d, e, f] = view.transform,
      w = view.width;
    let stream = "",
      complex = false,
      prev;
    const runs = [],
      dups = new Set();
    for (const it of items) {
      if (typeof it.str !== "string") continue;
      const [r, s, u, v, x, y] = it.transform;
      const left = a * x + c * y + e,
        top = b * x + d * y + f;
      const h = Math.max(1, Math.hypot(u, v)),
        right = left + it.width;
      if (!isFinite(left + top + h + right)) continue;
      if (it.str.trim() && Math.abs(b * r + d * s) > Math.abs(a * r + c * s) * 0.4) complex = true;
      if (it.str.trim()) {
        const key = [Math.round(left * 2), Math.round(top * 2), it.str].join("/");
        if (dups.has(key)) continue;
        dups.add(key);
        if (prev && !/\s$/.test(stream) && !it.str.startsWith(" ") && left - prev.right > 0.18 * h)
          stream += " ";
        runs.push({ left, right, h, top, str: it.str, rtl: it.dir === "rtl" });
        prev = { right };
      }
      stream += it.str + (it.hasEOL ? "\n" : "");
    }
    stream = stream.trim();
    const rows = [];
    for (const r of runs.sort((p, q) => p.top - q.top || p.left - q.left)) {
      let line = rows.at(-1);
      if (!line || Math.abs(line.y - r.top) > 0.38 * Math.max(line.h, r.h)) {
        line = { y: r.top, h: r.h, items: [] };
        rows.push(line);
      }
      line.items.push(r);
    }
    const rtl = runs.filter((x) => x.rtl).length > runs.length / 2;
    for (const line of rows) {
      line.items.sort((l, r) => l.left - r.left);
      line.parts = [];
      for (const item of line.items) {
        const last = line.parts.at(-1);
        if (!last || item.left - last.right > Math.max(2.2 * line.h, 0.035 * w)) {
          line.parts.push({ ...item });
          continue;
        }
        const gap = item.left - last.right;
        const space = gap > line.h * 0.16 && !/\s$/.test(last.str) && !/^\s/.test(item.str) ? " " : "";
        last.str = rtl ? item.str + space + last.str : last.str + space + item.str;
        last.right = Math.max(last.right, item.right);
      }
      for (const part of line.parts) part.str = part.str.trim();
      line.text = (rtl ? line.parts.slice().reverse() : line.parts).map((r) => r.str).join("\t");
    }
    // Look for a recurring gutter, including columns with different baselines.
    let split = 0,
      score = 0;
    for (let i = 32; i <= 68; i += 2) {
      const center = (w * i) / 100;
      let l = 0,
        r = 0,
        both = 0,
        spans = 0;
      for (const row of rows) {
        const left = row.parts.some((p) => p.right < center - 0.008 * w);
        const right = row.parts.some((p) => p.left > center + 0.008 * w);
        if (left) l++;
        if (right) r++;
        if (left && right) both++;
        if (!left && !right) spans++;
      }
      const value = Math.min(l, r) * 2 + both - spans * 0.4 - Math.abs(i - 50) / 20;
      if (Math.min(l, r) >= 3 && value > score && spans <= rows.length * 0.5) {
        score = value;
        split = center;
      }
    }
    function flow(rows, columns) {
      let out = [],
        left = [],
        right = [];
      const flush = () => {
        const col = [left.join("\n"), right.join("\n")];
        if (rtl) col.reverse();
        out.push(...col.filter(Boolean));
        left = [];
        right = [];
      };
      for (const row of rows) {
        if (!columns || row.parts.some((p) => p.left < columns && p.right > columns)) {
          flush();
          out.push(row.text);
          continue;
        }
        for (const p of row.parts) (p.left < columns ? left : right).push(p.str);
      }
      flush();
      return out.join("\n").trim();
    }
    const visual = flow(rows, 0);
    const columns = flow(rows, split || w / 2);
    const text = complex ? stream : split ? columns : visual;
    const compact = text.replace(/\s/g, "");
    const broken = (compact.match(/[\ufffd\0-\x08\ue000-\uf8ff]/g) || []).length;
    return {
      auto: text,
      visual,
      stream,
      columns,
      hasColumns: !!split,
      needs: !compact || broken > compact.length * 0.03,
      complex,
    };
  }
  function clean(text, { join, flow, spaces } = {}) {
    let t = text.replace(/\r\n?/g, "\n");
    if (join) t = t.replace(/(\p{L})[-\u00ad]\s*\n[ \t]*(?=\p{Ll})/gu, "$1");
    if (flow) t = t.replace(/([^\n])\n(?=[^\n])/g, "$1 ");
    if (spaces)
      t = t
        .replace(/[ \t]+/g, " ")
        .replace(/ *\n */g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    return t;
  }
  function removeRepeats(data) {
    if (data.length < 3) return data;
    const lines = data.map((t) => t.trim().split("\n")),
      norm = (s) => {
        const t = s.trim().toLowerCase();
        return /^(?:page\s*)?\d+(?:\s*(?:\/|of)\s*\d+)?$/.test(t) ? t.replace(/\d+/g, "#") : t;
      };
    // A three-line page can have both a running header and a page number.
    const eligible = lines.filter((l) => l.length >= 3);
    for (const bottom of [false, true]) {
      const count = new Map();
      for (const l of eligible) {
        const key = norm(l.at(bottom ? -1 : 0));
        if (key && key.length < 120) count.set(key, (count.get(key) || 0) + 1);
      }
      for (const l of eligible)
        if (count.get(norm(l.at(bottom ? -1 : 0))) >= Math.ceil(data.length * 0.7))
          bottom ? l.pop() : l.shift();
    }
    return lines.map((l) => l.join("\n").trim());
  }
  function CSV(rows) {
    const quote = (v) => {
      let s = String(v ?? "");
      if (typeof v === "string" && /^[\s\x00-\x1f]*[=@+\-]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    return "\ufeff" + rows.map((row) => row.map(quote).join(",")).join("\r\n") + "\r\n";
  }
  function wordDoc(zip, records, headings) {
    const x = (s) =>
      String(s)
        .replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const pkg = "http://schemas.openxmlformats.org/package/2006/";
    zip.file(
      "[Content_Types].xml",
      '<Types xmlns="' +
        pkg +
        'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    );
    zip.file(
      "_rels/.rels",
      '<Relationships xmlns="' +
        pkg +
        'relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    );
    const body = records
      .map(
        ({ name, text }) =>
          (headings ? "<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>" + x(name) + "</w:t></w:r></w:p>" : "") +
          text
            .split("\n")
            .map(
              (line) =>
                '<w:p><w:pPr><w:spacing w:after="0"/>' +
                (/^[\s\d]*[\u0590-\u08ff]/.test(line) ? "<w:bidi/>" : "") +
                '</w:pPr><w:r><w:t xml:space="preserve">' +
                x(line).replace(/\t/g, '</w:t><w:tab/><w:t xml:space="preserve">') +
                "</w:t></w:r></w:p>",
            )
            .join(""),
      )
      .join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    zip.file(
      "word/document.xml",
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        body +
        "<w:sectPr/></w:body></w:document>",
    );
    return zip.generateAsync({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
  }
  function otsu(hist, n) {
    let count = 0,
      score = -1,
      total = 0,
      s = 0,
      best = 127;
    for (let i = 0; i < 256; i++) total += i * hist[i];
    for (let i = 0; i < 255; i++) {
      count += hist[i];
      s += i * hist[i];
      if (!count || count === n) continue;
      const value = (s * n - total * count) ** 2 / (count * (n - count));
      if (value > score) {
        score = value;
        best = i;
      }
    }
    return best;
  }
  // Exclude the empty wedges introduced by rotation from the local background.
  // Treating them as white paper can turn a shadowed sheet edge into false letters.
  function maskPadding(ctx, angle, w, h) {
    const { width, height } = ctx.canvas;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.translate(width / 2, height / 2);
    ctx.rotate(angle);
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.clip("evenodd");
    ctx.resetTransform();
    ctx.clearRect(0, 0, width, height);
    ctx.restore();
  }
  function filter(image, opt) {
    const p = image.data,
      n = p.length / 4,
      hist = new Uint32Array(256),
      mono = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const j = 4 * i,
        v = Math.round(p[j] * 0.299 + p[j + 1] * 0.587 + p[j + 2] * 0.114);
      mono[i] = opt.invert ? 255 - v : v;
      hist[mono[i]]++;
    }
    // Local mean threshold with a sliding column sum. Keeps memory proportional
    // to the row width and handles shadows that skew a page-wide histogram.
    if (opt.mode === "adaptive") {
      const w = image.width,
        h = image.height,
        rad = Math.max(12, Math.round(Math.min(w, h) / 30));
      const sums = new Uint32Array(w),
        counts = new Uint32Array(w);
      const row = (y, k) => {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (p[4 * i + 3] < 250) continue;
          sums[x] += k * mono[i];
          counts[x] += k;
        }
      };
      for (let y = 0; y < Math.min(rad, h); y++) row(y, 1);
      for (let y = 0; y < h; y++) {
        if (y + rad < h) row(y + rad, 1);
        if (y > rad) row(y - rad - 1, -1);
        let sum = 0,
          count = 0;
        for (let x = 0; x < Math.min(w, rad); x++) {
          sum += sums[x];
          count += counts[x];
        }
        for (let x = 0; x < w; x++) {
          if (x + rad < w) {
            sum += sums[x + rad];
            count += counts[x + rad];
          }
          if (x > rad) {
            sum -= sums[x - rad - 1];
            count -= counts[x - rad - 1];
          }
          const i = y * w + x;
          p[i * 4] =
            p[i * 4 + 1] =
            p[i * 4 + 2] =
              p[i * 4 + 3] >= 250 && (mono[i] + 7) * count < sum * 0.96 ? 0 : 255;
        }
      }
      for (let i = 3; i < p.length; i += 4) p[i] = 255;
      return image;
    }
    let lo = 0,
      hi = 255;
    if (opt.mode === "stretch") {
      let a = 0,
        b = 0;
      while (lo < 255 && (a += hist[lo]) < n * 0.012) lo++;
      while (hi > 0 && (b += hist[hi]) < n * 0.012) hi--;
      if (hi - lo < 15) {
        lo = 0;
        hi = 255;
      }
    }
    const threshold = opt.mode === "binary" ? otsu(hist, n) : opt.threshold;
    for (let i = 0; i < n; i++) {
      const v =
        opt.mode === "binary" || opt.mode === "manual"
          ? mono[i] <= threshold
            ? 0
            : 255
          : ((mono[i] - lo) * 255) / (hi - lo);
      p[4 * i] = p[4 * i + 1] = p[4 * i + 2] = v;
    }
    return image;
  }
  // Search small angles for the most concentrated horizontal ink projection.
  function level(img) {
    const { data, width: w, height: h } = filter(img, { mode: "adaptive" });
    const pts = [];
    for (let y = 2; y < h - 2; y++)
      for (let x = 2; x < w - 2; x++)
        if (!data[(y * w + x) * 4] && data[((y - 1) * w + x) * 4]) pts.push(x, y);
    if (pts.length < 160) throw Error("Too few text edges to level. Adjust the angle manually.");
    let score = -1,
      angle = 0;
    for (let k = -60; k <= 60; k++) {
      const slope = Math.tan((k * Math.PI) / 1800),
        rows = new Uint32Array(h + w);
      for (let i = 0; i < pts.length; i += 2) rows[Math.round(pts[i + 1] + slope * pts[i] + w * 0.25)]++;
      let weight = 0;
      for (let j = 1; j < rows.length; j++) weight += rows[j] ** 2;
      if (weight > score) {
        angle = k / 10;
        score = weight;
      }
    }
    return angle;
  }
  // Compare the original word streams. Resynchronize on nearby matches to avoid
  // marking every following word when the model skips a token. Bound the search
  // per mismatch, even if two models segment an entire page differently.
  function disagreements(a, b) {
    const result = [];
    const A = a.map((w) => w.text.normalize()),
      B = b.map((w) => w.text.normalize());
    let i = 0,
      j = 0;
    while (i < A.length || j < B.length) {
      if (i < A.length && A[i] === B[j]) {
        i++;
        j++;
        continue;
      }
      let left = +(i < A.length),
        right = +(j < B.length);
      find: for (let size = 1; size <= 12; size++) {
        for (let l = 0; l <= size; l++) {
          const r = size - l;
          if (i + l < A.length && j + r < B.length && A[i + l] === B[j + r]) {
            left = l;
            right = r;
            break find;
          }
        }
      }
      const current = A.slice(i, i + left).join(" "),
        other = B.slice(j, j + right).join(" ");
      result.push({ current, other, word: a[i] || a[i - 1] || b[j] });
      i += left;
      j += right;
    }
    return result;
  }
  return { disagreements, pages, extract, clean, removeRepeats, CSV, wordDoc, filter, level, maskPadding };
}
if (typeof module !== "undefined") module.exports = textEngine();
