"use strict";
// Dedicated worker for the two PaddleOCR ONNX models. Only pixels from the
// selected page reach this worker. All coordinates are relative to that crop.
let detector, recognizer, alphabet;
const status = (label) => postMessage({ label });
async function setup(base) {
  const runtime = new URL("../../content-aware-fill/vendor/", base).href;
  importScripts(runtime + "ort.wasm.min.js");
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = runtime;
  ort.env.logLevel = "error";
  const files = base + "models/paddle/";
  const session = (name) =>
    ort.InferenceSession.create(files + name + ".onnx", {
      executionProviders: ["wasm"],
      logSeverityLevel: 3,
    });
  status("Loading text detector");
  detector = await session("detect");
  status("Loading English reader");
  alphabet = await (await fetch(files + "characters.json")).json();
  recognizer = await session("english");
}
function context(w, h) {
  return new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
}
async function infer(session, input, w, h) {
  const tensor = new ort.Tensor("float32", input, [1, 3, h, w]);
  const outputs = await session.run({ [session.inputNames[0]]: tensor });
  return outputs[session.outputNames[0]];
}
// DB probability map to oriented line regions. Use eight-connected foreground,
// estimate the center line by regression, then restore the shrunk text margin.
function regions(data, w, h) {
  const offsets = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1],
    queue = new Int32Array(w * h),
    found = [];
  for (let i = 0; i < data.length; i++) {
    if (!(data[i] > 0.3)) continue;
    let head = 0,
      n = 1,
      sum = data[i],
      left = w,
      right = 0,
      top = h,
      bottom = 0,
      X = 0,
      Y = 0,
      XX = 0,
      XY = 0;
    data[i] = 0;
    queue[0] = i;
    while (head < n) {
      const j = queue[head++],
        x = j % w,
        y = (j - x) / w;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      X += x;
      Y += y;
      XX += x * x;
      XY += x * y;
      for (const delta of offsets) {
        const k = j + delta;
        if (data[k] > 0.3 && Math.abs((k % w) - x) <= 1) {
          sum += data[k];
          data[k] = 0;
          queue[n++] = k;
        }
      }
    }
    const ww = right - left + 1,
      hh = bottom - top + 1;
    if (n < 8 || ww < 3 || hh < 2 || sum / n < 0.54 || hh > ww * 4) continue;
    const slope = ww > hh * 3 ? (n * XY - X * Y) / (n * XX - X * X) : 0;
    const skew = Math.abs(slope) < 0.27 ? slope : 0,
      cx = (left + right + 1) / 2;
    let low = h,
      high = -h;
    for (let j = 0; j < n; j++) {
      const a = queue[j],
        x = a % w,
        y = (a - x) / w - skew * (x + 0.5 - cx);
      low = Math.min(low, y);
      high = Math.max(high, y + 1);
    }
    const thickness = high - low;
    const pad = (0.72 * ww * thickness) / (ww + thickness);
    found.push({
      x: cx / w,
      y: (high + low) / 2 / h,
      width: (ww + 2 * pad) / w,
      height: (thickness + 1.85 * pad) / h,
      skew: (skew * w) / h,
      score: sum / n,
    });
  }
  return found;
}
async function detect(image, limit) {
  const scale = Math.min(limit / Math.max(image.width, image.height), 2);
  const round = (n) => Math.max(32, Math.round((n * scale) / 32) * 32);
  const w = round(image.width),
    h = round(image.height),
    n = w * h;
  const ctx = context(w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, w, h);
  const bytes = ctx.getImageData(0, 0, w, h).data,
    input = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    input[i] = (bytes[4 * i + 2] / 255 - 0.485) / 0.229;
    input[i + n] = (bytes[4 * i + 1] / 255 - 0.456) / 0.224;
    input[i + 2 * n] = (bytes[4 * i] / 255 - 0.406) / 0.225;
  }
  const out = await infer(detector, input, w, h);
  const lines = regions(out.data, w, h);
  out.dispose();
  return lines;
}
function decode(result, span, rect) {
  const [, steps, n] = result.dims,
    probs = result.data;
  if (n !== alphabet.length) throw Error("Mismatched OCR alphabet.");
  let prev = -1,
    sum = 0;
  const chars = [];
  for (let i = 0; i < steps; i++) {
    let k = 0;
    for (let j = 1; j < n; j++) if (probs[i * n + j] > probs[i * n + k]) k = j;
    if (k && prev !== k) {
      const conf = probs[i * n + k];
      chars.push({ char: alphabet[k], conf, at: (i + 0.5) / span });
      sum += conf;
    }
    prev = k;
  }
  const text = chars
    .map((v) => v.char)
    .join("")
    .trim();
  const words = [];
  for (let i = 0; i < chars.length;) {
    if (!chars[i].char.trim()) {
      i++;
      continue;
    }
    let end = i + 1;
    while (end < chars.length && chars[end].char.trim()) end++;
    const part = chars.slice(i, end),
      x0 = i ? Math.max(0, (chars[i - 1].at + chars[i].at) / 2) : 0,
      x1 = end === chars.length ? 1 : Math.min(1, (chars[end - 1].at + chars[end].at) / 2);
    const left = rect.x + (x0 - 0.5) * rect.width,
      right = rect.x + (x1 - 0.5) * rect.width;
    const baseline = (x) => rect.y + rect.skew * (x - rect.x);
    const box = [
      left,
      Math.min(baseline(left), baseline(right)) - rect.height / 2,
      right,
      Math.max(baseline(left), baseline(right)) + rect.height / 2,
    ].map((x) => Math.min(1, Math.max(x, 0)));
    const confidence = part.reduce((s, c) => s + c.conf, 0) / part.length;
    words.push({ text: part.map((t) => t.char).join(""), confidence: Math.round(confidence * 100), box });
    i = end;
  }
  return { ...rect, words, text, confidence: sum / Math.max(1, chars.length) };
}
async function recognize(image, r, padding = 1) {
  const a = r.width * image.width,
    b = r.height * image.height * padding;
  const width = Math.max(12, Math.min(2560, Math.round((48 * a) / b)));
  const w = Math.max(320, Math.ceil(width / 8) * 8),
    ctx = context(w, 48);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, 48);
  ctx.imageSmoothingQuality = "high";
  ctx.translate(width / 2, 24);
  ctx.scale(width / a, 48 / b);
  ctx.transform(1, (-r.skew * image.height) / image.width, 0, 1, 0, 0);
  ctx.drawImage(image, -r.x * image.width, -r.y * image.height);
  const pixels = ctx.getImageData(0, 0, width, 48).data,
    len = w * 48,
    input = new Float32Array(len * 3);
  for (let y = 0; y < 48; y++)
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4,
        k = y * w + x;
      input[k] = pixels[p + 2] / 127.5 - 1;
      input[k + len] = pixels[p + 1] / 127.5 - 1;
      input[k + 2 * len] = pixels[p] / 127.5 - 1;
    }
  const out = await infer(recognizer, input, w, 48);
  const line = decode(out, width / 8, r);
  out.dispose();
  return line;
}

