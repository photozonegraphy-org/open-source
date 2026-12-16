import * as T from './vendor/three.module.min.js';
import { paint } from './data.js';
export const V = (...a) => new T.Vector3(...a);
export const scene = new T.Scene();
// One draw per primitive and material. Scenery is uploaded only on a map change.
const shapes = [
  new T.BoxGeometry(),
  new T.CylinderGeometry(0.5, 0.5, 1, 12),
  new T.ConeGeometry(0.5, 1, 8),
  new T.IcosahedronGeometry(0.5, 0),
  null,
  new T.SphereGeometry(0.5, 18, 12),
  new T.CylinderGeometry(0.23, 0.5, 1, 12),
];
const matte = new T.MeshLambertMaterial();
const bright = new T.MeshBasicMaterial();
const part = new T.Object3D(),
  tint = new T.Color(),
  parent = new T.Object3D();
function batch(sizes, dynamic) {
  return sizes.map((n, i) => {
    const m = new T.InstancedMesh(shapes[i] || shapes[0], i === 4 ? bright : matte, n);
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = i !== 4;
    m.receiveShadow = i !== 4;
    if (dynamic) m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(m);
    return m;
  });
}
const fixed = batch([5700, 700, 850, 680, 2100, 250, 250], false);
const moving = batch([2300, 550, 100, 540, 850, 260, 260], true);
let pool = moving;
export function origin(p, yaw = 0, pitch = 0, roll = 0, scale = 1) {
  parent.position.copy(p);
  parent.rotation.set(pitch, yaw, roll, 'YXZ');
  parent.scale.setScalar(scale);
  parent.updateMatrix();
}
export function box(c, x, y, z, w, h, d, shape = 0, ry = 0, rz = 0, rx = 0) {
  const m = pool[shape];
  if (m.count >= m.instanceMatrix.count) return;
  part.position.set(x, y, z);
  part.rotation.set(rx, ry, rz);
  part.scale.set(w, h, d);
  part.updateMatrix();
  m.setMatrixAt(m.count, part.matrix.premultiply(parent.matrix));
  m.setColorAt(m.count++, tint.set(c));
}
export function begin(staticMap = false) {
  pool = staticMap ? fixed : moving;
  for (const m of pool) m.count = 0;
}
export function flush() {
  for (const m of pool)
    if (m.count) {
      for (const a of [m.instanceMatrix, m.instanceColor]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, m.count * a.itemSize);
        a.needsUpdate = true;
      }
    }
}
const dark = 0x21272b,
  glass = 0x122534,
  steel = 0x80888a,
  orange = 0xff9025;
