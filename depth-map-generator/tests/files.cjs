const test = require('node:test'),
    assert = require('node:assert/strict'),
    F = require('../src/files.js')(),
    zlib = require('node:zlib');
test('all 65536 sample values round-trip and match the raw big-endian PNG stream', async () => {
    const d = Float32Array.from({ length: 65536 }, (_, i) => i / 65535),
        p = await F.png(d, 256, 256),
        a = Buffer.from(await p.arrayBuffer());
    assert.equal(a[24], 16);
    assert.equal(a[25], 0);
    const raw = zlib.inflateSync(a.subarray(41, 41 + a.readUInt32BE(33)));
    for (let i = 0; i < 65536; i++) assert.equal(raw.readUInt16BE(1 + 2 * i + (i >> 8)), i);
    assert.deepEqual((await F.read(p)).d, d);
    a[66] ^= 8;
    await assert.rejects(F.read(new Blob([a])), /checksum/);
});
test('bilinear resampling preserves endpoints and floating point midpoint', () =>
    assert.deepEqual([...F.resize([0, 1, 1, 0], 2, 2, 3, 3)], [0, 0.5, 1, 0.5, 0.5, 0.5, 1, 0.5, 0]));
test('STL has paired oppositely oriented edges, positive volume and correct dimensions', async () => {
    const d = Float32Array.from({ length: 200 }, (_, i) => i / 199),
        buf = Buffer.from(await F.stl(d, 20, 10, 10, 120, 3, 15).arrayBuffer()),
        edges = new Map();
    let volume = 0,
        max = [0, 0, 0];
    assert.equal(buf.length, 84 + buf.readUInt32LE(80) * 50);
    for (let i = 84; i < buf.length; i += 50) {
        const points = [0, 1, 2].map((j) =>
            [0, 1, 2].map((k) => {
                const x = buf.readFloatLE(i + 12 + 12 * j + k * 4);
                max[k] = Math.max(max[k], x);
                return x;
            }),
        );
        const [[a, b, c], [x, y, z], [u, v, w]] = points;
        volume += (a * (y * w - z * v) - b * (x * w - z * u) + c * (x * v - y * u)) / 6;
        for (let j = 0; j < 3; j++) {
            let p = points[j].join(),
                q = points[(j + 1) % 3].join();
            assert.notEqual(p, q);
            let key = [p, q].sort().join('|');
            const list = edges.get(key) || [];
            list.push(p < q ? 1 : -1);
            edges.set(key, list);
        }
    }
    for (const pair of edges.values()) {
        assert.equal(pair.length, 2);
        assert.equal(pair[0] + pair[1], 0);
    }
    assert.deepEqual(max, [120, 60, 18]);
    assert.ok(Math.abs(volume - 120 * 60 * 10.5) < 0.1);
});
