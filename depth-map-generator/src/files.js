'use strict';
function depthFiles() {
    const crcTable = Uint32Array.from({ length: 256 }, (_, v) => {
        for (let i = 0; i < 8; i++) v = (v >>> 1) ^ (v & 1 ? 0xedb88320 : 0);
        return v;
    });
    function crc(a) {
        let n = -1;
        for (let b of a) n = crcTable[(n ^ b) & 255] ^ (n >>> 8);
        return ~n >>> 0;
    }
    function chunk(tag, data = new Uint8Array()) {
        const a = new Uint8Array(data.length + 12),
            v = new DataView(a.buffer);
        v.setUint32(0, data.length);
        a.set(new TextEncoder().encode(tag), 4);
        a.set(data, 8);
        v.setUint32(a.length - 4, crc(a.subarray(4, -4)));
        return a;
    }
    async function png(d, w, h) {
        const header = new Uint8Array(13),
            v = new DataView(header.buffer);
        v.setUint32(0, w);
        v.setUint32(4, h);
        header[8] = 16;
        const raw = new Uint8Array(h * (2 * w + 1));
        for (let i = 0, j = 0; i < d.length; i++) {
            if (i % w === 0) j++;
            const z = Math.round(Math.min(1, Math.max(0, d[i])) * 65535);
            raw[j++] = z >>> 8;
            raw[j++] = z & 255;
        }
        const compressed = await new Response(
            new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate')),
        ).arrayBuffer();
        return new Blob(
            [
                Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
                chunk('IHDR', header),
                chunk('IDAT', new Uint8Array(compressed)),
                chunk('IEND'),
            ],
            { type: 'image/png' },
        );
    }
    async function read(file) {
        const head = new Uint8Array(await file.slice(0, 33).arrayBuffer());
        if (head[0] !== 137 || head[1] !== 80 || head[24] !== 16) return null;
        if (head[25] || head[26] || head[27] || head[28])
            throw Error('Use a non-interlaced, grayscale 16-bit PNG.');
        const a = new Uint8Array(await file.arrayBuffer()),
            v = new DataView(a.buffer),
            w = v.getUint32(16),
            h = v.getUint32(20),
            parts = [];
        if (!w || !h || w * h > 16000000 || Math.max(w, h) > 16384)
            throw Error('Use a depth PNG up to 16 MP and 16384 px per side.');
        let end = false;
        for (let i = 8; i + 12 <= a.length;) {
            let len = v.getUint32(i),
                j = i + 8 + len;
            if (j + 4 > a.length || crc(a.subarray(i + 4, j)) !== v.getUint32(j))
                throw Error('Damaged PNG checksum.');
            let type = String.fromCharCode(...a.subarray(i + 4, i + 8));
            if (type === 'IDAT') parts.push(a.subarray(i + 8, j));
            if (type === 'IEND') {
                end = true;
                break;
            }
            i = j + 4;
        }
        if (!end) throw Error('Missing PNG end.');
        const stream = new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate')).getReader(),
            stride = w * 2 + 1,
            raw = new Uint8Array(stride * h);
        let offset = 0;
        while (true) {
            const { done, value } = await stream.read();
            if (done) break;
            if (offset + value.length > raw.length) {
                await stream.cancel();
                throw Error('Unexpected data size.');
            }
            raw.set(value, offset);
            offset += value.length;
        }
        if (offset !== raw.length) throw Error('Incomplete depth PNG.');
        const d = new Float32Array(w * h);
        for (let row = 0, k = 0; row < h; row++) {
            let i = row * stride,
                mode = raw[i++];
            if (mode > 4) throw Error('Invalid PNG filter.');
            for (let x = 0; x < 2 * w; x++, i++) {
                const l = x > 1 ? raw[i - 2] : 0,
                    t = row ? raw[i - stride] : 0,
                    c = row && x > 1 ? raw[i - stride - 2] : 0;
                const p = l + t - c,
                    dl = Math.abs(p - l),
                    dt = Math.abs(p - t),
                    dc = Math.abs(p - c);
                raw[i] +=
                    mode === 4
                        ? dl <= dt && dl <= dc
                            ? l
                            : dt <= dc
                              ? t
                              : c
                        : mode === 3
                          ? (l + t) >> 1
                          : mode === 2
                            ? t
                            : mode === 1
                              ? l
                              : 0;
                if (x % 2) d[k++] = (raw[i - 1] * 256 + raw[i]) / 65535;
            }
        }
        return { w, h, d };
    }
    function resize(d, w, h, W, H) {
        if (w === W && h === H) return d.slice();
        const out = new Float32Array(W * H);
        for (let j = 0, k = 0; j < H; j++) {
            const y = (j * (h - 1)) / Math.max(1, H - 1),
                iy = Math.floor(y),
                v = y - iy,
                b = iy * w,
                c = Math.min(iy + 1, h - 1) * w;
            for (let i = 0; i < W; i++) {
                const x = (i * (w - 1)) / Math.max(1, W - 1),
                    l = Math.floor(x),
                    r = Math.min(w - 1, l + 1),
                    u = x - l;
                out[k++] =
                    (1 - v) * ((1 - u) * d[b + l] + u * d[b + r]) + v * ((1 - u) * d[c + l] + u * d[c + r]);
            }
        }
        return out;
    }
    function stl(d, w, h, size, mm, base, height) {
        const nx = Math.max(2, Math.round((size * w) / Math.max(w, h))),
            ny = Math.max(2, Math.round((size * h) / Math.max(w, h))),
            z = resize(d, w, h, nx + 1, ny + 1),
            triangles = 4 * (nx * ny + nx + ny),
            buffer = new ArrayBuffer(84 + triangles * 50),
            data = new DataView(buffer);
        data.setUint32(80, triangles, true);
        let pos = 84;
        function tri(a, b, c) {
            const x = b[0] - a[0],
                y = b[1] - a[1],
                z = b[2] - a[2],
                u = c[0] - a[0],
                v = c[1] - a[1],
                w = c[2] - a[2];
            const i = y * w - z * v,
                j = z * u - x * w,
                k = x * v - y * u,
                L = Math.hypot(i, j, k);
            for (let f of [i / L, j / L, k / L, ...a, ...b, ...c]) {
                data.setFloat32(pos, f, true);
                pos += 4;
            }
            pos += 2;
        }
        function quad(a, b, c, d) {
            tri(a, b, c);
            tri(a, c, d);
        }
        function point(x, y, top = true) {
            return [
                (x * mm) / nx,
                (y * mm * h) / w / ny,
                top ? base + height * z[(ny - y) * (nx + 1) + x] : 0,
            ];
        }
        for (let y = 0; y < ny; y++)
            for (let x = 0; x < nx; x++) {
                const a = point(x, y),
                    b = point(x + 1, y),
                    c = point(x + 1, y + 1),
                    d = point(x, y + 1),
                    A = point(x, y, false),
                    B = point(x + 1, y, false),
                    C = point(x + 1, y + 1, false),
                    D = point(x, y + 1, false);
                quad(a, b, c, d);
                quad(D, C, B, A);
                if (!y) quad(A, B, b, a);
                if (y === ny - 1) quad(C, D, d, c);
                if (!x) quad(D, A, a, d);
                if (x === nx - 1) quad(B, C, c, b);
            }
        return new Blob([buffer], { type: 'model/stl' });
    }
    return { read, png, resize, stl };
}
if (typeof module !== 'undefined') module.exports = depthFiles;
