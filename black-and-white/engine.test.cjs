const assert = require("node:assert/strict");
const { defaults, looks, prepare, process: render, meter, size, filename } = require("./engine.js");
const settings = defaults(),
  standard = prepare(settings);
const pixel = (rgb, p = standard, mask = null) => [...render(new Uint8ClampedArray(rgb), p, 1, 1, 0, mask)];
const linear = (n) => (n <= 10 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4);
const encode = (x) => Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055));
assert.equal(looks.length, 12);
let cases = 0;
for (let i = 0; i < 256; i++) {
  const gray = [i, i, i, 255];
  assert.deepEqual(pixel(gray), gray);
  assert.deepEqual(pixel(gray, standard, [128]), gray);
  assert(pixel(gray, standard, [255])[0] >= i);
  assert(pixel(gray, standard, [0])[0] <= i);
}
for (const [red, green, blue] of [
  [21, 72, 7],
  [0, 0, 0],
  [1, 0, 0],
  [0, 90, 0],
  [0, 0, 98],
  [65, 32, 11],
]) {
  const sum = red + green + blue;
  const mix = prepare({ ...settings, red, green, blue });
  for (let i = 0; i < 1024; i++) {
    const input = [i % 256, (i * 13 + 67) % 256, (i * 97 + 89) % 256, (i % 255) + 1];
    const [r, g, b, a] = pixel(input, mix),
      [x, y, z] = input.map(linear);
    const ref = encode(sum ? (x * red + y * green + z * blue) / sum : (x + y + z) / 3);
    assert(Math.abs(r - ref) <= 1);
    assert(r === g && g === b && a === input[3]);
    cases++;
  }
}
const test = new Uint8ClampedArray(193 * 331 * 4);
const local = new Uint8ClampedArray(test.length);
for (let i = 0; i < test.length; i++) {
  test[i] = (i * 31 + (i >> 3)) % 256;
  local[i] = (i * 7 + (i >> 4)) % 256;
}
let fingerprints = new Set();
for (const [name, params] of looks) {
  const prep = prepare({ ...settings, ...params }),
    full = render(test.slice(), prep, 193, 331, 0, local);
  const strip = test.slice(),
    stats = meter();
  for (let y = 0; y < 331; y += 128) {
    const start = y * 193 * 4,
      end = (y + 128) * 193 * 4;
    render(strip.subarray(start, end), prep, 193, 331, y, local.subarray(start, end), stats);
  }
  assert.deepEqual(strip, full, name);
  assert.equal(
    stats.bins.reduce((x, y) => x + y),
    stats.pixels,
  );
  fingerprints.add(full.slice(0, 1200).join(","));
  for (let i = 3; i < full.length; i += 4) assert.equal(full[i], test[i]);
}
assert.equal(fingerprints.size, 12);
const flags = meter();
assert.deepEqual(
  [
    ...render(
      new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 11, 20, 30, 0]),
      standard,
      3,
      1,
      0,
      null,
      flags,
      true,
    ),
  ],
  [0, 128, 255, 255, 255, 38, 38, 255, 11, 20, 30, 0],
);
assert.equal(flags.pixels, 2);
assert.equal(flags.low, 1);
assert.equal(flags.high, 1);
assert.equal(filename("../a.jpg", 0, "jpeg"), "01____a-mono.jpg");
assert.deepEqual(size(4000, 3000, 1080), [1080, 810]);
assert.deepEqual(size(1, 2, 1080), [1, 2]);
console.log(
  "Passed",
  cases,
  "channel combinations, 256 gray levels, 12 distinct looks with whole versus striped rendering, brush masks, clipping, alpha and sizing",
);
