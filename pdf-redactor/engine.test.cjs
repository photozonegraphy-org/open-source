"use strict";
const P = require("./engine.js"),
  assert = require("node:assert/strict");
assert(P.matches("ab+c@example.org", "email"));
assert(P.matches("ＳＡＭ   Rivera", "phrase", "sam rivera"));
assert(P.matches("+1 212 555-0143", "phone"));
assert(P.matches("1234 5678", "number"));
assert(P.matches("www.example.net", "web"));
assert(!P.matches("SA 12", "number"));
assert(!P.matches("sample", "phrase", " "));
assert.throws(() => P.resolution({ width: 6000, height: 9000 }, 144));
assert.deepEqual(P.resolution({ width: 612, height: 792 }, 144), { w: 1224, h: 1584 });
const viewport = { scale: 1, width: 500, height: 400, convertToViewportRectangle: (r) => r };
const items = ["user@", "example.org"].map((str, i) => ({
  str,
  width: 60,
  transform: [12, 0, 0, -12, 50 + i * 60, 200],
}));
assert.equal(P.find(items, viewport, (_, t) => t, "email", "", 3).length, 2);
assert.equal(P.find(items, viewport, (_, t) => t, "phrase", "user@example.org", 3).length, 2);
assert.equal(P.widgets([{ subtype: "Link", rect: [0, 0, 4, 6] }], viewport, 2).length, 0);
const [b] = P.widgets([{ subtype: "Widget", rect: [180, 260, 40, 210] }], viewport, 5);
assert(b.x <= 0.07 && b.x + b.w >= 0.37 && b.y <= 0.513 && b.y + b.h >= 0.662);
let seed = 773;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
for (let i = 0; i < 2000; i++) {
  const r = P.rect({ x: random() * 2 - 0.5, y: random() * 2 - 0.5 }, { x: random(), y: random() });
  const m = P.move(r, random() * 2 - 1, random() * 2 - 1);
  const W = 1 + Math.floor(random() * 4000),
    H = 1 + Math.floor(random() * 4000);
  const [x, y, w, h] = P.pixels(m, W, H);
  assert(x >= 0 && y >= 0 && x + w <= W && y + h <= H);
  assert(x <= m.x * W && y <= m.y * H && x + w >= (m.x + m.w) * W && y + h >= (m.y + m.h) * H);
}
console.log("Passed pattern, field, limit and 2,000 randomized mask tests");
