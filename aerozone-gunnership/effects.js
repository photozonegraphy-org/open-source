import * as T from './vendor/three.module.min.js';
import { scene } from './models.js';
import { camera } from './world.js';
import { seeded } from './data.js';

// Smoke and embers share a bounded pool, rendered as two batches.
function mist(smoke) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d'),
    random = seeded(11);
  for (let i = 0; i < (smoke ? 100 : 1); i++) {
    const a = random() * Math.PI * 2,
      r = smoke ? random() * 38 : 0;
    const x = 64 + Math.sin(a) * r,
      y = 64 + Math.cos(a) * r,
      d = smoke ? 10 + random() * 17 : 64;
    const grad = context.createRadialGradient(x, y, 0, x, y, d);
    grad.addColorStop(0, smoke ? '#ffffff94' : '#fff');
    grad.addColorStop(0.31, smoke ? '#ffffff33' : '#ffffffaa');
    grad.addColorStop(1, '#ffffff00');
    context.fillStyle = grad;
    context.fillRect(0, 0, 128, 128);
  }
  const material = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
    blending: smoke ? T.NormalBlending : T.AdditiveBlending,
  });
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(), material, 240);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = smoke ? 1 : 2;
  scene.add(mesh);
  return mesh;
}
const smoke = mist(true),
  flame = mist(false),
  part = new T.Object3D(),
  color = new T.Color();
const flash = new T.PointLight(0xff923a, 0, 35);
scene.add(flash);
// Animated texture sheets use a per-instance frame attribute and three draws.
function sheet(file, cols, rows, add) {
  const map = new T.TextureLoader().load('./assets/' + file + '.webp');
  map.colorSpace = T.SRGBColorSpace;
  const geo = new T.PlaneGeometry();
  geo.setAttribute('tile', new T.InstancedBufferAttribute(new Float32Array(240), 1));
  const mat = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    blending: add ? T.AdditiveBlending : T.NormalBlending,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float tile;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
 vMapUv=(clamp(vMapUv,.008,.992)+vec2(mod(tile,${cols}.),${rows - 1}.-floor(tile/${cols}.)))/vec2(${cols}.,${rows}.);`,
      );
  };
  mat.customProgramCacheKey = () => file;
  const mesh = new T.InstancedMesh(geo, mat, 240);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = add ? 4 : 3;
  scene.add(mesh);
  return mesh;
}
const blast = sheet('explosion01_5x5', 5, 5, true),
  fire = sheet('flame03_16x4', 16, 4, true),
  plume = sheet('wispysmoke02_8x8', 8, 8, false);
function frame(mesh, p, up, size, n, c) {
  if (mesh.count >= 240 || !mesh.material.map.image) return;
  part.position.copy(p);
  part.position.y += up;
  part.quaternion.copy(camera.quaternion);
  part.scale.setScalar(size);
  part.updateMatrix();
  mesh.geometry.attributes.tile.setX(mesh.count, Math.floor(n));
  mesh.setMatrixAt(mesh.count, part.matrix);
  mesh.setColorAt(mesh.count++, color.set(c));
}
export function particles(list, wrecks = []) {
  blast.count = plume.count = fire.count = 0;
  for (const w of wrecks) {
    if (w.age < 11) frame(fire, w.p, 2, 6, (w.age * 28) % 64, 0xffc998);
    if (w.age < 17) frame(plume, w.p, 5 + w.age * 0.38, 13 + w.age * 0.35, (w.age * 14) % 64, 0x8d8681);
  }
  smoke.count = flame.count = 0;
  flash.intensity = 0;
  for (const f of list) {
    const cloud = f.c === 0x443f3b || f.c === 0x847f77 || f.c === 0xb69b85;
    const mesh = cloud ? smoke : flame;
    const k = f.life / f.max;
    if (f.c === 0xef7623 && blast.material.map.image) {
      frame(blast, f.p, f.size * 0.45, f.size * 3.4, (1 - k) * 24.99, 0xffecce);
      continue;
    }
    if (f.c === 0x443f3b && plume.material.map.image) {
      frame(plume, f.p, 1, f.size * (2.7 - k), 63.99 * (1 - k), 0x746e69);
      continue;
    }
    part.position.copy(f.p);
    part.quaternion.copy(camera.quaternion);
    part.rotateZ(f.max * 37 + k);
    part.scale.setScalar(f.size * (cloud ? 0.65 + 2 * (1 - k) : 1.8 * k));
    part.updateMatrix();
    mesh.setMatrixAt(mesh.count, part.matrix);
    mesh.setColorAt(mesh.count++, color.set(f.c).multiplyScalar(cloud ? 1 : k * 2));
    if (f.c === 0xfff1b1 && f.size * k * 50 > flash.intensity) {
      flash.position.copy(f.p);
      flash.position.y += 2;
      flash.intensity = f.size * k * 50;
    }
  }
  for (const mesh of [smoke, flame, blast, plume, fire])
    if (mesh.count) {
      if (mesh.geometry.attributes.tile) mesh.geometry.attributes.tile.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
}
