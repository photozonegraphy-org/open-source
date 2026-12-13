/*! PhotoZone Graphy EXIF tools | MIT */
(function () {
    'use strict';
    const meta = PhotoZoneMetadata,
        clean = PhotoZoneClean;
    function canvas(w, h) {
        if (!(w > 0 && h > 0 && w <= 16384 && h <= 16384 && w * h <= 40000000))
            throw Error('Rendering supports up to 40 MP and 16,384 pixels per side.');
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }
    async function decode(file, buffer, format) {
        if (format !== 'tiff') return createImageBitmap(file);
        const pages = UTIF.decode(buffer),
            page = pages.find((p) => p.t256 && p.t257);
        if (!page) throw Error('TIFF page not available.');
        const width = page.t256[0],
            height = page.t257[0];
        const c = canvas(width, height);
        UTIF.decodeImage(buffer, page, pages);
        const rgba = UTIF.toRGBA8(page);
        c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
        const o = page.t274?.[0] || 1;
        if (o === 1) return createImageBitmap(c);
        const dst = canvas(o > 4 ? height : width, o > 4 ? width : height),
            ctx = dst.getContext('2d');
        const transforms = {
            2: [-1, 0, 0, 1, width, 0],
            3: [-1, 0, 0, -1, width, height],
            4: [1, 0, 0, -1, 0, height],
            5: [0, 1, 1, 0, 0, 0],
            6: [0, 1, -1, 0, height, 0],
            7: [0, -1, -1, 0, height, width],
            8: [0, -1, 1, 0, 0, width],
        };
        if (transforms[o]) ctx.setTransform(...transforms[o]);
        ctx.drawImage(c, 0, 0);
        return createImageBitmap(dst);
    }
    async function preview(file, buffer, format) {
        const image = await decode(file, buffer, format);
        try {
            const { width, height } = image,
                scale = Math.min(1, 960 / Math.max(width, height));
            const c = canvas(Math.max(1, Math.round(scale * width)), Math.max(1, Math.round(scale * height)));
            c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
            return { width, height, canvas: c };
        } finally {
            image.close();
        }
    }
    async function raster(file, buffer, format, target, quality, matte) {
        const image = await decode(file, buffer, format);
        try {
            const c = canvas(image.width, image.height),
                ctx = c.getContext('2d');
            if (target === 'jpeg') {
                ctx.fillStyle = matte;
                ctx.fillRect(0, 0, c.width, c.height);
            }
            ctx.drawImage(image, 0, 0);
            const mime = 'image/' + target;
            const blob = await new Promise((resolve) => c.toBlob(resolve, mime, quality / 100));
            c.width = 0;
            if (blob?.type !== mime) throw Error('This browser cannot encode ' + target + '. Try PNG.');
            return new Uint8Array(await blob.arrayBuffer());
        } finally {
            image.close();
        }
    }
    function customTags(form) {
        const out = { '0th': {}, Exif: {}, GPS: {} };
        for (const [key, id] of Object.entries({
            artist: 315,
            rights: 33432,
            description: 270,
            make: 271,
            model: 272,
            software: 305,
            lensMake: 42035,
            lens: 42036,
        })) {
            const text = form[key]?.trim();
            if (!text) continue;
            if (!/^[\x20-\x7e]+$/.test(text)) throw Error('Use printable ASCII for JPEG text fields.');
            out[id >= 42035 ? 'Exif' : '0th'][id] = text;
        }
        for (const [k, id, max] of [
            ['iso', 34855, 65535],
            ['aperture', 33437, 999],
            ['focal', 37386, 99999],
        ]) {
            if (!form[k]) continue;
            const n = Number(form[k]),
                scale = k === 'iso' ? 1 : 100;
            if (
                !(n > 0 && n <= max) ||
                Math.abs(n * scale - Math.round(n * scale)) > 1e-7 ||
                Math.round(n * scale) < 1
            )
                throw Error('Invalid ' + k + ' value. Check the range or precision.');
            out.Exif[id] = scale === 1 ? n : [Math.round(n * scale), scale];
        }
        if (form.exposure?.trim()) {
            const t = form.exposure.trim();
            if (!/^(?:\d+(?:\.\d{1,6})?|\d+\/\d+)$/.test(t))
                throw Error('Use an exposure such as 1/250 or 0.004.');
            const rational = t.includes('/') ? t.split('/').map(Number) : [Math.round(Number(t) * 1e6), 1e6];
            if (!rational.every((n) => n >= 1 && n <= 4294967295))
                throw Error('Exposure must be a positive fraction within the EXIF range.');
            out.Exif[33434] = rational;
        }
        if (form.taken)
            out.Exif[36867] =
                form.taken.slice(0, 10).replaceAll('-', ':') + ' ' + form.taken.slice(11, 16) + ':00';
        if (form.lat !== '' || form.lng !== '') {
            const lat = Number(form.lat),
                lng = Number(form.lng);
            if (!form.lat?.trim() || !form.lng?.trim() || !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180))
                throw Error('Enter both coordinates within valid ranges.');
            out.GPS[1] = lat < 0 ? 'S' : 'N';
            out.GPS[2] = piexif.GPSHelper.degToDmsRational(Math.abs(lat));
            out.GPS[3] = lng < 0 ? 'W' : 'E';
            out.GPS[4] = piexif.GPSHelper.degToDmsRational(Math.abs(lng));
        }
        return out;
    }
    function pick(rows, mode, selected, form) {
        const dict = mode === 'write' ? customTags(form) : { '0th': {}, Exif: {}, GPS: {} };
        for (const row of rows) {
            const t = row.write;
            if (!t) continue;
            if (
                (mode === 'keep' && selected.has(row)) ||
                (mode === 'technical' && t.technical) ||
                (mode === 'remove' && !selected.has(row))
            )
                dict[t.group][t.id] = t.value;
        }
        return dict;
    }
    async function extract(file, buffer, data, opts) {
        const { mode, selected, fields, quality, matte } = opts;
        const dict = pick(data.rows, mode, selected, fields);
        const count = Object.values(dict).reduce((n, d) => n + Object.keys(d).length, 0);
        if ((mode === 'keep' || mode === 'write') && !count)
            throw Error('First select a writable EXIF field or enter new tags.');
        if (mode === 'remove' && ![...selected].some((r) => r.write))
            throw Error('Check at least one writable EXIF field to remove.');
        const { format, orientation } = data;
        const native = ['jpeg', 'png', 'webp'].includes(format);
        const target =
            mode !== 'all' ? 'jpeg' : opts.target === 'auto' ? (native ? format : 'png') : opts.target;
        const direct = target === format && native && orientation === 1 && !opts.rebuild;
        const raw = direct
            ? new Uint8Array(buffer)
            : await raster(file, buffer, format, target, quality, matte);
        let bytes = clean.strip(raw);
        if (count) bytes = clean.attachJPEG(bytes, dict);
        const blob = new Blob([bytes], { type: 'image/' + target });
        const check = await meta.read(bytes.buffer);
        const forbidden = [
            'xmp',
            'iptc',
            'icc',
            'thumbnail',
            'photoshop',
            'makerNotes',
            'mpf',
            'pngText',
        ].filter((k) => check[k] && Object.keys(check[k]).length);
        if (
            forbidden.length ||
            (!count && (Object.keys(check.exif || {}).length || Object.keys(check.gps || {}).length))
        )
            throw Error('Verification detected unexpected metadata. Rebuild the pixels or choose PNG.');
        const tags = meta.rowsFor({ exif: check.exif || {}, gps: check.gps || {} });
        const expected = Object.values(dict).flatMap((section) => Object.keys(section).map(Number));
        const blocks = clean.inventory(bytes);
        if (blocks.incomplete || blocks.length !== (count ? 1 : 0) || (count && blocks[0].name !== 'APP1'))
            throw Error('Unexpected metadata block in the new image.');
        if (count && expected.some((id) => !tags.some((tag) => tag.source === 'exif' && tag.id === id)))
            throw Error('Some written tags failed verification. Try fewer tags.');
        const decoded = await createImageBitmap(blob);
        const dimensions = decoded.width + ' × ' + decoded.height;
        decoded.close();
        return { blob, tags, dimensions, direct, extension: target === 'jpeg' ? 'jpg' : target };
    }
    window.PhotoZoneImage = { preview, extract, pick };
})();
