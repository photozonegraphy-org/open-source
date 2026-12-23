/* PhotoZone Audio Joiner · MIT. Frame indices are integers, end exclusive. */
const PhotoZoneJoin = (() => {
  const rate = 48000,
    limit = 300 * rate,
    maxClips = 16;
  function schedule(clips) {
    if (!clips.length || clips.length > maxClips) throw Error("Add 1 to 16 clips.");
    let frames = 0;
    const parts = clips.map((clip, i) => {
      const { from, to, length, gain, mode, ms } = clip;
      if (
        ![from, to, length, ms].every(Number.isInteger) ||
        from < 0 ||
        to <= from ||
        to > length ||
        length > limit
      )
        throw Error("Check the start and end of clip " + (i + 1) + ".");
      if (
        !Number.isFinite(gain) ||
        gain < -30 ||
        gain > 12 ||
        !["cut", "linear", "power", "gap"].includes(mode) ||
        ms < 0 ||
        ms > 5000
      )
        throw Error("Check clip volume and transition settings.");
      const span = to - from;
      const next = clips[i + 1];
      // Bound both sides so consecutive transitions never create a three-way mix.
      const overlap =
        next && ["linear", "power"].includes(mode)
          ? Math.min(ms * 48, Math.floor(span / 2), Math.floor((next.to - next.from) / 2))
          : 0;
      const gap = next && mode === "gap" ? ms * 48 : 0;
      const start = frames;
      frames += span + gap - overlap;
      return { start, end: start + span, overlap, gap };
    });
    if (frames > limit) throw Error("The mix exceeds 5 minutes. Shorten clips or gaps.");
    return { parts, frames };
  }
  function stamp(frames) {
    const ms = Math.round(frames / 48);
    return (
      [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60].map((x) => String(x).padStart(2, "0")).join(":") +
      "." +
      String(ms % 1000).padStart(3, "0")
    );
  }
  function chapters(clips) {
    const { parts } = schedule(clips);
    return parts.map((p, i) => stamp(p.start) + "\t" + clips[i].name.replace(/[\r\n\t]/g, " ")).join("\n") + "\n";
  }
  function weight(mode, n, total) {
    const x = total === 1 ? 0.5 : n / (total - 1);
    return mode === "power" ? Math.sin((x * Math.PI) / 2) : x;
  }
  function render(clips, sources, { bits = 16, mono = false, level = "protect", fadeIn = 0, fadeOut = 0 } = {}) {
    const { frames, parts } = schedule(clips);
    if (
      ![16, 24].includes(bits) ||
      ![fadeIn, fadeOut].every((n) => Number.isInteger(n) && n >= 0 && n <= 5000) ||
      !["protect", "match", "raw"].includes(level)
    )
      throw Error("Check output settings.");
    const count = mono ? 1 : 2,
      bytes = bits / 8;
    const mix = Array.from({ length: count }, () => new Float32Array(frames));
    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i],
        part = parts[i],
        prev = parts[i - 1],
        channels = sources.get(clip.key);
      if (
        !channels ||
        channels.length < 1 ||
        channels.length > 2 ||
        channels.some((c) => c.length !== clip.length)
      )
        throw Error("Missing audio. Reopen this clip.");
      const left = channels[0],
        right = channels[1] || left;
      const gain = 10 ** (clip.gain / 20);
      for (let j = part.start, s = clip.from; j < part.end; j++, s++) {
        let g = gain;
        if (prev && j < prev.end) g *= weight(clips[i - 1].mode, j - part.start, prev.overlap);
        if (j >= part.end - part.overlap) g *= weight(clip.mode, part.end - 1 - j, part.overlap);
        if (mono) mix[0][j] += (left[s] + right[s]) * 0.5 * g;
        else {
          mix[0][j] += left[s] * g;
          mix[1][j] += right[s] * g;
        }
      }
    }
    let peak = 0;
    for (const channel of mix)
      for (let j = 0; j < frames; j++) {
        if (j < fadeIn * 48) channel[j] *= j / (fadeIn * 48);
        if (frames - j <= fadeOut * 48) channel[j] *= (frames - 1 - j) / (fadeOut * 48);
        peak = Math.max(peak, Math.abs(channel[j]));
      }
    if (!Number.isFinite(peak)) throw Error("Invalid audio samples.");
    const scale =
      level === "match" && peak
        ? Math.min(10 ** (24 / 20), 10 ** (-1 / 20) / peak)
        : level === "protect" && peak > 1
          ? 1 / peak
          : 1;
    const size = frames * bytes * count,
      buffer = new ArrayBuffer(44 + size + (size % 2)),
      view = new DataView(buffer);
    function tag(at, str) {
      for (let i = 0; i < str.length; i++) view.setUint8(at + i, str.charCodeAt(i));
    }
    tag(0, "RIFF");
    view.setUint32(4, buffer.byteLength - 8, true);
    tag(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, count, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * count * bytes, true);
    view.setUint16(32, count * bytes, true);
    view.setUint16(34, bits, true);
    tag(36, "data");
    view.setUint32(40, size, true);
    const range = 2 ** (bits - 1),
      peaks = new Float32Array(Math.min(3000, frames));
    let k = 44;
    for (let j = 0; j < frames; j++) {
      const p = Math.floor((j * peaks.length) / frames);
      for (let c = 0; c < count; c++) {
        const x = Math.max(-1, Math.min(1, mix[c][j] * scale));
        peaks[p] = Math.max(peaks[p], Math.abs(x));
        const sample = Math.round(x * (x < 0 ? range : range - 1));
        if (bytes === 2) {
          view.setInt16(k, sample, true);
          k += 2;
        } else {
          view.setUint8(k++, sample);
          view.setUint8(k++, sample >> 8);
          view.setUint8(k++, sample >> 16);
        }
      }
    }
    return { buffer, peaks, peak: peak * scale, db: 20 * Math.log10(scale) };
  }
  function example(index) {
    const duration = [3, 4.5, 3][index];
    const channel = new Float32Array(duration * rate);
    const notes = [
      [220, 277, 330, 440],
      [330, 415, 494, 370, 330, 294],
      [247, 294, 330, 220],
    ][index];
    for (let i = 0; i < channel.length; i++) {
      const t = i / rate,
        j = Math.floor(t / 0.75),
        u = t - j * 0.75;
      const p = 2 * Math.PI * notes[j] * u;
      channel[i] =
        Math.min(1, u * 70, (0.75 - u) * 25) * (0.53 * Math.sin(p) + 0.22 * Math.sin(p * 2)) * Math.exp(-2 * u);
    }
    return [channel];
  }
  return { schedule, render, example, chapters, stamp, rate, limit, maxClips };
})();
if (typeof module !== "undefined") module.exports = PhotoZoneJoin;
