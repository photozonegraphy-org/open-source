'use strict';
function seamColor() {
    function apply(d, w, h, o) {
        const gain = (o.bright * o.contrast * (100 - o.fade)) / 1e6,
            base = (128 - o.contrast * 1.28) * (1 - o.fade / 100) + o.fade * 1.65,
            sat = o.saturation / 100;
        let seed = 5;
        for (let y = 0; y < h; y++) {
            const yy = ((y + 0.5) / h - 0.5) ** 2;
            for (let x = 0; x < w; x++) {
                const p = 4 * (y * w + x),
                    r = d[p],
                    g = d[p + 1],
                    b = d[p + 2];
                const l = r * 0.2126 + g * 0.7152 + b * 0.0722;
                const lift = o.shadows * (1 - l / 255) ** 2 + o.highlights * (l / 255) ** 2;
                const vig = o.vignette ? 1 - o.vignette * 0.02 * (yy + ((x + 0.5) / w - 0.5) ** 2) : 1;
                const noise = o.grain
                    ? (((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296 - 0.5) *
                      o.grain
                    : 0;
                const offset = base + l * (1 - sat) * gain + lift;
                d[p] = (r * gain * sat + offset + o.warmth) * vig + noise;
                d[p + 1] = (g * gain * sat + offset + o.tint) * vig + noise;
                d[p + 2] = (b * gain * sat + offset - o.warmth) * vig + noise;
            }
        }
        return d;
    }
    function stats(d) {
        const bins = Array.from({ length: 4 }, () => new Uint32Array(256)),
            palette = new Map();
        let count = 0,
            total = 0;
        for (let p = 0; p < d.length; p += 4) {
            if (!d[p + 3]) continue;
            const l = Math.round(d[p] * 0.2126 + d[p + 1] * 0.7152 + d[p + 2] * 0.0722);
            bins[0][l]++;
            total += l;
            count++;
            const key = (d[p] >> 5) * 64 + (d[p + 1] >> 5) * 8 + (d[p + 2] >> 5);
            let entry = palette.get(key);
            if (!entry) {
                entry = [0, 0, 0, 0];
                palette.set(key, entry);
            }
            for (let k = 0; k < 3; k++) {
                bins[k + 1][d[p + k]]++;
                entry[k] += d[p + k];
            }
            entry[3]++;
        }
        const colors = [...palette.values()]
            .sort((a, b) => b[3] - a[3])
            .slice(0, 8)
            .map((a) => ({
                hex:
                    '#' +
                    a
                        .slice(0, 3)
                        .map((v) =>
                            Math.round(v / a[3])
                                .toString(16)
                                .padStart(2, '0'),
                        )
                        .join(''),
                percent: +((100 * a[3]) / count).toFixed(2),
            }));
        return { bins, colors, count, mean: count ? Math.round(total / count) : 0 };
    }
    return { apply, stats };
}
if (typeof module !== 'undefined') module.exports = seamColor();
