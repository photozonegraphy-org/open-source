import * as T from './vendor/three.module.min.js';
import { fleet, seeded } from './data.js';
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
const night = { value: 0 };
export function lighting(isNight) {
  night.value = isNight ? 1 : 0;
}
export function movingShadows(dynamic) {
  for (const mesh of moving) mesh.castShadow = dynamic && mesh.material !== bright;
}
let masonry, pavement;
export function surfaceMaps(wall, road) {
  masonry = new T.MeshLambertMaterial({ map: wall });
  pavement = new T.MeshLambertMaterial({ map: road });
  const facade = masonry.clone();
  // Windows, sills and grime use local coordinates so taller blocks get more floors.
  facade.onBeforeCompile = (shader) => {
    shader.uniforms.night = night;
    shader.vertexShader =
      'varying vec3 wall;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  float cols=length(abs(normal.z)>.5 ? instanceMatrix[0].xyz : instanceMatrix[2].xyz);
  wall=vec3(uv.x*max(2.,floor(cols/3.65)),uv.y*floor(length(instanceMatrix[1].xyz)/3.4+.5),abs(normal.y));`,
      );
    shader.fragmentShader =
      'varying vec3 wall; uniform float night;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  if(wall.z<.4){
   vec2 cell=abs(fract(wall.xy)-.5);
   float hash=fract(sin(dot(floor(wall.xy)+floor(vColor.rg*171.),vec2(12.9898,78.233)))*4321.8);
   diffuseColor.rgb*=.88+.12*smoothstep(.0,.07,fract(wall.y));
   if(cell.x<.33&&cell.y<.303){
    diffuseColor.rgb*=.54;
    if(cell.x<.29&&cell.y<.265){
     diffuseColor.rgb=mix(vec3(.015,.026,.035),vec3(.10,.17,.22),fract(wall.y))*(.42+hash);
     if(cell.x<.012||cell.y<.009)diffuseColor.rgb*=2.4;
     totalEmissiveRadiance+=mix(vec3(.21,.28,.33),vec3(.84,.47,.21),fract(hash*19.))*step(.58,hash)*night*smoothstep(.05,.32,fract(wall.y));
    }
   }
  }`,
      );
  };
  for (const [i, material] of [
    [7, masonry],
    [8, pavement],
    [9, facade],
  ]) {
    const mesh = new T.InstancedMesh(shapes[0], material, i === 7 ? 3200 : i === 8 ? 720 : 1500);
    mesh.name = ['wall', 'road', 'building'][i - 7];
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.castShadow = i !== 8;
    mesh.count = 0;
    scene.add(mesh);
    fixed.push(mesh);
  }
}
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
    m.castShadow = i !== 4 && (dynamic || i !== 0);
    m.receiveShadow = i !== 4;
    m.userData.mobile = dynamic;
    if (dynamic) m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(m);
    return m;
  });
}
const fixed = batch([26000, 3600, 2600, 6400, 1900, 250, 250], false);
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
  if (!staticMap) for (const r of rigs) r.root.visible = false;
  pool = staticMap ? fixed : moving;
  for (const m of pool) m.count = 0;
}
export function flush() {
  if (pool === fixed) indexDetails();
  for (const m of pool)
    if (m.count) {
      for (const a of [m.instanceMatrix, m.instanceColor]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, m.count * a.itemSize);
        a.needsUpdate = true;
      }
    }
}

// Group details in short contiguous runs. Only repack a batch when the
// visible set of cells changes. The skyline and road graph remain resident.
const tiles = [],
  projection = new T.Matrix4(),
  frustum = new T.Frustum();
