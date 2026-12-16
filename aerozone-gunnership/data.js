// All movement, timing and inventory values are fictional game balance.
export const maps = [
  // name, ground, horizon, density, relief, landmark bearing, biome, skyline
  ['Saffron Bay', 0xc9ad83, 0xf3c999, 112, 88, 0.15, 'palm', 3],
  ['Frostline', 0xd4e4ed, 0x9abfdc, 54, 178, 0.8, 'pine', 2],
  ['Red Mesa', 0xb96442, 0xf9996b, 42, 140, 1.1, 'mesa', 3],
  ['Neon Port', 0x48576b, 0x50517e, 126, 53, 0, 'city', 4],
  ['Pine Vale', 0x638263, 0xb1cfcb, 26, 110, 0.4, 'forest', 3],
  ['Salt Flats', 0xe4d7b3, 0xb7d7d8, 16, 32, 0.52, 'salt', 2],
  ['Black Ridge', 0x514c50, 0xd2725a, 21, 206, 1.4, 'lava', 2],
  ['Jade Delta', 0x638969, 0xffcb9b, 87, 68, 0.9, 'delta', 4],
  ['Lunar Pass', 0x68738e, 0x434766, 84, 151, 0.27, 'pine', 3],
];
export const craft = [
  { name: 'AC-10 Atlas', type: 'Gunship', speed: 34, turn: 0.62, armor: 155, rate: 0.57 },
  { name: 'Kite H4', type: 'Attack helicopter', speed: 23, turn: 1.21, armor: 110, rate: 0.46 },
  { name: 'Swift J9', type: 'Patrol jet', speed: 59, turn: 0.94, armor: 90, rate: 0.75 },
  { name: 'Spectra S2', type: 'Interceptor', speed: 68, turn: 1.07, armor: 78, rate: 0.83 },
  { name: 'Tundra K7', type: 'Strike jet', speed: 51, turn: 0.75, armor: 138, rate: 0.74 },
  { name: 'Merlin E6', type: 'Escort', speed: 47, turn: 0.98, armor: 120, rate: 0.63 },
];
export const fleet = ['atlas', 'kite', 'swift', 'viper', 'frost', 'falcon'];
export const paint = [0x56636b, 0x9e875d, 0x354c42, 0xbcc9d3];
export const gear = [
  // name, capacity, cooldown, travel speed, damage, burst size
  ['Pulse gun', 260, 0.115, 360, 24, 5],
  ['Heavy cannon', 55, 0.78, 225, 86, 13],
  ['Seeker missile', 14, 1.45, 139, 145, 20],
  ['Laser dart', 32, 0.56, 270, 65, 9],
  ['Scout rifle', 30, 0.105, 310, 22, 2.4],
  ['Arc carbine', 16, 0.19, 225, 39, 3.7],
  ['Ember burst', 74, 0.34, 310, 48, 8],
  ['Glacier', 19, 1.21, 165, 54, 25],
  ['Chain arc', 26, 0.93, 195, 70, 15],
  ['Vortex', 11, 1.82, 175, 120, 28],
  ['Timber 47', 24, 0.14, 295, 29, 3],
];
// A role defines how many stations are physically present, even in unlimited mode.
export const optics = [
  ['Port orbit', 65, 1.15, 250, 220],
  ['Chin turret', 53, 1.32, 159, 133],
  ['Recon pod', 49, 1.1, 292, 268],
  ['Narrow scan', 43, 1.06, 320, 295],
  ['Ventral optic', 60, 1.25, 280, 258],
  ['Wide scan', 69, 1.28, 258, 250],
];
export function rack(o) {
  const extra = [[6, 9], [7], [], [], [8], [6]][o.plane];
  const ground = [4, 5, 10];
  const first = ground.splice(o.rifle, 1)[0];
  return [o.primary, 2 + o.secondary, ...extra, first, ...ground];
}
export const units = {
  Scout: [32, 6, 1],
  Rover: [56, 11, 1.25],
  Hauler: [70, 7.5, 1.5],
  Carrier: [104, 6.7, 1.4],
  Interceptor: [74, 19, 55],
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

// Ragged blocks, interrupted side streets and through avenues. Each spoke of the
// perimeter connects to the same graph used by navigation and the map display.
export function layout(id) {
  const [, , , density, , angle, kind, scale] = maps[id],
    rand = seeded(id + 77);
  const nx = [16, 14, 18, 17, 13, 18, 12, 16, 15][id],
    nz = [15, 17, 12, 16, 16, 12, 18, 16, 15][id];
  const axis = (n) =>
    Array.from(
      { length: n + 1 },
      (_, i) =>
        (i - Math.floor(n / 2)) * 76 + (i === Math.floor(n / 2) ? 0 : Math.round((rand() - 0.5) * 16)),
    );
  const xs = axis(nx),
    zs = axis(nz);
  const nodes = [],
    roads = [],
    blocks = [],
    parks = [],
    gates = [],
    huts = [],
    caches = [];
  const at = (i, j) => nodes[j * (nx + 1) + i];
  const connect = (a, b) => {
    a.links.push(b);
    b.links.push(a);
    roads.push({
      x: (a.x + b.x) / 2,
      z: (a.z + b.z) / 2,
      horizontal: a.z === b.z,
      length: Math.abs(a.x - b.x) + Math.abs(a.z - b.z),
    });
  };
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const here = { x: xs[i], z: zs[j], links: [] };
      nodes.push(here);
      // Every third row and column is continuous. Other streets always lead to an avenue.
      if (i && (j % 3 === 0 || j === nz || i % 3 !== 1 || rand() > 0.58)) connect(at(i - 1, j), here);
      if (j && (i % 3 === 0 || i === nx || j % 3 !== 2 || rand() > 0.58 || !here.links.length))
        connect(at(i, j - 1), here);
    }
  const cx = Math.floor(nx / 2),
    cz = Math.floor(nz / 2);
  const posts = [at(cx, cz), at(3, 3 + (id % 4)), at(nx - 3, nz - 3 - (id % 4))];
  for (const [i, p] of posts.entries()) {
    p.label = 'ABC'[i];
    huts.push({ x: p.x + 8, z: p.z + 9 });
  }
  function portal(node, dx, dz) {
    const gate = { x: node.x + dx * 44, z: node.z + dz * 44, links: [] };
    gates.push(gate);
    nodes.push(gate);
    connect(gate, node);
  }
  for (const j of [3, Math.round(nz / 2), nz - 3]) {
    portal(at(0, j), -1, 0);
    portal(at(nx, j), 1, 0);
  }
  for (const i of [3, nx - 3]) {
    portal(at(i, 0), 0, -1);
    portal(at(i, nz), 0, 1);
  }
  // Breadth first next-hop tables are built once per sector.
  for (const p of posts) {
    const queue = [p],
      next = new Map([[p, null]]);
    for (const n of queue)
      for (const adj of n.links)
        if (!next.has(adj)) {
          next.set(adj, n);
          queue.push(adj);
        }
    p.next = next;
    p.lengths = new Map([[p, 0]]);
    for (const n of queue.slice(1)) {
      const q = next.get(n);
      p.lengths.set(n, p.lengths.get(q) + Math.hypot(n.x - q.x, n.z - q.z));
    }
  }
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = (xs[i] + xs[i + 1]) / 2,
        z = (zs[j] + zs[j + 1]) / 2;
      const near = Math.min(...posts.map((p) => Math.hypot(p.x - x, p.z - z)));
      const core = near < 110 + density * 0.55;
      const canal = (id === 3 && i === nx - 2) || (id === 7 && (i === 4 || j === 10));
      if (canal || (!core && rand() > 0.56 + density * 0.003)) {
        parks.push({ x, z, w: xs[i + 1] - xs[i], d: zs[j + 1] - zs[j], canal });
        continue;
      }
      const shed = !core && rand() < 0.37;
      const cols = shed ? 1 : 2,
        rows = shed ? 2 : rand() < 0.23 && density > 65 ? 3 : 2;
      const dx = (xs[i + 1] - xs[i] - 22) / cols,
        dz = (zs[j + 1] - zs[j] - 22) / rows;
      for (let k = 0; k < cols; k++)
        for (let l = 0; l < rows; l++) {
          const bx = xs[i] + 11 + dx * (k + 0.5),
            bz = zs[j] + 11 + dz * (l + 0.5);
          const w = dx * (0.66 + 0.24 * rand()),
            d = dz * (0.66 + 0.24 * rand());
          const floors = 1 + Math.floor(rand() * (core ? scale * 4 : 3));
          const h = shed ? 9 : 2 + floors * 3.8;
          blocks.push({ x: bx, z: bz, w, d, h, shed, core });
          if (shed && !l && rand() < 0.55) caches.push({ x: xs[i] + 8, z: bz });
        }
    }
  const parked = [];
  const street = seeded(id + 29);
  for (const r of roads) {
    if (r.length < 50) continue;
    const curb = street() < 0.5 ? 4.7 : -4.7;
    if (street() > 0.32 && Math.hypot(r.x, r.z) > 85) continue;
    parked.push({
      horizontal: r.horizontal,
      x: r.x + (r.horizontal ? 0 : curb),
      y: 0,
      z: r.z + (r.horizontal ? curb : 0),
      yaw: (r.horizontal ? Math.PI / 2 : 0) + (curb < 0 ? Math.PI : 0),
      kind: street() < 0.12 ? 'bus' : street() < 0.36 ? 'van' : 'sedan',
      tint: [0xffeee1, 0xb0c5d0, 0x909799, 0x917860][Math.floor(street() * 4)],
    });
  }
  parked.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const streetProps = [];
  for (const g of gates) {
    const horizontal = g.links[0].z === g.z;
    for (const side of [-1, 1]) {
      streetProps.push({
        x: g.x + (horizontal ? 0 : 14 * side),
        z: g.z + (horizontal ? 14 * side : 0),
        w: horizontal ? 18 : 16,
        d: horizontal ? 16 : 18,
        h: 8.9,
      });
    }
  }
  for (const v of parked) {
    const len = v.kind === 'bus' ? 11 : v.kind === 'van' ? 5.5 : 4.65;
    streetProps.push({
      x: v.x,
      z: v.z,
      w: v.horizontal ? len : 2.25,
      d: v.horizontal ? 2.25 : len,
      h: v.kind === 'bus' ? 3 : v.kind === 'van' ? 2.4 : 1.65,
    });
  }
  // A spatial hash keeps projectile and pedestrian checks local.
  const cells = new Map(),
    key = (x, z) => Math.floor(x / 48) * 100 + Math.floor(z / 48);
  for (const b of [...blocks, ...streetProps, ...huts.map((b) => ({ ...b, w: 6, d: 4, h: 3 }))]) {
    for (let i = Math.floor((b.x - b.w / 2 - 5) / 48); i <= Math.floor((b.x + b.w / 2 + 5) / 48); i++)
      for (
        let j = Math.floor((b.z - b.d / 2 - 5) / 48);
        j <= Math.floor((b.z + b.d / 2 + 5) / 48);
        j++
      ) {
        const k = i * 100 + j;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(b);
      }
  }
  function blocked(p, pad = 0) {
    return (
      p.y < 70 &&
      !!cells
        .get(key(p.x, p.z))
        ?.some(
          (b) =>
            p.y < b.h + 0.5 &&
            Math.abs(p.x - b.x) < b.w / 2 + pad &&
            Math.abs(p.z - b.z) < b.d / 2 + pad,
        )
    );
  }
  return { angle, kind, blocks, roads, posts, gates, huts, parks, caches, blocked, nodes, parked };
}
