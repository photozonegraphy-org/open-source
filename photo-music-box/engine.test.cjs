const assert = require("node:assert/strict");
const { defaults, scales, voices, zone, keys, score, render, wav, midi, rate } = require("./engine");
const image = { width: 64, height: 64, data: new Uint8ClampedArray(64 * 64 * 4) };
for (let y = 0; y < 64; y++)
  for (let x = 0; x < 64; x++) {
    const k = (64 * y + x) * 4;
    image.data.set([4 * x, 4 * y, 255 - 4 * y, 255], k);
  }
const p = { ...defaults, density: 100 };
const seq = score(image, p);
assert.equal(seq.columns.length, 32);
assert.equal(seq.seconds, 10);
assert.equal(seq.columns[0].row, 0);
assert.equal(seq.columns.at(-1).row, 11);
assert.ok(seq.columns.every((c, i) => i === 0 || c.light >= seq.columns[i - 1].light));
assert.equal(score(image, p, { 0: -1, 3: 9 }).columns[0].row, -1);
assert.equal(score(image, p, { 0: -1, 3: 9 }).columns[3].row, 9);
assert.equal(score(image, { ...p, density: 0, bass: 0 }).events.length, 0);
let count = 0;
for (const scale of Object.keys(scales))
  for (let root = 0; root < 12; root++)
    for (const octave of [2, 3, 4]) {
      const notes = keys({ ...p, scale, root, octave });
      assert.ok(
        notes.every(
          (v, i) => v <= 127 && v >= 0 && (!i || v > notes[i - 1]) && scales[scale].includes((v - root) % 12),
        ),
      );
      count++;
    }
for (const steps of [16, 32, 48, 64])
  for (const band of [1, 15, 100])
    for (const position of [0, 30, 100])
      for (const mode of ["edge", "light", "color"])
        for (const [a, b] of [
          ["right", "left"],
          ["up", "down"],
        ]) {
          const settings = { ...p, position, band, mode, steps };
          const forward = score(image, { ...settings, direction: a });
          const back = score(image, { ...settings, direction: b });
          assert.deepEqual(
            forward.columns.map((c) => c.color),
            back.columns.map((c) => c.color).reverse(),
          );
          for (let i = 0; i < steps; i++) {
            const [x, y, u, v] = zone(settings, i);
            assert.ok(x >= 0 && y >= 0 && u > x && v > y && u <= 1.000001 && v <= 1.000001);
            assert.ok(Number.isFinite(forward.columns[i].value));
            count++;
          }
        }
function readMIDI(buf, s) {
  const b = Buffer.from(buf);
  assert.equal(b.toString("ascii", 0, 4), "MThd");
  assert.equal(b.toString("ascii", 14, 18), "MTrk");
  assert.equal(b.readUInt32BE(18), buf.length - 22);
  assert.equal(b.readUInt16BE(12), 480);
  let i = 22,
    t = 0,
    ons = 0,
    offs = 0;
  function vlq() {
    let n = 0,
      k;
    do {
      k = b[i++];
      n = n * 128 + (k & 127);
    } while (k >= 128);
    return n;
  }
  while (i < b.length) {
    t += vlq();
    const code = b[i++];
    if (code === 255) {
      const meta = b[i++],
        n = vlq();
      if (meta === 81) assert.equal(b.readUIntBE(i, 3), s.us);
      if (meta === 47) assert.equal(t, s.ticks);
      i += n;
    } else if ((code & 240) === 192) i++;
    else {
      assert.ok(b[i] < 128 && b[i + 1] < 128);
      if ((code & 240) === 144) {
        assert.ok(b[i + 1] > 0);
        ons++;
      } else {
        assert.equal(code & 240, 128);
        offs++;
      }
      i += 2;
    }
  }
  assert.equal(ons, s.events.length);
  assert.equal(offs, ons);
  assert.equal(t, s.ticks);
}
const timbres = new Set();
for (const voice of Object.keys(voices)) {
  const settings = { ...p, voice, steps: 16, tempo: 180, beat: 84, swing: 40, echo: 50 };
  const song = score(image, settings),
    data = render(song, settings);
  assert.equal(data.length, Math.round(song.seconds * rate));
  assert.ok(data.some((v) => Math.abs(v) > 0.05));
  assert.ok(data.every((v) => Number.isFinite(v) && Math.abs(v) < 0.921));
  const bytes = Buffer.from(wav(data));
  timbres.add(bytes.subarray(44, 2500).toString("base64"));
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
  assert.equal(bytes.readUInt32LE(24), rate);
  assert.equal(bytes.readUInt32LE(40), data.length * 2);
  readMIDI(midi(song, settings), song);
}
assert.equal(timbres.size, 6);
console.log(count, "key and scan checks, six WAV voices and MIDI tracks passed");