function indexDetails() {
  tiles.length = 0;
  for (const m of fixed.slice(0, 7)) {
    if (!m.count) continue;
    const cells = new Map(),
      a = m.instanceMatrix.array,
      c = m.instanceColor.array;
    for (let i = 0; i < m.count; i++) {
      const x = a[i * 16 + 12],
        z = a[i * 16 + 14];
      const gx = Math.floor(x / 128),
        gz = Math.floor(z / 128);
      const large = Math.max(Math.abs(a[i * 16]), Math.abs(a[i * 16 + 10])) > 80;
      const key = large ? 'global' : gx * 100 + gz;
      if (!cells.has(key))
        cells.set(key, {
          bounds: large ? null : new T.Sphere(V(gx * 128 + 64, 26, gz * 128 + 64), 121),
          indices: [],
        });
      cells.get(key).indices.push(i);
    }
    const matrices = new Float32Array(m.count * 16),
      colors = new Float32Array(m.count * 3);
    let offset = 0;
    for (const cell of cells.values()) {
      cell.start = offset;
      for (const i of cell.indices) {
        matrices.set(a.subarray(i * 16, i * 16 + 16), offset * 16);
        colors.set(c.subarray(i * 3, i * 3 + 3), offset * 3);
        offset++;
      }
      cell.end = offset;
      delete cell.indices;
    }
    tiles.push({ m, cells: [...cells.values()], matrices, colors });
  }
}
export function detailVisibility(camera, quality) {
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  const distance =
    [780, 475, 865, 1750][quality] *
    Math.sqrt(camera.view?.enabled ? camera.view.fullWidth / camera.view.width : 1);
  for (const { m, cells, matrices, colors } of tiles) {
    let changed = false;
    for (const cell of cells) {
      const b = cell.bounds;
      const show =
        !b ||
        (frustum.intersectsSphere(b) &&
          b.center.distanceToSquared(camera.position) < distance * distance);
      if (show !== cell.visible) {
        cell.visible = show;
        changed = true;
      }
    }
    if (!changed) continue;
    m.count = 0;
    for (const cell of cells)
      if (cell.visible) {
        const { start, end } = cell;
        m.instanceMatrix.array.set(matrices.subarray(start * 16, end * 16), m.count * 16);
        m.instanceColor.array.set(colors.subarray(start * 3, end * 3), m.count * 3);
        m.count += end - start;
      }
    for (const attr of [m.instanceMatrix, m.instanceColor]) {
      attr.clearUpdateRanges();
      if (m.count) attr.addUpdateRange(0, m.count * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
}
// Normalize imported meshes once. Shared geometry and instancing keep a convoy
// of identical vehicles at one draw per surface, independent of unit count.
const assets = new Map();
const configs = {
  soldier: [1.9, 0],
  uh60: [18, -1],
  burnt_car: [5, 0],
  relief: [36, 0],
  quad: [4, 0],
  transport: [26, 0],
  trainer: [19, 0],
  sedan: [4.65, 0],
  van: [5.5, 0],
  bus: [11, 0],
  atlas: [21, 0],
  kite: [18, 2],
  swift: [19, 0],
  viper: [18, 0],
  frost: [21, 0],
  falcon: [19, 0],
  tanker: [31, 0],
  cargo: [7.1, -1],
  rover: [5, -1],
  armor: [6.3, -1],
  tank: [6.1, -1],
  fuel: [6.9, -1],
  scout: [2.1, 2],
  drone: [4, 2],
  wood: [0.85, 1],
  arc: [0.82, 0],
  scoutgun: [0.82, 1],
};
const ref = new T.Object3D(),
  tmp = V();
let skin;
function panelMap() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const ctx = cv.getContext('2d'),
    rand = seeded(12);
  ctx.fillStyle = '#eee';
  ctx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const x = i * 128,
        y = j * 128;
      ctx.fillStyle = 'rgba(60,60,62,' + rand() * 0.17 + ')';
      ctx.fillRect(x, y, 128, 128);
      ctx.strokeStyle = '#515359';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 128, 128);
      for (let k = 0; k < 128; k += 12) {
        ctx.fillStyle = '#999';
        ctx.fillRect(x + 4, y + k, 2, 2);
        ctx.fillRect(x + k, y + 4, 2, 2);
      }
      if (rand() < 0.16) {
        ctx.strokeRect(x + 31, y + 29, 62, 68);
        ctx.fillStyle = '#444';
        for (let a = 0; a < 4; a++) ctx.fillRect(x + 46, y + 45 + a * 10, 30, 4);
      }
    }
  for (let i = 0; i < 17000; i++) {
    ctx.fillStyle = 'rgba(0,0,0,' + rand() * 0.24 + ')';
    ctx.fillRect(rand() * 1024, rand() * 1024, 1 + rand() * 1.5, rand() * 6);
  }
  const tex = new T.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function compile(name, root) {
  const [length, turn] = configs[name],
    plane = fleet.includes(name) || ['tanker', 'transport', 'trainer'].includes(name);
  if (plane) root.getObjectByName('gear')?.removeFromParent();
  root.rotation.y += (turn * Math.PI) / 2;
  root.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(root, true);
  const center = bounds.getCenter(V()),
    size = bounds.getSize(V());
  const scale = length / Math.max(...size.toArray());
  const groups = new Map();
  root.traverse((node) => {
    if (!node.isMesh) return;
    const { geometry: g, material: m } = node;
    if (name === 'uh60' && m.name.includes('mainrotor')) return;
    const key = m.map || 'plain';
    if (!groups.has(key)) groups.set(key, { verts: [], colors: [], uv: [], idx: [] });
    const { verts, colors, uv, idx } = groups.get(key);
    const start = verts.length / 3,
      normal = new T.Matrix3().getNormalMatrix(node.matrixWorld);
    const uv0 = g.attributes.uv;
    const c = m.color.clone();
    if (name === 'uh60' && m.name.startsWith('transparent')) c.set(0x34444a);
    if (name === 'uh60' && m.name.includes('texture.png')) c.multiplyScalar(1.46);
    if (['tank', 'armor', 'rover', 'cargo', 'fuel'].includes(name)) c.lerp(new T.Color(0x485045), 0.24);
    if (plane && name !== 'kite' && Math.max(c.r, c.g, c.b) > 0.2) c.multiplyScalar(0.79);
    if (name === 'kite' && m.name === 'DarkGreen') c.set(0x6b7772);
    for (let i = 0; i < g.attributes.position.count; i++) {
      node.getVertexPosition(i, tmp).applyMatrix4(node.matrixWorld).sub(center).multiplyScalar(scale);
      verts.push(tmp.x, tmp.y, tmp.z);
      const rgb = g.attributes.color;
      if (rgb && ['transport', 'trainer', 'sedan', 'van', 'bus'].includes(name)) {
        const k = plane ? 1.36 : 1.08;
        colors.push(rgb.getX(i) * k, rgb.getY(i) * k, rgb.getZ(i) * k);
      } else colors.push(c.r, c.g, c.b);
      if (plane || (['tank', 'armor', 'rover', 'cargo', 'fuel'].includes(name) && !m.map)) {
        const n = V().fromBufferAttribute(g.attributes.normal, i).applyMatrix3(normal).normalize();
        uv.push(
          (Math.abs(n.x) > 0.69 ? tmp.y : tmp.x) * 0.18,
          (Math.abs(n.z) > 0.69 ? tmp.y : tmp.z) * 0.18,
        );
      } else uv.push(uv0?.getX(i) || 0, uv0?.getY(i) || 0);
    }
    for (let i = 0; i < (g.index?.count || g.attributes.position.count); i += 3) {
      const a = start + (g.index?.getX(i) ?? i),
        b = start + (g.index?.getX(i + 1) ?? i + 1),
        d = start + (g.index?.getX(i + 2) ?? i + 2);
      // Replace the static main rotor with a rotating assembly.
      if (name === 'kite' && m.name === 'Gray_Aircraft' && verts[3 * a + 1] > 1.55) continue;
      const partId = g.attributes.__part?.getX(a - start);
      if (name === 'transport' && (partId >= 13 || [4, 6, 10, 12].includes(partId))) continue;
      if (name === 'trainer' && partId >= 7) continue;
      idx.push(a, b, d);
    }
  });
  const parts = [];
  for (const [map, { verts, colors, uv, idx }] of groups) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      map:
        plane || (['tank', 'armor', 'rover', 'cargo', 'fuel'].includes(name) && map === 'plain')
          ? skin
          : map === 'plain'
            ? null
            : map,
      metalness: plane ? 0.33 : 0.09,
      roughness: plane ? 0.47 : 0.78,
    });
    if (['tank', 'armor', 'rover', 'cargo', 'fuel', 'uh60'].includes(name)) {
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'varying vec3 hull;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n hull=position;',
          );
        shader.fragmentShader =
          'varying vec3 hull;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>
        float grit = fract(sin(dot(floor(hull*46.),vec3(14.21,7.32,46.23)))*4713.);
        float pattern = .5+.5*sin(hull.z*5.+cos(hull.x*2.3+hull.y*8.)*2.+sin(hull.z*4.+hull.x*3.));
        diffuseColor.rgb*=.84+grit*.25+smoothstep(.55,.58,pattern)*.16;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.14,.103,.069),smoothstep(.35,1.3,-hull.y)*grit*.77);`,
          );
      };
    }
    if (plane) {
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'varying vec3 localHull;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n localHull=position;',
          );
        shader.fragmentShader =
          'varying vec3 localHull;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>
    float x=abs(localHull.x);
    if((x>5.36&&x<5.77)||(x>5.93&&x<6.03)){
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.28,.027),.76);
    }
    if(x<1.1&&localHull.z>.9&&localHull.z<1.14)diffuseColor.rgb*=.42;
    if(x>3.6&&x<4.6&&abs(localHull.z-.4)<.12)diffuseColor.rgb=vec3(.65);
    `,
          );
      };
    }
    if (name === 'scout') {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.walk = walk;
        shader.vertexShader =
          'uniform float walk;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n float stride = sin(walk + float(gl_InstanceID)*2.34)*sign(position.x); transformed.z += stride * .34 * smoothstep(.0,.91,-position.y); transformed.y += abs(stride)*.07*smoothstep(.0,.8,-position.y);',
          );
      };
    }
    const m = new T.InstancedMesh(geo, mat, 48);
    m.name = name;
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = m.receiveShadow = true;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(m);
    moving.push(m);
    parts.push(m);
  }
  assets.set(name, { parts, half: size.y * scale * 0.5 });
}
// Pool skinned close-ups, keep one instanced silhouette for distant pedestrians.
const rigs = [];
let actor;
function animated(u, t) {
  let r = rigs.find((r) => r.owner === u);
  if (!r) {
    if (rigs.length < 8) {
      const root = actor.clone(actor.scene);
      root.scale.multiplyScalar(actor.scale);
      root.traverse((n) => {
        if (n.isMesh) {
          n.frustumCulled = false;
          n.castShadow = true;
          n.receiveShadow = true;
        }
      });
      const mixer = new T.AnimationMixer(root);
      const actions = actor.clips.map((c) => mixer.clipAction(c));
      let left, right;
      root.traverse((node) => {
        if (node.name.endsWith('LeftHandMiddle1')) left = node;
        if (node.name.endsWith('RightHandMiddle1')) right = node;
      });
      r = { root, mixer, actions, left, right, mid: V(), axis: V() };
      rigs.push(r);
      scene.add(root);
    } else r = rigs.find((r) => !r.root.visible);
    if (!r) return false;
    r.owner = u;
    r.time = t;
  }
  const running = (u.pace || 0) > 4;
  const action = r.actions[running ? 2 : u.pace > 0 ? 1 : 0];
  if (r.action !== action) {
    r.action?.fadeOut(0.17);
    action.reset().fadeIn(0.17).play();
    r.action = action;
  }
  r.root.visible = true;
  r.root.rotation.y = u.yaw + Math.PI;
  r.root.position.set(u.p.x, 0.16 + actor.lift, u.p.z);
  r.mixer.update(Math.min(0.08, Math.max(0, t - r.time)) * (running ? 1.3 : 1.05));
  r.time = t;
  // Follow both animated hands, so the carried prop moves with each clip.
  if (r.left && r.right && assets.has('scoutgun')) {
    r.right.getWorldPosition(r.mid);
    r.left.getWorldPosition(r.axis).sub(r.mid);
    r.mid.addScaledVector(r.axis, 0.48);
    const yaw = Math.atan2(-r.axis.x, -r.axis.z);
    const pitch = Math.atan2(r.axis.y, Math.hypot(r.axis.x, r.axis.z));
    instance('scoutgun', r.mid, yaw, pitch, 0, 1.08, 0xe5eaee);
  }
  return true;
}
export function wreck(w) {
  if (assets.has('burnt_car')) instance('burnt_car', w.p, w.yaw, 0, 0, 1, 0xbdb4a7, 0.15);
}
const walk = { value: 0 };
export async function loadFleet(progress) {
  skin = panelMap();
  const { GLTFLoader, clone } = await import('./vendor/gltf.js');
  const loader = new GLTFLoader();
  const names = Object.keys(configs).reverse();
  const missing = [];
  async function readModel(name, attempt) {
    const url = new URL('./assets/' + name + '.glb', import.meta.url);
    if (attempt) url.searchParams.set('retry', Date.now());
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error('HTTP ' + response.status + ' for ' + url.pathname);
      const data = await response.arrayBuffer();
      if (new DataView(data).getUint32(0, true) !== 0x46546c67)
        throw new Error('Invalid GLB ' + url.pathname);
      return await loader.parseAsync(data, new URL('.', url).href);
    } finally {
      clearTimeout(timer);
    }
  }
  let done = 0;
  async function worker() {
    while (names.length) {
      const name = names.shift();
      try {
        const gl = await readModel(name, 0).catch(() => readModel(name, 1));
        if (name === 'soldier') {
          gl.scene.updateMatrixWorld(true);
          const bounds = new T.Box3().setFromObject(gl.scene, true);
          const scale = 1.9 / (bounds.max.y - bounds.min.y);
          const clips = ['aim_idle', 'aim_walk', 'aim_run'].map((id) =>
            T.AnimationClip.findByName(gl.animations, id),
          );
          if (!clips.every(Boolean) || !isFinite(scale)) throw Error('Invalid character');
          actor = { scene: gl.scene, scale, clone, clips, lift: -bounds.min.y * scale };
        } else compile(name, gl.scene);
      } catch (error) {
        console.warn('AeroZone could not load ' + name, error);
        missing.push(name);
      }
      progress(++done, Object.keys(configs).length);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  if (!assets.size)
    throw new Error('No aircraft or vehicle models loaded. Check the assets folder and connection.');
  return missing;
}
function instance(name, p, yaw, pitch, roll, scale, color, base) {
  let model = assets.get(name);
  if (!model) {
    const substitute = [fleet, ['cargo', 'fuel', 'rover', 'tank', 'armor'], ['wood', 'scoutgun', 'arc']]
      .find((group) => group.includes(name))
      ?.find((id) => assets.has(id));
    if (substitute) {
      model = assets.get(substitute);
      scale *= configs[name][0] / configs[substitute][0];
    } else {
      const length = configs[name][0];
      origin(p, yaw, pitch, roll, scale);
      if (name === 'scout') {
        box(0x516149, 0, 0, 0, 0.78, 1.7, 0.68);
        box(0x948773, 0, 0.97, 0, 0.48, 0.48, 0.48, 5);
      } else {
        box(0x637179, 0, 0, 0, length * 0.38, length * 0.31, length);
        if (fleet.includes(name) || name === 'tanker' || name === 'drone')
          box(color, 0, 0, 0, length, 0.14 * length, 0.22 * length);
      }
      return;
    }
  }
  ref.position.copy(p);
  if (base !== undefined) ref.position.y = base + model.half * scale;
  ref.rotation.set(pitch, yaw, roll, 'YXZ');
  ref.scale.setScalar(scale);
  ref.updateMatrix();
  for (const mesh of model.parts) {
    mesh.setMatrixAt(mesh.count, ref.matrix);
    mesh.setColorAt(mesh.count++, tint.set(color));
  }
}
export function parked(area, eye, quality) {
  let n = 0;
  const limit = quality === 1 ? 15 : 40;
  if (!area.sortEye || area.sortEye.distanceToSquared(eye) > 45 * 45) {
    area.sortEye = eye.clone();
    for (const v of area.parked) v.distance = (v.x - eye.x) ** 2 + (v.z - eye.z) ** 2;
    area.parked.sort((a, b) => a.distance - b.distance);
  }
  for (const v of area.parked) {
    if (!assets.has(v.kind) || Math.abs(v.x - eye.x) > 320 || Math.abs(v.z - eye.z) > 320) continue;
    instance(v.kind, v, v.yaw, 0, 0, 1, v.tint, 0.14);
    if (++n >= limit) break;
  }
}
const finish = [0xd2dfed, 0xffd69b, 0x94b49b, 0xf0faff];
export function aircraft(p, yaw, type, t, roll = 0, scale = 1, color = 0, pitch = 0) {
  const name =
    type === 0 && assets.has('transport')
      ? 'transport'
      : type === 2 && assets.has('trainer')
        ? 'trainer'
        : type === 1 && assets.has('uh60')
          ? 'uh60'
          : fleet[type] || (assets.has('relief') ? 'relief' : 'tanker');
  instance(name, p, yaw, pitch, roll, scale, finish[color]);
  if (name === 'kite' || name === 'uh60') {
    origin(p, yaw, pitch, roll, scale);
    box(0x252b2e, 0, 1.29, -1.42, 0.26, 1.84, 0.26, 1);
    for (let j = 0; j < 2; j++)
      box(0x252c2e, 0, 2.2, -1.42, 16, 0.047, 0.26, 0, t * 19 + (j * Math.PI) / 2);
  } else if (name === 'transport') {
    origin(p, yaw, pitch, roll, scale);
    for (let side of [-1, 1]) {
      for (const outer of [0, 1]) {
        const x = side * (outer ? 6.5 : 3.28),
          y = outer ? -0.63 : -0.69,
          z = outer ? -4.02 : -4.13;
        box(0x919699, x, y, z, 0.47, 0.68, 0.47, 1, 0, 0, Math.PI / 2);
        for (let j = 0; j < 3; j++)
          box(0x292d33, x, y, z, 2.68, 0.134, 0.094, 0, 0, t * 32 + (j * Math.PI) / 3);
      }
      box(side < 0 ? 0xff4f33 : 0x62ebc7, 12.91 * side, -0.43, -0.7, 0.17, 0.15, 0.25, 4);
    }
  } else if (name === 'trainer') {
    origin(p, yaw, pitch, roll, scale);
    for (let side of [-1, 1])
      box(side < 0 ? 0xff5941 : 0x9dfcd4, side * 5.03, -1.25, 3.4, 0.12, 0.08, 0.26, 4);
  }
}
const vehicles = {
  Tank: 'tank',
  Carrier: 'armor',
  SAM: 'cargo',
  Hauler: 'cargo',
  Rover: 'rover',
  Fuel: 'fuel',
  Scout: 'scout',
  Drone: 'drone',
};
export function unit(u, t, eye, software) {
  const { kind: k, p, yaw } = u;
  if (k === 'Heli' || k === 'Jet' || k === 'Interceptor')
    return aircraft(p, yaw, k === 'Heli' ? 1 : k === 'Jet' ? 2 : 3, t, 0.11, 0.58, 1);
  if (k === 'Scout' && actor && !software && p.distanceToSquared(eye) < 130 * 130 && animated(u, t))
    return;
  walk.value = t * 10;
  instance(
    k === 'Drone' && assets.has('quad') ? 'quad' : vehicles[k],
    p,
    yaw,
    0,
    0,
    1,
    u.friend ? 0xb1dbd3 : k === 'SAM' ? 0xb4a5a5 : 0xffffff,
    k === 'Drone' ? undefined : 0.14,
  );
  if (k === 'SAM') {
    origin(p, yaw);
    box(0x4d504e, 0, 2.13, 1.2, 1.45, 0.4, 1.45, 1);
    box(0xa3a498, 0, 2.8, 1.2, 2.1, 0.72, 0.31, 0, t);
  }
}
export function handheld(id, pos, yaw, pitch) {
  instance(id === 10 ? 'wood' : id === 5 ? 'arc' : 'scoutgun', pos, yaw, pitch, -0.055, 1, 0xffffff);
  // Gloved support hand and sleeve follow the view model.
  origin(pos, yaw, pitch, -0.055);
  const y = id === 10 ? 0.018 : 0.005;
  box(0x343931, -0.177, y - 0.22, 0.005, 0.115, 0.525, 0.115, 1, 0, -0.56, -0.745);
  box(0x1d201b, -0.065, y - 0.09, -0.115, 0.108, 0.049, 0.108, 1, 0, -0.56, -0.745);
  box(0x222824, -0.042, y - 0.033, -0.165, 0.102, 0.11, 0.155, 5, 0, -0.54);
  for (let i = 0; i < 4; i++)
    box(0x383c34, -0.014, y - 0.013, -0.22 + i * 0.028, 0.086, 0.043, 0.033, 5, 0, 0.24);
  box(0x282c26, -0.043, y + 0.03, -0.168, 0.041, 0.052, 0.103, 5, 0, 0.08, -0.5);
}
