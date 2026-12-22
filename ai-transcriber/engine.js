"use strict";
const Transcriber = (() => {
  const rate = 16000,
    block = 320;
  const models = [
    { id: "whisper-tiny.en", name: "Tiny", rev: "794207fec2761281fe63a23a94b7e9f53a4efbc1", bytes: 43536374 },
    { id: "whisper-base.en", name: "Base", rev: "51eefc0af78b103839eda9e7e4f4186acc6517fe", bytes: 79586556 },
  ];
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  function wav(samples) {
    const out = new ArrayBuffer(44 + 2 * samples.length),
      d = new DataView(out);
    function word(i, n) {
      d.setUint16(i, n, true);
    }
    function long(i, n) {
      d.setUint32(i, n, true);
    }
    function tag(i, str) {
      for (let c = 0; c < str.length; c++) d.setUint8(i + c, str.charCodeAt(c));
    }
    tag(0, "RIFF");
    long(4, out.byteLength - 8);
    tag(8, "WAVEfmt ");
    long(16, 16);
    word(20, 1);
    word(22, 1);
    long(24, rate);
    long(28, rate * 2);
    word(32, 2);
    word(34, 16);
    tag(36, "data");
    long(40, out.byteLength - 44);
    for (let i = 0; i < samples.length; i++)
      d.setInt16(44 + i * 2, Math.round(clamp(samples[i], -1, 1) * 32767), true);
    return out;
  }
  // Work in 20 ms frames. Prefer a quiet cut to splitting in the middle of a word.
  function regions(samples, from, to, gate) {
    const start = from * 16,
      end = Math.min(samples.length, to * 16);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= end || !Number.isFinite(gate))
      throw Error("Select an interval inside the recording.");
    const levels = [];
    for (let i = start; i < end; i += block) {
      let energy = 0;
      for (let j = i; j < Math.min(end, i + block); j++) energy += samples[j] ** 2;
      levels.push(Math.sqrt(energy / block));
    }
    const threshold = 10 ** (gate / 20),
      spans = [];
    let a = -1,
      last = -1,
      count = 0;
    function finish() {
      if (count >= 6) {
        const span = { a: Math.max(a - 12, 0), b: Math.min(last + 16, levels.length) };
        const prev = spans.at(-1);
        if (prev && span.b - prev.a <= 1100 && span.a - prev.b < 90) prev.b = span.b;
        else spans.push(span);
      }
      a = -1;
      count = 0;
    }
    for (let i = 0; i < levels.length; i++) {
      if (levels[i] >= threshold) {
        if (a < 0) a = i;
        last = i;
        count++;
      } else if (a >= 0 && i - last >= 38) finish();
    }
    finish();
    const chunks = [];
    for (let { a, b } of spans) {
      while (a < b) {
        let stop = b;
        if (b - a > 1250) {
          let cost = Infinity;
          for (let k = a + 800; k <= a + 1150; k++) {
            const value = levels[k - 1] + levels[k] + levels[k + 1] + (a + 1150 - k) * 0.000001;
            if (value < cost) {
              cost = value;
              stop = k;
            }
          }
        }
        chunks.push({ start: from + a * 20, end: Math.min(to, from + stop * 20) });
        a = stop;
      }
    }
    return chunks;
  }
  function clip(samples, region, boost) {
    const part = samples.slice(region.start * 16, region.end * 16);
    if (boost) {
      let peak = 0;
      for (const n of part) peak = Math.max(peak, Math.abs(n));
      const gain = Math.min(16, 0.9 / (peak || 1));
      if (gain > 1) for (let i = 0; i < part.length; i++) part[i] *= gain;
    }
    return part;
  }
  function clean(s) {
    return s.replace(/\s+/g, " ").trim();
  }
  function segments(data, region) {
    const result = [];
    const chunks = data.chunks?.length ? data.chunks : [{ text: data.text }];
    for (const [i, chunk] of chunks.entries()) {
      const text = clean(chunk.text || "");
      if (!text || /^(?:\[.*?\]|\(.*?\)|[♪♫\s.]+)$/u.test(text)) continue;
      const time = (n) => (Number.isFinite(n) ? region.start + Math.round(n * 1000) : null);
      const earliest = result.at(-1)?.end ?? region.start;
      const start = clamp(time(chunk.timestamp?.[0]) ?? earliest, earliest, region.end);
      const end = clamp(
        time(chunk.timestamp?.[1]) ?? time(chunks[i + 1]?.timestamp?.[0]) ?? region.end,
        start,
        region.end,
      );
      if (end <= start) {
        if (result.length) result.at(-1).text += " " + text;
        continue;
      }
      result.push({ start, end, text });
    }
    return result;
  }
  function validate(items, duration) {
    let prev = 0;
    if (items.length > 3000) throw Error("Keep the transcript under 3,001 segments.");
    for (const c of items) {
      if (
        !Number.isInteger(c.start) ||
        !Number.isInteger(c.end) ||
        c.end > duration ||
        c.start < prev ||
        c.start >= c.end
      )
        throw Error("Check the start and end. Segments must stay in order without overlap.");
      if (c.text.length > 1000) throw Error("Split long segments into parts of up to 1,000 characters.");
      prev = c.end;
    }
    return items;
  }
  function flags(c) {
    const text = clean(c.text),
      list = [];
    if (!text) list.push("Empty");
    if (([...text].length * 1000) / (c.end - c.start) > 21) list.push("Fast");
    if (c.end - c.start > 8000 || text.length > 90) list.push("Long");
    if (/(.{4,40}?)\1{2}/i.test(text)) list.push("Repeated");
    return list;
  }
  function split(c, at, cursor) {
    if (at <= c.start || at >= c.end) throw Error("Seek inside the segment before splitting.");
    const words = [...c.text.matchAll(/\s+/g)].map((m) => m.index);
    const aim = (c.text.length * (at - c.start)) / (c.end - c.start);
    const pos =
      cursor > 0 && cursor < c.text.length
        ? cursor
        : words.sort((a, b) => Math.abs(aim - a) - Math.abs(aim - b))[0];
    if (!pos || /[\uDC00-\uDFFF]/.test(c.text[pos]) || !c.text.slice(pos).trim() || !c.text.slice(0, pos).trim())
      throw Error("Place the text cursor between words before splitting.");
    return [
      { start: c.start, end: at, text: c.text.slice(0, pos).trim() },
      { start: at, end: c.end, text: c.text.slice(pos).trim() },
    ];
  }
  return { rate, models, wav, regions, clip, segments, validate, flags, split, clamp };
})();
if (typeof module !== "undefined") module.exports = Transcriber;