function assemble(lines, layout) {
  // Estimate page tilt from wide detections, so separate fields on the
  // same printed baseline are grouped even on a skewed scan.
  const slopes = lines
    .filter((r) => r.width > 0.12)
    .map((r) => r.skew)
    .sort((a, b) => a - b);
  const tilt = slopes.length >= 3 ? slopes[Math.floor(slopes.length / 2)] : 0;
  for (const r of lines) r.baseline = r.y - tilt * (r.x - 0.5);
  const rows = [];
  for (const r of lines.sort((a, b) => a.baseline - b.baseline)) {
    const last = rows.at(-1);
    if (last && Math.abs(last.y - r.baseline) < 0.5 * Math.max(r.height, last.height)) last.lines.push(r);
    else rows.push({ lines: [r], y: r.baseline, height: r.height });
  }
  const text = [],
    words = [];
  function emit(parts) {
    let line = "",
      last = null;
    for (const r of parts) {
      if (last)
        line += layout === "table" || r.x - r.width / 2 - last.x - last.width / 2 > 0.035 ? "\t" : " ";
      line += r.text;
      words.push(...r.words);
      last = r;
    }
    if (line) text.push(line);
  }
  let left = [],
    right = [];
  function flush() {
    for (const part of [...left, ...right]) emit(part);
    left = [];
    right = [];
  }
  for (const row of rows) {
    const parts = row.lines.sort((a, b) => a.x - b.x);
    if (layout !== "columns" || parts.some((r) => r.x - r.width / 2 < 0.49 && r.x + r.width / 2 > 0.51)) {
      flush();
      emit(parts);
    } else {
      left.push(parts.filter((r) => r.x < 0.5));
      right.push(parts.filter((r) => r.x >= 0.5));
    }
  }
  flush();
  return {
    text: text.join("\n"),
    words,
    confidence: Math.floor(words.reduce((s, v) => s + v.confidence, 0) / Math.max(1, words.length)),
  };
}
// Use perimeter geometry and recognition evidence together. Never discard lines
// just because they sit near an edge or have low confidence.
function decoration(r, frame) {
  if (!frame) return false;
  const { w, h, mask } = frame;
  const x0 = Math.max(0, Math.floor((r.x - r.width / 2) * w)),
    x1 = Math.min(w, Math.ceil((r.x + r.width / 2) * w));
  const y0 = Math.max(0, Math.floor((r.y - r.height / 2) * h)),
    y1 = Math.min(h, Math.ceil((r.y + r.height / 2) * h));
  let count = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) count += mask[y * w + x];
  const coverage = count / Math.max(1, (x1 - x0) * (y1 - y0));
  const s = r.text.replace(/\s+/g, "");
  const repeated = s.length > 2 && new Set(s.toLowerCase()).size <= Math.ceil(s.length * 0.28);
  return coverage > 0.27 && (r.confidence < 0.8 || (repeated && r.confidence < 0.94) || !/[a-z0-9]/i.test(s));
}
async function read(image, layout, frame) {
  status("Locating print");
  let lines = await detect(image, 1344);
  // On skewed sheets a tiny line can be split into fragments by a border.
  // Redetect on a level raster and project boxes back onto the original.
  const wide = lines
    .filter((r) => r.width > 0.15)
    .map((r) => r.skew)
    .sort((a, b) => a - b);
  const tilt = wide[Math.floor(wide.length / 2)];
  if (wide.length >= 4 && Math.abs(tilt) > 0.009 && Math.abs(tilt) < 0.18) {
    status("Aligning rows");
    const w = Math.min(1900, image.width),
      h = Math.round((w * image.height) / image.width);
    const extra = Math.ceil((Math.abs(tilt) * h) / 2),
      ctx = context(w, h + 2 * extra);
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, w, h + extra * 2);
    ctx.setTransform(1, (-tilt * h) / w, 0, 1, 0, extra + (tilt * h) / 2);
    ctx.drawImage(image, 0, 0, w, h);
    const aligned = await detect(ctx.canvas, 1632);
    if (aligned.length >= lines.length * 0.7)
      lines = aligned.map((r) => ({
        ...r,
        y: (r.y * (h + extra * 2) - extra) / h + tilt * (r.x - 0.5),
        height: (r.height * (h + extra * 2)) / h,
        skew: (r.skew * (h + extra * 2)) / h + tilt,
      }));
  }
  if (lines.length > 650) throw Error("Too many text regions. Select part of the page and retry.");
  const recognized = [],
    excluded = [];
  for (let i = 0; i < lines.length; i++) {
    if (i % 5 === 0) status("Reading region " + (i + 1) + " / " + lines.length);
    let line = await recognize(image, lines[i]);
    if (!line.text) continue;
    if (decoration(line, frame)) {
      excluded.push(line.text);
      continue;
    }
    recognized.push(line);
  }
  return { ...assemble(recognized, layout), excluded };
}
self.onmessage = async ({ data }) => {
  try {
    if (data.base) {
      await setup(data.base);
      postMessage({ ready: true });
    } else postMessage({ result: await read(data.image, data.layout, data.frame) });
  } catch (e) {
    postMessage({ error: e.message || "Document analysis failed." });
  } finally {
    data.image?.close();
  }
};
