import * as T from './vendor/three.module.min.js';
import { maps, seeded, tau, layout } from './data.js';
import { scene, V, surfaceMaps, lighting, begin, origin, box, flush } from './models.js';

async function createRenderer() {
  const canvas = document.createElement('canvas');
  try {
    const context = canvas.getContext('webgl2', { powerPreference: 'high-performance', alpha: false });
    if (context) return new T.WebGLRenderer({ canvas, context });
  } catch (error) {
    console.warn('WebGL 2 initialization failed', error);
  }
  const { CanvasRenderer } = await import('./canvas-renderer.js');
  return new CanvasRenderer();
}
export const renderer = await createRenderer();
document.body.prepend(renderer.domElement);
export const camera = new T.PerspectiveCamera(60, 1, 0.12, 2650);
const sky = new T.HemisphereLight(0xfff5e6, 0x918fad, 1.55);
const sun = new T.DirectionalLight(0xffe1ba, 2.25);
sun.position.set(-680, 810, 423);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -890, right: 890, top: 890, bottom: -890, far: 2500 });
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.00013;
sun.shadow.normalBias = 0.21;
renderer.shadowMap.type = T.PCFShadowMap;
const dome = new T.Mesh(
  new T.SphereGeometry(1950, 32, 20),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      drift: { value: 0 },
      haze: { value: new T.Color() },
      topColor: { value: new T.Color() },
      glow: { value: new T.Color() },
    },
    vertexShader:
      'varying vec3 ray; void main(){ ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 ray;
 uniform vec3 haze,topColor,glow;
 uniform float drift;
 float hash(vec2 p){vec3 t=fract(p.xyx*.1031);t+=dot(t,t.yzx+33.33);return fract((t.x+t.y)*t.z);}
 float noise(vec2 p){
   vec2 g=floor(p),f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(hash(g),hash(g+vec2(1,0)),f.x),mix(hash(g+vec2(0,1)),hash(g+vec2(1)),f.x),f.y);
 }
 void main(){
 vec3 d=normalize(ray);
 float l=max(0.,dot(d,normalize(vec3(-1.,.16,.46))));
 vec3 col=mix(haze,topColor,smoothstep(.0,.65,d.y));
 if(d.y>.015){
  vec2 p=d.xz/(d.y+.09)*2.4+vec2(drift,0.);
  float n=noise(p)*.53+noise(p*2.3)*.28+noise(p*5.8)*.13+noise(p*12.4)*.06;
  float opacity=smoothstep(.43,.68,n)*smoothstep(.02,.24,d.y);
  col=mix(col,mix(haze,glow,.34)*(.66+.45*n),opacity*.77);
 }
 gl_FragColor=vec4(col+glow*(pow(l,19.)*.43+pow(l,340.)*.9+smoothstep(.9988,.999,l)),1.);
 #include <colorspace_fragment>
 }`,
  }),
);
const rim = new T.DirectionalLight(0xdceaff, 1.9);
rim.position.set(2, 1, -3);
scene.add(sky, sun, dome, rim);
export function previewMode(enabled) {
  rim.visible = enabled;
}
export function draw() {
  dome.position.copy(camera.position);
  dome.material.uniforms.drift.value = performance.now() * 0.000013;
  renderer.render(scene, camera);
}
const textures = new Map();
function surface(name, u, v = u) {
  if (!textures.has(name)) {
    const tex = new T.TextureLoader().load('./assets/' + name + '.webp');
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(u, v);
    tex.anisotropy = 4;
    textures.set(name, tex);
  }
  return textures.get(name);
}
surfaceMaps(surface('concrete_wall_007', 1), surface('asphalt_02', 1, 6));
let ground;
function terrain(rand, id, sand, relief) {
  if (ground) {
    scene.remove(ground);
    ground.geometry.dispose();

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
    if (x > 806) y = -6;
    else if (Math.max(Math.abs(x), Math.abs(z)) > 785)
      y =
        Math.min(1, (Math.max(Math.abs(x), Math.abs(z)) - 785) / 310) *
        relief *
        (0.52 + 0.26 * Math.sin(x / 52 + id) + 0.22 * Math.cos(z / 45) + rand() * 0.33);
    pos.setY(i, y);
    const dry = Math.cos(0.03 * x + Math.sin(z * 0.072)) * 0.12 + Math.sin(0.067 * z + 0.015 * x) * 0.09;
    tint
      .set(y > relief * 0.85 && (id === 1 || id === 8) ? 0xdedbe0 : sand)
      .multiplyScalar(1.45 + dry + rand() * 0.4);
    colors.push(tint.r, tint.g, tint.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const material = [
    'sand_01',
    'rocky_terrain_02',
    'rocky_terrain_02',
    'rocky_terrain_02',
    'aerial_grass_rock',
    'sand_01',
    'rocky_terrain_02',
    'aerial_grass_rock',
    'rocky_terrain_02',
  ][id];
  const map = surface(material, 65);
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
    const p = V(755, 0, 128 * (j - 2.5));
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
  lighting(dark);
  renderer.shadowMap.needsUpdate = true;
  sky.intensity = dark ? 0.92 : 1.86;
  sun.intensity = dark ? 0.79 : 2.25;
  sun.color.set(dark ? 0xaddcff : 0xffdfae);
  scene.background = new T.Color(haze);
  scene.fog = new T.FogExp2(haze, 0.00098);
  const u = dome.material.uniforms;
  u.haze.value.set(haze);
  u.topColor.value.set(dark ? 0x0a142e : 0x416a93);
  u.glow.value.set(dark ? 0x516695 : 0xffda94);
  if (renderer.software) renderer.sand = new T.Color(sand).multiplyScalar(0.72).getStyle();
  else terrain(rand, id, sand, relief);
  begin(true);
  const area = layout(id);
  const street = seeded(id + 43);
  origin(V());
  box(0x285b72, 1180, -2, 0, 820, 1, 2800);
  for (let n = 0; n < 420; n++)
    box(0x84adb7, 817 + rand() * 500, -1.43, rand() * 1550 - 775, rand() * 13, 0.07, 0.4);
  for (const { x, z, length: l, horizontal } of area.roads) {
    origin(V(x, 0, z), horizontal ? Math.PI / 2 : 0);
    box(0x70757a, 0, horizontal ? 0.08 : 0.055, 0, 14, 0.064, l + 14, 8);
    if (renderer.software || l < 50) continue;
    if (street() < 0.28 || Math.hypot(x, z) < 95) {
      const side = street() < 0.5 ? 1 : -1;
      for (let j = -1; j <= 1; j++) {
        box(0x70563b, side * 7.65, 2.25, j * 13, 0.36, 4.7, 0.36, 1);
        if (kind === 'palm' || kind === 'delta') {
          for (let k = 0; k < 5; k++)
            box(
              k % 2 ? 0x536734 : 0x797e3f,
              side * 7.65,
              4.45,
              j * 13,
              5,
              0.68,
              1.3,
              3,
              k * 0.74,
              (k - 2) * 0.22,
            );
        } else {
          box(
            kind === 'pine' ? 0x304d46 : 0x54653a,
            side * 7.65,
            5,
            j * 13,
            3.7,
            5,
            3.7,
            kind === 'pine' ? 2 : 3,
          );
        }
      }
    }
    for (let i = -1; i <= 1; i += 2) {
      box(0xbbb7aa, i * 7.8, 0.1, 0, 1.8, 0.21, l - 16);
      box(0xe5decf, i * 5.94, 0.132, 0, 0.18, 0.015, l - 14);
      if (rand() < 0.23) {
        box(0x586063, i * 7.4, 3.5, 2, 0.18, 7, 0.18);
        box(0x454f51, i * 6.3, 7, 2, 2.4, 0.19, 0.2);
        box(dark ? 0xffdc95 : 0xeae3ce, i * 5.2, 6.9, 2, 1, 0.26, 0.46, 4);
      }
    }
    for (let n = -l / 2 + 12; n < l / 2 - 9; n += 9) box(0xd9c696, 0, 0.142, n, 0.17, 0.02, 4.3);
    if (rand() < 0.24)
      for (let n = -4; n <= 4; n++) box(0xe4e4dd, n * 1.23, 0.15, l / 2 - 9, 0.57, 0.02, 2.5);
  }
  origin(V());
  const palette = dark
    ? [0x96a5bd, 0x717983, 0xab9989, 0x7594a3]
    : [0xe6daca, 0x938f8a, 0xaf846d, 0xbaa78c, 0xc8cdcc, 0xa59a8b];
  for (const { x, z, h, w, d, shed, core } of area.blocks) {
    const wall = palette[Math.floor(rand() * palette.length)];
    box(wall, x, h / 2, z, w, h, d, shed ? 7 : 9);
    if (renderer.software) continue;
    box(0x979189, x, 0.1, z, w + 2.2, 0.2, d + 2.2);
    if (core && !shed) {
      const trim = street() < 0.5 ? 0x374551 : 0xc2b49d;
      box(trim, x, 2, z, w + 0.35, 3.8, d + 0.35);
      for (const side of [-1, 1]) {
        box(0x243741, x, 1.9, z + side * (d * 0.5 + 0.21), w * 0.86, 2.88, 0.12);
        box(0x2a404c, x + side * (w * 0.5 + 0.21), 1.9, z, 0.12, 2.88, d * 0.83);
      }
      if (street() < 0.48) {
        for (let i = 1; i < h / 4; i += 2) box(trim, x, i * 3.8, z, w + 0.63, 0.35, d + 0.63);
      } else {
        for (let side of [-1, 1]) box(trim, x + side * (w / 2 - 0.73), h * 0.5, z, 1.32, h, d + 0.64);
      }
    }
    if (!core && !shed && h < 12) {
      for (let side of [-1, 1])
        box(
          id === 1 ? 0xd9e4ed : 0x765143,
          x,
          h + 1.34,
          z + side * d * 0.246,
          w + 0.76,
          0.44,
          d * 0.58,
          0,
          0,
          0,
          side * Math.atan(4 / d),
        );
    }
    box(shed ? 0x707f85 : 0x948f89, x, h + 0.23, z, w + 0.42, 0.46, d + 0.42, 7);
    if (shed) {
      for (let i = -1; i <= 1; i++)
        box(0x384148, x + i * w * 0.29, 2.6, z + d / 2 + 0.08, w * 0.22, 5.2, 0.2);
      for (let i = -1; i <= 1; i++) box(0xa9ced1, x + i * w * 0.27, h + 0.49, z, 1.5, 0.16, d * 0.8);
    } else {
      box(0x373d3d, x, 1.7, z + d / 2 + 0.07, 2.46, 3.4, 0.2);
      box(core ? 0x465762 : 0x765440, x, 3.48, z + d / 2 + 0.6, 4, 0.29, 1.5);
      if (h > 14) {
        box(wall, x - w * 0.18, h + 1.6, z, w * 0.4, 2.8, d * 0.5, 7);
        box(0x6d7a7c, x + w * 0.23, h + 1, z, 2, 1.2, 3.5);
        box(0x263337, x + w * 0.23, h + 1.66, z, 1.7, 0.15, 1.7, 1);
        if (h > 38) {
          box(0x5b6367, x - w * 0.18, h + 6, z, 0.29, 10, 0.29);
          box(0xff5d38, x - w * 0.18, h + 11, z, 0.6, 0.67, 0.6, 4);
        }
      } else if (!core && h < 12) {
        continue;
      } else if (rand() < 0.48) {
        box(0x344551, x, h + 0.63, z, w * 0.64, 0.24, d * 0.47, 0, 0, 0, -0.05);
        for (let i = -1; i <= 1; i++)
          box(0xa0afa9, x + i * w * 0.17, h + 0.77, z, 0.09, 0.11, d * 0.47, 0, 0, 0, -0.05);
      } else {
        box(0x827f76, x - w * 0.19, h + 1.5, z, 2.55, 2.2, 2.55, 1);
        box(0x525659, x - w * 0.19, h + 2.66, z, 2.7, 0.18, 2.7, 1);
      }
    }
  }
  for (const { x, z, w, d, canal } of area.parks) {
    if (canal) {
      box(0x245962, x, 0.03, z, w - 15, 0.04, d - 15);
      for (let k of [-1, 1]) box(0x999c97, x + k * (w / 2 - 8), 0.46, z, 1, 1, d - 15);
      continue;
    }
    const dry = ['mesa', 'salt', 'lava'].includes(kind);
    if (!dry) box(id === 1 ? 0xb9cfd3 : 0x58694e, x, 0.035, z, w - 18, 0.06, d - 18);
    for (let i = 0; i < (kind === 'forest' ? 17 : 7); i++) {
      const px = x + (rand() - 0.5) * (w - 28),
        pz = z + (rand() - 0.5) * (d - 28);
      const h = 4 + rand() * 7;
      if (dry) {
        box(sand, px, 0.9, pz, 5, h * 0.4, 5, 3);
        continue;
      }
      box(0x604230, px, h * 0.32, pz, 0.6, h * 0.64, 0.6);
      if (kind === 'pine' || kind === 'forest') box(0x294e40, px, h * 0.8, pz, h * 0.64, h, h * 0.64, 2);
      else if (kind === 'palm' || kind === 'delta') {
        for (let k = 0; k < 6; k++)
          box(
            k % 2 ? 0x6b793b : 0x364d2e,
            px,
            h * 0.69,
            pz,
            h * 0.95,
            0.82,
            1.8,
            3,
            k * 0.55,
            (k - 3) * 0.11,
          );
      } else box(0x3d6846, px, h * 0.64, pz, h * 0.77, h * 0.6, h * 0.7, 3);
    }
  }
  for (const g of area.gates) {
    const dir = g.links[0];
    origin(V(g.x, 0, g.z), Math.atan2(dir.x - g.x, dir.z - g.z));
    for (let side of [-1, 1]) {
      box(0x454c50, side * 6, 3.6, 0, 1, 7.2, 22, 7);
      box(0x6a736a, side * 14, 4.3, -2, 15, 8.6, 18, 7);
      box(0x848889, side * 14, 8.76, -2, 15.7, 0.54, 19);
      box(0x3a464e, side * 14, 3.15, 7.2, 9, 6, 0.3);
      for (let j = -2; j <= 2; j++) box(0xf3a640, side * 6, 4 + j, 11.1, 1, 0.45, 0.2);
    }
    box(0x565e60, 0, 7.4, 0, 13, 0.75, 23, 7);
    box(0xff9655, 0, 6.85, 11, 9, 0.34, 0.4, 4);
  }
  landmark(id, area.angle);
  origin(V());
  for (const p of area.posts) {
    box(0x364443, p.x, 0.18, p.z, 18, 0.12, 18, 1);
    for (let i of [-1, 1]) box(0x76cfc3, p.x + i * 2.5, 0.252, p.z, 0.57, 0.02, 8);
    box(0x76cfc3, p.x, 0.252, p.z, 5, 0.02, 0.7);
  }
  for (const { x, z } of area.huts) {
    box(0x627369, x, 1.5, z, 6, 3, 4, renderer.software ? 7 : 0);
    box(0x40ffda, x, 3.2, z, 6, 0.3, 0.4, 4);
    box(0x343838, x, 5, z, 0.15, 7, 0.15);
    box(0x40ffda, x + 1, 8, z, 2, 1, 0.1, 4);
  }
  origin(V(520, 0, 0));
  box(0x495963, 500, 1, 0, 38, 8, 145, renderer.software ? 7 : 0);
  box(0x77828a, 500, 5, 0, 44, 1, 150, renderer.software ? 7 : 0);
  box(0x46505a, 514, 12, 14, 10, 16, 26);
  box(0xd3dcdc, 514, 24, 14, 1, 14, 1);
  box(0x5f6773, 514, 23, 14, 7, 2, 3);
  for (let i = -6; i <= 6; i++) box(0xffcb61, 495, 5.55, i * 10, 0.65, 0.1, 5);
  flush();
  return area;
}
