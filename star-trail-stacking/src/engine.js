'use strict';
function trailEngine() {
    const limit = (x) => Math.max(0, Math.min(255, x)),
        smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    function accumulate(w, h, o) {
        const n = w * h,
            peak = new Uint8ClampedArray(n * 4),
            mean = new Float32Array(n * 3);
        let dark,
            nd = 0,
            count = 0,
            ref;
        function calibrate(p) {
            if (!dark) dark = new Float32Array(n * 3);
            nd++;
            for (let i = 0, j = 0; i < n * 4; i += 4, j += 3)
                for (let c = 0; c < 3; c++) dark[j + c] += (p[i + c] - dark[j + c]) / nd;
        }
        function add(p, weight = 1, hold = false) {
            count++;
            if (!ref || hold) ref = new Uint8ClampedArray(p.length);
            const capture = count === 1 || hold;
            for (let i = 0, j = 0; i < p.length; i += 4, j += 3) {
                let r = p[i],
                    g = p[i + 1],
                    b = p[i + 2];
                if (dark) {
                    r = limit(r - (dark[j] * o.dark) / 100);
                    g = limit(g - (dark[j + 1] * o.dark) / 100);
                    b = limit(b - (dark[j + 2] * o.dark) / 100);
                }
                if (capture) {
                    ref[i] = r;
                    ref[i + 1] = g;
                    ref[i + 2] = b;
                    ref[i + 3] = 255;
                }
                mean[j] += (r - mean[j]) / count;
                mean[j + 1] += (g - mean[j + 1]) / count;
                mean[j + 2] += (b - mean[j + 2]) / count;
                if (o.mode === 'Average') continue;
                if (o.mode === 'Comet' || o.mode === 'Reverse comet' || o.mode === 'Both ends') {
                    r *= weight;
                    g *= weight;
                    b *= weight;
                }
                if (o.mode === 'Brightest RGB') {
                    if (
                        count === 1 ||
                        r * 54 + g * 183 + b * 19 > peak[i] * 54 + peak[i + 1] * 183 + peak[i + 2] * 19
                    ) {
                        peak[i] = r;
                        peak[i + 1] = g;
                        peak[i + 2] = b;
                    }
                } else if (o.mode === 'Screen') {
                    const f = o.mix / 100;
                    peak[i] = 255 - (255 - peak[i]) * (1 - (r * f) / 255);
                    peak[i + 1] = 255 - (255 - peak[i + 1]) * (1 - (g * f) / 255);
                    peak[i + 2] = 255 - (255 - peak[i + 2]) * (1 - (b * f) / 255);
                } else if (o.mode === 'Add') {
                    peak[i] += (r * o.mix) / 100;
                    peak[i + 1] += (g * o.mix) / 100;
                    peak[i + 2] += (b * o.mix) / 100;
                } else if (o.mode === 'Darken') {
                    peak[i] = count === 1 ? r : Math.min(peak[i], r);
                    peak[i + 1] = count === 1 ? g : Math.min(peak[i + 1], g);
                    peak[i + 2] = count === 1 ? b : Math.min(peak[i + 2], b);
                } else {
                    peak[i] = Math.max(peak[i], r);
                    peak[i + 1] = Math.max(peak[i + 1], g);
                    peak[i + 2] = Math.max(peak[i + 2], b);
                }
            }
        }
        function finish(partial = false) {
            const final = partial ? peak.slice() : peak;
            const comet = ['Comet', 'Reverse comet', 'Both ends'].includes(o.mode);
            const avg = new Uint8ClampedArray(n * 4);
            for (let i = 0, j = 0; i < n * 4; i += 4, j += 3) {
                for (let c = 0; c < 3; c++) {
                    avg[i + c] = mean[j + c];
                    if (o.mode === 'Average') final[i + c] = avg[i + c];
                    if (comet) final[i + c] = Math.max(peak[i + c], avg[i + c]);
                }
                avg[i + 3] = final[i + 3] = 255;
            }
            return { peak: final, avg, ref };
        }
        return { add, calibrate, finish };
    }
    function weight(i, n, o) {
        if (n <= 1) return 1;
        const t = i / (n - 1),
            v = o.mode === 'Reverse comet' ? 1 - t : o.mode === 'Both ends' ? Math.sin(t * Math.PI) : t;
        return 1 - (o.fade / 100) * (1 - v ** (o.curve / 100));
    }
    // Only bridge a short dark break between two locally brighter trail samples.
    // The original signal is read during the entire pass so bridges cannot propagate.
    function bridge(peak, avg, w, h, o) {
        const gap = o.gap;
        if (!gap) return peak;
        const out = peak.slice(),
            v = new Float32Array(w * h);
        for (let i = 0; i < v.length; i++) {
            const p = i * 4;
            v[i] = Math.max(peak[p] - avg[p], peak[p + 1] - avg[p + 1], peak[p + 2] - avg[p + 2]);
        }
        for (let y = 1; y < h - 1; y++)
            for (let x = 1; x < w - 1; x++) {
                const i = y * w + x;
                if (v[i] >= o.cutoff) continue;
                let best = o.cutoff - 1;
                for (const step of [1, w, w + 1, w - 1]) {
                    let a = 1,
                        b = 1;
                    while (a <= gap && v[i - step * a] < o.cutoff) a++;
                    while (b <= gap && v[i + step * b] < o.cutoff) b++;
                    if (a + b > gap + 1) continue;
                    const l = i - step * a,
                        r = i + step * b;
                    if (l < 0 || r >= v.length || Math.abs((l % w) - x) > a || Math.abs((r % w) - x) > b)
                        continue;
                    const strength = Math.min(v[l], v[r]);
                    if (strength <= best) continue;
                    best = strength;
                    for (let k = 0; k < 3; k++) {
                        const p = 4 * i + k;
                        out[p] = Math.max(
                            peak[p],
                            peak[p] +
                                (o.fill / 100) *
                                    ((peak[4 * l + k] * b + peak[4 * r + k] * a) / (a + b) - peak[p]),
                        );
                    }
                }
            }
        return out;
    }
    function process(data, w, h, mask, o) {
        const { avg, ref } = data,
            src = bridge(data.peak, avg, w, h, o),
            ground = o.ground === 'Average' ? avg : ref,
            out = new Uint8ClampedArray(src.length);
        const gain = 2 ** (o.ev / 100),
            contrast = 1 + o.contrast / 100,
            sat = o.sat / 100,
            boost = o.boost / 100;
        for (let i = 0; i < w * h; i++) {
            const p = 4 * i,
                x = i % w,
                y = (i / w) | 0;
            const amount = mask ? mask[i] / 255 : 1;
            const gray = src[p] * 0.2126 + src[p + 1] * 0.7152 + src[p + 2] * 0.0722;
            const vign = 1 - (o.vignette / 100) * Math.min(1, 2 * ((x / w - 0.5) ** 2 + (y / h - 0.5) ** 2));
            const delta = Math.max(src[p] - avg[p], src[p + 1] - avg[p + 1], src[p + 2] - avg[p + 2]);
            const factor = o.threshold ? smooth(delta / o.threshold) : 1;
            for (let k = 0; k < 3; k++) {
                const j = p + k;
                let value = avg[j] + (src[j] - avg[j]) * boost * factor;
                if (o.sharp && x && y && x < w - 1 && y < h - 1)
                    value +=
                        (o.sharp / 100) *
                        (src[j] - (src[j - 4] + src[j + 4] + src[j - 4 * w] + src[j + 4 * w]) / 4);
                value = (value - gray) * sat + gray;
                value = (((value - o.black) * gain - 128) * contrast + 128 + (1 - k) * o.warmth) * vign;
                value += o.shadows * (1 - limit(value) / 255) ** 3;
                out[j] = amount * limit(value) + (1 - amount) * ground[j];
            }
            out[p + 3] = 255;
        }
        return out;
    }
    function crop(w, h, o) {
        const width = Math.max(1, Math.min(w, Math.round(o.width))),
            height = Math.max(1, Math.min(h, Math.round(o.height)));
        return {
            width,
            height,
            x: Math.min(w - width, Math.max(0, Math.round(o.x))),
            y: Math.min(h - height, Math.max(0, Math.round(o.y))),
        };
    }
    return { accumulate, weight, bridge, process, crop };
}
if (typeof module !== 'undefined') module.exports = trailEngine();
