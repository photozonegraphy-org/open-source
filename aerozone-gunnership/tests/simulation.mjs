import assert from 'node:assert/strict';
import { maps, layout, craft, seeded } from '../data.js';
import { Sortie } from '../sim.js';
import { V } from '../models.js';

Math.random = seeded(17);
const options = {
  plane: 0,
  seat: 0,
  map: 0,
  level: 1,
  primary: 0,
  secondary: 0,
  rifle: 0,
  support: 0,
  display: 0,
  rules: 0,
  mode: 0,
};
const newGame = (o = {}, award = () => {}) =>
  new Sortie({ ...options, ...o }, layout(o.map || 0), award, () => {});
function advance(s, seconds, k = {}) {
  for (let j = 0; j < Math.round(seconds * 60) && !s.end; j++) s.update(1 / 60, k);
}
for (const [map, config] of maps.entries()) {
  const s = newGame({ map });
  const { blocks, axes, angle } = s.area;
  assert.equal(blocks.length, config[3]);
  for (let i = 0; i < 2 * axes; i++) {
    const a = angle + (i * Math.PI) / axes;
    for (let r = 22; r < 267; r++) {
      const p = V(Math.sin(a) * r, 1, Math.cos(a) * r);
      assert(!s.blocked(p, 4), config[0] + ' blocked road');
    }
  }
  for (let j = 0; j < 60; j++) {
    s.left = 1;
    s.spawn();
    const p = s.enemies.at(-1).p;
    assert(!s.blocked(p, 3));
  }
}
for (const [plane] of craft.entries()) {
  const s = newGame({ plane });
  advance(s, 8);
  assert(s.fuel < 100);
  assert(s.p.length() < 350);
  s.action('Digit2');
  advance(s, 1, { KeyA: true, KeyW: true, Space: true });
  assert(s.roll > 0 && s.p.y > 182);
  s.action('KeyR');
  advance(s, 8.5);
  assert.equal(s.fuel, 100);
  assert(s.p.x > 400);
  advance(s, 8);
  assert(!s.travel);
  s.ammo[0] = 0;
  s.action('KeyB');
  advance(s, 8.5);
  assert(s.ammo[0] > 0 && s.p.y < 12);
  advance(s, 8);
  assert(!s.travel);
}
const s = newGame();
s.action('Digit3');
s.fire(V(50, 1, 0));
assert.equal(s.ammo[2], 29);
s.action('KeyR');
advance(s, 1.5);
assert.equal(s.ammo[2], 30);
assert.equal(s.clips, 5);
s.action('Digit1');
s.action('KeyE');
assert.equal(s.index, 1);
s.threats.push({ p: V(), life: 2 });
s.action('KeyX');
assert(!s.threats.length);
assert.equal(s.flares, 5);
advance(s, 3.2);
s.action('KeyX');
assert.equal(s.flares, 4);
s.fuel = 0.0001;
advance(s, 1);
assert.equal(s.end, 'Out of fuel');
const medals = [];
const free = newGame({ rules: 1 }, (k) => medals.push(k));
free.fire(V());
free.action('KeyX');
free.action('KeyN');
advance(free, 4);
assert.equal(free.fuel, 100);
assert.equal(free.ammo[0], 260);
assert.equal(free.flares, 6);
assert(free.score > 0);
for (let i = 0; i < 250 && !free.end; i++) {
  free.strike(V(), 999, 500);
  advance(free, 1);
}
assert.equal(free.end, 'Squad extracted');
assert(medals.includes('win'));
const endless = newGame({ mode: 1 });
endless.wave = 5;
endless.enemies = [];
endless.left = 0;
advance(endless, 8);
assert.equal(endless.wave, 6);
assert(!endless.end);
console.log('Passed all nine layouts, flight, service, inventories, countermeasures and mission rules.');
