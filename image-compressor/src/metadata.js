// Read bounded EXIF segments in memory. Never fetch, log or persist camera data.
globalThis.readPhotoMetadata = async function (file) {
    const v = new DataView(await file.slice(0, 262144).arrayBuffer());
    const result = {};
    const u32 = (i, le = false) => v.getUint32(i, le);
    const text = (i, n) =>
        new TextDecoder()
            .decode(new Uint8Array(v.buffer, i, n))
            .split('\0')[0]
            .trim();
    try {
        if (v.getUint16(0) === 0xffd8) {
            for (let i = 2; i + 4 <= v.byteLength;) {
                const marker = v.getUint16(i),
                    len = v.getUint16(i + 2);
                if (marker === 0xffda || marker === 0xffd9 || len < 2) break;
                if (marker === 0xffe1 && text(i + 4, 6) === 'Exif') {
                    parse(i + 10, i + 2 + len);
                    break;
                }
                i += 2 + len;
            }
        } else if (u32(0) === 0x89504e47 || (text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP')) {
            const webp = text(0, 4) === 'RIFF';
            for (let i = webp ? 12 : 8; i + 8 <= v.byteLength;) {
                const len = u32(i + (webp ? 4 : 0), webp);
                if (text(i + (webp ? 0 : 4), 4) === (webp ? 'EXIF' : 'eXIf')) {
                    const start = i + 8;
                    parse(start + (text(start, 6) === 'Exif' ? 6 : 0), start + len);
                    break;
                }
                i += len + (webp ? 8 + (len % 2) : 12);
            }
        }
    } catch {
        /* Truncated or malformed metadata must not prevent editing. */
    }
    return result;

    function parse(start, end) {
        end = Math.min(end, v.byteLength);
        const le = v.getUint16(start) === 0x4949;
        const short = (i) => v.getUint16(i, le),
            long = (i) => u32(i, le);
        if ((!le && short(start) !== 0x4d4d) || short(start + 2) !== 42) return;
        function directory(offset) {
            const map = new Map(),
                dir = start + offset;
            if (!offset || dir + 2 > end) return map;
            const count = Math.min(short(dir), 512);
            for (let i = 0; i < count; i++) {
                const entry = dir + 2 + i * 12;
                if (entry + 12 > end) break;
                const id = short(entry),
                    type = short(entry + 2),
                    n = long(entry + 4);
                const size = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 10: 8 }[type];
                if (!size || !n || n > (type === 2 ? 2048 : 4)) continue;
                const pos = n * size > 4 ? start + long(entry + 8) : entry + 8;
                if (pos + n * size > end) continue;
                if (type === 2) {
                    map.set(id, text(pos, n));
                    continue;
                }
                const values = [];
                for (let j = 0; j < n; j++) {
                    const k = pos + j * size;
                    const int = type === 10 ? (i) => v.getInt32(i, le) : long;
                    values.push(
                        type === 1
                            ? v.getUint8(k)
                            : type === 3
                              ? short(k)
                              : type === 4
                                ? long(k)
                                : int(k) / int(k + 4),
                    );
                }
                if (values.every(Number.isFinite)) map.set(id, n === 1 ? values[0] : values);
            }
            return map;
        }
        const main = directory(long(start + 4));
        const exif = directory(main.get(0x8769)),
            gps = directory(main.get(0x8825));
        const tags = new Map([...main, ...exif]);
        const rounded = (n) => Number(n.toFixed(3));
        function add(id, label, format = (x) => x) {
            const value = tags.get(id);
            if (value === undefined || value === '' || Array.isArray(value)) return;
            result[label] = typeof value === 'number' ? format(value) : value;
        }
        const fields = {
            0x10e: 'Description',
            0x10f: 'Camera make',
            0x110: 'Camera model',
            0x112: 'Orientation',
            0x131: 'Software',
            0x132: 'Last edited',
            0x13b: 'Artist',
            0x8298: 'Copyright',
            0x9003: 'Date taken',
            0x9004: 'Digitized',
            0x9011: 'Time zone',
            0x8827: 'ISO',
            0xa002: 'EXIF width',
            0xa003: 'EXIF height',
            0xa430: 'Camera owner',
            0xa431: 'Body serial',
            0xa433: 'Lens make',
            0xa434: 'Lens model',
            0xa435: 'Lens serial',
            0xa420: 'Image ID',
        };
        for (const [id, label] of Object.entries(fields)) add(+id, label);
        const shutter = (v) => (v > 0 && v < 0.5 ? '1/' + Math.round(1 / v) + ' s' : rounded(v) + ' s');
        add(0x829a, 'Exposure time', shutter);
        if (!result['Exposure time']) add(0x9201, 'Shutter speed', (n) => shutter(2 ** -n));
        add(0x829d, 'Aperture', (n) => 'f/' + rounded(n));
        if (!result.Aperture) add(0x9202, 'Aperture', (n) => 'f/' + rounded(2 ** (n / 2)));
        add(0x9204, 'Exposure bias', (n) => rounded(n) + ' EV');
        add(0x920a, 'Focal length', (n) => rounded(n) + ' mm');
        add(0xa405, '35 mm equivalent', (n) => (n ? n + ' mm' : 'Unknown'));
        add(0x9209, 'Flash', (n) => (n & 1 ? 'Fired' : 'Did not fire'));
        add(0xa403, 'White balance', (n) => (n ? 'Manual' : 'Auto'));
        add(0xa001, 'Color space', (n) => (n === 1 ? 'sRGB' : n === 65535 ? 'Uncalibrated' : n));
        add(
            0x8822,
            'Exposure program',
            (n) =>
                [
                    'Unknown',
                    'Manual',
                    'Program',
                    'Aperture priority',
                    'Shutter priority',
                    'Creative',
                    'Action',
                    'Portrait',
                    'Landscape',
                ][n] ?? n,
        );
        add(
            0x9207,
            'Metering',
            (n) =>
                ['Unknown', 'Average', 'Center weighted', 'Spot', 'Multi-spot', 'Pattern', 'Partial'][n] ?? n,
        );
        for (const [id, label] of [
            [2, 'Latitude'],
            [4, 'Longitude'],
        ]) {
            const a = gps.get(id),
                ref = gps.get(id - 1);
            if (Array.isArray(a) && a.length === 3 && ['N', 'S', 'E', 'W'].includes(ref))
                result[label] = (a[0] + a[1] / 60 + a[2] / 3600).toFixed(6) + '° ' + ref;
        }
        if (typeof gps.get(6) === 'number')
            result.Altitude = rounded(gps.get(6) * (gps.get(5) === 1 ? -1 : 1)) + ' m';
        if (gps.get(29)) result['GPS date'] = gps.get(29);
    }
};
