"use strict";
const MusicBox = (() => {
  const rate = 44100;
  const names = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
  const scales = {
    "Major pentatonic": [0, 2, 4, 7, 9],
    "Minor pentatonic": [0, 3, 5, 7, 10],
    Major: [0, 2, 4, 5, 7, 9, 11],
    "Natural minor": [0, 2, 3, 5, 7, 8, 10],
    Dorian: [0, 2, 3, 5, 7, 9, 10],
    "Whole tone": [0, 2, 4, 6, 8, 10],
    Hirajoshi: [0, 2, 3, 7, 8],
    "Major triad": [0, 4, 7],
  };
  const voices = {
    "Music box": 10,
    Marimba: 12,
    "Glass bells": 14,
    "Soft piano": 0,
    "Plucked strings": 24,
    "Warm synth": 89,
  };
  const defaults = {
    voice: "Music box",
    scale: "Major pentatonic",
    root: 0,
    octave: 4,
    tempo: 96,
    steps: 32,
    mode: "light",
    direction: "right",
    position: 51,
    band: 18,
    density: 85,
    swing: 8,
    echo: 18,
    bass: 38,
    beat: 0,
    normalize: true,
    flip: false,
  };
  const presets = {
    "Music box": {},
    "After dark": {
      voice: "Soft piano",
      scale: "Minor pentatonic",
      root: 2,
      tempo: 78,
      beat: 38,
      bass: 60,
      swing: 23,
      echo: 12,
    },
    "Rain glass": {
      voice: "Glass bells",
      scale: "Hirajoshi",
      tempo: 112,
      root: 5,
      mode: "color",
      density: 64,
      echo: 36,
    },
    Boardwalk: {
      voice: "Marimba",
      scale: "Major",
      tempo: 126,
      beat: 64,
      bass: 58,
      density: 94,
      swing: 18,
      mode: "edge",
    },
    Sunset: {
      voice: "Plucked strings",
      scale: "Dorian",
      tempo: 88,
      root: 7,
      octave: 3,
      beat: 24,
      bass: 42,
      swing: 12,
    },
    "Deep space": {
      voice: "Warm synth",
      scale: "Whole tone",
      root: 3,
      octave: 3,
      tempo: 68,
      mode: "color",
      density: 62,
      bass: 50,
      echo: 43,
    },
  };
  const note = (n) => names[n % 12] + (Math.floor(n / 12) - 1);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const freq = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const keys = (p) => {
    const scale = scales[p.scale];
    return Array.from(
      { length: 12 },
      (_, i) => (p.octave + 1) * 12 + p.root + Math.floor(i / scale.length) * 12 + scale[i % scale.length],
    );
  };
  function zone(p, i) {
    const horizontal = ["right", "left"].includes(p.direction);
    const k = ["left", "up"].includes(p.direction) ? p.steps - 1 - i : i;
    const start = clamp(p.position / 100 - p.band / 200, 0, 1 - p.band / 100);
    const a = k / p.steps,
      b = (k + 1) / p.steps,
      end = start + p.band / 100;
    return horizontal ? [a, start, b, end] : [start, a, end, b];
  }
  function scan(image, p) {
    const { data, width: w, height: h } = image;
    const samples = [];
    for (let i = 0; i < p.steps; i++) {
      const [l, t, r, b] = zone(p, i);
      let R = 0,
        G = 0,
        B = 0,
        square = 0,
        count = 0;
      const x0 = Math.min(w - 1, Math.floor(l * w)),
        y0 = Math.min(h - 1, Math.floor(t * h));
      for (let y = y0; y < Math.min(h, Math.ceil(b * h)); y++) {
        for (let x = x0; x < Math.min(w, Math.ceil(r * w)); x++) {
          const k = (y * w + x) * 4;
          R += data[k];
          G += data[k + 1];
          B += data[k + 2];
          const v = 0.2126 * data[k] + 0.7152 * data[k + 1] + 0.0722 * data[k + 2];
          square += v * v;
          count++;
        }
      }
      R /= count;
      G /= count;
      B /= count;
      const light = (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255;
      const detail = Math.min(1, Math.sqrt(Math.max(0, square / count - (255 * light) ** 2)) / 74);
      const max = Math.max(R, G, B),
        delta = max - Math.min(R, G, B);
      const hue =
        delta < 4
          ? light
          : (((max === R ? (G - B) / delta : max === G ? 2 + (B - R) / delta : 4 + (R - G) / delta) + 6) %
              6) /
            6;
      const value = p.mode === "edge" ? detail : p.mode === "color" ? hue : light;
      const color = "#" + [R, G, B].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
      samples.push({ value, light, detail, color });
    }
    return samples;
  }
  function score(image, p, edits = {}) {
    const palette = scan(image, p),
      notes = keys(p);
    const values = palette.map((s) => s.value),
      lo = Math.min(...values),
      span = Math.max(...values) - lo;
    const ranked = palette
      .map((s, i) => ({
        i,
        priority:
          s.detail * 0.45 +
          s.light * 0.2 +
          (i % 4 === 0 ? 0.36 : i % 2 === 0 ? 0.16 : 0) +
          ((i * 37) % 11) * 0.014,
      }))
      .sort((a, b) => b.priority - a.priority);
    const chosen = new Set(ranked.slice(0, Math.round((p.steps * p.density) / 100)).map((s) => s.i));
    const step = 240;
    const tick = (i) => Math.round((i + ((i % 2) * p.swing) / 100) * step);
    const events = [],
      columns = [];
    for (let i = 0; i < p.steps; i++) {
      const s = palette[i],
        at = tick(i),
        duration = tick(i + 1) - at;
      let v = p.normalize && span > 0.025 ? (s.value - lo) / span : s.value;
      if (p.flip) v = 1 - v;
      const auto = chosen.has(i) ? clamp(Math.round(v * 11), 0, 11) : -1;
      const row = Object.hasOwn(edits, i) ? edits[i] : auto;
      const velocity = Math.round(54 + 48 * s.light + 16 * s.detail);
      const pitch = notes[row];
      columns.push({ ...s, row, pitch, auto, at, velocity });
      if (row >= 0) events.push({ at, pitch, velocity, channel: 0, length: Math.round(duration * 0.86) });
      if (p.bass && i % 4 === 0) {
        const base = 36 + p.root + (i % 8 === 4 && scales[p.scale].includes(7) ? 7 : 0);
        events.push({ at, pitch: base, velocity: Math.round(p.bass * 0.93), channel: 1, length: step * 3 });
      }
      if (p.beat) {
        const pitch = i % 4 === 0 ? 36 : i % 4 === 2 ? 38 : 42;
        events.push({
          at,
          pitch,
          velocity: Math.round(p.beat * (pitch === 42 ? 0.52 : 0.96)),
          channel: 9,
          length: 90,
        });
      }
    }
    const ticks = p.steps * step,
      us = Math.round(60000000 / p.tempo);
    return { columns, notes, events, ticks, us, seconds: (ticks * us) / 480000000 };
  }
  const tau = Math.PI * 2;
  const tables = new Map();
  function sound(voice, pitch, length) {
    const key = [voice, pitch, length].join("/");
    if (tables.has(key)) return tables.get(key);
    const data = new Float32Array(length),
      w = tau * freq(pitch);
    let noise = 8241;
    for (let i = 0; i < length; i++) {
      const t = i / rate,
        a = t * w;
      const sin = Math.sin,
        exp = Math.exp;
      let s;
      switch (voice) {
        case "Bass":
          s = (sin(a) + 0.18 * sin(2 * a)) * exp(-3 * t);
          break;
        case "Marimba":
          s = (sin(a) + 0.42 * sin(4.01 * a) * exp(-14 * t)) * exp(-9 * t);
          break;
        case "Glass bells":
          s = (sin(a) + 0.32 * sin(2.01 * a) + 0.14 * sin(3.99 * a)) * exp(-2.9 * t);
          break;
        case "Soft piano":
          s = (sin(a) + 0.38 * sin(2 * a) * exp(-4 * t) + 0.21 * sin(3 * a) * exp(-10 * t)) * exp(-4 * t);
          break;
        case "Plucked strings":
          s = (sin(a) + 0.46 * sin(2 * a) + 0.24 * sin(3 * a) + 0.09 * sin(4 * a)) * exp(-6 * t);
          break;
        case "Warm synth":
          s = (sin(a) + 0.35 * sin(1.005 * a) + 0.16 * sin(2 * a)) * Math.min(1, 14 * t) * exp(-2.7 * t);
          break;
        case "Drums": {
          noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0;
          const n = noise / 2147483648 - 1;
          s =
            pitch === 36
              ? sin(tau * (53 * t + 2.6 * (1 - exp(-40 * t)))) * exp(-15 * t)
              : pitch === 38
                ? (0.65 * n + 0.25 * sin(1150 * t)) * exp(-18 * t)
                : n * exp(-48 * t);
          break;
        }
        default:
          s =
            (sin(a) + 0.32 * sin(2.001 * a) * exp(-6 * t) + 0.14 * sin(4.1 * a) * exp(-14 * t)) *
            exp(-4.6 * t);
      }
      data[i] = s * Math.min(1, i / (voice === "Drums" ? 36 : 158), (length - i - 1) / 550);
    }
    if (tables.size >= 64) tables.delete(tables.keys().next().value);
    tables.set(key, data);
    return data;
  }
  function render(sequence, p) {
    const n = Math.round(rate * sequence.seconds),
      pcm = new Float32Array(n);
    for (const e of sequence.events) {
      const voice = e.channel === 0 ? p.voice : e.channel === 1 ? "Bass" : "Drums";
      const len =
        voice === "Drums"
          ? 0.36
          : voice === "Bass"
            ? 0.72
            : voice === "Glass bells" || voice === "Warm synth"
              ? 1.45
              : 1;
      const wave = sound(voice, e.pitch, Math.round(len * rate));
      const gain = (e.velocity / 127) * (e.channel === 9 ? 0.44 : 0.38);
      const offset = Math.round((n * e.at) / sequence.ticks);
      for (let i = 0; i < wave.length; i++) pcm[(i + offset) % n] += gain * wave[i];
    }
    if (p.echo) {
      const dry = pcm.slice(),
        delay = Math.round((n * 3) / p.steps),
        mix = p.echo / 100;
      for (let i = 0; i < n; i++)
        pcm[i] += dry[(i + n - delay) % n] * mix + dry[(i + n - delay * 2) % n] * mix * mix;
    }
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(pcm[i]));
    if (peak > 0.92) for (let i = 0; i < n; i++) pcm[i] *= 0.92 / peak;
    return pcm;
  }
  function wav(pcm) {
    const buf = new ArrayBuffer(44 + pcm.length * 2),
      v = new DataView(buf);
    const string = (i, s) => {
      for (const c of s) v.setUint8(i++, c.charCodeAt(0));
    };
    const u32 = (i, x) => v.setUint32(i, x, true),
      u16 = (i, x) => v.setUint16(i, x, true);
    string(0, "RIFF");
    u32(4, buf.byteLength - 8);
    string(8, "WAVEfmt ");
    u32(16, 16);
    u16(20, 1);
    u16(22, 1);
    u32(24, rate);
    u32(28, rate * 2);
    u16(32, 2);
    u16(34, 16);
    string(36, "data");
    u32(40, pcm.length * 2);
    for (let i = 0; i < pcm.length; i++)
      v.setInt16(44 + i * 2, Math.round(clamp(pcm[i], -1, 1) * 32767), true);
    return new Uint8Array(buf);
  }
  function midi(s, p) {
    const be = (x) => [x >>> 24, (x >>> 16) & 255, (x >>> 8) & 255, x & 255];
    const vlq = (x) => {
      const b = [x & 127];
      while ((x >>= 7)) b.unshift((x & 127) | 128);
      return b;
    };
    const track = [
      0,
      255,
      81,
      3,
      ...be(s.us).slice(1),
      0,
      255,
      88,
      4,
      4,
      2,
      24,
      8,
      0,
      192,
      voices[p.voice],
      0,
      193,
      33,
    ];
    const messages = [];
    for (const e of s.events) {
      messages.push(
        [e.at, 144 + e.channel, e.pitch, e.velocity],
        [e.at + e.length, 128 + e.channel, e.pitch, 0],
      );
    }
    let prev = 0;
    for (const [time, ...msg] of messages.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
      track.push(...vlq(time - prev), ...msg);
      prev = time;
    }
    track.push(...vlq(s.ticks - prev), 255, 47, 0);
    return Uint8Array.from([
      77,
      84,
      104,
      100,
      0,
      0,
      0,
      6,
      0,
      0,
      0,
      1,
      1,
      224,
      77,
      84,
      114,
      107,
      ...be(track.length),
      ...track,
    ]);
  }
  return {
    names,
    scales,
    voices,
    defaults,
    presets,
    keys,
    note,
    zone,
    score,
    sound,
    rate,
    render,
    wav,
    midi,
  };
})();
if (typeof module !== "undefined") module.exports = MusicBox;
