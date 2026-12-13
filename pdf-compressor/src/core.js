/*! PhotoZone Graphy | MIT */
(function (root) {
    'use strict';
    function pages(text, total) {
        if (!text.trim()) return Array.from({ length: total }, (_, i) => i + 1);
        const set = new Set();
        for (const token of text.replace(/[–—]/g, '-').split(',')) {
            const match = token.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
            if (!match) throw Error('Use page numbers or ranges like 1-3, 5.');
            const a = +match[1],
                b = +(match[2] || match[1]);
            if (a < 1 || b < a || b > total) throw Error('Page range must be between 1 and ' + total + '.');
            for (let i = a; i <= b; i++) set.add(i);
        }
        return [...set];
    }
    function size(n) {
        if (n < 1000) return n + ' B';
        return n >= 1000000 ? (n / 1000000).toFixed(2) + ' MB' : (n / 1000).toFixed(1) + ' KB';
    }
    function trial(settings, fraction) {
        const scaled = (hi, lo) => Math.round(Math.min(hi, lo) + (hi - Math.min(hi, lo)) * fraction);
        return {
            ...settings,
            quality: scaled(settings.quality, settings.floor),
            edge: scaled(settings.edge, Math.max(settings.minimum, 640)),
            dpi: scaled(settings.dpi, 72),
        };
    }
    async function choose(settings, attempt) {
        const goal = settings.target;
        let best = null,
            lo = 0,
            hi = 1;
        async function check(fraction) {
            const opts = trial(settings, fraction),
                result = await attempt(opts);
            result.used = opts;
            const hit = goal > 0 && result.bytes.length <= goal;
            if (
                !best ||
                (hit && (best.bytes.length > goal || fraction > best.fraction)) ||
                (!hit && result.bytes.length < best.bytes.length)
            ) {
                best = { ...result, fraction };
            }
            return hit;
        }
        if ((await check(1)) || !goal || settings.mode === 'lossless') return best;
        if (!(await check(0))) return best;
        for (let round = 0; round < 3; round++) {
            const mid = (hi + lo) / 2;
            if (await check(mid)) lo = mid;
            else hi = mid;
        }
        return best;
    }
    function processPixels(d, w, h, opts) {
        const { tone, brightness, contrast, threshold, clean, sharpness } = opts;
        const out = tone === 'binary' ? new Uint8Array(Math.ceil(w / 8) * h) : null;
        const original = sharpness ? d.slice() : null;
        const channel = (value) =>
            Math.min(255, Math.max(0, ((value - 128) * contrast) / 100 + 128 + brightness));
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const p = 4 * (w * y + x);
                let r = d[p],
                    g = d[p + 1],
                    b = d[p + 2];
                if (original && x && x < w - 1 && y && y < h - 1) {
                    for (let j = p; j < p + 3; j++) {
                        const edge =
                            4 * original[j] -
                            original[j - 4] -
                            original[j + 4] -
                            original[j - w * 4] -
                            original[j + w * 4];
                        d[j] = original[j] + (edge * sharpness) / 150;
                    }
                    r = d[p];
                    g = d[p + 1];
                    b = d[p + 2];
                }
                const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                if (clean && l > 255 - clean) r = g = b = 255;
                else if (tone === 'gray' || out) r = g = b = l;
                else if (tone === 'sepia') {
                    r = l * 1.08 + 16;
                    g = l * 0.98 + 8;
                    b = l * 0.82;
                } else if (tone === 'invert') {
                    r = 255 - r;
                    g = 255 - g;
                    b = 255 - b;
                }
                if (out) {
                    const white = channel(r) >= threshold;
                    if (white) out[y * Math.ceil(w / 8) + (x >> 3)] |= 128 >> (x % 8);
                    d[p] = d[p + 1] = d[p + 2] = white ? 255 : 0;
                } else {
                    d[p] = channel(r);
                    d[p + 1] = channel(g);
                    d[p + 2] = channel(b);
                }
            }
        return out;
    }
    const api = { pages, size, trial, choose, processPixels };
    if (typeof module === 'object') module.exports = api;
    else root.PZPDFTools = api;
})(globalThis);
