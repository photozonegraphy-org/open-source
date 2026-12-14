'use strict';
// Coordinates refer to pixel centers on the analysis grid. The final sampler
// reuses this displacement field on the original pixels, not the thumbnail.
function seamEngine() {
    function build(pixels, w, h, mask) {
        const n = w * h,
            x = new Float32Array(n),
            y = new Float32Array(n),
            light = new Float32Array(n),
            alpha = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
            x[i] = i % w;
            y[i] = Math.floor(i / w);
            alpha[i] = pixels[4 * i + 3];
            light[i] =
                ((0.2126 * pixels[4 * i] + 0.7152 * pixels[4 * i + 1] + 0.0722 * pixels[4 * i + 2]) *
                    alpha[i]) /
                255;
        }
        return { w, h, x, y, light, alpha, mask };
    }
    const channels = ['x', 'y', 'light', 'alpha', 'mask'];
    function allocate(w, h, src) {
        const out = { w, h };
        for (const k of channels) out[k] = new src[k].constructor(w * h);
        return out;
    }
    function transpose(a) {
        const b = allocate(a.h, a.w, a);
        for (const k of channels)
            for (let r = 0; r < a.h; r++) for (let c = 0; c < a.w; c++) b[k][c * a.h + r] = a[k][r * a.w + c];
        return b;
    }
    function carve(a, target, o, observe) {
        const { w: stride, h, light: L, mask: M, alpha: A } = a;
        const add = target > stride,
            count = Math.abs(target - stride);
        if (!count) return { state: a, hits: 0 };
        if (target < 1 || count >= stride) throw Error('Change the size in smaller steps.');
        const original = add ? allocate(stride, h, a) : null;
        const indices = add ? new Uint16Array(stride * h) : null,
            insert = add ? new Uint8Array(stride * h) : null;
        if (add) {
            for (const k of channels) original[k].set(a[k]);
            for (let i = 0; i < indices.length; i++) indices[i] = i % stride;
        }
        const back = new Int8Array(stride * h),
            path = new Uint16Array(h),
            forward = o.energy !== 'Gradient';
        let prev = new Float64Array(stride),
            next = new Float64Array(stride),
            hits = 0;
        const arrays = channels.map((k) => a[k]);
        if (add) arrays.push(indices);
        for (let step = 0; step < count; step++) {
            const w = stride - step;
            prev.fill(0);
            for (let r = 0; r < h; r++) {
                const row = r * stride;
                for (let c = 0; c < w; c++) {
                    const p = row + c,
                        l = c ? p - 1 : p,
                        rt = c < w - 1 ? p + 1 : p,
                        up = r ? p - stride : p,
                        dn = r < h - 1 ? p + stride : p;
                    const dx = Math.abs(L[l] - L[rt]),
                        dy = Math.abs(L[up] - L[dn]);
                    let cost = dx + dy + Math.abs(A[l] - A[rt]) + Math.abs(A[up] - A[dn]);
                    if (forward) cost += dx;
                    if (c === 0 || c === w - 1) cost += o.edge;
                    cost += M[p] * o.protection;
                    let best = prev[c],
                        dir = 0;
                    if (r && c) {
                        const v = prev[c - 1] + (forward ? Math.abs(L[up] - L[l]) : 0);
                        if (v < best) {
                            best = v;
                            dir = -1;
                        }
                    }
                    if (r && c + 1 < w) {
                        const v = prev[c + 1] + (forward ? Math.abs(L[up] - L[rt]) : 0);
                        if (v < best) {
                            best = v;
                            dir = 1;
                        }
                    }
                    next[c] = best + cost;
                    back[p] = dir;
                }
                const tmp = prev;
                prev = next;
                next = tmp;
            }
            let end = 0;
            for (let c = 1; c < w; c++) if (prev[c] < prev[end]) end = c;
            for (let r = h - 1; r >= 0; r--) {
                path[r] = end;
                const p = r * stride + end;
                if (M[p] > 0) hits++;
                if (add) insert[r * stride + indices[p]] = 1;
                end += back[p];
            }
            observe(a, path, step, add);
            for (let r = 0; r < h; r++) {
                const first = r * stride + path[r],
                    stop = r * stride + w;
                for (const arr of arrays) arr.copyWithin(first, first + 1, stop);
            }
        }
        const result = allocate(target, h, a);
        for (let r = 0; r < h; r++) {
            const start = r * stride;
            if (!add) {
                for (const k of channels) result[k].set(a[k].subarray(start, start + target), r * target);
                continue;
            }
            // Find distinct seams by shrinking a copy, then insert them simultaneously.
            let j = r * target;
            for (let c = 0; c < stride; c++) {
                const p = start + c;
                for (const k of channels) result[k][j] = original[k][p];
                j++;
                if (insert[p]) {
                    const q = c < stride - 1 ? p + 1 : p;
                    for (const k of channels) result[k][j] = (original[k][p] + original[k][q]) * 0.5;
                    result.mask[j] = Math.max(original.mask[p], original.mask[q]);
                    j++;
                }
            }
        }
        return { state: result, hits };
    }
    function solve({ pixels, w, h, mask, tw, th, options }, progress = () => {}) {
        if (
            ![w, h, tw, th].every(Number.isInteger) ||
            w < 2 ||
            h < 2 ||
            tw < 1 ||
            th < 1 ||
            tw >= 2 * w ||
            th >= 2 * h ||
            pixels.length !== 4 * w * h ||
            mask.length !== w * h
        )
            throw Error('Invalid analysis dimensions.');
        const o = { edge: 15, energy: 'Forward', protection: 4000, ...options };
        let state = build(pixels, w, h, mask),
            hits = 0,
            done = 0;
        const energy = new Uint8ClampedArray(w * h),
            paths = new Int32Array(w * h),
            total = Math.abs(tw - w) + Math.abs(th - h);
        for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++) {
                const p = j * w + i,
                    l = i ? p - 1 : p,
                    r = i < w - 1 ? p + 1 : p,
                    t = j ? p - w : p,
                    b = j < h - 1 ? p + w : p;
                energy[p] = Math.sqrt(
                    (Math.abs(state.light[l] - state.light[r]) * (o.energy === 'Gradient' ? 1 : 2) +
                        Math.abs(state.light[t] - state.light[b]) +
                        Math.abs(state.alpha[l] - state.alpha[r]) +
                        Math.abs(state.alpha[t] - state.alpha[b])) *
                        150,
                );
            }
        function observe(a, path, step, add) {
            done++;
            for (let i = 0; i < path.length; i++) {
                const p = i * a.w + path[i];
                paths[Math.round(a.y[p]) * w + Math.round(a.x[p])] = (add ? -1 : 1) * done;
            }
            if (done % 8 === 0 || done === total) progress(done, total);
        }
        for (const vertical of o.order === 'Height first' ? [false, true] : [true, false]) {
            if (vertical ? state.w === tw : state.h === th) continue;
            const result = carve(vertical ? state : transpose(state), vertical ? tw : th, o, observe);
            state = vertical ? result.state : transpose(result.state);
            hits += result.hits;
        }
        return { x: state.x, y: state.y, w: tw, h: th, sw: w, sh: h, energy, paths, total, hits };
    }
    function sample(src, w, h, map, W, H) {
        const out = new Uint8ClampedArray(W * H * 4);
        const dx = w / map.sw,
            dy = h / map.sh;
        const xs = new Int32Array(W),
            mix = new Float32Array(W),
            offset = new Float32Array(W);
        for (let i = 0; i < W; i++) {
            const u = ((i + 0.5) * map.w) / W - 0.5;
            xs[i] = Math.max(0, Math.floor(u));
            mix[i] = Math.max(0, u - xs[i]);
            offset[i] = u < 0 ? u : u > map.w - 1 ? u - map.w + 1 : 0;
        }
        for (let j = 0; j < H; j++) {
            const v = ((j + 0.5) * map.h) / H - 0.5,
                b = Math.max(0, Math.floor(v)),
                fy = Math.max(0, v - b),
                down = b < map.h - 1 ? map.w : 0;
            const oy = v < 0 ? v : v > map.h - 1 ? v - map.h + 1 : 0;
            for (let i = 0; i < W; i++) {
                const a = xs[i],
                    p = b * map.w + a,
                    r = p + (a < map.w - 1 ? 1 : 0),
                    fx = mix[i];
                const X = map.x,
                    Y = map.y;
                const u1 =
                    (X[p] * (1 - fx) + X[r] * fx) * (1 - fy) +
                    (X[p + down] * (1 - fx) + X[r + down] * fx) * fy;
                const v1 =
                    (Y[p] * (1 - fx) + Y[r] * fx) * (1 - fy) +
                    (Y[p + down] * (1 - fx) + Y[r + down] * fx) * fy;
                const x = Math.max(0, Math.min(w - 1, (u1 + 0.5 + offset[i]) * dx - 0.5)),
                    y = Math.max(0, Math.min(h - 1, (v1 + 0.5 + oy) * dy - 0.5));
                const left = Math.floor(x),
                    row = Math.floor(y),
                    sx = x - left,
                    sy = y - row;
                const tl = (row * w + left) * 4,
                    tr = left < w - 1 ? tl + 4 : tl,
                    d = row < h - 1 ? w * 4 : 0,
                    dest = (j * W + i) * 4;
                const c0 = (1 - sx) * (1 - sy) * src[tl + 3],
                    c1 = sx * (1 - sy) * src[tr + 3],
                    c2 = (1 - sx) * sy * src[tl + d + 3],
                    c3 = sx * sy * src[tr + d + 3],
                    alpha = c0 + c1 + c2 + c3;
                out[dest + 3] = alpha;
                if (alpha)
                    for (let k = 0; k < 3; k++)
                        out[dest + k] =
                            (src[tl + k] * c0 +
                                src[tr + k] * c1 +
                                src[tl + d + k] * c2 +
                                src[tr + d + k] * c3) /
                            alpha;
            }
        }
        return out;
    }
    return { solve, sample };
}
if (typeof module !== 'undefined') module.exports = seamEngine();
