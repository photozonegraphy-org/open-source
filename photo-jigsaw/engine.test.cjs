const assert = require("node:assert/strict"),
  Jigsaw = require("./puzzle.js");
let total = 0;
for (const [x, y] of [
  [3, 2],
  [4, 3],
  [6, 4],
  [8, 6],
  [12, 8],
]) {
  for (const [cols, rows] of [
    [x, y],
    [y, x],
  ]) {
    for (let seed = 0; seed < 120; seed++) {
      const a = Jigsaw(cols, rows, seed),
        b = Jigsaw(cols, rows, seed);
      assert.deepEqual(a.pieces, b.pieces);
      assert.deepEqual(a.order, b.order);
      assert.equal(new Set(a.order).size, cols * rows);
      assert.equal(a.pieces.filter((p) => p.edge).length, 2 * cols + 2 * rows - 4);
      assert.equal(a.cell(-0.1, 0), -1);
      assert.equal(a.cell(cols, 0), -1);
      for (const p of a.pieces) {
        const i = p.id;
        assert.equal(a.cell(p.x + 0.5, p.y + 0.5), i);
        for (const [k, other] of [
          [0, i - cols],
          [1, i + 1],
          [2, i + cols],
          [3, i - 1],
        ]) {
          const boundary = [p.y === 0, p.x === cols - 1, p.y === rows - 1, p.x === 0][k];
          if (boundary) assert.equal(p.sides[k], 0);
          else {
            assert.equal(Math.abs(p.sides[k]), 1);
            assert.equal(p.sides[k], -a.pieces[other].sides[(k + 2) % 4]);
          }
        }
        assert.equal(a.put(i, (i + 1) % a.size), false);
        assert.ok(a.put(i, i));
        assert.equal(a.put(i, i), false);
      }
      a.shuffle();
      assert.equal(new Set(a.order).size, a.size);
      assert.equal(a.placed.size, a.size);
      total++;
    }
  }
}
console.log(total + " puzzle layouts passed shape, seed, shuffle, bounds and completion tests");
