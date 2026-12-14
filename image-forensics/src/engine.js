'use strict';
function forensicEngine() {
    const clamp = (x) => Math.min(255, Math.max(0, x));
    const gray = (d, i) => (d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19) / 256;
    function jpeg(d) {
        if (d[0] !== 255 || d[1] !== 216) return null;
        const m = {
            tables: [],
            markers: [],
            components: [],
            huffman: [],
            scans: 0,
            truncated: false,
            trailing: 0,
        };
        const U = (i) => d[i] * 256 + d[i + 1];
        const zig = [
            0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20,
            13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52,
            45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
        ];
        let p = 2;
        while (p < d.length && m.markers.length < 8192) {
            if (d[p++] !== 255) continue;
            while (d[p] === 255) p++;
            const code = d[p++];
            if (!code || code === 1 || (code >= 208 && code <= 216)) continue;
            if (code === 217) {
                m.trailing = d.length - p;
                return m;
            }
            const length = U(p),
                end = p + length;
            if (!(length >= 2 && end <= d.length)) break;
            let i = p + 2;
            const type =
                {
                    192: 'Baseline',
                    193: 'Extended sequential',
                    194: 'Progressive',
                    195: 'Lossless',
                    196: 'DHT',
                    218: 'SOS',
                    219: 'DQT',
                    221: 'DRI',
                    254: 'Comment',
                }[code] || (code >= 224 && code <= 239 ? 'APP' + (code - 224) : '0x' + code.toString(16));
            m.markers.push({ type, offset: p - 2, length });
            if (code === 219)
                while (i < end) {
                    const tag = d[i++],
                        size = 1 + (tag >> 4),
                        values = [];
                    if (size > 2 || i + size * 64 > end || m.tables.length > 63) {
                        m.truncated = true;
                        break;
                    }
                    for (let j = 0; j < 64; j++) {
                        values[zig[j]] = size === 1 ? d[i] : U(i);
                        i += size;
                    }
                    m.tables.push({ id: tag & 15, bits: size * 8, values });
                }
            if (code >= 192 && code <= 195 && length >= 8) {
                m.encoding = type;
                m.bits = d[i];
                m.height = U(i + 1);
                m.width = U(i + 3);
                const n = d[i + 5];
                for (let j = i + 6; j + 2 < end && j < i + 6 + 3 * n; j += 3)
                    m.components.push({ id: d[j], h: d[j + 1] >> 4, v: d[j + 1] & 15, table: d[j + 2] });
            }
            if (code === 218) m.scans++;
            if (code === 221 && length === 4) m.restart = U(i);
            if (code === 196 && m.huffman.length < 128) m.huffman.push({ offset: p + 2, length: length - 2 });
            p = end;
        }
        m.truncated = true;
        return m;
    }
    function quality(values) {
        // IJG standard luminance table. Only report an exact match.
        const base = [
            16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56,
            14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 58, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113,
            92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
        ];
        for (let q = 1; q <= 100; q++) {
            const scale = q < 50 ? Math.floor(5000 / q) : 200 - q * 2;
            if (
                base.every(
                    (a, i) => Math.min(255, Math.max(1, Math.floor((a * scale + 50) / 100))) === values[i],
                )
            )
                return q;
        }
        return null;
    }
    function hashes(lum, a, d) {
        const hex = (bits) =>
            bits
                .join('')
                .match(/.{4}/g)
                .map((s) => parseInt(s, 2).toString(16))
                .join('');
        const cos = Array.from({ length: 8 }, (_, u) =>
            Array.from({ length: 32 }, (_, x) => Math.cos((Math.PI * (2 * x + 1) * u) / 64)),
        );
        const coeff = [];
        for (let v = 0; v < 8; v++)
            for (let u = 0; u < 8; u++) {
                let sum = 0;
                for (let j = 0; j < 32; j++)
                    for (let i = 0; i < 32; i++) sum += lum[j * 32 + i] * cos[u][i] * cos[v][j];
                coeff.push((Math.round(sum * 1e6) / 1e6) * (u ? 1 : Math.SQRT1_2) * (v ? 1 : Math.SQRT1_2));
            }
        const median = coeff.slice(1).sort((a, b) => a - b)[31],
            mean = a.reduce((x, y) => x + y, 0) / 64;
        return {
            pHash: hex(coeff.map((v) => +(v > median))),
            aHash: hex(Array.from(a, (v) => +(v > mean))),
            dHash: hex(
                Array.from({ length: 64 }, (_, i) => {
                    const j = i + (i >> 3);
                    return +(d[j] > d[j + 1]);
                }),
            ),
        };
    }
    function hamming(a, b) {
        let n = 0;
        for (let i = 0; i < a.length; i++) {
            let d = parseInt(a[i], 16) ^ parseInt(b[i], 16);
            while (d) {
                n++;
                d &= d - 1;
            }
        }
        return n;
    }
    function diff(a, b, w, r, threshold = 0, alpha = true) {
        let changed = 0,
            total = 0,
            sq = 0,
            max = 0,
            abs = 0;
        for (let y = r.y; y < r.y + r.h; y++)
            for (let x = r.x; x < r.x + r.w; x++) {
                const i = (y * w + x) * 4;
                let m = 0;
                for (let k = 0; k < (alpha ? 4 : 3); k++) {
                    const v = Math.abs(a[i + k] - b[i + k]);
                    if (v > m) m = v;
                    if (k < 3) {
                        sq += v * v;
                        abs += v;
                    }
                }
                if (m > threshold) changed++;
                max = Math.max(max, m);
                total++;
            }
        const mse = sq / (3 * total);
        return {
            changed,
            total,
            max,
            mae: abs / (3 * total),
            mse,
            psnr: mse ? 10 * Math.log10(65025 / mse) : null,
        };
    }
    function meanBox(d, w, h, r) {
        const tmp = new Float32Array(w * h),
            out = new Float32Array(w * h);
        for (let y = 0; y < h; y++) {
            let s = 0;
            const j = y * w;
            for (let x = -r; x < w; x++) {
                if (x + r < w) s += d[j + x + r];
                if (x > r) s -= d[j + x - r - 1];
                if (x >= 0) tmp[j + x] = s / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1);
            }
        }
        for (let x = 0; x < w; x++) {
            let s = 0;
            for (let y = -r; y < h; y++) {
                if (y + r < h) s += tmp[(y + r) * w + x];
                if (y > r) s -= tmp[(y - r - 1) * w + x];
                if (y >= 0) out[y * w + x] = s / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1);
            }
        }
        return out;
    }
    function resample(a, w, h, r) {
        function axis(vertical) {
            const len = vertical ? r.h : r.w,
                other = vertical ? r.w : r.h,
                s = vertical ? w : 1,
                t = vertical ? 1 : w;
            const profile = [];
            for (let j = 1; j < len - 1; j++) {
                let sum = 0;
                for (let k = 0; k < other; k++) {
                    const i = r.y * w + r.x + j * s + k * t;
                    sum += Math.min(80, Math.abs(a[i - s] + a[i + s] - 2 * a[i]));
                }
                profile.push(sum / other);
            }
            const mu = profile.reduce((a, b) => a + b, 0) / (profile.length || 1);
            const scores = [];
            for (let lag = 2; lag <= Math.min(64, Math.floor(profile.length / 4)); lag++) {
                let cross = 0,
                    A = 0,
                    B = 0;
                for (let j = 0; j < profile.length - lag; j++) {
                    const u = profile[j] - mu,
                        v = profile[j + lag] - mu;
                    cross += u * v;
                    A += u * u;
                    B += v * v;
                }
                if (A * B > 1e-8) scores.push({ lag, score: cross / Math.sqrt(A * B) });
            }
            return scores.sort((a, b) => b.score - a.score).slice(0, 5);
        }
        return { columns: axis(false), rows: axis(true) };
    }
    // Index a sparse set of textured anchors and search every possible translation.
    // Verify candidates on RGB pixels and require a repeated displacement.
    function clones(a, w, h, r, o) {
        const n = o.block,
            step = Math.max(Math.floor(n / 2), Math.ceil(Math.sqrt((r.w * r.h) / 85000))),
            stride = w * 4;
        const patterns = [0, 1, 2, 3].flatMap((y) =>
            [0, 1, 2, 3].map(
                (x) => 4 * (Math.floor(((x + 0.5) * n) / 4) + w * Math.floor(((y + 0.5) * n) / 4)),
            ),
        );
        const groups = new Map(),
            map = new Map();
        let capped = false,
            checks = 0,
            pixels = 0;
        const maxX = r.x + r.w - n,
            maxY = r.y + r.h - n;
        const samples = new Float32Array(16);
        function descriptor(i) {
            let sum = 0,
                min = 256,
                max = 0;
            for (let k = 0; k < 16; k++) {
                const z = gray(a, i + patterns[k]);
                samples[k] = z;
                sum += z;
                min = Math.min(min, z);
                max = Math.max(max, z);
            }
            if (max - min < o.texture) return -1;
            let bits = 0;
            for (let k = 0; k < 16; k++) bits = bits * 2 + Number(samples[k] * 16 > sum);
            return bits;
        }
        for (let y = r.y; y <= maxY; y += step)
            for (let x = r.x; x <= maxX; x += step) {
                const i = (y * w + x) * 4,
                    key = descriptor(i);
                if (key < 0) continue;
                if (!map.has(key)) map.set(key, []);
                const list = map.get(key);
                if (list.length < 12) list.push(i);
                else capped = true;
            }
        outer: for (let y = r.y; y <= maxY; y++)
            for (let x = r.x; x <= maxX; x++) {
                const i = (y * w + x) * 4,
                    key = descriptor(i),
                    list = map.get(key);
                if (!list) continue;
                for (const j of list) {
                    if (++checks > 16000000) {
                        capped = true;
                        break outer;
                    }
                    const u = (j / 4) % w,
                        v = Math.floor(j / 4 / w);
                    let dx = x - u,
                        dy = y - v;
                    if (dx * dx + dy * dy < o.distance * o.distance) continue;
                    let sum = 0;
                    for (const k of patterns) sum += Math.abs(gray(a, i + k) - gray(a, j + k));
                    if (sum > 16 * (o.error * 1.5 + 0.01)) continue;
                    if ((pixels += n * n) > 120000000) {
                        capped = true;
                        break outer;
                    }
                    let err = 0;
                    const cap = o.error * n * n * 3;
                    verify: for (let row = 0; row < n; row++)
                        for (let col = 0; col < n; col++) {
                            const k = row * stride + 4 * col;
                            err +=
                                Math.abs(a[i + k] - a[j + k]) +
                                Math.abs(a[i + k + 1] - a[j + k + 1]) +
                                Math.abs(a[i + k + 2] - a[j + k + 2]);
                            if (err > cap) break verify;
                        }
                    if (err > cap) continue;
                    const reverse = dy < 0 || (!dy && dx < 0);
                    if (reverse) {
                        dx = -dx;
                        dy = -dy;
                    }
                    const offset = dy * (2 * w) + dx;
                    if (!groups.has(offset)) {
                        if (groups.size > 12000) {
                            capped = true;
                            break outer;
                        }
                        groups.set(offset, { dx, dy, pairs: new Map() });
                    }
                    const g = groups.get(offset),
                        q = reverse ? i : j;
                    if (g.pairs.size < 1800) g.pairs.set(q, [(q / 4) % w, Math.floor(q / 4 / w)]);
                    else capped = true;
                }
            }
        const hits = [...groups.values()]
            .filter((g) => g.pairs.size >= o.matches)
            .sort((a, b) => b.pairs.size - a.pairs.size)
            .slice(0, 24)
            .map((g) => ({ dx: g.dx, dy: g.dy, blocks: [...g.pairs.values()] }));
        return { hits, capped, step };
    }
    return { jpeg, quality, gray, hashes, hamming, diff, meanBox, resample, clones, clamp };
}
if (typeof module !== 'undefined') module.exports = forensicEngine();
