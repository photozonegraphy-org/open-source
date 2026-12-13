// PhotoZone Graphy · MIT
function paletteEngine() {
    const clamp = (x) => Math.max(0, Math.min(255, Math.round(x)));
    const hex = (rgb) =>
        '#' +
        rgb
            .slice(0, 3)
            .map((v) => clamp(v).toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase();
    const linear = Array.from({ length: 256 }, (_, i) =>
        i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
    );
    function lab([r, g, b]) {
        r = linear[r];
        g = linear[g];
        b = linear[b];
        const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
            m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
            s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
        return [
            0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
        ];
    }
    const dist = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
    function hsl(r, g, b) {
        const hi = Math.max(r, g, b),
            lo = Math.min(r, g, b),
            d = hi - lo,
            l = (hi + lo) / 510;
        return [
            d
                ? ((hi === r ? (g - b) / d : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360
                : 0,
            d ? d / (255 - Math.abs(hi + lo - 255)) : 0,
            l,
        ];
    }
    const lum = ([r, g, b]) => 0.2126 * linear[r] + 0.7152 * linear[g] + 0.0722 * linear[b];
    const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    function describe(rgb, names) {
        const [r, g, b] = rgb,
            [h, s, l] = hsl(...rgb),
            [L, A, B] = lab(rgb),
            m = Math.max(...rgb),
            ch = Math.hypot(A, B);
        let name = '',
            best = Infinity;
        for (const [n, x] of Object.entries(names)) {
            const d = dist(lab(x), [L, A, B]);
            if (d < best) {
                best = d;
                name = n;
            }
        }
        return {
            HEX: hex(rgb),
            RGB: 'rgb(' + rgb.join(', ') + ')',
            HSL: 'hsl(' + h.toFixed(1) + ' ' + (s * 100).toFixed(1) + '% ' + (l * 100).toFixed(1) + '%)',
            HSV: [
                h.toFixed(1) + '°',
                Math.round(m ? ((m - Math.min(...rgb)) * 100) / m : 0) + '%',
                Math.round(m / 2.55) + '%',
            ].join(' '),
            OKLab: 'oklab(' + [L, A, B].map((x) => x.toFixed(4)).join(' ') + ')',
            OKLCH:
                'oklch(' +
                L.toFixed(4) +
                ' ' +
                ch.toFixed(4) +
                ' ' +
                (ch < 0.00001 ? 'none' : (((Math.atan2(B, A) * 180) / Math.PI + 360) % 360).toFixed(2)) +
                ')',
            CMYK: [...rgb.map((x) => (m ? 1 - x / m : 0)), 1 - m / 255]
                .map((x) => Math.round(x * 100) + '%')
                .join(' '),
            name,
            delta: Math.sqrt(best),
            luminance: lum(rgb),
        };
    }
    // All eligible pixels contribute to histograms. Quantize only the clustering input.
    function analyze(data, width, { x, y, w, h }, { count, alpha, bits, mode }) {
        const hist = Array.from({ length: 6 }, (_, i) => new Uint32Array(i === 4 ? 72 : 256)),
            bins = new Map(),
            sum = [0, 0, 0];
        const exact = mode === 'exact';
        const counts = exact ? new Uint32Array(1 << 24) : null,
            seen = new Uint8Array(1 << 21);
        let unique = 0;
        let total = 0,
            neutral = 0,
            weight = 0,
            shift = 8 - bits;
        for (let j = y; j < y + h; j++)
            for (let i = (j * width + x) * 4, end = i + w * 4; i < end; i += 4) {
                const a = data[i + 3];
                if (!a || a < alpha) continue;
                const r = data[i],
                    g = data[i + 1],
                    b = data[i + 2],
                    gray = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
                total++;
                weight += a;
                sum[0] += r * a;
                sum[1] += g * a;
                sum[2] += b * a;
                hist[0][r]++;
                hist[1][g]++;
                hist[2][b]++;
                hist[3][gray]++;
                hist[5][a]++;
                if (r === g && g === b) neutral++;
                else hist[4][Math.floor(hsl(r, g, b)[0] / 5)]++;
                const packed = (r << 16) | (g << 8) | b,
                    flag = 1 << (packed & 7);
                if (!(seen[packed >> 3] & flag)) {
                    unique++;
                    seen[packed >> 3] |= flag;
                }
                if (exact) {
                    counts[packed]++;
                    continue;
                }
                const k = ((r >> shift) << 16) | ((g >> shift) << 8) | (b >> shift);
                let p = bins.get(k);
                if (!p) {
                    p = { rgb: [r, g, b], weight: 0, n: 0, sum: [0, 0, 0] };
                    bins.set(k, p);
                }
                p.n++;
                p.weight += a;
                p.sum[0] += r * a;
                p.sum[1] += g * a;
                p.sum[2] += b * a;
            }
        const pts = [...bins.values()].sort((a, b) => b.weight - a.weight);
        const stats = {
            hist,
            total,
            neutral,
            unique,
            exact,
            bins: pts.length,
            average: sum.map((x) => Math.round(x / (weight || 1))),
            colors: [],
        };
        if (!total) return stats;
        if (exact) {
            const top = stats.colors;
            for (let i = 0; i < counts.length; i++) {
                const n = counts[i];
                if (!n || (top.length === count && n <= top[count - 1].pixels)) continue;
                top.push({ rgb: [i >> 16, (i >> 8) & 255, i & 255], pixels: n, share: n / total });
                top.sort((a, b) => b.pixels - a.pixels);
                if (top.length > count) top.pop();
            }
            return stats;
        }
        for (const p of pts) {
            p.lab = lab(p.sum.map((x) => Math.round(x / p.weight)));
            p.min = Infinity;
        }
        let centers = [pts[0].lab];
        while (centers.length < Math.min(count, pts.length)) {
            let best = 0,
                next;
            for (const p of pts) {
                p.min = Math.min(p.min, dist(p.lab, centers.at(-1)));
                const score =
                    p.min *
                    (mode === 'accent' ? 1 + 10 * Math.hypot(p.lab[1], p.lab[2]) : Math.sqrt(p.weight));
                if (score > best) {
                    best = score;
                    next = p.lab;
                }
            }
            if (!next) break;
            centers.push(next);
        }
        for (let iter = 0; iter < 12; iter++) {
            const groups = centers.map(() => ({ sum: [0, 0, 0], weight: 0, n: 0, closest: Infinity }));
            let changed = false;
            for (const p of pts) {
                let id = 0,
                    d = Infinity;
                for (let i = 0; i < centers.length; i++) {
                    const diff = dist(centers[i], p.lab);
                    if (diff < d) {
                        d = diff;
                        id = i;
                    }
                }
                if (p.id !== id) changed = true;
                p.id = id;
                const g = groups[id];
                g.n += p.n;
                g.weight += p.weight;
                for (let c = 0; c < 3; c++) g.sum[c] += p.lab[c] * p.weight;
            }
            centers = groups.map((g, i) => (g.weight ? g.sum.map((x) => x / g.weight) : centers[i]));
            if (!changed || iter === 11) {
                for (const p of pts) {
                    const g = groups[p.id],
                        d = dist(lab(p.rgb), centers[p.id]);
                    if (d < g.closest) {
                        g.closest = d;
                        g.rgb = p.rgb;
                    }
                }
                stats.colors = groups
                    .filter((g) => g.n)
                    .map((g) => ({ rgb: g.rgb, pixels: g.n, share: g.n / total }))
                    .sort((a, b) => b.pixels - a.pixels);
                break;
            }
        }
        return stats;
    }
    function render(data, width, height, edits, fx, mask = false, cache = null) {
        const result = data.slice();
        let matched = 0;
        for (const edit of edits) {
            const {
                    from,
                    to,
                    rect: { x, y, w, h },
                    seed,
                    tolerance,
                    softness,
                    amount,
                    style,
                } = edit,
                ref = lab(from);
            const key = cache && JSON.stringify([from, edit.rect, seed, tolerance, softness]);
            let weights = cache?.get(key);
            if (!weights) {
                weights = new Uint8Array(w * h);
                for (let j = 0; j < h; j++)
                    for (let k = 0; k < w; k++) {
                        const i = ((j + y) * width + x + k) * 4;
                        if (!data[i + 3]) continue;
                        const r = data[i],
                            g = data[i + 1],
                            b = data[i + 2];
                        if (r === from[0] && g === from[1] && b === from[2]) weights[j * w + k] = 255;
                        else if (tolerance) {
                            const d = (Math.sqrt(dist(lab([r, g, b]), ref)) * 100) / tolerance;
                            if (d <= 1)
                                weights[j * w + k] = softness ? clamp((255 * (1 - d) * 100) / softness) : 255;
                        }
                    }
                if (seed) {
                    const q = new Int32Array(w * h);
                    let head = 0,
                        tail = 0;
                    function visit(k) {
                        if (weights[k]) {
                            weights[k] = 0;
                            q[tail++] = k;
                        }
                    }
                    const original = weights.slice();
                    if (seed.x >= x && seed.x < x + w && seed.y >= y && seed.y < y + h)
                        visit((seed.y - y) * w + seed.x - x);
                    while (head < tail) {
                        const k = q[head++];
                        if (k % w) visit(k - 1);
                        if (k % w < w - 1) visit(k + 1);
                        if (k >= w) visit(k - w);
                        if (k < w * (h - 1)) visit(k + w);
                    }
                    weights.fill(0);
                    for (let i = 0; i < tail; i++) weights[q[i]] = original[q[i]];
                }
                if (cache) {
                    if (cache.size >= 8) cache.delete(cache.keys().next().value);
                    cache.set(key, weights);
                }
            }
            matched = 0;
            if (mask && edit === edits.at(-1)) {
                for (let i = 0; i < data.length; i += 4) result[i] = result[i + 1] = result[i + 2] = 0;
            }
            for (let k = 0; k < weights.length; k++) {
                if (!weights[k]) continue;
                matched++;
                const i = ((y + Math.floor(k / w)) * width + x + (k % w)) * 4,
                    mix = ((weights[k] / 255) * amount) / 100;
                for (let c = 0; c < 3; c++) {
                    const target = style === 'flat' ? to[c] : to[c] + data[i + c] - from[c];
                    result[i + c] =
                        mask && edit === edits.at(-1)
                            ? weights[k]
                            : result[i + c] + (clamp(target) - result[i + c]) * mix;
                }
            }
        }
        if (!mask)
            for (let i = 0; i < result.length; i += 4) {
                let r = result[i],
                    g = result[i + 1],
                    b = result[i + 2],
                    l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                for (let c = 0; c < 3; c++) {
                    let v = l + ((result[i + c] - l) * fx.saturation) / 100;
                    v = ((v - 128) * fx.contrast) / 100 + 128 + fx.brightness + (1 - c) * fx.temperature;
                    if (fx.invert) v = 255 - v;
                    if (fx.levels < 256)
                        v = (Math.round((v * (fx.levels - 1)) / 255) * 255) / (fx.levels - 1);
                    result[i + c] = v;
                }
            }
        return { result, matched };
    }
    return { analyze, render, describe, hex, contrast, hsl, lab, dist, lum };
}
if (typeof module === 'object') module.exports = paletteEngine();
