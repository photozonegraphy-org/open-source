// Compatibility path for browsers that deny the WebGL 2 context.
// Keep the same projection, flight simulation, HUD and input. Draw simple
// scenery and depth-sort nearby GLB faces in Canvas 2D, without GPU shaders.
import { Color, Matrix4, Vector3 } from './vendor/three.module.min.js';

const near = 0.1;
const sun = new Vector3(-0.7, 0.9, 0.35).normalize();
const ground = [
  [-1300, 0, -1300],
  [1300, 0, -1300],
  [1300, 0, 1300],
  [-1300, 0, 1300],
];
const road = [
  [-0.5, 0.5, -0.5],
  [0.5, 0.5, -0.5],
  [0.5, 0.5, 0.5],
  [-0.5, 0.5, 0.5],
];
const corners = [...road, ...road.map(([x, , z]) => [x, -0.5, z])];
const faces = [
  [0, 1, 5, 4],
  [1, 2, 6, 5],
  [2, 3, 7, 6],
  [3, 0, 4, 7],
  [0, 1, 2, 3],
];

export class CanvasRenderer {
  constructor() {
    this.software = true;
    this.shadowMap = {};
    this.domElement = document.createElement('canvas');
    this.ctx = this.domElement.getContext('2d', { alpha: false, willReadFrequently: true });
    if (!this.ctx)
      throw Error('Browser graphics unavailable. Open in a browser with Canvas 2D or WebGL 2.');
  }
  setSize(w, h) {
    const k = Math.min(1, 1200 / w, 850 / h);
    this.domElement.width = Math.round(w * k);
    this.domElement.height = Math.round(h * k);
  }
  project(v) {
    const m = this.proj;
    return [(1 - m[8] - (m[0] * v.x) / v.z) * this.hw, (1 + m[9] + (m[5] * v.y) / v.z) * this.hh];
  }
  fill(points, color) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  // Clip long polygons at the camera before perspective division.
  polygon(vertices, color) {
    const points = [];
    let a = vertices.at(-1);
    for (const b of vertices) {
      if (a.z < -near !== b.z < -near) {
        points.push(this.project(a.clone().lerp(b, (-near - a.z) / (b.z - a.z))));
      }
      if (b.z < -near) points.push(this.project(b));
      a = b;
    }
    if (points.length >= 3) this.fill(points, color);
  }
  render(scene, camera) {
    const { ctx } = this,
      w = this.domElement.width,
      h = this.domElement.height;
    this.hw = w / 2;
    this.hh = h / 2;
    this.proj = camera.projectionMatrix.elements;
    camera.updateMatrixWorld();
    const view = camera.matrixWorldInverse;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#364658');
    sky.addColorStop(0.65, scene.background.getStyle());
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const transform = (points, matrix) => points.map((p) => new Vector3(...p).applyMatrix4(matrix));
    this.polygon(transform(ground, view), this.sand || '#ab8962');
    const items = [],
      matrix = new Matrix4(),
      mv = new Matrix4(),
      color = new Color();
    for (const mesh of scene.children) {
      if (!mesh.isInstancedMesh || !mesh.count) continue;
      if (!mesh.name && !mesh.userData.mobile && !mesh.renderOrder) continue;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        mv.multiplyMatrices(view, matrix);
        if (mesh.name === 'road') {
          this.polygon(transform(road, mv), '#474642');
          continue;
        }
        const depth = -mv.elements[14];
        const g = mesh.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        const radius = g.boundingSphere.radius * matrix.getMaxScaleOnAxis();
        if (depth + radius < near) continue;
        const p = new Vector3().setFromMatrixPosition(mv);
        const [x, y] = this.project(p);
        const r = (radius * this.proj[5] * this.hh) / Math.max(near, depth - radius);
        if (depth > radius && (x < -r || x > w + r || y < -r || y > h + r)) continue;
        mesh.getColorAt(i, color);
        items.push({
          depth,
          mesh,
          mv: mv.clone(),
          matrix: matrix.clone(),
          color: color.clone(),
          x,
          y,
          r,
        });
      }
    }
    items.sort((a, b) => b.depth - a.depth);
    let budget = 11000;
    for (const item of items) {
      const { mesh, mv, color, r, x, y } = item;
      if (mesh.name === 'building' || mesh.name === 'wall' || mesh.userData.mobile) {
        const pts = transform(corners, mv);
        const sides = faces.map((face) => face.map((i) => pts[i]));
        const z = (face) => face[0].z + face[2].z;
        sides.sort((a, b) => z(a) - z(b));
        for (const side of sides) {
          const shade = side[0].clone().sub(side[1]).cross(side[2].clone().sub(side[1])).normalize();
          this.polygon(
            side,
            color
              .clone()
              .multiplyScalar(0.42 + 0.46 * Math.abs(shade.y) + 0.22 * shade.x)
              .getStyle(),
          );
        }
      } else if (mesh.renderOrder || r < 24 || (budget <= 0 && item.depth > 1)) {
        if (item.depth < near) continue;
        ctx.fillStyle = mesh.renderOrder ? color.getStyle() : '#333936';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.6, Math.min(r * 0.5, 45)), 0, Math.PI * 2);
        ctx.fill();
      } else {
        budget -= mesh.geometry.index.count / 3;
        this.drawModel(item);
      }
    }
  }
  drawModel({ mesh, mv, matrix, color }) {
    const g = mesh.geometry,
      attrs = g.attributes;
    const vertices = [],
      triangles = [];
    for (let i = 0; i < attrs.position.count; i++) {
      vertices.push(new Vector3().fromBufferAttribute(attrs.position, i).applyMatrix4(mv));
    }
    const normal = new Vector3(),
      tint = new Color();
    for (let j = 0; j < g.index.count; j += 3) {
      const a = g.index.getX(j),
        b = g.index.getX(j + 1),
        c = g.index.getX(j + 2);
      // Cull back-facing triangles before sorting. Keep geometry around
      // the near plane for the first-person model.
      const A = vertices[a],
        B = vertices[b],
        C = vertices[c];
      if (A.z < -near && B.z < -near && C.z < -near) {
        const ax = A.x / A.z,
          ay = A.y / A.z;
        if ((B.x / B.z - ax) * (C.y / C.z - ay) <= (B.y / B.z - ay) * (C.x / C.z - ax)) continue;
      }
      const points = [A, B, C];
      if (points.every((p) => p.z >= -near)) continue;
      normal.fromBufferAttribute(attrs.normal, a).transformDirection(matrix);
      tint
        .fromBufferAttribute(attrs.color, a)
        .multiply(color)
        .multiplyScalar(0.43 + Math.max(0, normal.dot(sun)) * 0.74);
      triangles.push({
        points,
        color: tint.getStyle(),
        z: vertices[a].z + vertices[b].z + vertices[c].z,
      });
    }
    triangles.sort((a, b) => a.z - b.z);
    for (const face of triangles) this.polygon(face.points, face.color);
  }
}
