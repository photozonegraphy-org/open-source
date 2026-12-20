const E = require("./engine.js"),
  A = require("node:assert/strict");
const start = "2028-02-26",
  base = E.day(start),
  date = (i) => E.iso(base + i),
  sample = () => E.sample(start),
  run = (p) => E.schedule(p, start);
A.equal(date(3), "2028-02-29");
A.equal(E.weekday(base), 5);
A.throws(() => E.day("2026-02-29"));
A.throws(() => E.validate({ ...sample(), clock: "23:00" }));
A.throws(() => E.validate({ ...sample(), duration: 0 }));
A.throws(() => E.validate({ ...sample(), topics: [] }));
A.throws(() => E.validate({ ...sample(), topics: [sample().topics[0], sample().topics[0]] }));
A.equal(run(sample()).planned.length, 24);
const p = sample();
p.off = [date(0), date(2)];
p.limits = Array(7).fill(1);
p.topics.forEach((t, i) => {
  t.due = date(5);
  t.count = 2;
  t.priority = i + 1;
});
let r = run(p);
A.equal(r.missing, 3);
A.deepEqual(
  r.topics.map((t) => t.planned),
  [2, 1, 0],
);
p.log = [
  { date: date(1), slot: 0, id: 3 },
  { date: date(3), slot: 0, id: 0 },
];
r = run(p);
A.equal(r.planned.length, 1);
A.equal(r.done, 1);
A.equal(r.missing, 4);
A.equal(E.schedule(p, date(5)).planned.length, 0);
A.throws(() => E.validate({ ...p, log: [p.log[0], p.log[0]] }));
const midnight = sample();
midnight.clock = "23:15";
midnight.limits = Array(7).fill(1);
midnight.topics[0].name = "=x; test, " + "學".repeat(60);
const result = run(midnight);
const ics = E.events(midnight, result);
A.ok(ics.includes("DTEND:20280227T000000"));
A.ok(ics.split("\r\n").every((s) => Buffer.byteLength(s) <= 75));
A.ok(ics.replaceAll("\r\n ", "").includes("=x\\; test\\, " + "學".repeat(60)));
A.ok(E.csv(result).includes("'=x; test, "));
let seed = 42;
function rand(max) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed % max;
}
for (let test = 0; test < 2000; test++) {
  const p = sample();
  p.clock = "08:00";
  p.limits = p.limits.map(() => rand(7));
  p.pace = test % 2 ? "early" : "spread";
  p.off = [date(rand(19)), date(rand(21))];
  p.topics = Array.from({ length: rand(14) + 1 }, (_, i) => ({
    name: "Topic " + i,
    id: i + 1,
    count: rand(16) + 1,
    due: date(rand(30)),
    priority: rand(3) + 1,
  }));
  const skip = rand(5);
  p.log = [
    { date: date(skip), slot: 0, id: 0 },
    { date: date(0), slot: 1, id: 1 },
  ];
  const r = E.schedule(p, date(skip)),
    occupied = new Set();
  // Independent earliest deadline simulation, with one unit of work per slot.
  const queue = p.topics.flatMap((t) => Array(t.count - (t.id === 1 ? 1 : 0)).fill(t.due)).sort();
  let count = 0;
  for (let d = skip; d < 30; d++) {
    if (p.off.includes(date(d))) continue;
    for (let s = 0; s < p.limits[(5 + d) % 7]; s++) {
      if (p.log.some((a) => a.date === date(d) && a.slot === s)) continue;
      while (queue.length && queue[0] <= date(d)) queue.shift();
      if (queue.length) {
        queue.shift();
        count++;
      }
    }
  }
  A.equal(r.planned.length, count, "case " + test);
  for (const item of r.planned) {
    A.ok(item.date < r.topics.find((t) => t.id === item.id).due);
    A.ok(item.date >= date(skip) && !p.off.includes(item.date));
    const key = item.date + ":" + item.slot;
    A.ok(!occupied.has(key));
    occupied.add(key);
    A.equal(item.end - item.start, p.duration);
  }
  A.equal(r.planned.length + r.done + r.missing, r.total);
  for (const t of r.topics) A.equal(t.done + t.planned + t.short, t.count);
}
console.log(
  "2000 randomized scheduling checks, deadline priority, history, calendar and validation tests passed",
);
