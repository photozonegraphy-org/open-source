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
export function particles(list) {
  smoke.count = flame.count = 0;
  flash.intensity = 0;
  for (const f of list) {
    const cloud = f.c === 0x443f3b || f.c === 0x847f77 || f.c === 0xb69b85;
    const mesh = cloud ? smoke : flame;
    const k = f.life / f.max;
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
  for (const mesh of [smoke, flame])
    if (mesh.count) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
}
