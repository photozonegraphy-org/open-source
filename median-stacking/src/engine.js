'use strict';
function stackEngine() {
    const clamp = (a, l, r) => Math.max(l, Math.min(r, a));
    function gray(data, w, h) {
        const a = new Float32Array(w * h);
        for (let i = 0; i < a.length; i++)
            a[i] = (data[i * 4] * 54 + data[4 * i + 1] * 183 + data[i * 4 + 2] * 19) / 256;
        return { w, h, a };
    }
    function halve({ w, h, a }) {
        const W = w >> 1,
            H = h >> 1,
            d = new Float32Array(W * H);
        for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++) {
                const i = y * 2 * w + 2 * x;
                d[y * W + x] = (a[i] + a[i + 1] + a[i + w] + a[i + w + 1]) / 4;
            }
        return { a: d, w: W, h: H };
    }
    // Estimate the translation applied to the moving frame. Robust gradients reduce sensitivity to changes in exposure and passing objects.
    function align(ref, moving, maxShift = 0.08) {
        const levels = [[ref, moving]];
        while (Math.min(ref.w, ref.h) >= 96 && levels.length < 7) {
            ref = halve(ref);
            moving = halve(moving);
            levels.push([ref, moving]);
        }
        let dx = 0,
            dy = 0,
            score = 0,
            gain = 0;
        for (let level = levels.length - 1; level >= 0; level--) {
            const [{ w, h, a }, { a: b }] = levels[level],
                mx = Math.floor(w * maxShift),
                my = Math.floor(h * maxShift),
                step = Math.max(1, Math.floor(Math.sqrt((w * h) / 16000)));
            const left = mx + 2,
                top = my + 2,
                ids = [];
            for (let y = top; y < h - top; y += step)
                for (let x = left; x < w - left; x += step) {
                    const i = y * w + x;
                    if (Math.abs(a[i - 1] - a[i + 1]) + Math.abs(a[i + w] - a[i - w]) > 6) ids.push(i);
                }
            if (ids.length < 12) {
                dx *= 2;
                dy *= 2;
                continue;
            }
            function cost(x, y) {
                const off = x + w * y;
                let sum = 0;
                for (let j = 0; j < ids.length; j++) {
                    const i = ids[j],
                        k = i - off;
                    sum += Math.min(
                        42,
                        Math.abs(a[i - 1] - a[i + 1] - b[k - 1] + b[k + 1]) +
                            Math.abs(a[i - w] - a[i + w] - b[k - w] + b[k + w]),
                    );
                }
                return sum / ids.length;
            }
            const r = level === levels.length - 1 ? Math.max(mx, my) : 3,
                ox = 2 * dx,
                oy = 2 * dy;
            let best = cost(0, 0);
            const base = best;
            dx = dy = 0;
            for (let y = Math.max(-my, oy - r); y <= Math.min(my, oy + r); y++)
                for (let x = Math.max(-mx, ox - r); x <= Math.min(mx, ox + r); x++) {
                    const c = cost(x, y);
                    if (c < best) {
                        best = c;
                        dx = x;
                        dy = y;
                    }
                }
            if (!level) {
                gain = base - best;
                score = best;
                if (gain < 0.18) {
                    dx = dy = 0;
                    score = base;
                } else if (best > 0.02) {
                    const sub = (a, b) =>
                        clamp((0.5 * (a - b)) / Math.max(0.001, a + b - 2 * best), -0.5, 0.5);
                    const sx = sub(cost(dx - 1, dy), cost(dx + 1, dy)),
                        sy = sub(cost(dx, dy - 1), cost(dx, dy + 1));
                    dx += Math.abs(sx) > 0.06 ? sx : 0;
                    dy += Math.abs(sy) > 0.06 ? sy : 0;
                }
            }
        }
        const [A, B] = levels[0],
            diff = [],
            x0 = Math.round(dx),
            y0 = Math.round(dy),
            inc = Math.max(1, Math.floor(Math.sqrt((A.w * A.h) / 12000)));
        for (let y = Math.max(0, y0); y < Math.min(A.h, A.h + y0); y += inc)
            for (let x = Math.max(0, x0); x < Math.min(A.w, A.w + x0); x += inc) {
                const i = y * A.w + x,
                    j = i - y0 * A.w - x0;
                if (A.a[i] > 6 && A.a[i] < 249 && B.a[j] > 6 && B.a[j] < 249) diff.push(A.a[i] - B.a[j]);
            }
        diff.sort((a, b) => a - b);
        return { dx, dy, score, gain, light: clamp(Math.round(diff[diff.length >> 1] || 0), -60, 60) };
    }
    function ranked(a, n, q) {
        for (let i = 1; i < n; i++) {
            const x = a[i];
            let j = i;
            while (j > 0 && a[j - 1] > x) {
                a[j] = a[j - 1];
                j--;
            }
            a[j] = x;
        }
        const t = (n - 1) * q,
            i = Math.floor(t);
        return a[i] + (a[Math.min(n - 1, i + 1)] - a[i]) * (t - i);
    }
    // Operate on a horizontal strip. Mask codes are 0 normal, 1 excluded, 2 forced, 3 AI.
    function combine(frames, o, maps = false) {
        const len = frames[0].pixels.length,
            count = frames.length,
            out = new Uint8ClampedArray(len),
            info = maps ? new Uint8ClampedArray(len) : null;
        const R = new Float64Array(count),
            G = new Float64Array(count),
            B = new Float64Array(count),
            A = new Float64Array(count),
            values = new Float64Array(count);
        let unstable = 0,
            empty = 0,
            changed = 0,
            excluded = 0;
        const histogram = new Uint32Array(count + 1);
        for (let i = 0; i < len; i += 4) {
            let n = 0,
                forced = false,
                first = -1,
                blocked = false;
            for (let j = 0; j < count; j++) {
                const f = frames[j],
                    p = f.pixels,
                    mask = f.mask?.[i >> 2] || 0;
                if (!p[i + 3]) continue;
                if (first < 0) first = j;
                if (mask === 1 || mask === 3) {
                    blocked = true;
                    continue;
                }
                if (mask === 2) {
                    n = 0;
                    forced = true;
                }
                const light = forced ? 0 : f.light || 0;
                R[n] = clamp(p[i] + light, 0, 255);
                G[n] = clamp(p[i + 1] + light, 0, 255);
                B[n] = clamp(p[i + 2] + light, 0, 255);
                A[n] = p[i + 3];

                n++;
                if (forced) break;
            }
            histogram[n]++;
            if (blocked) excluded++;
            if (!n) {
                empty++;
                if (first >= 0 && !o.holes)
                    for (let k = 0; k < 4; k++) out[i + k] = frames[first].pixels[i + k];
                if (info) {
                    info[i] = 255;
                    info[i + 3] = 255;
                }
                continue;
            }
            const q = o.mode === 'Percentile' ? o.percent / 100 : 0.5;
            values.set(R);
            let r = ranked(values, n, q);
            values.set(G);
            let g = ranked(values, n, q);
            values.set(B);
            let b = ranked(values, n, q);
            let best = Infinity,
                idx = 0,
                agree = 0,
                sr = 0,
                sg = 0,
                sb = 0,
                sa = 0,
                t = 0,
                max = 0;
            for (let j = 0; j < n; j++) {
                const dr = R[j] - r,
                    dg = G[j] - g,
                    db = B[j] - b,
                    d = dr * dr + dg * dg + db * db,
                    l = R[j] + 2 * G[j] + B[j],
                    metric = o.mode === 'Lighten' ? -l : o.mode === 'Darken' ? l : d;
                if (metric < best) {
                    best = metric;
                    idx = j;
                }
                if (d <= 3 * o.tolerance * o.tolerance) agree++;
                if (o.mode === 'Average' || d <= 3 * o.tolerance * o.tolerance) {
                    sr += R[j];
                    sg += G[j];
                    sb += B[j];
                    sa += A[j];
                    t++;
                }
                max = Math.max(max, d);
            }
            values.set(A);
            let alpha = ranked(values, n, 0.5);
            if (o.mode === 'Average' || (o.mode === 'Clean mean' && t)) {
                r = sr / t;
                g = sg / t;
                b = sb / t;
                alpha = sa / t;
            } else if (o.mode === 'Closest frame' || o.mode === 'Darken' || o.mode === 'Lighten') {
                r = R[idx];
                g = G[idx];
                b = B[idx];
                alpha = A[idx];
            }
            out[i] = r;
            out[i + 1] = g;
            out[i + 2] = b;
            out[i + 3] = alpha;
            const weak = !forced && (n < 2 || agree <= n / 2);
            if (weak) unstable++;
            if (max > 3 * o.tolerance * o.tolerance) changed++;
            if (info) {
                info[i] = weak ? 180 : 0;
                info[i + 1] = Math.min(255, Math.sqrt(max / 3) * 2);
                info[i + 2] = Math.round((n / count) * 255);
                info[i + 3] = 255;
            }
        }
        return { out, info, unstable, empty, changed, excluded, histogram };
    }
    // Expand high-confidence foreground using an integral mask in model coordinates.
    function margin({ mask, w, h }, radius, threshold) {
        if (!radius) return { mask, w, h };
        const stride = w + 1,
            counts = new Uint32Array(stride * (h + 1)),
            out = mask.slice();
        for (let y = 0; y < h; y++) {
            let sum = 0;
            for (let x = 0; x < w; x++) {
                if (mask[y * w + x] >= threshold * 2.55) sum++;
                counts[(y + 1) * stride + x + 1] = counts[y * stride + x + 1] + sum;
            }
        }
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const l = Math.max(0, x - radius),
                    r = Math.min(w, x + radius + 1),
                    t = Math.max(0, y - radius) * stride,
                    b = Math.min(h, y + radius + 1) * stride;
                if (counts[b + r] - counts[b + l] - counts[t + r] + counts[t + l] > 0) out[y * w + x] = 255;
            }
        return { mask: out, w, h };
    }
    return { combine, gray, align, margin };
}
if (typeof module !== 'undefined') module.exports = stackEngine();
