/*! PhotoZone Graphy EXIF tools | MIT */
(function (root) {
    'use strict';
    function guard(ok) {
        if (!ok) throw Error('Incomplete or unsupported image structure. Choose a new output format.');
    }
    const bytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
    const name = (b, i) => String.fromCharCode(...b.subarray(i, i + 4));
    function type(b) {
        if (b[0] === 255 && b[1] === 216) return 'jpeg';
        if (name(b, 0) === '\x89PNG') return 'png';
        if (name(b, 0) === 'RIFF' && name(b, 8) === 'WEBP') return 'webp';
        if (['II*\0', 'MM\0*'].includes(name(b, 0))) return 'tiff';
        if (name(b, 0) === 'GIF8') return 'gif';
        if (name(b, 4) === 'ftyp') return ['avif', 'avis'].includes(name(b, 8)) ? 'avif' : 'heif';
        if ((b[0] === 255 && b[1] === 10) || name(b, 4) === 'JXL ') return 'jxl';
        throw Error('Unrecognized image type.');
    }
    function concat(parts) {
        const out = new Uint8Array(parts.reduce((n, a) => n + a.length, 0));
        let pos = 0;
        for (const piece of parts) {
            out.set(piece, pos);
            pos += piece.length;
        }
        return out;
    }
    // Keep only image coding segments, including subsequent progressive scans.
    function jpeg(b, v, record, inspect) {
        const parts = [b.subarray(0, 2)];
        let i = 2,
            scans = 0;
        while (i < b.length) {
            guard(b[i++] === 255);
            while (b[i] === 255) i++;
            const marker = b[i++],
                start = i - 2;
            if (marker === 217) {
                guard(scans > 0);
                parts.push(b.subarray(start, i));
                record('Trailing data', i, b.length);
                return inspect ? null : concat(parts);
            }
            const len = v.getUint16(i);
            guard(len >= 2 && i + len <= b.length);
            i += len;
            if (marker === 254 || (marker >= 224 && marker <= 239)) {
                const tag = marker === 254 ? 'JPEG comment' : 'APP' + (marker - 224);
                record(tag, start + 4, i);
                continue;
            }
            guard([192, 193, 194, 196, 219, 221, 218].includes(marker));
            parts.push(b.subarray(start, i));
            if (marker !== 218) continue;
            scans++;
            const data = i;
            while (i < b.length) {
                if (b[i] !== 255) {
                    i++;
                    continue;
                }
                const next = b[i + 1];
                if (next === 0 || (next >= 208 && next <= 215)) {
                    i += 2;
                    continue;
                }
                if (next === 255) {
                    i++;
                    continue;
                }
                break;
            }
            parts.push(b.subarray(data, i));
        }
        guard(false);
    }
    function png(b, v, record, inspect) {
        let i = 8;
        const parts = [b.subarray(0, i)];
        while (i + 12 <= b.length) {
            const size = v.getUint32(i),
                id = name(b, i + 4),
                end = i + 12 + size;
            guard(end <= b.length);
            if (['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'acTL', 'fcTL', 'fdAT'].includes(id))
                parts.push(b.subarray(i, end));
            else {
                guard((b[i + 4] & 32) !== 0);
                record(id, i + 8, end - 4);
            }
            if (id === 'IEND') {
                guard(size === 0);
                record('Trailing data', end, b.length);
                return inspect ? null : concat(parts);
            }
            i = end;
        }
        guard(false);
    }
    function webp(b, v, record, inspect) {
        const end = 8 + v.getUint32(4, true);
        guard(end <= b.length);
        const parts = [b.slice(0, 12)];
        let i = 12;
        while (i + 8 <= end) {
            const size = v.getUint32(i + 4, true),
                id = name(b, i),
                next = i + 8 + size;
            guard(next <= end);
            if (['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ANIM', 'ANMF'].includes(id)) {
                if (inspect) {
                    i = next + (size % 2);
                    continue;
                }
                const part = b.slice(i, next);
                if (id === 'VP8X') {
                    guard(size === 10);
                    part[8] &= 0x12;
                    part.fill(0, 9, 12);
                }
                if (id === 'ANMF') {
                    let j = i + 24;
                    while (j + 8 <= next) {
                        guard(['ALPH', 'VP8 ', 'VP8L'].includes(name(b, j)));
                        const n = v.getUint32(j + 4, true);
                        j += 8 + n + (n % 2);
                    }
                    guard(j === next);
                }
                parts.push(part);
                if (size % 2) parts.push(new Uint8Array(1));
            } else record(id, i + 8, next);
            i = next + (size % 2);
        }
        guard(i === end);
        record('Trailing data', end, b.length);
        if (inspect) return null;
        const out = concat(parts);
        new DataView(out.buffer).setUint32(4, out.length - 8, true);
        return out;
    }
    function strip(b, record = () => {}, inspect = false) {
        const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
        const clean = { jpeg, png, webp }[type(b)];
        guard(clean);
        return clean(b, v, record, inspect);
    }
    // Rebuild a single IFD tree from supported user-approved tags. Never copy original APP segments.
    function attachJPEG(b, dict) {
        const payload = bytes(root.piexif.dump(dict));
        if (payload.length > 65533) throw Error('Selected JPEG tags exceed the EXIF segment limit.');
        const length = payload.length + 2;
        return concat([
            b.subarray(0, 2),
            new Uint8Array([255, 225, length >> 8, length & 255]),
            payload,
            b.subarray(2),
        ]);
    }
    function inventory(b) {
        const blocks = [];
        if (!['jpeg', 'png', 'webp'].includes(type(b))) return blocks;
        try {
            strip(
                b,
                (name, start, end) => {
                    if (end <= start) return;
                    if (blocks.length >= 4096) throw Error('Block limit reached');
                    const data = b.subarray(start, end);
                    blocks.push({ name, start, data });
                },
                true,
            );
        } catch {
            blocks.incomplete = true;
        }
        return blocks;
    }
    const api = { type, strip, attachJPEG, inventory };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.PhotoZoneClean = api;
})(globalThis);
