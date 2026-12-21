"use strict";
const B = require("./engine.js"),
  assert = require("node:assert/strict");
for (const name of Object.keys(B.presets)) {
  const p = B.plan(name);
  assert.deepEqual(B.validate(p), p);
  assert.ok(p.items.length >= 5);
  assert.ok(B.schedule(p).duration > 0);
}
const p = B.plan("Portrait session");
assert.equal(B.schedule(p).end, "17:20");
assert.equal(B.schedule(p).left, 6);
assert.equal(B.visible(B.schedule(p).rows, "must", "open SHADE").length, 2);
p.items[0].title = '=3,"A"';
assert.match(B.csv(p), /"'=3,""A"""/);
p.date = "2028-02-29";
assert.deepEqual(B.validate(p), p);
for (const bad of [
  { start: "24:00" },
  { start: "12:70" },
  { date: "2026-02-29" },
  { date: "2026-11-31" },
  { version: 2 },
  { items: [null] },
  { items: Array(301).fill(B.shot()) },
])
  assert.throws(() => B.validate({ ...p, ...bad }));
for (const bad of [
  { ref: "https://example.com/" },
  { ref: "data:image/svg+xml;base64,PHN2Zz4=" },
  { title: "A".repeat(111) },
  { minutes: 0 },
  { minutes: 1.5 },
  { minutes: 721 },
  { type: "t" },
  { done: 0 },
  { must: "false" },
])
  assert.throws(() => B.validate({ ...p, items: [{ ...B.shot(), ...bad }] }));
let seed = 75;
function random(n) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 2 ** 32) * n);
}
const timestamp = (n) =>
  new Date(n * 60000).toISOString().slice(11, 16) + (n < 1440 ? "" : " +" + Math.floor(n / 1440) + "d");
let count = 0;
for (let test = 0; test < 1500; test++) {
  const plan = B.plan(),
    start = random(1440);
  plan.start = timestamp(start);
  plan.items = Array.from({ length: test === 0 ? 300 : random(90) }, (_, i) => ({
    ...B.shot(String(i)),
    minutes: 1 + random(720),
    must: random(2) === 1,
    done: random(2) === 1,
  }));
  const s = B.schedule(B.validate(JSON.parse(JSON.stringify(plan))));
  let n = start,
    remaining = 0,
    left = 0,
    done = 0;
  for (const [i, x] of plan.items.entries()) {
    assert.equal(s.rows[i].start, timestamp(n));
    n += x.minutes;
    assert.equal(s.rows[i].end, timestamp(n));
    if (x.done) done++;
    else {
      remaining += x.minutes;
      if (x.must) left++;
    }
    count++;
  }
  assert.equal(s.done, done);
  assert.equal(s.remaining, remaining);
  assert.equal(s.left, left);
  assert.equal(s.duration, n - start);
  assert.equal(s.end, timestamp(n));
  assert.equal(B.visible(s.rows, "must", "").length, left);
  assert.equal(B.visible(s.rows, "done", "").length, done);
  assert.equal(B.visible(s.rows, "open", "").length, plan.items.length - done);
}
console.log("8 templates, validation, CSV and 1,500 schedules passed,", count, "entries");
