// PhotoZone Graphy JPEG metadata reader. Only inspect the first 256 KiB.
window.readPhotoMetadata = async function (file) {
    const view = new DataView(await file.slice(0, 262144).arrayBuffer());
    if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return {};
    for (let index = 2; index + 4 < view.byteLength;) {
        const marker = view.getUint16(index);
        if (marker === 0xffda || marker === 0xffd9) break;
        if (marker === 0xffe1) {
            const result = parseExif(view, index + 4);
            if (Object.keys(result).length) return result;
        }
        index += 2 + view.getUint16(index + 2);
    }
    return {};
    function parseExif(view, start) {
        const result = {};
        try {
            const sig = String.fromCharCode(
                view.getUint8(start),
                view.getUint8(start + 1),
                view.getUint8(start + 2),
                view.getUint8(start + 3),
            );
            if (sig !== 'Exif') return result;
            const tiffStart = start + 6;
            const little = view.getUint16(tiffStart) === 0x4949;
            const ifdOffset = view.getUint32(tiffStart + 4, little);
            const numEntries = view.getUint16(tiffStart + ifdOffset, little);
            const TAGS = {
                0x010f: 'Camera Make',
                0x0110: 'Camera Model',
                0x0112: 'Orientation',
                0x8769: 'ExifIFD',
                0x9003: 'Date Taken',
                0x8827: 'ISO',
                0x9201: 'Shutter Speed',
                0x9202: 'Aperture',
                0x920a: 'Focal Length',
                0xa434: 'Lens Model',
            };
            for (let i = 0; i < numEntries; i++) {
                const entryOffset = tiffStart + ifdOffset + 2 + i * 12;
                const tag = view.getUint16(entryOffset, little);
                const type = view.getUint16(entryOffset + 2, little);
                const count = view.getUint32(entryOffset + 4, little);
                const valOffset = entryOffset + 8;
                if (!TAGS[tag]) continue;
                if (TAGS[tag] === 'ExifIFD') {
                    const subOff = view.getUint32(valOffset, little);
                    const subNum = view.getUint16(tiffStart + subOff, little);
                    const SUB = {
                        0x8827: 'ISO',
                        0x9003: 'Date Taken',
                        0x9201: 'Shutter Speed',
                        0x9202: 'Aperture',
                        0x920a: 'Focal Length',
                        0xa434: 'Lens Model',
                    };
                    for (let j = 0; j < subNum; j++) {
                        const se = tiffStart + subOff + 2 + j * 12;
                        const stag = view.getUint16(se, little);
                        if (!SUB[stag]) continue;
                        const sv = readTagValue(
                            view,
                            view.getUint16(se + 2, little),
                            view.getUint32(se + 4, little),
                            se + 8,
                            tiffStart,
                            little,
                        );
                        if (sv !== null) result[SUB[stag]] = formatExifVal(SUB[stag], sv);
                    }
                    continue;
                }
                const val = readTagValue(view, type, count, valOffset, tiffStart, little);
                if (val !== null) result[TAGS[tag]] = formatExifVal(TAGS[tag], val);
            }
        } catch (e) {}
        return result;
    }
    function readTagValue(view, type, count, offset, tiffStart, little) {
        try {
            if (type === 2) {
                const dataOffset = count > 4 ? view.getUint32(offset, little) + tiffStart : offset;
                let str = '';
                for (let i = 0; i < count - 1; i++) str += String.fromCharCode(view.getUint8(dataOffset + i));
                return str.trim() || null;
            }
            if (type === 3) return view.getUint16(offset, little);
            if (type === 4) return view.getUint32(offset, little);
            if (type === 5) {
                const off = view.getUint32(offset, little) + tiffStart;
                const num = view.getUint32(off, little),
                    den = view.getUint32(off + 4, little);
                return den !== 0 ? num / den : null;
            }
            if (type === 10) {
                const off = view.getUint32(offset, little) + tiffStart;
                const num = view.getInt32(off, little),
                    den = view.getInt32(off + 4, little);
                return den !== 0 ? num / den : null;
            }
        } catch (e) {}
        return null;
    }
    function formatExifVal(name, val) {
        if (name === 'Shutter Speed') {
            const v = 2 ** -val;
            return v < 1 ? '1/' + Math.round(1 / v) + 's' : v.toFixed(1) + 's';
        }
        if (name === 'Aperture') return 'f/' + (2 ** (val / 2)).toFixed(1);
        if (name === 'Focal Length') return val.toFixed(1) + ' mm';
        if (name === 'ISO') return String(val);
        if (typeof val === 'number') return val.toFixed(2);
        return String(val);
    }
};
