// All movement, timing and inventory values are fictional game balance.
export const maps = [
  // name, ground, horizon, buildings, relief, road angle, biome, number of axes
  ['Saffron Bay', 0xd7995b, 0xffc494, 34, 88, 0.15, 'palm', 3],
  ['Frostline', 0xd4e4ed, 0x9abfdc, 22, 178, 0.8, 'pine', 2],
  ['Red Mesa', 0xb96442, 0xf9996b, 14, 140, 1.1, 'mesa', 3],
  ['Neon Port', 0x48576b, 0x50517e, 67, 53, 0, 'city', 4],
  ['Pine Vale', 0x638263, 0xb1cfcb, 26, 110, 0.4, 'forest', 3],
  ['Salt Flats', 0xe4d7b3, 0xb7d7d8, 16, 32, 0.52, 'salt', 2],
  ['Black Ridge', 0x514c50, 0xd2725a, 21, 206, 1.4, 'lava', 2],
  ['Jade Delta', 0x638969, 0xffcb9b, 38, 68, 0.9, 'delta', 4],
  ['Lunar Pass', 0x68738e, 0x434766, 45, 151, 0.27, 'pine', 3],
];
export const craft = [
  { name: 'AC-10 Atlas', type: 'Gunship', speed: 34, turn: 0.62, armor: 155, rate: 0.57 },
  { name: 'Kite H4', type: 'Attack helicopter', speed: 23, turn: 1.21, armor: 110, rate: 0.46 },
  { name: 'Swift J9', type: 'Patrol jet', speed: 59, turn: 0.94, armor: 90, rate: 0.75 },
];
export const paint = [0x56636b, 0x9e875d, 0x354c42, 0xbcc9d3];
export const gear = [
  // name, capacity, cooldown, travel speed, damage, burst size
  ['Pulse gun', 260, 0.115, 360, 24, 5],
  ['Heavy cannon', 55, 0.78, 225, 86, 13],
  ['Seeker missile', 14, 1.45, 139, 145, 20],
  ['Laser dart', 32, 0.56, 270, 65, 9],
  ['Scout rifle', 30, 0.105, 310, 22, 2.4],
  ['Arc carbine', 16, 0.19, 225, 39, 3.7],
];
export const units = {
  Scout: [32, 6, 1],
  Rover: [56, 11, 1.25],
  Tank: [122, 4.7, 1.3],
  SAM: [82, 4, 1.4],
  Fuel: [38, 7, 1.3],
  Drone: [44, 9, 25],
  Heli: [114, 7, 42],
  Jet: [85, 16, 60],
};
export const awards = {
  first: 'First contact',
  five: 'Five in one wave',
  supply: 'Back on station',
  triple: 'All three seats',
  win: 'Extraction complete',
  perfect: 'Untouched outpost',
  survivor: 'Survival wave 10',
  explorer: 'All nine sectors',
  ace: 'Limited supply victory',
};
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const tau = 2 * Math.PI;
export function seeded(id) {
  let seed = id * 123 + 41;
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function layout(id) {
  const [, , , count, , angle, kind, axes] = maps[id],
    rand = seeded(id),
    blocks = [];
  const onRoad = (x, z, pad) =>
    Math.abs(Math.sin(axes * (Math.atan2(x, z) - angle))) * Math.hypot(x, z) < axes * pad;
  for (let i = 0; i < 800 && blocks.length < count; i++) {
    const x = rand() * 450 - 225,
      z = rand() * 450 - 225,
      r = Math.hypot(x, z);
    if (r < 48 || r > 236 || onRoad(x, z, 20) || blocks.some((b) => Math.hypot(b.x - x, b.z - z) < 27))
      continue;
    const h = 6 + Math.floor(rand() * (kind === 'city' ? 10 : 3)) * 4;
    blocks.push({ x, z, h });
  }
  const gap = angle + Math.PI / (axes * 2);
  const huts = [1, -1].map((s) => ({ x: s * 28 * Math.sin(gap), z: s * 28 * Math.cos(gap) }));
  return { blocks, onRoad, angle, axes, huts };
}