export function aircraft(p, yaw, type, time, roll = 0, scale = 1, color = 0, pitch = 0) {
  origin(p, yaw, pitch, roll, scale);
  const body = paint[color],
    heli = type === 1,
    jet = type === 2;
  const nose = heli ? -2.4 : jet ? -6 : -7;
  const width = heli ? 3 : jet ? 2.2 : 4;
  // Rounded hull, canopy, tapering tail and stabilizers. Local forward is -Z.
  box(body, 0, 0, 0, width, -nose * 2, width, 1, 0, 0, Math.PI / 2);
  box(body, 0, 0, nose, width, width, -nose * 0.61 + 1, 5);
  box(body, 0, 0.48, -nose + 2, width, 7, width, 6, 0, 0, 1.42);
  box(body, 0, 2.6, -nose + 4, 0.26, 5, 2.3, 0, 0, 0, 0.4);
  box(orange, 0, 4, -nose + 4.55, 0.29, 0.48, 2.25);
  box(body, 0, 1.22, -nose + 4, heli ? 4 : jet ? 8 : 10, 0.25, 1.85);
  box(glass, 0, width * 0.32, nose + 0.22, width * 0.92, width * 0.56, jet ? 6 : 3.4, 5);
  box(body, 0, width * 0.36, nose + 0.1, 0.14, width * 0.52, jet ? 6.1 : 3.44, 5);
  for (let i of [-1, 1]) {
    box(
      steel,
      i * width * 0.28,
      width * 0.34,
      nose - 0.56,
      0.09,
      width * 0.45,
      1.9,
      0,
      -i * 0.43,
      i * 0.13,
    );
    if (!heli) box(dark, i * width * 0.44, -0.69, nose + 0.73, 0.25, 0.38, 1.35, 5);
  }
  box(dark, 0, -0.16, nose * 1.26, width * 0.73, width * 0.63, width * 0.47, 5);
  for (let s of [-1, 1]) {
    const span = heli ? 4 : jet ? 7 : 14;
    const y = heli ? -0.1 : jet ? 0.15 : 1.18;
    box(
      body,
      s * span * 0.49,
      y,
      jet ? 1 : 0,
      span,
      0.42,
      heli ? 1.4 : jet ? 3.9 : 4.1,
      0,
      jet ? -s * 0.47 : -s * 0.07,
      s * 0.035,
    );
    box(
      steel,
      s * span * 0.49,
      y + 0.06,
      jet ? -0.86 : -1.98,
      span,
      0.22,
      0.19,
      0,
      jet ? -s * 0.47 : -s * 0.07,
      s * 0.035,
    );
    box(s > 0 ? 0x66ffbb : 0xff5737, s * span * 0.975, y + 0.21, jet ? 3 : 0.98, 0.26, 0.22, 0.42, 4);
    box(orange, s * width * 0.497, 0.12, 0, 0.055, 0.26, -nose * 1.84);
    for (let z = nose + 0.3; z < -nose; z += 1.7) {
      box(dark, s * width * 0.493, -0.12, z, 0.045, 0.61, 0.025);
    }
    if (!jet && !heli) {
      box(steel, s * width * 0.497, 0.05, 4.7, 0.09, 1.52, 1.41);
      box(body, s * width * 0.508, 0.05, 4.7, 0.09, 1.41, 1.28);
      for (let j = 0; j < 4; j++) box(dark, s * width * 0.492, -0.42, -5 + j * 0.23, 0.08, 0.32, 0.11);
    }
    if (!heli)
      for (let j = 0; j < 4; j++)
        box(dark, s * span * (0.6 + j * 0.09), y + 0.277, jet ? 1.3 : 1.85, 0.03, 0.03, 1.21);
    if (!jet) {
      for (let j = 0; j < (heli ? 2 : 6); j++)
        box(glass, s * width * 0.477, 0.53, nose + 1.4 + j * 1.9, 0.16, 0.56, 0.79, 5);
      box(body, s * width * 0.46, -0.88, 0.2, 0.95, 1.15, heli ? 4 : 9, 5);
    }
    const engines = jet || heli ? 1 : 2;
    for (let j = 0; j < engines; j++) {
      const x = s * (heli ? 1.35 : jet ? 1.12 : 4.9 + j * 5.1),
        cy = heli ? 1.05 : jet ? -0.22 : 0.36;
      box(body, x, cy, 0, 1.54, heli ? 3 : jet ? 8 : 5, 1.54, 1, 0, 0, 1.57);
      box(dark, x, cy, heli ? -1.54 : jet ? -4 : -2.53, 1.38, 0.16, 1.38, 1, 0, 0, 1.57);
      if (!jet && !heli) {
        box(steel, x, cy, -2.95, 0.87, 0.87, 1.41, 5);
        for (let k = 0; k < 2; k++) {
          const a = time * 23 + (k * Math.PI) / 2;
          box(dark, x, cy, -2.82, 0.24, 4.7, 0.1, 0, 0, a);
          for (let b of [-1, 1])
            box(
              orange,
              x - b * 2.26 * Math.sin(a),
              cy + b * 2.26 * Math.cos(a),
              -2.82,
              0.24,
              0.17,
              0.11,
              0,
              0,
              a,
            );
        }
      } else if (jet) box(0xffae42, x, cy, 4, 0.9, 0.92, 0.2, 4);
    }
    if (heli) {
      box(dark, s * 1.32, -1.95, 0, 0.16, 0.18, 6);
      for (let z of [-1.6, 1.6]) box(dark, s * 1.21, -1.18, z, 0.12, 1.6, 0.11, 0, 0, 0.22 * s);
    }
  }
  if (heli) {
    box(steel, 0, 2, 0, 0.43, 2, 0.43, 1);
    for (let i = 0; i < 2; i++) {
      box(dark, 0, 3, 0, 19, 0.14, 0.5, 0, time * 19 + i * 1.57);
      box(dark, 0.45, 2.36, 6.4, 0.14, 3, 0.22, 0, 0, 0, time * 25 + i * 1.57);
    }
  }
}
export function unit(u, t) {
  const { p, kind: k } = u;
  if (k === 'Heli' || k === 'Jet') return aircraft(p, u.yaw, k === 'Heli' ? 1 : 2, t, 0.08, 0.49, 1);
  origin(p, u.yaw);
  const c = u.friend ? 0x32dfbf : 0xff6443;
  if (k === 'Scout') {
    box(0x374341, 0, 0.17, 0, 0.72, 0.84, 0.54);
    box(0x595641, 0, 0.75, 0, 0.55, 0.52, 0.55, 5);
    box(c, 0, 0.72, -0.19, 0.45, 0.14, 0.21);
    for (let s of [-1, 1]) {
      box(0x263038, s * 0.19, -0.56, 0, 0.32, 0.86, 0.38, 0, 0, 0, s * Math.sin(t * 10) * 0.42);
      box(0x444a3d, s * 0.4, 0.24, -0.21, 0.22, 0.24, 0.78);
    }
    box(dark, 0.33, 0.26, -0.63, 0.18, 0.19, 1);
  } else if (k === 'Drone') {
    box(0x333a44, 0, 0, 0, 5, 0.6, 1);
    for (let s of [-1, 1]) box(c, s * 2, 0.4, 0, 3, 0.1, 3, 1);
  } else {
    box(0x444947, 0, 0, 0, 4, 1.9, 6);
    for (let s of [-1, 1]) {
      if (k === 'Tank') box(dark, 2 * s, -0.55, 0, 0.78, 1.3, 6);
      else for (let z of [-1.9, 1.9]) box(dark, s * 1.92, -0.52, z, 1.5, 0.56, 1.5, 1, 0, 1.57);
      box(c, s * 1.3, 0.25, -3, 0.68, 0.36, 0.14, 4);
    }
    if (k === 'Tank') {
      box(0x626a55, 0, 1.37, 0, 3.5, 1.44, 3.5, 6);
      box(0x303332, 0, 1.6, -3, 0.35, 0.4, 5);
    } else if (k === 'Fuel') box(0xde6836, 0, 1.6, 0, 3, 5, 3, 1, 0, 0, 1.57);
    else if (k === 'SAM') for (let s of [-1, 1]) box(0xabaca0, s, 2, 0, 1, 4, 1, 1, 0, 0, -0.8);
    else {
      box(0x768392, 0, 1.3, -1, 3, 1.3, 3);
      box(glass, 0, 1.54, -2.5, 2.86, 0.65, 0.11);
    }
  }
}
