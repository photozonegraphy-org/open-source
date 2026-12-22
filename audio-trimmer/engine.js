/* PhotoZone Audio Trimmer · MIT. All offsets are PCM frames, end exclusive. */
const PhotoZoneAudio = (() => {
  const rate = 48000;
  function analyze(channels) {
    const length = channels[0]?.length,
      step = 480;
    if (!length || length > 300 * rate || channels.length > 2 || channels.some((c) => c.length !== length))
      throw Error("Choose a mono or stereo recording up to five minutes.");
    const peaks = new Float32Array(Math.ceil(length / step));
    for (const c of channels)
      for (let i = 0; i < length; i++) {
        const v = Math.abs(c[i]);
        if (!Number.isFinite(v)) throw Error("The recording contains invalid audio samples.");
        const b = Math.floor(i / step);
        if (v > peaks[b]) peaks[b] = v;
      }
    return { length, step, peaks, count: channels.length };
  }
  function plan({ length, peaks, step }, options) {
    const { start, end, shorten, threshold, minGap, keep, edges } = options;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > length || end <= start)
      throw Error("End must be after start and within the track.");
    const cuts = [],
      spans = [];
    const ceiling = 10 ** (threshold / 20);
    const first = Math.floor(start / step),
      last = Math.ceil(end / step);
    let quiet = true;
    function consider(i, j) {
      const a = Math.max(i * step, start),
        b = Math.min(j * step, end);
      if ((a === start && b === end) || b - a < minGap * 48) return;
      const leading = a === start,
        trailing = b === end;
      if ((leading || trailing) && !edges) return;
      const pad = keep * 24;
      const from = leading ? a : a + pad,
        to = trailing ? b : b - pad;
      if (to > from) cuts.push([from, to]);
    }
    let i = first;
    while (i < last) {
      if (peaks[i] > ceiling) {
        quiet = false;
        i++;
        continue;
      }
      const begin = i++;
      while (i < last && peaks[i] <= ceiling) i++;
      if (shorten) consider(begin, i);
    }
    let src = start,
      frames = 0;
    function append(to) {
      if (to > src) {
        spans.push({ from: src, to, offset: frames });
        frames += to - src;
      }
    }
    for (const [from, to] of cuts) {
      append(from);
      src = to;
    }
    append(end);
    return { start, end, spans, cuts, frames, quiet: shorten && quiet };
  }
  function sourceAt(edit, frame) {
    for (const { from, to, offset } of edit.spans)
      if (frame < offset + to - from) return from + Math.max(0, frame - offset);
    return edit.spans.at(-1).to;
  }
  function render(
    channels,
    edit,
    { mono = false, bits = 16, gain = 0, normalize = false, fadeIn = 0, fadeOut = 0 } = {},
  ) {
    const count = mono ? 1 : channels.length,
      bytes = bits / 8,
      block = count * bytes;
    const size = edit.frames * block;
    const buffer = new ArrayBuffer(44 + size + (size % 2)),
      view = new DataView(buffer);
    function tag(i, s) {
      for (let j = 0; j < s.length; j++) view.setUint8(i + j, s.charCodeAt(j));
    }
    tag(0, "RIFF");
    view.setUint32(4, buffer.byteLength - 8, true);
    tag(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, count, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * block, true);
    view.setUint16(32, block, true);
    view.setUint16(34, bits, true);
    tag(36, "data");
    view.setUint32(40, size, true);
    const left = channels[0],
      right = channels[1],
      mix = mono && !!right;
    const scale = 2 ** (bits - 1);
    let peak = 0,
      clipped = 0,
      k = 44;
    function write(v) {
      const sample = Math.round(Math.min(1, Math.max(-1, v)) * (v < 0 ? scale : scale - 1));
      if (bytes === 2) {
        view.setInt16(k, sample, true);
        k += 2;
      } else {
        view.setUint8(k++, sample);
        view.setUint8(k++, sample >> 8);
        view.setUint8(k++, sample >> 16);
      }
    }
    function pass(output, multiplier) {
      for (const { from, to, offset } of edit.spans) {
        // Taper both sides of every cut. Keep some full-level samples in short spans.
        const join = Math.min(192, Math.floor((to - from) / 3));
        const attack = from !== edit.start ? join : 0,
          release = to !== edit.end ? join : 0;
        for (let i = from; i < to; i++) {
          let f = multiplier;
          if (i - from < attack) f *= (i - from) / attack;
          if (to - i <= release) f *= (to - i - 1) / release;
          const pos = offset + i - from;
          if (fadeIn && pos < fadeIn * 48) f *= pos / (fadeIn * 48);
          if (fadeOut && edit.frames - pos <= fadeOut * 48) f *= (edit.frames - pos - 1) / (fadeOut * 48);
          const a = (mix ? (left[i] + right[i]) / 2 : left[i]) * f,
            b = count === 2 ? right[i] * f : 0;
          const max = Math.max(Math.abs(a), Math.abs(b));
          if (max > peak) peak = max;
          if (output) {
            if (max > 1) clipped++;
            write(a);
            if (count === 2) write(b);
          }
        }
      }
    }
    let db = gain;
    if (normalize) {
      pass(false, 1);
      db = peak ? Math.min(24, -1 - 20 * Math.log10(peak)) : 0;
      peak = 0;
    }
    pass(true, 10 ** (db / 20));
    return { buffer, peak, db, clipped };
  }
  function example() {
    const track = new Float32Array(10 * rate);
    const notes = [220, 277, 330, 415, 370, 330, 294, 247, 220, 330, 440, 554];
    notes.forEach((hz, j) => {
      const offset = Math.round((0.55 + Math.floor(j / 4) * 3.3 + (j % 4) * 0.46) * rate);
      for (let i = 0; i < 0.45 * rate; i++) {
        const t = i / rate,
          p = 2 * Math.PI * t * hz;
        track[offset + i] =
          0.48 *
          Math.min(1, t * 70, (0.45 - t) * 20) *
          Math.exp(-4 * t) *
          (Math.sin(p) + 0.22 * Math.sin(2 * p) + 0.08 * Math.sin(3 * p));
      }
    });
    return [track];
  }
  return { analyze, plan, render, sourceAt, rate, example };
})();
if (typeof module !== "undefined") module.exports = PhotoZoneAudio;
