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

    const formats = {
        PNG: ['png', 'image/png', 'Lossless · alpha'],
        JPEG: ['jpg', 'image/jpeg', 'Photo · matte'],
        WEBP: ['webp', 'image/webp', 'Web · alpha'],
        AVIF: ['avif', 'image/avif', 'Compact · alpha'],
        JXL: ['jxl', 'image/jxl', 'JPEG XL'],
        JP2: ['jp2', 'image/jp2', 'JPEG 2000'],
        TIFF: ['tif', 'image/tiff', 'Print · single image'],
        GIF: ['gif', 'image/gif', 'Static · 256 colors'],
        BMP: ['bmp', 'image/bmp', 'Bitmap · matte'],
        ICO: ['ico', 'image/x-icon', 'Square icon'],
        TGA: ['tga', 'image/x-tga', 'Targa'],
        QOI: ['qoi', 'image/qoi', 'Quite OK Image'],
        PPM: ['ppm', 'image/x-portable-pixmap', 'RGB · matte'],
        PGM: ['pgm', 'image/x-portable-graymap', 'Grayscale'],
        PAM: ['pam', 'image/x-portable-arbitrarymap', 'Portable arbitrary map'],
        PCX: ['pcx', 'image/x-pcx', 'Paintbrush · matte'],
        PDF: ['pdf', 'application/pdf', 'Single image per PDF'],
    };
    const raw =
        'CR2 ARW NEF DNG CR3 CRW NRW RAF ORF RW2 PEF SRW RAW RWL DCR KDC MRW ERF MEF MOS 3FR IIQ X3F'.split(
            ' ',
        );
    const advanced = 'HEIC HEIF TIFF PSD JXL JP2 TGA QOI PPM PGM PAM PCX DDS ICO AVIF'.split(' ');
    const native = ['PNG', 'JPEG', 'WEBP', 'GIF', 'BMP'];
    function input(name) {
        const ext = name.split('.').pop().toUpperCase();
        const fmt =
            { JPG: 'JPEG', JPE: 'JPEG', JFIF: 'JPEG', TIF: 'TIFF', HIF: 'HEIF', JPF: 'JP2' }[ext] || ext;
        if (![...raw, ...advanced, ...native, 'SVG', 'PDF'].includes(fmt))
            throw Error('Unsupported input extension.');
        return fmt;
    }
    function dimensions(width, height, o) {
        if (o.turn % 180) [width, height] = [height, width];
        let w = width,
            h = height;
        const fit = o.format === 'ICO' ? 'icon' : o.fit;
        if (fit === 'icon') {
            w = h = o.icon;
        }
        if (fit === 'scale') {
            w = Math.round((width * o.scale) / 100);
            h = Math.round((height * o.scale) / 100);
        }
        if (fit === 'fit') {
            const ratio = Math.min(o.width / width, o.height / height, o.enlarge ? Infinity : 1);
            w = Math.round(width * ratio);
            h = Math.round(height * ratio);
        }
        if (fit === 'cover' || fit === 'contain') {
            w = o.width;
            h = o.height;
        }
        check(w, h);
        const scale = fit === 'cover' ? Math.max(w / width, h / height) : Math.min(w / width, h / height);
        return { w, h, dw: width * scale, dh: height * scale };
    }
    function check(w, h) {
        if (
            !Number.isInteger(w) ||
            !Number.isInteger(h) ||
            w < 1 ||
            h < 1 ||
            w * h > 40000000 ||
            Math.max(w, h) > 16384
        )
            throw Error(
                'Image dimensions must be positive and within 40 MP and 16,384 px per side. Reduce size or DPI.',
            );
    }
    function signature(format, b) {
        const s = String.fromCharCode(...b.slice(0, 32)),
            is = (...bytes) => bytes.every((v, i) => b[i] === v);
        switch (format) {
            case 'JPEG':
                return is(255, 216, 255);
            case 'PNG':
                return is(137, 80, 78, 71, 13, 10, 26, 10);
            case 'WEBP':
                return s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP';
            case 'TIFF':
                return is(73, 73, 42, 0) || is(77, 77, 0, 42);
            case 'AVIF':
                return s.slice(4, 8) === 'ftyp' && s.includes('avif');
            case 'HEIC':
            case 'HEIF':
                return s.slice(4, 8) === 'ftyp' && /heic|mif1|heix|hevc|msf1/.test(s);
            case 'JXL':
                return is(255, 10) || s.slice(4, 8) === 'JXL ';
            case 'JP2':
                return is(0, 0, 0, 12, 106, 80, 32, 32);
            case 'PCX':
                return is(10) && b[2] === 1;
            case 'ICO':
                return is(0, 0, 1, 0);
            case 'GIF':
                return /^GIF8[79]a/.test(s);
            case 'PDF':
                return s.startsWith('%PDF-');
            case 'TGA':
                return [1, 2, 3, 9, 10, 11].includes(b[2]) && [8, 15, 16, 24, 32].includes(b[16]);
            default:
                return s.startsWith(
                    { BMP: 'BM', PSD: '8BPS', QOI: 'qoif', DDS: 'DDS ', PPM: 'P6', PGM: 'P5', PAM: 'P7' }[
                        format
                    ] || 'INVALID_FORMAT',
                );
        }
    }
    const api = { pages, size, formats, raw, advanced, native, input, dimensions, check, signature };
    if (typeof module === 'object') module.exports = api;
    else root.PZImageTools = api;
})(globalThis);
