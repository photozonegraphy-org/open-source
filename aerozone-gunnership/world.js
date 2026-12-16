import * as T from './vendor/three.module.min.js';
import { maps, seeded, tau, layout } from './data.js';
import { scene, V, begin, origin, box, flush } from './models.js';

export const renderer = new T.WebGLRenderer({ powerPreference: 'high-performance' });
document.body.prepend(renderer.domElement);
export const camera = new T.PerspectiveCamera(60, 1, 0.12, 2650);
const sky = new T.HemisphereLight(0xfff5e6, 0x918fad, 1.55);
const sun = new T.DirectionalLight(0xffe1ba, 2.25);
sun.position.set(-370, 390, 170);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -235, right: 235, top: 235, bottom: -235, far: 1050 });
sun.shadow.mapSize.set(1536, 1536);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.21;
renderer.shadowMap.type = T.PCFShadowMap;
const dome = new T.Mesh(
  new T.SphereGeometry(1950, 32, 20),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      haze: { value: new T.Color() },
      topColor: { value: new T.Color() },
      glow: { value: new T.Color() },
    },
    vertexShader:
      'varying vec3 ray; void main(){ ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 ray;
 uniform vec3 haze,topColor,glow;
 void main(){
 vec3 d=normalize(ray);
 float l=max(0.,dot(d,normalize(vec3(-1.,.16,.46))));
 vec3 col=mix(haze,topColor,smoothstep(.0,.65,d.y));
 gl_FragColor=vec4(col+glow*(pow(l,19.)*.43+pow(l,340.)*.9+smoothstep(.9988,.999,l)),1.);
 #include <colorspace_fragment>
 }`,
  }),
);
scene.add(sky, sun, dome);
export function draw() {
  dome.position.copy(camera.position);
  renderer.render(scene, camera);
}
let ground;
function terrain(rand, id, sand, relief) {
  if (ground) {
    scene.remove(ground);
    ground.geometry.dispose();
    ground.material.map.dispose();
    ground.material.dispose();
  }
  const geo = new T.PlaneGeometry(2800, 2800, 108, 108).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position,
    colors = [],
    tint = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      r = Math.hypot(x, z);
    let y = 0;
    if (x > 390) y = -6;
    else if (r > 310)
      y =
        Math.min(1, (r - 310) / 220) *
        relief *
        (0.52 + 0.26 * Math.sin(x / 52 + id) + 0.22 * Math.cos(z / 45) + rand() * 0.33);
    pos.setY(i, y);
    const dry = Math.cos(0.03 * x + Math.sin(z * 0.072)) * 0.12 + Math.sin(0.067 * z + 0.015 * x) * 0.09;
    tint
      .set(y > relief * 0.85 && (id === 1 || id === 8) ? 0xdedbe0 : sand)
      .multiplyScalar(0.85 + dry + rand() * 0.29);
    colors.push(tint.r, tint.g, tint.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const noise = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < noise.length; i += 4) {
    noise[i] = noise[i + 1] = noise[i + 2] = 182 + rand() * 73;
    noise[i + 3] = 255;
  }
  const map = new T.DataTexture(noise, 256, 256);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(54, 54);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  geo.computeVertexNormals();
  ground = new T.Mesh(geo, new T.MeshLambertMaterial({ map, vertexColors: true }));
  ground.receiveShadow = true;
  scene.add(ground);
}
// Large landmarks sit outside the playable roads and silhouette each sector.
function landmark(id, a, t = 0, animate = false) {
  const iron = 0x465258,
    white = 0xd5d9d3,
    safety = 0xf09b32;
  for (let j = 0; j < 6; j++) {
    const yaw = a + Math.PI / 6 + j * 0.11;
    const p = V(295 * Math.sin(yaw), 0, 295 * Math.cos(yaw));
    origin(p, yaw);
    switch (id) {
      case 0: // Coastal refinery
        box(white, 0, 9, 0, 19, 18, 19, 1);
        box(iron, 0, 18, 0, 20, 1, 20, 1);
        box(iron, 7, 24, 9, 4, 48, 4, 1);
        for (let k = 0; k < 3; k++) box(0xb04c30, 7, 43 - k * 5, 9, 4.1, 2, 4.1, 1);
        box(0xff5418, 7, 48, 9, 1, 0.6, 1, 4);
        break;
      case 1: // Wind farm
        if (!animate) {
          box(white, 0, 25, 0, 3, 50, 3, 6);
          box(iron, 0, 50, 0, 3, 3, 6);
        } else {
          origin(V(p.x, 50, p.z), yaw, 0, t * 1.28 + j);
          for (let n = 0; n < 3; n++) {
            const b = (n * tau) / 3;
            box(white, -6 * Math.sin(b), 6 * Math.cos(b), -3, 1.2, 13, 0.45, 0, 0, b);
          }
        }
        break;
      case 2:
        box(0xa7482c, 0, 18 + j * 2, 0, 32, 37 + j * 4, 37, 6);
        box(0xd37242, 0, 37 + j * 4, 0, 17, 4, 19, 1);
        break;
      case 3: // Shipping cranes
        for (let s of [-1, 1]) box(safety, 6 * s, 23, 0, 2, 46, 3);
        box(safety, 0, 46, -8, 15, 3, 34);
        box(iron, 0, 35, -22, 0.48, 22, 0.48);
        box(j % 2 ? 0xbe4a21 : 0x348692, 0, 23, -22, 12, 5, 5);
        break;
      case 4:
        for (let k = 0; k < 5; k++) box(0x594934, 0, 1 + k * 1.82, 0, 1.95, 20, 1.95, 1, 0, 1.57);
        box(0x5d6356, 0, 16, 14, 4, 32, 4);
        box(0x875f3f, 0, 33, 14, 10, 5, 10);
        box(iron, 0, 38, 14, 14, 5, 14, 2);
        break;
      case 5:
        for (let k = 0; k < 6; k++) {
          box(iron, 0, 3, k * 5, 1, 6, 1);
          box(0x233f58, 0, 6, k * 5, 28, 0.5, 4.8, 0, 0, 0, -0.38);
        }
        break;
      case 6:
        box(0x29282d, 0, 17, 0, 22, 34, 22, 6);
        box(0xff5823, 0, 34, 0, 8, 0.9, 8, 4);
        box(0xf46124, 0, 0.12, -12, 1.2, 0.1, 20, 4);
        break;
      case 7:
        box(0x276267, 0, 0.16, 0, 34, 0.08, 53);
        box(0x726048, 0, 0.73, 0, 32, 1, 6);
        box(0x9b7153, 0, 6, 0, 14, 11, 9);
        box(0x5d4936, 0, 13, 0, 21, 9, 18, 2);
        break;
      case 8:
        box(iron, 0, 12, 0, 6, 24, 6, 6);
        box(white, 0, 27, 0, 21, 21, 21, 5);
        box(0xff4123, 0, 38, 0, 1, 0.7, 1, 4);
    }
  }
}
export function windFarm(id, t) {
  if (id === 1) landmark(id, maps[id][5], t, true);
}
export function world(id) {
  const rand = seeded(id);
  const [, sand, haze, , relief, , kind] = maps[id];
  const dark = id === 3 || id === 8;
  sky.intensity = dark ? 0.92 : 1.55;
  sun.intensity = dark ? 0.79 : 2.25;
  sun.color.set(dark ? 0xaddcff : 0xffdfae);
  scene.background = new T.Color(haze);
  scene.fog = new T.FogExp2(haze, 0.00145);
  const u = dome.material.uniforms;
  u.haze.value.set(haze);
  u.topColor.value.set(dark ? 0x0a142e : 0x416a93);
  u.glow.value.set(dark ? 0x516695 : 0xffda94);
  terrain(rand, id, sand, relief);
  begin(true);
  const area = layout(id);
  origin(V());
  box(0x327184, 890, -2, 0, 1020, 1, 2700);
  for (let i = 0; i < 390; i++)
    box(0x79adb2, 414 + rand() * 500, -1.45, rand() * 1000 - 500, rand() * 15, 0.08, 0.5);
  for (let i = 0; i < area.axes; i++) {
    origin(V(), area.angle + (i * Math.PI) / area.axes);
    box(0x555152, 0, 0.035 + i * 0.012, 0, 11, 0.04, 592);
    for (let side of [-1, 1]) {
      box(0xb6ada0, 5.1 * side, 0.096, 0, 0.16, 0.018, 592);
      box(0x4d4946, 2.5 * side, 0.1, 0, 0.87, 0.019, 592);
    }
    for (let j = -30; j <= 30; j++) {
      if (Math.abs(j) > 1) box(0xd5c8aa, 0, 0.12, j * 10, 0.25, 0.03, 4);
      if (j % 4 === 0 && Math.abs(j) > 2) {
        box(0x585c5b, 6.5, 3, j * 10, 0.26, 6, 0.26);
        box(dark ? 0xffce82 : 0xd8d2c7, 6.5, 6, j * 10, 0.5, 0.5, 0.5, 4);
      }
    }
  }
  origin(V());
  for (const { x, z, h } of area.blocks) {
    box(dark ? 0x343c49 : 0x867566, x + 2, 0.017, z - 0.9, 19, 0.025, 16);
    const wall = dark ? 0x526073 : [0xd4bd9e, 0xb39072, 0xd7d3bd, 0x90867c][Math.floor(rand() * 4)];
    box(wall, x, h / 2, z, 16, h, 14);
    box(0x403930, x + 3, 1.58, z + 7.2, 2.2, 3.16, 0.25);
    for (let s of [-1, 1]) box(0xb1a89b, x + 8 * s, h + 0.4, z, 0.4, 0.84, 14.8);
    box(0x656365, x, h, z, 17, 0.55, 15);
    box(0x95918a, x + 3, h + 1, z, 4, 2, 3);
    for (let j = 3; j < h; j += 4)
      for (let s of [-1, 1]) {
        box(dark ? 0xffbc70 : 0x394653, x, j, z + 7 * s, 12, 1.5, 0.18, dark ? 4 : 0);
        if (!dark) for (let q of [-4, 0, 4]) box(wall, x + q, j, z + 7.1 * s, 0.6, 1.6, 0.16);
        box(0x394653, x + 8 * s, j, z, 0.18, 1.5, 10);
      }
  }
  for (let i = 0; i < (kind === 'forest' ? 560 : 280); i++) {
    const a = rand() * tau,
      r = 65 + rand() * 235,
      x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    if (
      area.onRoad(x, z, 10) ||
      area.blocks.some((b) => Math.abs(b.x - x) < 13 && Math.abs(b.z - z) < 11)
    )
      continue;
    origin(V(x, 0, z), a, 0, 0, 0.55 + rand());
    if (kind === 'pine' || kind === 'forest') {
      box(0x44342f, 0, 2, 0, 0.6, 4, 0.6);
      box(0x1e493b, 0, 5, 0, 4, 9, 4, 2);
    } else if (kind === 'palm' || kind === 'delta') {
      box(0x74513c, 0, 3, 0, 0.6, 6, 0.6, 1);
      for (let j = 0; j < 5; j++)
        box(j % 2 ? 0x606734 : 0x48572c, 0, 6, 0, 7, 0.36, 1.15, 0, j * 1.25, 0.28);
      box(0x866845, 1, 0.015, 0, 4, 0.02, 2, 3);
    } else if (kind === 'mesa' && r > 236) box(0xbb6b43, 0, 12, 0, 24, 33, 24, 6);
    else if (kind === 'salt') box(0xf3ebe1, 0, 0.1, 0, 10, 0.2, 8, 1);
    else if (kind === 'city') box(0x3e5665, 0, 2, 0, 4, 4, 8);
    else box(0x756960, 0, 0.5, 0, 4, 3, 4, 3);
  }
  landmark(id, area.angle);
  origin(V());
  box(0x41494b, 0, 0.09, 0, 28, 0.08, 28, 1);
  for (const { x, z } of area.huts) {
    box(0x627369, x, 1.5, z, 6, 3, 4);
    box(0x40ffda, x, 3.2, z, 6, 0.3, 0.4, 4);
    box(0x343838, x, 5, z, 0.15, 7, 0.15);
    box(0x40ffda, x + 1, 8, z, 2, 1, 0.1, 4);
  }
  for (const s of [-1, 1]) box(0x728278, 0, 0.17, s * 6, 9, 0.06, 0.5);
  box(0x495963, 500, 1, 0, 38, 8, 145);
  box(0x77828a, 500, 5, 0, 44, 1, 150);
  box(0x46505a, 514, 12, 14, 10, 16, 26);
  box(0xd3dcdc, 514, 24, 14, 1, 14, 1);
  box(0x5f6773, 514, 23, 14, 7, 2, 3);
  for (let i = -6; i <= 6; i++) box(0xffcb61, 495, 5.55, i * 10, 0.65, 0.1, 5);
  flush();
  return area;
}
