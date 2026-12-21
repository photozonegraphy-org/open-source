"use strict";
function Jigsaw(cols, rows, seed) {
  let state = seed >>> 0;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const sign = () => (random() < 0.5 ? 1 : -1);
  const size = cols * rows;
  const pieces = Array.from({ length: size }, (_, id) => {
    const x = id % cols,
      y = Math.floor(id / cols);
    return {
      id,
      x,
      y,
      edge: !x || !y || x === cols - 1 || y === rows - 1,
      sides: [0, x === cols - 1 ? 0 : sign(), y === rows - 1 ? 0 : sign(), 0],
    };
  });
  for (const p of pieces) {
    if (p.x) p.sides[3] = -pieces[p.id - 1].sides[1];
    if (p.y) p.sides[0] = -pieces[p.id - cols].sides[2];
  }
  // Clockwise edges share a symmetric profile in local cell units.
  function path(id) {
    const p = pieces[id],
      shape = new Path2D();
    shape.moveTo(p.x, p.y);
    const dx = [1, 0, -1, 0],
      dy = [0, 1, 0, -1];
    let x = p.x,
      y = p.y;
    p.sides.forEach((s, k) => {
      const pt = (a, b) => [x + dx[k] * a + dy[k] * b * s, y + dy[k] * a - dx[k] * b * s];
      if (s) {
        shape.lineTo(...pt(0.32, 0));
        shape.bezierCurveTo(...pt(0.5, 0), ...pt(0.345, 0.075), ...pt(0.38, 0.16));
        shape.bezierCurveTo(...pt(0.41, 0.253), ...pt(0.59, 0.253), ...pt(0.62, 0.16));
        shape.bezierCurveTo(...pt(0.655, 0.075), ...pt(0.5, 0), ...pt(0.68, 0));
      }
      x += dx[k];
      y += dy[k];
      shape.lineTo(x, y);
    });
    shape.closePath();
    return shape;
  }
  const placed = new Set();
  const order = pieces.map((p) => p.id);
  function shuffle() {
    for (let i = size - 1; i > 0; i--) {
      const k = Math.floor(random() * (i + 1));
      [order[k], order[i]] = [order[i], order[k]];
    }
  }
  shuffle();
  function cell(x, y) {
    return x >= 0 && x < cols && y >= 0 && y < rows ? Math.floor(y) * cols + Math.floor(x) : -1;
  }
  function put(id, target) {
    if (id !== target || !pieces[id] || placed.has(id)) return false;
    placed.add(id);
    return true;
  }
  return { pieces, placed, order, shuffle, put, path, cell, cols, rows, size };
}
if (typeof module !== "undefined") module.exports = Jigsaw;
