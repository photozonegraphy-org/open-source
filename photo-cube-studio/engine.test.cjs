const { CubeGeometry, cubeGLB } = require("./engine.js"),
  assert = require("node:assert/strict");
const engine = CubeGeometry(),
  dot = (a, b) => a.reduce((s, n, i) => s + n * b[i], 0);
const settings = { zoom: 0.94, distance: 8.5, light: 0, roll: 0, yaw: -34, pitch: 22, path: "spin" };
const tex = engine.names.map((_, i) => ({
  width: 2,
  data: new Uint8ClampedArray([
    i + 1,
    0,
    0,
    255,
    i + 1,
    255,
    0,
    255,
    i + 1,
    0,
    255,
    255,
    i + 1,
    255,
    255,
    255,
  ]),
}));
const px = new Uint8ClampedArray(64 * 64 * 4);
for (const [i, [yaw, pitch]] of engine.views.entries()) {
  const s = { ...settings, yaw, pitch, zoom: 1 };
  const visible = engine.camera(s, 64, 0).visible;
  assert.equal(visible.length, 1);
  assert.equal(visible[0].i, i);
  engine.raster(px, 64, tex, s, 0);
  for (const [x, y] of [
    [20, 20],
    [44, 20],
    [44, 44],
    [20, 44],
  ]) {
    const offset = 4 * (64 * y + x);
    assert.equal(px[offset], i + 1);
    assert.equal(px[offset + 1] > 128, x > 32);
    assert.equal(px[offset + 2] > 128, y > 32);
  }
}
let count = 0;
for (const path of ["spin", "tumble", "flipmove", "nod"])
  for (const reverse of [false, true])
    for (const distance of [4, 8.5, 14]) {
      const s = { ...settings, path, reverse, distance };
      const start = engine.camera(s, 64, 0).visible;
      const end = engine.camera(s, 64, 1).visible;
      assert.deepEqual(
        start.map((f) => f.i),
        end.map((f) => f.i),
      );
      for (const [i, v] of start.entries())
        for (const [j, k] of v.corners.flat().entries())
          assert.ok(Math.abs(k - end[i].corners.flat()[j]) < 1e-8);
      for (let i = 0; i < 48; i++) {
        const t = i / 48,
          visible = engine.camera(s, 64, t).visible;
        assert.ok(visible.length >= 1 && visible.length <= 3);
        for (const f of visible) for (const c of f.corners.flat()) assert.ok(c >= 0 && c <= 64);
        engine.raster(px, 64, tex, s, t);
        for (let row = 0; row < 64; row++) {
          let seen = false,
            gap = false;
          for (let x = 0; x < 64; x++) {
            if (px[4 * (row * 64 + x) + 3]) {
              assert.ok(!gap, "Unexpected hole in cube");
              seen = true;
            } else if (seen) gap = true;
          }
        }
        count++;
      }
    }
async function checkGLB() {
  const blob = cubeGLB(tex.map((t) => t.data));
  const b = Buffer.from(await blob.arrayBuffer()),
    end = 20 + b.readUInt32LE(12);
  const json = JSON.parse(b.toString("utf8", 20, end));
  assert.equal(json.asset.version, "2.0");
  assert.equal(b.length, end + 8 + json.buffers[0].byteLength);
  assert.equal(json.meshes[0].primitives.length, 6);
  function data(id) {
    const a = json.accessors[id],
      view = json.bufferViews[a.bufferView],
      start = end + 8 + view.byteOffset;
    const type = a.componentType === 5123 ? Uint16Array : Float32Array;
    return [...new type(b.buffer, b.byteOffset + start, view.byteLength / type.BYTES_PER_ELEMENT)];
  }
  for (const [i, p] of json.meshes[0].primitives.entries()) {
    assert.equal(
      json.textures[json.materials[p.material].pbrMetallicRoughness.baseColorTexture.index].source,
      i,
    );
    const pos = data(p.attributes.POSITION),
      normal = data(p.attributes.NORMAL).slice(0, 3),
      uv = data(p.attributes.TEXCOORD_0),
      indices = data(p.indices);
    const vertex = (i) => pos.slice(i * 3, i * 3 + 3);
    for (let k = 0; k < 4; k++) {
      assert.equal(dot(vertex(k), normal), 0.5);
      assert.equal(dot(vertex(k), engine.axes[i][0]), uv[k * 2] - 0.5);
      assert.equal(dot(vertex(k), engine.axes[i][1]), 0.5 - uv[k * 2 + 1]);
    }
    for (let j = 0; j < 6; j += 3) {
      const [a, b, c] = indices.slice(j, j + 3).map(vertex);
      const u = b.map((v, k) => v - a[k]),
        v = c.map((v, k) => v - a[k]);
      const cross = u.map((_, k) => u[(k + 1) % 3] * v[(k + 2) % 3] - u[(k + 2) % 3] * v[(k + 1) % 3]);
      assert.equal(dot(cross, normal), 1);
    }
  }
  console.log(count + " camera states, loop continuity, six face orientations and GLB geometry passed");
}
checkGLB().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
