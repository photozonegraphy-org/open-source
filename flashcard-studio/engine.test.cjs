const assert = require("node:assert/strict"),
  E = require("./engine.js");
const data = E.examples(),
  d = data.decks[0],
  cards = d.cards;
assert.deepEqual(E.restore(JSON.stringify(data)), data);
for (const sep of [",", ";", "\t", "|"]) {
  const parsed = E.parse(
    ["Front", "Back", "Hint", "Topic"].join(sep) + "\n" + ["Cat", "Chat", "Animal", "French"].join(sep),
  );
  assert.deepEqual(parsed, [E.card("Cat", "Chat", "Animal", "French")]);
}
const c = E.card("Light, red", 'a "word"\nline', "茶", "水");
assert.deepEqual(E.parse(E.exportCSV([c])), [c]);
assert.ok(E.exportCSV([E.card("=123", "+123")]).includes("'=123"));
for (const s of ["", "a,b,c,d,e", "front,answer", "x,", ",x", "x,y\nz", '"unclosed,word'])
  assert.throws(() => E.parse(s));
assert.equal(E.norm("  HéLLO   Word "), "héllo word");
for (const mode of ["choice", "study", "write"]) {
  for (const reverse of [true, false]) {
    for (const mix of [true, false]) {
      d.session = E.start(cards, { mode, reverse, mix });
      const s = d.session,
        expected = [];
      while (s.queue.length) {
        const i = s.queue[0];
        const opts = E.choices(cards, s);
        assert.equal(opts.length, 4);
        assert.ok(opts.includes(E.sides(cards[i], s)[1]));
        if (!(i % 4)) expected.push(i);
        E.advance(d, i % 4, 1000);
        assert.deepEqual(E.restore(JSON.stringify(data)), data);
      }
      assert.deepEqual(s.missed, expected);
      assert.deepEqual(E.start(cards, s, s.missed).queue.sort(), expected.sort());
    }
  }
}
assert.equal(E.interval(0, 2), 3);
assert.equal(E.interval(6, 3), 18);
assert.equal(E.interval(300, 2), 365);
assert.equal(E.interval(9, 1), 1);
assert.equal(E.interval(9, 0), 0);
assert.equal(E.eligible({ due: 100 }, "due", "", 99), false);
assert.equal(E.eligible({ due: 100 }, "due", "", 100), true);
assert.equal(E.start(cards, { tag: "Places" }).total, 4);
assert.equal(E.start(cards, { limit: 5 }).total, 5);
assert.equal(E.choices([c, c], { queue: [0] }).length, 1);
assert.throws(() => E.deck("X", Array(2001).fill(c)));
assert.throws(() => E.restore("{}"));
d.session.queue = [1, 1];
assert.throws(() => E.restore(JSON.stringify(data)));
console.log("Import, scheduling, grading, filters and backup checks passed");
