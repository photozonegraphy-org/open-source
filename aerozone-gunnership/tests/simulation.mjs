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
  const { blocks, posts, gates, nodes, roads } = s.area;
  console.log(config[0], blocks.length, 'buildings', roads.length, 'street segments');
  assert(blocks.length >= 250);
  assert.equal(posts.length, 3);
  for (const car of s.area.parked) assert(s.blocked(V(car.x, 1, car.z)));
  assert.equal(gates.length, 10);
  for (const n of nodes) assert(n.links.length >= 1 && n.links.length <= 4);
  for (const post of posts) {
    assert.equal(post.next.size, nodes.length);
    for (const gate of gates) {
      assert.equal(gate.links.length, 1);
      let n = gate,
        steps = 0;
      while (n !== post) {
        const next = post.next.get(n);
        assert(n.links.includes(next));
        assert(++steps < nodes.length);
        n = next;
      }
    }
  }
  for (const road of roads)
    for (let j = -road.length / 2; j <= road.length / 2; j += 1) {
      const { x, z, horizontal } = road;
      assert(
        !s.blocked(V(x + (horizontal ? j : 0), 1, z + (horizontal ? 0 : j)), 3.5),
        config[0] + ' blocked road',
      );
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
  for (let i = 0; i < s.airSlots; i++) {
    s.action('Digit' + (i + 1));
    assert.equal(s.index, i);
    assert.equal(s.view, 0);
    const count = s.ammo[i];
    s.cool = 0;
    s.fire(V(0, 1, 0));
    assert.equal(s.ammo[i], count - 1);
  }
  assert.equal(s.airSlots, [4, 3, 2, 2, 3, 3][plane]);
  assert.equal(new Set(s.weapons).size, s.airSlots + 3);
  assert.equal(newGame({ plane, rules: 1 }).airSlots, s.airSlots);
  const last = s.slot;
  s.action('Digit6');
  assert.equal(s.slot, last);
  advance(s, 8);
  assert(s.fuel < 100);
  assert(s.p.length() < 490);
  s.action('KeyJ');
  advance(s, 1, { KeyA: true, KeyW: true, Space: true });
  assert(s.roll > 0 && s.p.y > s.optic[3]);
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
for (let support = 0; support < 5; support++) {
  const team = newGame({ support, rifle: support % 3 });
  team.action('KeyV');
  assert.equal(team.view, 1);
  team.action('Digit6');
  team.action('KeyV');
  assert.equal(team.view, 2);
  for (let i = 1; i <= 3; i++) {
    team.action('Digit' + i);
    assert.equal(team.index, i - 1 + team.airSlots);
    assert(team.weapon);
  }
  team.fire(V(10, 1, 0));
  team.action('KeyR');
  team.action('Digit1');
  advance(team, 2);
  assert.equal(team.clips, 5);
  team.action('KeyV');
  assert.equal(team.view, 0);
  assert.equal(team.index, 0);
}
const s = newGame();
s.action('KeyU');
const start = s.soldier;
for (const p of [1, 2, 0]) {
  s.action('KeyZ');
  assert.equal(s.soldier.x, s.area.posts[p].x);
}
assert.equal(s.soldier, start);
s.fire(V(50, 1, 0));
assert.equal(s.ammo[s.airSlots], 29);
s.action('KeyR');
advance(s, 1.5);
assert.equal(s.ammo[s.airSlots], 30);
assert.equal(s.clips, 5);
s.action('KeyG');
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
for (let rifle = 0; rifle < 3; rifle++)
  for (const kind of ['Tank', 'Carrier', 'SAM']) {
    const t = newGame({ seat: 2, rifle, rules: 1 });
    const tank = { kind, p: V(0, 1, -7), hp: 100 };
    t.enemies = [tank];
    t.drums = [];
    for (let i = 0; i < 30; i++) {
      t.cool = 0;
      t.seat(2);
      t.fire(tank.p, tank);
      t.seat(0);
      t.projectiles(0.1);
    }
    t.strike(tank.p, 100, 3, true, true);
    assert.equal(tank.hp, 100);
    t.strike(tank.p, 120, 6);
    assert(tank.hp <= 0);
  }
for (let map = 0; map < 9; map++) {
  const t = newGame({ map, level: 0, rules: 1 });
  t.friends = [];
  t.hull = 1e6;
  t.left = 0;
  const first = [...t.enemies];
  for (let i = 0; i < 1000 && t.wave === 1; i++) {
    t.update(0.1, {});
    for (const u of t.enemies) assert(!t.blocked(u.p), u.kind + ' in building');
  }
  assert(
    first.every((u) => u.hp <= 0),
    maps[map][0] + ' stalled convoy',
  );
}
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
  free.strike(V(), 999, 1800);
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
