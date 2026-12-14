// PhotoZone Graphy | MIT
(function (root) {
    'use strict';
    const unit = { mm: 1, cm: 10, in: 25.4 };
    const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
    function dimensions(w, h, u, dpi) {
        if (![w, h, dpi].every((x) => Number.isFinite(x) && x > 0) || dpi < 72 || dpi > 1200)
            throw Error('Enter positive dimensions and 72–1200 DPI.');
        if (u === 'px' && (!Number.isInteger(w) || !Number.isInteger(h)))
            throw Error('Pixels must be whole numbers.');
        const factor = u === 'px' ? 25.4 / dpi : unit[u];
        const mm = [w * factor, h * factor],
            px = mm.map((x) => Math.round((x * dpi) / 25.4));
        if (px.some((x) => !x || x > 8000) || px[0] * px[1] > 20000000)
            throw Error('Choose 1–8000 pixels per side, up to 20 MP.');
        return { mm, px, dpi };
    }
    function convert(d, u) {
        return u === 'px' ? d.px : d.mm.map((n) => Number((n / unit[u]).toFixed(5)));
    }
    function match(r, w, h, u, dpi) {
        const a = r.u === 'px' ? [r.w, r.h] : [(r.w * dpi) / 25.4, (r.h * dpi) / 25.4];
        const pair = u === 'px' ? a.map(Math.round) : [r.w, r.h];
        if (r.u === 'px' && u !== 'px') return false;
        return [w, h].every(
            (v, i) => !v || Math.abs(v * (unit[u] || 1) - pair[i]) <= (u === 'px' ? 0 : 0.051),
        );
    }
    // Clamp in source coordinates, including all four corners of a rotated output.
    function crop(iw, ih, w, h, angle, zoom, cx, cy) {
        const rad = (angle * Math.PI) / 180,
            cos = Math.cos(rad),
            sin = Math.sin(rad);
        const bw = Math.abs(w * cos) + Math.abs(h * sin),
            bh = Math.abs(w * sin) + Math.abs(h * cos);
        const min = Math.max(bw / iw, bh / ih),
            scale = min * zoom;
        const dx = bw / (2 * scale),
            dy = bh / (2 * scale);
        return { scale, rad, cos, sin, min, x: clamp(cx, dx, iw - dx), y: clamp(cy, dy, ih - dy), dx, dy };
    }
    function sheet(d, W, H, gap, margin, count) {
        const [w, h] = d.mm;
        const cols = Math.floor((W - 2 * margin + gap) / (w + gap) + 1e-9),
            rows = Math.floor((H - 2 * margin + gap) / (h + gap) + 1e-9);
        if (cols < 1 || rows < 1) throw Error('Photo does not fit. Choose larger paper or smaller margins.');
        const n = Math.min(count, cols * rows),
            nx = Math.min(cols, n),
            ny = Math.ceil(n / cols);
        return Array.from({ length: n }, (_, i) => [
            (W - nx * w - (nx - 1) * gap) / 2 + (i % cols) * (w + gap),
            (H - ny * h - (ny - 1) * gap) / 2 + Math.floor(i / cols) * (h + gap),
        ]);
    }
    async function compress(high, limit, attempt) {
        let file = await attempt(high),
            quality = high;
        if (!limit || file.size <= limit) return { file, quality };
        let lo = Math.min(20, high),
            hi = high - 1;
        const min = await attempt(lo);
        if (min.size > limit) return { file: min, quality: lo };
        file = min;
        quality = lo;
        while (lo <= hi) {
            const q = Math.floor((lo + hi) / 2),
                candidate = await attempt(q);
            if (candidate.size <= limit) {
                file = candidate;
                quality = q;
                lo = q + 1;
            } else hi = q - 1;
        }
        return { file, quality };
    }
    function density(bytes, dpi, jpeg) {
        const pair = (n) => [n >> 8, n & 255];
        if (jpeg) {
            const jfif = [255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, ...pair(dpi), ...pair(dpi), 0, 0];
            if (
                bytes[2] === 255 &&
                bytes[3] === 224 &&
                String.fromCharCode(...bytes.slice(6, 10)) === 'JFIF'
            ) {
                bytes.set([1, ...pair(dpi), ...pair(dpi)], 13);
                return bytes;
            }
            const out = new Uint8Array(bytes.length + jfif.length);
            out.set([255, 216, ...jfif]);
            out.set(bytes.subarray(2), 2 + jfif.length);
            return out;
        }
        const ppm = Math.round(dpi / 0.0254),
            part = new Uint8Array(21),
            v = new DataView(part.buffer);
        v.setUint32(0, 9);
        part.set([112, 72, 89, 115], 4);
        v.setUint32(8, ppm);
        v.setUint32(12, ppm);
        part[16] = 1;
        let crc = -1;
        for (const n of part.subarray(4, 17)) {
            crc ^= n;
            for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
        }
        v.setUint32(17, ~crc);
        const chunks = [bytes.subarray(0, 33), part];
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
        for (let p = 33; p < bytes.length;) {
            const end = p + view.getUint32(p) + 12;
            if (String.fromCharCode(...bytes.slice(p + 4, p + 8)) !== 'pHYs')
                chunks.push(bytes.subarray(p, end));
            p = end;
        }
        const out = new Uint8Array(chunks.reduce((n, b) => n + b.length, 0));
        let i = 0;
        for (const b of chunks) {
            out.set(b, i);
            i += b.length;
        }
        return out;
    }
    const api = { dimensions, convert, match, crop, sheet, compress, density, clamp };
    if (typeof module === 'object') module.exports = api;
    else root.PhotoSizing = api;
})(globalThis);
