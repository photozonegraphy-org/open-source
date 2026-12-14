'use strict';
function warpEngine() {
    const axis = (n) => Array.from({ length: n }, (_, i) => i / (n - 1));
    function grid(x, y = x) {
        return { x, y, p: y.flatMap((v) => x.map((u) => ({ u, v, x: u, y: v, pin: false }))) };
    }
    // Nonuniform cubic Hermite basis. End derivatives are one-sided.
    function basis(a, t, smooth) {
        let i = 0;
        while (i < a.length - 2 && t > a[i + 1]) i++;
        const j = i + 1,
            l = Math.max(0, i - 1),
            r = Math.min(j + 1, a.length - 1),
            h = a[j] - a[i],
            f = (t - a[i]) / h;
        if (!smooth)
            return [
                [i, 1 - f],
                [j, f],
            ];
        const s = f * f * (3 - 2 * f),
            m = (f * (1 - f) ** 2 * h) / (a[j] - a[l]),
            n = (f * f * (f - 1) * h) / (a[r] - a[i]);
        return [
            [l, -m],
            [i, 1 - s - n],
            [j, s + m],
            [r, n],
        ];
    }
    function point(g, u, v, a, b, k = 1) {
        let x = u,
            y = v;
        for (const [j, s] of b)
            for (const [i, t] of a) {
                const p = g.p[j * g.x.length + i];
                x += (p.x - p.u) * s * t * k;
                y += (p.y - p.v) * s * t * k;
            }
        return { u, v, x, y };
    }
    function regrid(g, x, y, smooth) {
        const out = grid(x, y);
        out.p = out.p.map(({ u, v }) => {
            const i = g.x.indexOf(u),
                j = g.y.indexOf(v);
            return i >= 0 && j >= 0
                ? { ...g.p[j * g.x.length + i] }
                : { ...point(g, u, v, basis(g.x, u, smooth), basis(g.y, v, smooth)), pin: false };
        });
        return out;
    }
    function knots(a) {
        const d = [0];
        for (let i = 1; i < a.length; i++) {
            const n = Math.ceil((a[i] - a[i - 1]) * 96);
            for (let j = 1; j <= n; j++) d.push(j === n ? a[i] : a[i - 1] + ((a[i] - a[i - 1]) * j) / n);
        }
        return d;
    }
    function mesh(g, smooth, k = 1) {
        const x = knots(g.x),
            y = knots(g.y),
            a = x.map((u) => basis(g.x, u, smooth)),
            b = y.map((v) => basis(g.y, v, smooth));
        const rows = y.map((v, j) => x.map((u, i) => point(g, u, v, a[i], b[j], k))),
            tris = [],
            folds = [];
        function add(A, B, C) {
            const det = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
            if (det <= 1e-13) folds.push([A, B, C]);
            if (Math.abs(det) > 1e-13) tris.push([A, B, C, det]);
        }
        for (let j = 1; j < y.length; j++)
            for (let i = 1; i < x.length; i++) {
                const A = rows[j - 1][i - 1],
                    B = rows[j - 1][i],
                    C = rows[j][i],
                    D = rows[j][i - 1];
                add(A, B, C);
                add(A, C, D);
            }
        return {
            rows,
            tris,
            folds,
            lines: [
                ...g.y.map((v) => rows[y.indexOf(v)]),
                ...g.x.map((u) => {
                    const i = x.indexOf(u);
                    return rows.map((r) => r[i]);
                }),
            ],
        };
    }
    function locate(m, x, y) {
        for (let i = m.tris.length - 1; i >= 0; i--) {
            const [a, b, c, d] = m.tris[i],
                f = ((x - a.x) * (c.y - a.y) - (y - a.y) * (c.x - a.x)) / d,
                h = ((y - a.y) * (b.x - a.x) - (x - a.x) * (b.y - a.y)) / d;
            if (f >= -1e-8 && h >= -1e-8 && f + h <= 1.00000001)
                return [a.u + f * (b.u - a.u) + h * (c.u - a.u), a.v + f * (b.v - a.v) + h * (c.v - a.v)];
        }
    }
    // Inverse map each output pixel center to the source. Interpolate in premultiplied alpha.
    function render(src, w, h, m, nearest = false, sw = w, sh = h) {
        const dst = new Uint8ClampedArray(w * h * 4);
        for (const [a, b, c, d] of m.tris) {
            const l = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x) * w - 0.5000001)),
                r = Math.min(w - 1, Math.floor(Math.max(a.x, b.x, c.x) * w - 0.4999999)),
                t = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y) * h - 0.5000001)),
                bot = Math.min(h - 1, Math.floor(Math.max(a.y, b.y, c.y) * h - 0.4999999));
            const df = (c.y - a.y) / (d * w),
                dg = (a.y - b.y) / (d * w);
            for (let y = t; y <= bot; y++) {
                const dx = (l + 0.5) / w - a.x,
                    dy = (y + 0.5) / h - a.y;
                let f = (dx * (c.y - a.y) - dy * (c.x - a.x)) / d,
                    g = (dy * (b.x - a.x) - dx * (b.y - a.y)) / d;
                for (let x = l; x <= r; x++, f += df, g += dg) {
                    if (f < -1e-8 || g < -1e-8 || f + g > 1.00000001) continue;
                    const u = Math.max(
                            0,
                            Math.min(sw - 1, (a.u + f * (b.u - a.u) + g * (c.u - a.u)) * sw - 0.5),
                        ),
                        v = Math.max(
                            0,
                            Math.min(sh - 1, (a.v + f * (b.v - a.v) + g * (c.v - a.v)) * sh - 0.5),
                        ),
                        o = (y * w + x) * 4;
                    if (nearest) {
                        const i = (Math.round(v) * sw + Math.round(u)) * 4;
                        for (let k = 0; k < 4; k++) dst[o + k] = src[i + k];
                        continue;
                    }
                    const i = u | 0,
                        j = v | 0,
                        p = (j * sw + i) * 4,
                        q = i < sw - 1 ? p + 4 : p,
                        s = j < sh - 1 ? sw * 4 : 0,
                        fx = u - i,
                        fy = v - j;
                    const A = (1 - fx) * (1 - fy) * src[p + 3],
                        B = fx * (1 - fy) * src[q + 3],
                        C = (1 - fx) * fy * src[p + s + 3],
                        D = fx * fy * src[q + s + 3],
                        alpha = A + B + C + D;
                    dst[o + 3] = alpha;
                    for (let k = 0; k < 3; k++)
                        dst[o + k] = alpha
                            ? (A * src[p + k] + B * src[q + k] + C * src[p + s + k] + D * src[q + s + k]) /
                              alpha
                            : 0;
                }
            }
        }
        return dst;
    }
    // Project the unit square onto a convex quadrilateral.
    function project(grid, corners) {
        const [a, b, c, d] = corners;
        for (let i = 0; i < 4; i++) {
            const p = corners[i],
                q = corners[(i + 1) % 4],
                r = corners[(i + 2) % 4];
            if ((q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) < 1e-8) return false;
        }
        const dx = b.x - c.x,
            dy = b.y - c.y,
            ex = d.x - c.x,
            ey = d.y - c.y,
            sx = a.x - b.x + c.x - d.x,
            sy = a.y - b.y + c.y - d.y;
        const den = dx * ey - ex * dy,
            G = (sx * ey - ex * sy) / den,
            H = (dx * sy - sx * dy) / den;
        for (const p of grid.p) {
            const u = p.u,
                v = p.v,
                z = 1 + G * u + H * v;
            if (!p.pin) {
                p.x = (a.x + (b.x * (1 + G) - a.x) * u + (d.x * (1 + H) - a.x) * v) / z;
                p.y = (a.y + (b.y * (1 + G) - a.y) * u + (d.y * (1 + H) - a.y) * v) / z;
            }
        }
        return true;
    }
    return { axis, grid, regrid, mesh, locate, render, project };
}
if (typeof module !== 'undefined') module.exports = warpEngine();
