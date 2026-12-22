const assert = require("node:assert/strict"),
  vm = require("node:vm"),
  fs = require("node:fs");
const P = require("./engine.js");
const env = { window: {} };
vm.runInNewContext(fs.readFileSync(__dirname + "/words.js", "utf8"), env);
const list = env.window.EFFWords;
assert.equal(list.length, 7776);
const base = {
  mode: "password",
  lower: true,
  upper: true,
  digits: true,
  special: true,
  length: 24,
  require: true,
  first: true,
  lookalikes: true,
  exclude: "bB",
};
for (const change of [
  { length: 7 },
  { length: 129 },
  { length: 9.2 },
  { symbols: "x" },
  { symbols: "" },
  { exclude: "0123456789" },
  { upper: false, lower: false },
  { mode: "pin", pin: 3 },
  { mode: "phrase", words: 5, separator: "x" },
])
  assert.throws(() => P.configure({ ...base, ...change }, list));
let checked = 0;
for (const length of [8, 12, 16, 24, 64, 128]) {
  for (let mask = 1; mask < 16; mask++) {
    const opts = {
      ...base,
      length,
      upper: mask & 1,
      lower: mask & 2,
      digits: mask & 4,
      special: mask & 8,
      first: !!(mask & 3),
    };
    const plan = P.configure(opts);
    for (let i = 0; i < 30; i++) {
      const v = plan.generate();
      assert.equal(v.length, length);
      for (const [id, re] of [
        ["lower", /[a-z]/],
        ["upper", /[A-Z]/],
        ["digits", /[0-9]/],
        ["special", /[^A-Za-z0-9]/],
      ])
        assert.equal(re.test(v), !!opts[id]);
      assert(!/[bBilI1LoO0|]/.test(v));
      if (opts.first) assert.match(v, /^[a-zA-Z]/);
      checked++;
    }
  }
}
assert.equal(
  P.configure({ ...base, first: false, lower: false, upper: false, digits: false, symbols: "!!!?", length: 8 })
    .bits,
  8,
);
for (const separator of [".", " ", "-", "_", ":", "/", "+"]) {
  for (const words of [4, 6, 12]) {
    const a = P.configure({ mode: "phrase", words, separator, number: true, title: true }, list);
    const pool = new Set(list);
    assert.equal(a.size, separator === "-" ? 7772 : 7776);
    for (let i = 0; i < 40; i++) {
      const parts = a.generate().split(separator);
      assert.match(parts.pop(), /^\d\d$/);
      assert.equal(parts.length, words);
      for (const w of parts) {
        assert(/^[A-Z]/.test(w));
        assert(pool.has(w.toLowerCase()));
      }
      checked++;
    }
  }
}
for (let pin = 4; pin <= 12; pin++) {
  for (const nozero of [false, true]) {
    const config = P.configure({ mode: "pin", pin, nozero });
    for (let i = 0; i < 80; i++) {
      const code = config.generate();
      assert.equal(code.length, pin);
      assert.match(code, /^\d+$/);
      if (nozero) assert.notEqual(code[0], "0");
      checked++;
    }
  }
}
// Exhaust every rank of a small constrained alphabet using a deterministic test source.
const imports = {};
vm.createContext(imports);
vm.runInContext(fs.readFileSync(__dirname + "/engine.js", "utf8"), imports);
const small = imports.PZPasswords.configure({
  mode: "password",
  length: 8,
  require: true,
  lower: true,
  special: true,
  symbols: "!",
  exclude: "bcdefghijklmnopqrstuvwxyz",
});
assert.throws(() => small.generate());
const seen = new Set();
for (let rank = 0; rank < 254; rank++) {
  imports.crypto = { getRandomValues: (bytes) => bytes.fill(rank) };
  const v = small.generate();
  assert(v.includes("a") && v.includes("!"));
  seen.add(v);
}
assert.equal(seen.size, 254);
let calls = 0;
imports.crypto = { getRandomValues: (bytes) => bytes.fill(calls++ ? 0 : 255) };
small.generate();
assert.equal(calls, 2);
console.log(checked, "format checks, 254 constrained ranks, rejection and missing-source checks passed");
