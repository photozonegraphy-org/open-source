/*! PhotoZone Graphy Image Compressor | MIT */
(function (root) {
    'use strict';
    const looks = {
        original: 'none',
        vivid: 'saturate(1.6) contrast(1.18) brightness(1.06)',
        warm: 'sepia(.22) saturate(1.32)',
        cool: 'hue-rotate(20deg) saturate(1.12)',
        grayscale: 'grayscale(1)',
        sepia: 'sepia(1)',
        dramatic: 'contrast(1.55) saturate(.78)',
        matte: 'contrast(.8) saturate(.75) brightness(1.1)',
        fade: 'contrast(.7) brightness(1.2)',
        invert: 'invert(1)',
        noir: 'grayscale(1) contrast(1.5)',
        print: 'grayscale(1) contrast(2) brightness(1.12)',
        soft: 'saturate(.85) brightness(1.08)',
    };
    function dimensions(w, h, { width = 0, height = 0, fit = 'contain', upscale = false } = {}) {
        if (![w, h, width, height].every((n) => Number.isInteger(n) && n >= 0) || !w || !h)
            throw Error('Use positive whole pixel dimensions.');
        let scale = Math.min(width ? width / w : Infinity, height ? height / h : Infinity);
        if (!upscale || !isFinite(scale)) scale = Math.min(1, scale);
        const x = fit === 'exact' && width ? width : Math.round(w * scale);
        const y = fit === 'exact' && height ? height : Math.round(h * scale);
        if (Math.max(x, y) > 16384 || x * y > 40000000)
            throw Error('Reduce the output to 40 MP and 16,384 pixels per side.');
        return [Math.max(1, x), Math.max(1, y)];
    }
    function encode(canvas, format, quality) {
        const type = 'image/' + format;
        return new Promise((resolve, reject) =>
            canvas.toBlob(
                (blob) => {
                    if (!blob || blob.type !== type)
                        reject(
                            Error(
                                format.toUpperCase() + ' encoding is unavailable. Choose a different format.',
                            ),
                        );
                    else resolve(blob);
                },
                type,
                quality / 100,
            ),
        );
    }
    // Compile the affine colour transforms once and apply them in bounded strips.
    // This keeps exports and previews consistent even without Canvas filter support.
    function adjustPixels(ctx, w, h, opts) {
        const {
            brightness,
            contrast,
            saturation,
            hue,
            look,
            temperature = 0,
            tint = 0,
            exposure = 0,
            fade = 0,
        } = opts;
        const steps = [...looks[look].matchAll(/([a-z-]+)\(([.0-9]+)(?:deg|px)?\)/g)].map(([, name, n]) => [
            name,
            Number(n),
        ]);
        steps.push(
            ['brightness', (1 + brightness / 100) * 2 ** (exposure / 10)],
            ['contrast', 1 + contrast / 100],
            ['saturate', 1 + saturation / 100],
            ['hue-rotate', hue],
        );
        function transform(r, g, b) {
            for (const [op, v] of steps) {
                const l = 0.213 * r + 0.715 * g + 0.072 * b;
                if (op === 'brightness') [r, g, b] = [r * v, g * v, b * v];
                if (op === 'contrast') [r, g, b] = [r, g, b].map((x) => (x - 127.5) * v + 127.5);
                if (op === 'saturate' || op === 'grayscale')
                    [r, g, b] = [r, g, b].map((x) => l + (x - l) * (op === 'saturate' ? v : 1 - v));
                if (op === 'invert') [r, g, b] = [255 - r, 255 - g, 255 - b];
                if (op === 'sepia')
                    [r, g, b] = [
                        r * (1 - v) + v * (0.393 * r + 0.769 * g + 0.189 * b),
                        g * (1 - v) + v * (0.349 * r + 0.686 * g + 0.168 * b),
                        b * (1 - v) + v * (0.272 * r + 0.534 * g + 0.131 * b),
                    ];
                if (op === 'hue-rotate') {
                    const co = Math.cos((v * Math.PI) / 180),
                        si = Math.sin((v * Math.PI) / 180);
                    [r, g, b] = [
                        l + co * (r - l) + si * (b - l),
                        l + co * (g - l) + si * (0.143 * r + 0.14 * g - 0.283 * b),
                        l + co * (b - l) + si * (l - r),
                    ];
                }
            }
            return [
                r + temperature * 0.6 + tint * 0.2,
                g - tint * 0.5,
                b - temperature * 0.6 + tint * 0.2,
            ].map((x) => x + ((255 - x) * fade) / 100);
        }
        const base = transform(0, 0, 0);
        const delta = (a) => a.map((v, i) => (v - base[i]) / 255);
        const red = delta(transform(255, 0, 0)),
            green = delta(transform(0, 255, 0)),
            blue = delta(transform(0, 0, 255));
        for (let y = 0; y < h; y += 128) {
            const strip = ctx.getImageData(0, y, w, Math.min(128, h - y));
            const d = strip.data;
            for (let i = 0; i < d.length; i += 4) {
                const r = d[i],
                    g = d[i + 1],
                    b = d[i + 2];
                for (let c = 0; c < 3; c++) d[i + c] = base[c] + r * red[c] + g * green[c] + b * blue[c];
            }
            ctx.putImageData(strip, 0, y);
        }
        if (look === 'soft') sharpen(ctx, w, h, -1.6);
    }
    function sharpen(ctx, width, height, amount) {
        const strength = amount / 10;
        let previous;
        for (let y = 1; y < height - 1; y += 96) {
            const rows = Math.min(96, height - 1 - y);
            const strip = ctx.getImageData(0, y - 1, width, rows + 2);
            const data = strip.data,
                stride = width * 4;
            if (previous) data.set(previous);
            previous = data.slice(rows * stride, (rows + 1) * stride);
            const copy = data.slice();
            for (let row = 1; row <= rows; row++) {
                for (let i = (row * width + 1) * 4; i < ((row + 1) * width - 1) * 4; i += 4) {
                    for (let c = i; c < i + 3; c++)
                        data[c] +=
                            strength *
                            (4 * copy[c] - copy[c - stride] - copy[c + stride] - copy[c - 4] - copy[c + 4]);
                }
            }
            ctx.putImageData(strip, 0, y - 1, 0, 1, width, rows);
        }
    }
    function render(image, opts = {}, original = false) {
        const {
            crop = [0, 0, 1, 1],
            rotation = 0,
            flipX = false,
            flipY = false,
            format = 'jpeg',
            background = '#ffffff',
            look = 'original',
            brightness = 0,
            contrast = 0,
            saturation = 0,
            hue = 0,
            sharpness = 0,
        } = opts;
        const iw = image.naturalWidth || image.width,
            ih = image.naturalHeight || image.height;
        const [x, y, cw, ch] = crop;
        if (
            ![x, y, cw, ch].every((n) => Number.isFinite(n) && n >= 0) ||
            !cw ||
            !ch ||
            x + cw > 1.000001 ||
            y + ch > 1.000001
        )
            throw Error('Choose a crop inside the image.');
        if (![0, 90, 180, 270].includes(rotation)) throw Error('Use a quarter turn.');
        const sideways = rotation % 180 !== 0;
        const sw = Math.max(1, Math.round(iw * cw)),
            sh = Math.max(1, Math.round(ih * ch));
        const [w, h] = dimensions(sideways ? sh : sw, sideways ? sw : sh, opts);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw Error('Canvas unavailable. Reduce dimensions.');
        if (format === 'jpeg') {
            ctx.fillStyle = background;
            ctx.fillRect(0, 0, w, h);
        }
        ctx.imageSmoothingQuality = 'high';
        ctx.translate(w / 2, h / 2);
        ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        ctx.rotate((rotation * Math.PI) / 180);
        const dw = sideways ? h : w,
            dh = sideways ? w : h;
        const filtered =
            !original &&
            (look !== 'original' ||
                brightness ||
                contrast ||
                saturation ||
                hue ||
                opts.temperature ||
                opts.tint ||
                opts.exposure ||
                opts.fade);
        if (filtered && !Object.hasOwn(looks, look)) throw Error('Choose a valid filter.');
        ctx.drawImage(image, x * iw, y * ih, cw * iw, ch * ih, -dw / 2, -dh / 2, dw, dh);
        if (filtered) adjustPixels(ctx, w, h, { ...opts, brightness, contrast, saturation, hue, look });
        if (!original && sharpness) sharpen(ctx, w, h, sharpness);
        return canvas;
    }
    async function compress(image, options = {}) {
        const { format = 'jpeg', quality = 82, target = 0, shrink = false, signal } = options;
        if (
            !['jpeg', 'png', 'webp'].includes(format) ||
            !Number.isInteger(quality) ||
            quality < 1 ||
            quality > 100 ||
            !Number.isFinite(target) ||
            target < 0
        )
            throw Error('Check format, quality and target size.');
        signal?.throwIfAborted();
        let canvas = render(image, options);
        try {
            for (let step = 0; step <= 8; step++) {
                signal?.throwIfAborted();
                const attempt = async (q) => ({
                    blob: await encode(canvas, format, q).then((blob) => {
                        signal?.throwIfAborted();
                        return blob;
                    }),
                    reduced: step > 0,
                    quality: format === 'png' ? null : q,
                    width: canvas.width,
                    height: canvas.height,
                });
                let result = await attempt(quality);
                if (!target || result.blob.size <= target) return result;
                if (format !== 'png') {
                    let low = 1,
                        high = quality - 1,
                        best;
                    while (low <= high) {
                        signal?.throwIfAborted();
                        const q = Math.floor((low + high) / 2);
                        result = await attempt(q);
                        if (result.blob.size <= target) {
                            best = result;
                            low = q + 1;
                        } else high = q - 1;
                    }
                    if (best) return best;
                }
                if (!shrink || step === 8 || Math.max(canvas.width, canvas.height) <= 1) break;
                const scale = Math.min(0.88, Math.sqrt(target / result.blob.size) * 0.93);
                const width = Math.max(1, Math.floor(canvas.width * scale)),
                    height = Math.max(1, Math.floor(canvas.height * scale));
                canvas.width = 0;
                canvas = render(image, { ...options, width, height, fit: 'exact' });
            }
            throw Error('Size target missed. Allow smaller dimensions, raise the limit or try WebP.');
        } finally {
            canvas.width = 0;
        }
    }
    function outputName(name, format, pattern, index) {
        const base = name.replace(/\.[^.]+$/, '');
        const stem = pattern
            .replaceAll('{name}', () => base)
            .replaceAll('{n}', String(index + 1).padStart(3, '0'))
            .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
            .replace(/^[. ]+|[. ]+$/g, '')
            .slice(0, 160);
        return (stem || 'image') + '.' + (format === 'jpeg' ? 'jpg' : format);
    }
    const api = { compress, dimensions, render, looks, outputName };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.PhotoZoneCompressor = api;
})(globalThis);
