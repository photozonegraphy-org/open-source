'use strict';
function certificateRender(root) {
    const fonts = new Map(),
        images = new Map(),
        xml = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
    async function font(id) {
        if (!fonts.has(id))
            fonts.set(
                id,
                fetch(root + 'fonts/' + id + '.woff')
                    .then((r) => {
                        if (!r.ok) throw Error('Font unavailable: ' + id);
                        return r.arrayBuffer();
                    })
                    .then((b) => opentype.parse(b))
                    .catch((e) => {
                        fonts.delete(id);
                        throw e;
                    }),
            );
        return fonts.get(id);
    }
    async function image(src) {
        if (!images.has(src)) {
            if (images.size > 20) images.clear();
            const i = new Image();
            i.src = src;
            images.set(
                src,
                i.decode().then(() => i),
            );
        }
        return images.get(src);
    }
    function canvas(w, h) {
        return Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) });
    }
    function format(t, row) {
        return t.replace(/\{\{([\w-]+)\}\}/g, (_, k) => row[k] ?? '');
    }
    function qrUrl(link, code) {
        if (!link.includes('{code}')) throw Error('Include {code} in the verification URL.');
        const u = new URL(link.replaceAll('{code}', code));
        if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.href.length > 512)
            throw Error('Enter a valid HTTP or HTTPS verification URL under 513 characters.');
        return u.href;
    }
    function gradientAxis(e) {
        const a = ((e.qrAngle ?? 45) * Math.PI) / 180,
            dx = Math.cos(a),
            dy = Math.sin(a),
            r = (e.w / 2) * (Math.abs(dx) + Math.abs(dy));
        return [-dx * r, -dy * r, dx * r, dy * r];
    }
    function qrPath(e, url) {
        const m = QRCode.create(url, { errorCorrectionLevel: e.logo ? 'H' : e.ecc }).modules,
            n = m.size,
            pad = e.qrPad ?? 4,
            r = e.w / (n + pad * 2),
            offset = (-n * r) / 2;
        const hole = e.logo && e.clearLogo ? Math.ceil(((e.logoSize ?? 14) * e.w) / 200 / r - 0.5) + 0.5 : 0;
        const filled = (x, y) =>
            m.get(y, x) && (!hole || Math.max(Math.abs(x + 0.5 - n / 2), Math.abs(y + 0.5 - n / 2)) >= hole);
        const finder = (x, y) => (x < 7 && (y < 7 || y >= n - 7)) || (y < 7 && x >= n - 7);
        let d = '',
            eyes = '';
        for (let y = 0; y < n; y++)
            for (let x = 0; x < n; x++) {
                if (!filled(x, y)) continue;
                const u = offset + x * r,
                    v = offset + y * r,
                    eye = finder(x, y),
                    radius = eye ? 0 : ((e.qrRound ?? 0) * r) / 100;
                if (radius) {
                    const s = radius,
                        t = u + r,
                        b = v + r;
                    d +=
                        'M' +
                        (u + s) +
                        ' ' +
                        v +
                        'L' +
                        (t - s) +
                        ' ' +
                        v +
                        'Q' +
                        t +
                        ' ' +
                        v +
                        ' ' +
                        t +
                        ' ' +
                        (v + s) +
                        'L' +
                        t +
                        ' ' +
                        (b - s) +
                        'Q' +
                        t +
                        ' ' +
                        b +
                        ' ' +
                        (t - s) +
                        ' ' +
                        b +
                        'L' +
                        (u + s) +
                        ' ' +
                        b +
                        'Q' +
                        u +
                        ' ' +
                        b +
                        ' ' +
                        u +
                        ' ' +
                        (b - s) +
                        'L' +
                        u +
                        ' ' +
                        (v + s) +
                        'Q' +
                        u +
                        ' ' +
                        v +
                        ' ' +
                        (u + s) +
                        ' ' +
                        v +
                        'Z';
                } else {
                    let j = x + 1;
                    while (j < n && filled(j, y) && finder(j, y) === eye) j++;
                    const t = offset + j * r,
                        b = v + r,
                        path =
                            'M' +
                            u +
                            ' ' +
                            v +
                            'L' +
                            t +
                            ' ' +
                            v +
                            'L' +
                            t +
                            ' ' +
                            b +
                            'L' +
                            u +
                            ' ' +
                            b +
                            'Z';
                    if (eye) eyes += path;
                    else d += path;
                    x = j - 1;
                }
            }
        const paths = [];
        if (e.qrSolid) paths.push([certArt('Rectangle', e.w, e.w)[0][0], true, 0, e.qrPaper || '#ffffff']);
        paths.push([d, true, 0, e.ink, !!e.qrGradient], [eyes, true, 0, e.qrEye || e.ink]);
        return paths;
    }
    function crop(e, i, scale = 1) {
        const ratio = Math.min(scale, 4096 / Math.max(e.w, e.h)),
            c = canvas(e.w * ratio, e.h * ratio),
            p = c.getContext('2d');
        p.scale(c.width / e.w, c.height / e.h);
        if (e.mask !== 'Rectangle') {
            const path = new Path2D(certArt(e.mask, e.w, e.h)[0][0]);
            p.translate(e.w / 2, e.h / 2);
            p.clip(path);
            p.translate(-e.w / 2, -e.h / 2);
        }
        const z = ((e.cover ? Math.max : Math.min)(e.w / i.width, e.h / i.height) * e.zoom) / 100,
            W = i.width * z,
            H = i.height * z;
        p.filter =
            'brightness(' + e.brightness + '%) grayscale(' + e.gray + '%) contrast(' + e.contrast + '%)';
        p.filter +=
            ' saturate(' +
            (e.sat ?? 100) +
            '%) sepia(' +
            (e.sepia ?? 0) +
            '%) hue-rotate(' +
            (e.hue ?? 0) +
            'deg) blur(' +
            (e.blur ?? 0) * ratio +
            'px) invert(' +
            (e.negative ?? 0) +
            '%)';
        if (e.flipX) {
            p.translate(e.w, 0);
            p.scale(-1, 1);
        }
        if (e.flipY) {
            p.translate(0, e.h);
            p.scale(1, -1);
        }
        p.drawImage(i, (e.w - W) / 2 + (e.panX * e.w) / 100, (e.h - H) / 2 + (e.panY * e.h) / 100, W, H);
        return c;
    }
    async function textShape(e, row, scale) {
        let str = format(e.txt, row),
            f = await font(e.font);
        if (!str.trim()) return {};
        const lines = str.split('\n'),
            p = new opentype.Path();
        try {
            if ([...str].some((ch) => ch !== '\n' && ch !== ' ' && !f.hasChar(ch))) throw Error();
            for (let j = 0; j < lines.length; j++) {
                const opt = { letterSpacing: e.spacing / 100 },
                    path = f.getPath(lines[j], 0, j * 125, 100, opt);
                if (path.commands.length) p.extend(path);
            }
            if (e.italic)
                for (const cmd of p.commands)
                    for (const key of ['', '1', '2'])
                        if ('x' + key in cmd) cmd['x' + key] -= 0.2 * cmd['y' + key];
            const b = p.getBoundingBox(),
                z = Math.min(e.w / Math.max(1, b.x2 - b.x1), e.h / Math.max(1, b.y2 - b.y1));
            const x =
                e.align === 'Left'
                    ? -e.w / 2 - b.x1 * z
                    : e.align === 'Right'
                      ? e.w / 2 - b.x2 * z
                      : (-(b.x1 + b.x2) * z) / 2;
            for (let cmd of p.commands)
                for (let key of ['', '1', '2'])
                    if ('x' + key in cmd) {
                        cmd['x' + key] = cmd['x' + key] * z + x;
                        cmd['y' + key] = (cmd['y' + key] - (b.y1 + b.y2) / 2) * z;
                    }
            const width = (b.x2 - b.x1) * z,
                height = (b.y2 - b.y1) * z,
                l = x + b.x1 * z,
                r = l + width;
            const paths = [[p.toPathData(3), true, e.bold ? Math.max(0.25, e.h * 0.018) : 0]];
            if (e.highlight)
                paths.unshift([
                    'M' +
                        l +
                        ' ' +
                        -height * 0.58 +
                        'L' +
                        r +
                        ' ' +
                        -height * 0.58 +
                        'L' +
                        r +
                        ' ' +
                        height * 0.58 +
                        'L' +
                        l +
                        ' ' +
                        height * 0.58 +
                        'Z',
                    true,
                    0,
                    e.highlight,
                ]);
            for (const ypos of [e.underline ? height * 0.58 : null, e.strike ? 0 : null])
                if (ypos !== null)
                    paths.push([
                        'M' + l + ' ' + ypos + 'L' + r + ' ' + ypos,
                        false,
                        Math.max(0.5, height * 0.046),
                    ]);
            return { paths };
        } catch {
            const z = Math.min(Math.max(scale, 3), 4096 / Math.max(e.w, e.h)),
                c = canvas(e.w * z, e.h * z),
                k = c.getContext('2d');
            k.scale(z, z);
            k.font = (e.bold ? 'bold ' : '') + '100px sans-serif';
            const factor = Math.min(
                e.w / Math.max(1, ...lines.map((l) => k.measureText(l).width)),
                e.h / (135 * lines.length),
            );
            k.font = (e.italic ? 'italic ' : '') + (e.bold ? 'bold ' : '') + factor * 100 + 'px sans-serif';
            if (e.highlight) {
                k.fillStyle = e.highlight;
                k.fillRect(0, 0, e.w, e.h);
            }
            k.fillStyle = e.ink;
            if (e.strike) k.fillRect(0, e.h * 0.5, e.w, e.h * 0.035);
            if (e.underline) k.fillRect(0, e.h * 0.94, e.w, e.h * 0.035);
            k.textAlign = e.align.toLowerCase();
            k.textBaseline = 'middle';
            lines.forEach((l, i) =>
                k.fillText(
                    l,
                    e.align === 'Center' ? e.w / 2 : e.align === 'Left' ? 0 : e.w,
                    (e.h * (i + 0.5)) / lines.length,
                    e.w,
                ),
            );
            return { bitmap: c, fallback: true };
        }
    }
    // Work on absolute vector commands so SVG, canvas and both PDF color modes share the geometry.
    function decorate(paths, e) {
        if (!e.fx || e.fx === 'None') return paths;
        const offset = e.depth ?? 4,
            stroke = e.weight ?? 1.5,
            ink = e.accent || '#b78a43',
            a = ((e.bearing ?? 45) * Math.PI) / 180;
        function shift(d, k) {
            let count = 0;
            return d.replace(
                /-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g,
                (v, i) =>
                    ' ' +
                    Math.round((Number(v) + k * (count++ % 2 ? Math.sin(a) : Math.cos(a))) * 1000) / 1000 +
                    ' ',
            );
        }
        const copy = (distance, color) => paths.map(([d, f, w]) => [shift(d, distance), f, w, color]);
        if (e.fx === 'Outline') return paths.map(([d]) => [d, false, stroke, e.ink]);
        if (e.fx === 'Keyline') return [...paths.map(([d]) => [d, false, 2 * stroke, ink]), ...paths];
        if (e.fx === 'Letterpress')
            return [...copy(-offset * 0.45, ink), ...copy(offset * 0.45, '#ffffff'), ...paths];
        if (e.fx === 'Trail')
            return [
                ...[3, 2, 1].flatMap((k) =>
                    paths.map(([d]) => [shift(d, offset * k), false, stroke / k, ink]),
                ),
                ...paths,
            ];
        if (e.fx === 'Stencil')
            return [
                ...paths.map(([d]) => [d, false, stroke * 3, ink]),
                ...paths.map(([d]) => [d, false, stroke, e.ink]),
            ];
        if (e.fx === 'Offset')
            return [...paths, ...paths.map(([d]) => [shift(d, offset), false, stroke, ink])];
        if (e.fx === 'Duotone') return [...copy(offset, ink), ...copy(0, e.ink)];
        if (e.fx === 'Relief') return [...copy(offset, ink), ...copy(-offset, '#ffffff'), ...paths];
        if (e.fx === 'Misprint') return [...copy(-offset, '#08b3c6'), ...copy(offset, '#e34576'), ...paths];
        if (e.fx === 'Halo')
            return [
                ...paths.map(([d]) => [d, false, stroke * 4, ink]),
                ...paths.map(([d]) => [d, false, stroke * 2, '#ffffff']),
                ...paths,
            ];
        if (e.fx === 'Shadow') return [...copy(offset, ink), ...paths];
        if (e.fx === 'Engraved') return [...copy(-offset / 2, '#ffffff'), ...copy(offset / 2, ink), ...paths];
        if (e.fx === 'Echo') return [...copy(offset * 2, ink), ...copy(offset, '#ffffff'), ...paths];
        if (e.fx === 'Extrude')
            return [
                ...Array.from({ length: 6 }, (_, i) => copy((offset * (6 - i)) / 6, ink)).flat(),
                ...paths,
            ];
        if (e.fx === 'Inline') return [...paths, ...paths.map(([d]) => [d, false, stroke, ink])];
        return paths;
    }
    async function build(doc, row, scale = 1, cache) {
        let W = 1200,
            H = (1200 * doc.mh) / doc.mw;
        const items = await Promise.all(
            doc.items.map(async (e, id) => {
                if (cache?.has(e)) return cache.get(e);
                let s = {};
                if (!e.hidden) {
                    if (e.type === 'text') s = await textShape(e, row, scale);
                    if (e.type === 'shape')
                        s = {
                            paths: certArt(e.kind, e.w, e.h).map(([d, f, t, c]) => [
                                d,
                                f,
                                t,
                                c && !e.mono ? e.secondary || c : undefined,
                            ]),
                        };
                    if (e.type === 'qr') s = { paths: qrPath(e, qrUrl(doc.link, row.code)) };
                    if (e.type === 'image') s = { bitmap: crop(e, await image(doc.assets[e.asset]), scale) };
                }
                if (s.paths && e.type !== 'qr') s.paths = decorate(s.paths, e);
                const part = { ...s, e, id };
                if (cache && e.type !== 'qr' && !(e.type === 'text' && e.txt.includes('{{')))
                    cache.set(e, part);
                return part;
            }),
        );
        const layers = [];
        for (const part of items) {
            layers.push(part);
            const { e, id } = part;
            if (!e.hidden && e.type === 'qr' && e.logo) {
                const img = await image(doc.assets[e.logo]),
                    mark = canvas(256, 256),
                    ctx = mark.getContext('2d');
                ctx.fillStyle = '#ffffff';
                if (!e.clearLogo) ctx.fillRect(0, 0, 256, 256);
                const scale = 218 / Math.max(img.width, img.height);
                ctx.drawImage(
                    img,
                    (256 - img.width * scale) / 2,
                    (256 - img.height * scale) / 2,
                    img.width * scale,
                    img.height * scale,
                );
                const side = (e.w * (e.logoSize ?? 14)) / 100;
                layers.push({ e: { ...e, w: side, h: side }, bitmap: mark, id });
            }
        }
        return { items: layers, W, H, paper: doc.paper, mw: doc.mw, mh: doc.mh };
    }
    function area(e) {
        return [
            -e.w / 2 + (e.w * (e.trimL || 0)) / 100,
            -e.h / 2 + (e.h * (e.trimT || 0)) / 100,
            (e.w * (100 - (e.trimL || 0) - (e.trimR || 0))) / 100,
            (e.h * (100 - (e.trimT || 0) - (e.trimB || 0))) / 100,
        ];
    }
    const trimmed = (e) => e.type === 'shape' && (e.trimL || e.trimR || e.trimT || e.trimB);
    let serial = 0;
    function svg(scene) {
        const prefix = 'certCrop' + ++serial + '-';
        const { items, W, H, paper, mw, mh } = scene;
        let s =
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
            W +
            ' ' +
            H +
            '" width="' +
            mw +
            'mm" height="' +
            mh +
            'mm"><rect width="100%" height="100%" fill="' +
            paper +
            '"/>';
        for (const { e, id, paths, bitmap } of items) {
            s +=
                '<g data-item="' +
                id +
                '" transform="translate(' +
                e.x +
                ' ' +
                e.y +
                ') rotate(' +
                e.angle +
                ')" opacity="' +
                e.opacity / 100 +
                '">';
            if (trimmed(e)) {
                const [x, y, w, h] = area(e),
                    key = prefix + id;
                s +=
                    '<clipPath id="' +
                    key +
                    '"><rect x="' +
                    x +
                    '" y="' +
                    y +
                    '" width="' +
                    w +
                    '" height="' +
                    h +
                    '"/></clipPath><g clip-path="url(#' +
                    key +
                    ')">';
            }
            if (bitmap)
                s +=
                    '<image preserveAspectRatio="none" x="' +
                    -e.w / 2 +
                    '" y="' +
                    -e.h / 2 +
                    '" width="' +
                    e.w +
                    '" height="' +
                    e.h +
                    '" href="' +
                    bitmap.toDataURL() +
                    '"/>';
            for (const [d, fill, t, color, gradient] of paths || []) {
                let ink = color || e.ink;
                if (gradient) {
                    const key = prefix + 'qr' + id,
                        [x1, y1, x2, y2] = gradientAxis(e);
                    s +=
                        '<defs><linearGradient id="' +
                        key +
                        '" gradientUnits="userSpaceOnUse" x1="' +
                        x1 +
                        '" y1="' +
                        y1 +
                        '" x2="' +
                        x2 +
                        '" y2="' +
                        y2 +
                        '"><stop stop-color="' +
                        e.ink +
                        '"/><stop offset="1" stop-color="' +
                        (e.qrEnd || '#00685b') +
                        '"/></linearGradient></defs>';
                    ink = 'url(#' + key + ')';
                }
                s +=
                    '<path d="' +
                    xml(d) +
                    '" fill="' +
                    (fill ? ink : 'none') +
                    '" stroke="' +
                    (!fill || (t && e.type === 'text') ? ink : 'none') +
                    '" stroke-width="' +
                    (e.stroke || t || 1) +
                    '" stroke-linejoin="round" ' +
                    (e.type === 'qr' && !e.qrRound ? 'shape-rendering="crispEdges"' : '') +
                    '/>';
            }
            if (trimmed(e)) s += '</g>';
            s += '</g>';
        }
        return s + '</svg>';
    }
    function raster(scene, dpi) {
        const c = canvas(Math.round((scene.mw * dpi) / 25.4), Math.round((scene.mh * dpi) / 25.4)),
            k = c.getContext('2d');
        k.scale(c.width / scene.W, c.height / scene.H);
        k.fillStyle = scene.paper;
        k.fillRect(0, 0, scene.W, scene.H);
        for (const { e, paths, bitmap } of scene.items) {
            k.save();
            k.translate(e.x, e.y);
            k.rotate((e.angle * Math.PI) / 180);
            k.globalAlpha = e.opacity / 100;
            k.lineJoin = 'round';
            if (trimmed(e)) {
                k.beginPath();
                k.rect(...area(e));
                k.clip();
            }
            if (bitmap) k.drawImage(bitmap, -e.w / 2, -e.h / 2, e.w, e.h);
            for (const [d, fill, t, color, gradient] of paths || []) {
                const path = new Path2D(d);
                let paint = color || e.ink;
                if (gradient) {
                    paint = k.createLinearGradient(...gradientAxis(e));
                    paint.addColorStop(0, e.ink);
                    paint.addColorStop(1, e.qrEnd || '#00685b');
                }
                k.strokeStyle = k.fillStyle = paint;
                if (fill) k.fill(path);
                if (!fill || (t && e.type === 'text')) {
                    k.lineWidth = e.stroke || t || 1;
                    k.stroke(path);
                }
            }
            k.restore();
        }
        return c;
    }
    function cmyk(r, g, b) {
        const v = Math.max(r, g, b);
        return v ? [1 - r / v, 1 - g / v, 1 - b / v, 1 - v / 255] : [0, 0, 0, 1];
    }
    function pdf(cmykMode, password = '') {
        const doc = new PDFDocument({
                autoFirstPage: false,
                ...(password
                    ? { pdfVersion: '1.7ext3', userPassword: password, ownerPassword: crypto.randomUUID() }
                    : {}),
                compress: true,
                info: { Title: 'Certificate', Creator: 'PhotoZone Certificate Maker' },
            }),
            chunks = [];
        const closed = new Promise((ok, no) => {
            doc.on('data', (b) => chunks.push(b));
            doc.on('end', () => ok(new Blob(chunks, { type: 'application/pdf' })));
            doc.on('error', no);
        });
        const ink = (hex) =>
            cmykMode
                ? cmyk(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))).map((x) => 100 * x)
                : hex;
        const refs = new WeakMap();
        function place(c, e, id) {
            if (refs.has(c)) {
                paint(refs.get(c), e, id);
                return;
            }
            const { width: w, height: h } = c,
                n = w * h,
                pix = c.getContext('2d').getImageData(0, 0, w, h).data,
                bytes = new Uint8Array(n * 4),
                alpha = new Uint8Array(n);
            let trans = false;
            for (let i = 0, j = 0; i < n; i++, j += 4) {
                const r = pix[j],
                    g = pix[j + 1],
                    b = pix[j + 2],
                    v = Math.max(r, g, b);
                bytes[j] = v ? 255 - Math.round((255 * r) / v) : 0;
                bytes[j + 1] = v ? 255 - Math.round((255 * g) / v) : 0;
                bytes[j + 2] = v ? 255 - Math.round((255 * b) / v) : 0;
                bytes[j + 3] = 255 - v;
                alpha[i] = pix[j + 3];
                if (alpha[i] < 255) trans = true;
            }
            const meta = { Type: 'XObject', Subtype: 'Image', Width: w, Height: h, BitsPerComponent: 8 };
            if (trans) {
                const mask = doc.ref({ ...meta, ColorSpace: 'DeviceGray' });
                mask.end(alpha);
                meta.SMask = mask;
            }
            const image = doc.ref({ ...meta, ColorSpace: 'DeviceCMYK' });
            image.end(bytes);
            refs.set(c, image);
            paint(image, e, id);
        }
        function paint(image, e, id) {
            const label = 'Cert' + id;
            doc.page.xobjects[label] = image;
            doc.save()
                .transform(e.w, 0, 0, -e.h, -e.w / 2, e.h / 2)
                .addContent('/' + label + ' Do')
                .restore();
        }
        return {
            add(scene) {
                const w = (scene.mw * 72) / 25.4,
                    h = (scene.mh * 72) / 25.4;
                doc.addPage({ size: [w, h], margin: 0 });
                doc.scale(w / scene.W);
                doc.rect(0, 0, scene.W, scene.H).fill(ink(scene.paper));
                for (const { e, paths, bitmap, id } of scene.items) {
                    doc.save()
                        .translate(e.x, e.y)
                        .rotate(e.angle)
                        .opacity(e.opacity / 100)
                        .lineJoin('round');
                    if (trimmed(e)) doc.rect(...area(e)).clip();
                    if (bitmap) {
                        if (cmykMode) place(bitmap, e, id);
                        else doc.image(bitmap.toDataURL(), -e.w / 2, -e.h / 2, { width: e.w, height: e.h });
                    }
                    for (const [d, fill, t, color, gradient] of paths || []) {
                        if (!d) continue;
                        const col = gradient
                            ? doc
                                  .linearGradient(...gradientAxis(e))
                                  .stop(0, ink(e.ink))
                                  .stop(1, ink(e.qrEnd || '#00685b'))
                            : ink(color || e.ink);
                        doc.path(d).lineWidth(e.stroke || t || 1);
                        if (!fill) doc.stroke(col);
                        else if (t && e.type === 'text') doc.fillAndStroke(col, col);
                        else doc.fill(col);
                    }
                    doc.restore();
                }
            },
            finish() {
                doc.end();
                return closed;
            },
        };
    }
    return { build, svg, raster, pdf, qrUrl, format, image, canvas, font, release: () => images.clear() };
}
