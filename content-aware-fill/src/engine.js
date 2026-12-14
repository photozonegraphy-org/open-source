'use strict';
function fillEngine() {
    function bounds(d, w, h) {
        let left = w,
            right = -1,
            top = h,
            bottom = -1,
            count = 0;
        for (let p = 0; p < d.length; p++)
            if (d[p] === 1) {
                const x = p % w,
                    y = Math.floor(p / w);
                left = Math.min(left, x);
                right = Math.max(right, x);
                top = Math.min(top, y);
                bottom = Math.max(bottom, y);
                count++;
            }
        return { left, right, top, bottom, count };
    }
    // Orthogonal steps cost 3 and diagonals cost 4. Cap the transform at 85px.
    function distance(m, w, h, inside) {
        const d = new Uint8Array(m.length);
        for (let i = 0; i < d.length; i++) d[i] = (m[i] === 1) === inside ? 255 : 0;
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const p = y * w + x;
                if (!d[p]) continue;
                let k = d[p];
                if (x) k = Math.min(k, d[p - 1] + 3);
                if (y)
                    k = Math.min(
                        k,
                        d[p - w] + 3,
                        x ? d[p - w - 1] + 4 : 255,
                        x < w - 1 ? d[p - w + 1] + 4 : 255,
                    );
                d[p] = k;
            }
        for (let y = h - 1; y >= 0; y--)
            for (let x = w - 1; x >= 0; x--) {
                const p = y * w + x;
                if (!d[p]) continue;
                let k = d[p];
                if (x < w - 1) k = Math.min(k, d[p + 1] + 3);
                if (y < h - 1)
                    k = Math.min(
                        k,
                        d[p + w] + 3,
                        x ? d[p + w - 1] + 4 : 255,
                        x < w - 1 ? d[p + w + 1] + 4 : 255,
                    );
                d[p] = k;
            }
        return d;
    }
    function expand(m, w, h, r) {
        const result = m.slice();
        if (!r) return result;
        const d = distance(m, w, h, r < 0);
        for (let p = 0; p < m.length; p++)
            if (m[p] !== 2 && d[p] <= Math.abs(r) * 3) result[p] = r > 0 ? 1 : 0;
        return result;
    }
    function flood(src, w, h, x, y, tolerance, connected) {
        const out = new Uint8Array(w * h),
            start = y * w + x,
            t = tolerance * tolerance * 3;
        function matches(i) {
            let sum = 0;
            for (let k = 0; k < 4; k++) sum += (src[i * 4 + k] - src[start * 4 + k]) ** 2;
            return sum <= t;
        }
        if (!connected) {
            for (let i = 0; i < out.length; i++) if (matches(i)) out[i] = 1;
            return out;
        }
        const q = new Int32Array(out.length);
        let head = 0,
            tail = 0;
        function visit(i) {
            if (!out[i] && matches(i)) {
                q[tail++] = i;
                out[i] = 1;
            }
        }
        visit(start);
        while (head < tail) {
            const i = q[head++];
            if (i >= w) visit(i - w);
            if (i < out.length - w) visit(i + w);
            if (i % w) visit(i - 1);
            if (i % w < w - 1) visit(i + 1);
        }
        return out;
    }
    function check(mask, w, h) {
        const box = bounds(mask, w, h);
        if (!box.count) throw Error('Select something to fill. Draw over the unwanted area in red.');
        if (box.count > w * h * 0.75)
            throw Error('Select less than 75% of the photo so there is enough context.');
        return box;
    }
    // Interpolate across complete runs in each axis. Favor short spans and
    // boundaries whose colors agree. This preserves linear color ramps.
    function smooth(src, w, h, m, box) {
        const out = src.slice(),
            weights = new Float32Array(w * h);
        for (const across of [true, false]) {
            const lines = across ? h : w,
                span = across ? w : h,
                step = across ? 1 : w;
            for (let line = 0; line < lines; line++) {
                const start = across ? line * w : line;
                let i = 0;
                while (i < span) {
                    if (m[start + i * step] !== 1) {
                        i++;
                        continue;
                    }
                    const first = i;
                    while (i < span && m[start + i * step] === 1) i++;
                    if (first === 0 && i === span) continue;
                    const a = start + (first ? first - 1 : i) * step,
                        b = start + (i < span ? i : first - 1) * step;
                    let diff = 0;
                    for (let k = 0; k < 3; k++) diff += Math.abs(src[4 * a + k] - src[4 * b + k]);
                    const weight = (first && i < span ? 1 : 0.08) / ((i - first) * (20 + diff));
                    for (let j = first; j < i; j++) {
                        const p = start + j * step,
                            f = (j - first + 1) / (i - first + 1),
                            total = weights[p] + weight;
                        for (let k = 0; k < 4; k++)
                            out[p * 4 + k] =
                                (weights[p] * out[p * 4 + k] +
                                    weight * (src[4 * a + k] * (1 - f) + src[4 * b + k] * f)) /
                                total;
                        weights[p] = total;
                    }
                }
            }
        }
        for (let p = 0; p < m.length; p++)
            if (m[p] === 1 && !weights[p])
                throw Error('No usable edge samples here. Try AI fill or a smaller selection.');
        return out;
    }
    function offset(src, w, h, m, box, dx, dy) {
        const out = src.slice();
        for (let y = box.top; y <= box.bottom; y++)
            for (let x = box.left; x <= box.right; x++) {
                const p = y * w + x;
                if (m[p] !== 1) continue;
                const xx = x + dx,
                    yy = y + dy;
                if (xx < 0 || yy < 0 || xx >= w || yy >= h)
                    throw Error('The sample would cross the photo edge. Pick a source farther inside.');
                const q = yy * w + xx;
                for (let k = 0; k < 4; k++) out[4 * p + k] = src[4 * q + k];
            }
        return out;
    }
    // Search for a source translation using a narrow band of known pixels.
    // A summed-area table prevents a candidate from copying the hole into itself.
    function match(src, w, h, m, b, seed = 0) {
        const bw = b.right - b.left + 1,
            bh = b.bottom - b.top + 1,
            sw = w + 1;
        const sum = new Uint32Array(sw * (h + 1)),
            ring = [];
        for (let y = 0; y < h; y++) {
            let row = 0;
            for (let x = 0; x < w; x++) {
                const i = y * w + x;
                row += m[i] === 1 || src[i * 4 + 3] < 128 ? 1 : 0;
                sum[(y + 1) * sw + x + 1] = sum[y * sw + x + 1] + row;
            }
        }
        const dist = distance(m, w, h, false);
        for (let i = 0; i < m.length; i++) if (dist[i] > 0 && dist[i] <= 9) ring.push(i);
        const samples = ring.filter((_, i) => i % Math.max(1, Math.ceil(ring.length / 160)) === 0);
        let best = Infinity,
            dx = 0,
            dy = 0;
        function tryAt(x, y) {
            if (x < 0 || y < 0 || x + bw > w || y + bh > h) return;
            if (sum[(y + bh) * sw + x + bw] - sum[y * sw + x + bw] - sum[(y + bh) * sw + x] + sum[y * sw + x])
                return;
            const u = x - b.left,
                v = y - b.top;
            let cost = ((u * u + v * v) / (w * w + h * h)) * samples.length * 120;
            for (const i of samples) {
                const j = i + v * w + u;
                if (j < 0 || j >= m.length || (i % w) + u < 0 || (i % w) + u >= w || m[j] === 1) cost += 9000;
                else for (let k = 0; k < 3; k++) cost += (src[i * 4 + k] - src[j * 4 + k]) ** 2;
                if (cost >= best) return;
            }
            if (cost < best) {
                best = cost;
                dx = u;
                dy = v;
            }
        }
        const step = Math.max(1, Math.ceil(Math.sqrt((w * h) / 11000)));
        for (let y = 0; y <= h - bh; y += step) for (let x = 0; x <= w - bw; x += step) tryAt(x, y);
        for (let k = 0; k < 2400; k++) {
            seed = (Math.imul(1664525, seed) + 1013904223) | 0;
            const x = (seed >>> 0) % (w - bw + 1);
            seed = (Math.imul(1664525, seed) + 1013904223) | 0;
            tryAt(x, (seed >>> 0) % (h - bh + 1));
        }
        for (const sign of [-1, 1]) {
            tryAt(b.left + sign * (bw + 3), b.top);
            tryAt(b.left, b.top + sign * (bh + 3));
        }
        if (!Number.isFinite(best))
            throw Error('No clean matching patch fits. Try a smaller area, AI fill or edge interpolation.');
        for (let stepSize = step; stepSize >= 1; stepSize = Math.floor(stepSize / 2)) {
            const x = b.left + dx,
                y = b.top + dy;
            for (let i = -2; i <= 2; i++)
                for (let j = -2; j <= 2; j++) tryAt(x + i * stepSize, y + j * stepSize);
        }
        return offset(src, w, h, m, b, dx, dy);
    }

    // Estimate low-frequency color drift along the repair boundary. Solve for
    // a smooth correction on a small grid, keeping abrupt real edges out.
    function harmonize(src, raw, m, w, h, b) {
        const step = Math.max(3, Math.ceil(Math.max(b.right - b.left + 1, b.bottom - b.top + 1) / 150));
        const cols = Math.ceil((b.right - b.left + 1) / step) + 2,
            rows = Math.ceil((b.bottom - b.top + 1) / step) + 2;
        const field = new Float32Array(cols * rows * 3),
            weight = new Float32Array(cols * rows);
        function record(p, q, x, y) {
            if (m[q] === 1 || src[q * 4 + 3] < 245 || raw[p * 4 + 3] < 245) return;
            const a = 4 * p,
                c = 4 * q;
            const r = src[c] - raw[a],
                g = src[c + 1] - raw[a + 1],
                blue = src[c + 2] - raw[a + 2];
            const delta = Math.max(Math.abs(r), Math.abs(g), Math.abs(blue));
            if (delta > 38) return;
            const v = 1 / (1 + (delta / 12) ** 2);
            const idx = Math.round((y - b.top) / step) * cols + Math.round((x - b.left) / step);
            weight[idx] += v;
            field[3 * idx] += r * v;
            field[3 * idx + 1] += g * v;
            field[3 * idx + 2] += blue * v;
        }
        for (let y = b.top; y <= b.bottom; y++)
            for (let x = b.left; x <= b.right; x++) {
                const p = y * w + x;
                if (m[p] !== 1) continue;
                if (x) record(p, p - 1, x, y);
                if (x < w - 1) record(p, p + 1, x, y);
                if (y) record(p, p - w, x, y);
                if (y < h - 1) record(p, p + w, x, y);
            }
        for (let j = 0; j < weight.length; j++)
            if (weight[j])
                for (let k = 0; k < 3; k++)
                    field[3 * j + k] = Math.max(-14, Math.min(14, field[3 * j + k] / (weight[j] + 0.15)));
        const edge = field.slice();
        for (let iter = 0; iter < 72; iter++)
            for (let j = 0; j < weight.length; j++) {
                const t = iter % 2 ? weight.length - j - 1 : j;
                const left = t % cols ? t - 1 : t,
                    right = t % cols === cols - 1 ? t : t + 1,
                    up = t >= cols ? t - cols : t,
                    down = t + cols < weight.length ? t + cols : t;
                const anchor = Math.min(6, weight[t] * 2);
                for (let k = 0; k < 3; k++) {
                    const p = 3 * t + k;
                    field[p] =
                        (field[3 * left + k] +
                            field[3 * right + k] +
                            field[3 * up + k] +
                            field[3 * down + k] +
                            anchor * edge[p]) /
                        (4.012 + anchor);
                }
            }
        return { field, step, cols, left: b.left, top: b.top };
    }
    function correction(map, x, y, k) {
        const u = (x - map.left) / map.step,
            v = (y - map.top) / map.step,
            i = Math.floor(u),
            j = Math.floor(v);
        const p = 3 * (j * map.cols + i) + k,
            q = p + 3 * map.cols,
            dx = u - i,
            dy = v - j,
            a = map.field;
        return (a[p] * (1 - dx) + a[p + 3] * dx) * (1 - dy) + (a[q] * (1 - dx) + a[q + 3] * dx) * dy;
    }
    function blend(src, raw, mask, w, h, o, dist, matchMap) {
        const out = src.slice();
        let seed = 41;
        for (let i = 0; i < mask.length; i++)
            if (mask[i] === 1) {
                const p = 4 * i;
                const f = Math.min(1, dist[i] / (3 * (o.feather + 1))),
                    alpha = (o.opacity / 100) * f * f * (3 - 2 * f);
                const gray = 0.2126 * raw[p] + 0.7152 * raw[p + 1] + 0.0722 * raw[p + 2];
                const noise = o.grain
                    ? (((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296 - 0.5) *
                      o.grain
                    : 0;
                for (let k = 0; k < 3; k++) {
                    const color = gray + ((raw[p + k] - gray) * o.saturation) / 100;
                    const drift =
                        matchMap && o.matchColor
                            ? (correction(matchMap, i % w, Math.floor(i / w), k) * o.matchColor) / 100
                            : 0;
                    const value =
                        drift +
                        ((color - 128) * o.contrast) / 100 +
                        128 +
                        o.exposure +
                        noise +
                        (1 - k) * o.warmth;
                    out[p + k] = src[p + k] * (1 - alpha) + Math.min(255, Math.max(0, value)) * alpha;
                }
                out[p + 3] = src[p + 3] * (1 - alpha) + raw[p + 3] * alpha;
            }
        return out;
    }
    return { bounds, expand, distance, flood, check, smooth, match, offset, blend, harmonize };
}
if (typeof module !== 'undefined') module.exports = fillEngine();
