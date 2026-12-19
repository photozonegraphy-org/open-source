const fs = require("node:fs"),
  path = require("node:path"),
  E = require("../src/engine.js");
const dir = process.argv[2],
  list = fs
    .readdirSync(dir)
    .filter((s) => s.endsWith(".rgba"))
    .sort();
if (list.length < 2) throw Error("Provide at least two 160px crops.");
let sharp = 0,
  same = 0,
  shifted = 0,
  wrong = 0,
  all = 0;
const normal = [];
for (const name of list) {
  const data = new Uint8ClampedArray(fs.readFileSync(path.join(dir, name)));
  const analyze = (p) => E.analyze({ width: 160, height: 160, data: p });
  const base = analyze(data),
    blur = data.slice(),
    offset = data.slice();
  for (let j = 0; j < 160; j++)
    for (let i = 0; i < 160; i++)
      for (let c = 0; c < 3; c++) {
        const k = (j * 160 + i) * 4 + c;
        let v = 0;
        for (let y = -2; y <= 2; y++)
          for (let x = -2; x <= 2; x++)
            v += data[(E.clamp(j + y, 0, 159) * 160 + E.clamp(i + x, 0, 159)) * 4 + c];
        blur[k] = v / 25;
        offset[k] = data[(j * 160 + Math.min(i + 3, 159)) * 4 + c] * 0.91 + 4;
      }
  const soft = analyze(blur),
    moved = analyze(offset);
  if (E.rank(base) > E.rank(soft)) sharp++;
  if (E.similarity(base, soft) >= 0.875) same++;
  if (E.similarity(base, moved) >= 0.875) shifted++;
  for (const other of normal) {
    all++;
    if (E.similarity(base, other) >= 0.875) wrong++;
  }
  normal.push(base);
}
console.log({ count: list.length, sharp, same, shifted, all, wrong });
if (sharp < 0.95 * list.length || same < 0.95 * list.length || shifted < 0.8 * list.length)
  process.exitCode = 1;
