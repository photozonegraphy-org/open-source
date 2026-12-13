/*! PhotoZone Graphy cutout tools | MIT */
(function (root) {
    'use strict';
    // A single alpha channel represents the edit mask. The source pixels are never changed.
    function colorMask(data, w, h, x, y, tolerance, global, custom) {
        const start = y * w + x,
            n = w * h,
            mask = new Uint8Array(n);
        const [r, g, b] = custom || data.subarray(start * 4, start * 4 + 3);
        const limit = 3 * tolerance * tolerance;
        function match(i) {
            const p = i * 4;
            return (data[p] - r) ** 2 + (data[p + 1] - g) ** 2 + (data[p + 2] - b) ** 2 <= limit;
        }
        if (global) {
            for (let i = 0; i < n; i++) if (match(i)) mask[i] = 255;
        } else {
            const queue = new Int32Array(n);
            let front = 0,
                back = 0;
            function add(i) {
                if (!mask[i] && match(i)) {
                    mask[i] = 255;
                    queue[back++] = i;
                }
            }
            add(start);
            while (front < back) {
                const i = queue[front++];
                if (i % w) add(i - 1);
                if (i % w < w - 1) add(i + 1);
                if (i >= w) add(i - w);
                if (i < n - w) add(i + w);
            }
        }
        return mask;
    }
    // Monotone sliding window. Two passes give a square dilation/erosion in linear time.
    function spread(src, w, h, radius, grow) {
        function pass(from, lines, length, step, stride) {
            const out = new Uint8ClampedArray(from.length),
                q = new Int32Array(length);
            for (let k = 0; k < lines; k++) {
                const offset = k * stride;
                let a = 0,
                    b = 0,
                    next = 0;
                for (let i = 0; i < length; i++) {
                    while (next < length && next <= i + radius) {
                        const v = from[offset + next * step];
                        while (
                            b > a &&
                            (grow ? from[offset + q[b - 1] * step] <= v : from[offset + q[b - 1] * step] >= v)
                        )
                            b--;
                        q[b++] = next++;
                    }
                    while (a < b && q[a] < i - radius) a++;
                    out[offset + i * step] = from[offset + q[a] * step];
                }
            }
            return out;
        }
        return pass(pass(src, h, w, 1, w), w, h, w, 1);
    }
    function smooth(src, w, h, r) {
        function pass(from, lines, length, step, stride) {
            const out = new Uint8ClampedArray(from.length);
            for (let k = 0; k < lines; k++) {
                let sum = 0;
                const offset = k * stride;
                for (let i = 0; i < Math.min(length, r); i++) sum += from[offset + i * step];
                for (let i = 0; i < length; i++) {
                    if (i + r < length) sum += from[offset + (i + r) * step];
                    if (i > r) sum -= from[offset + (i - r - 1) * step];
                    out[offset + i * step] = sum / (Math.min(length - 1, i + r) - Math.max(0, i - r) + 1);
                }
            }
            return out;
        }
        return pass(pass(src, h, w, 1, w), w, h, w, 1);
    }
    function bounds(alpha, w, h, pad = 0) {
        let x = w,
            y = h,
            right = -1,
            bottom = -1;
        for (let i = 0; i < alpha.length; i++)
            if (alpha[i] > 10) {
                const col = i % w,
                    row = (i / w) | 0;
                x = Math.min(x, col);
                y = Math.min(y, row);
                right = Math.max(right, col);
                bottom = Math.max(bottom, row);
            }
        if (right < 0) return null;
        x = Math.max(0, x - pad);
        y = Math.max(0, y - pad);
        return [x, y, Math.min(w, right + pad + 1) - x, Math.min(h, bottom + pad + 1) - y];
    }
    const api = { colorMask, spread, smooth, bounds };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.PZMask = api;
})(globalThis);
