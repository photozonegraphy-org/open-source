// PhotoZone Graphy | MIT
(() => {
    'use strict';
    const root = document.querySelector('.pzpass'),
        $ = (id) => root.querySelector('#' + id),
        v = (id) => $(id).value,
        n = (id) => Number(v(id)),
        set = (id, value) => ($(id).value = value),
        txt = (id, t) => ($(id).textContent = t),
        on = (id) => $(id).checked;
    const { countries, records, capture } = PassportCatalog;
    const { convert, match, dimensions, crop, sheet, compress, density, clamp } = PhotoSizing;
    const base = new URL('../', document.currentScript.src),
        runtime = new URL('../bg-remover/vendor/', base).href;
    const preview = $('preview');
    const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
    let chosen,
        source,
        mask,
        portrait,
        faceWorker,
        maskWorker,
        face,
        drag,
        quarter = 0,
        cx = 0,
        cy = 0,
        revision = 0,
        token = 0,
        job,
        raf,
        latest,
        url,
        unit = 'mm',
        dim,
        rows = 8,
        moved = false,
        loading = false;
    const say = (t) => txt('faceStatus', t);
    const label = (r) => r.w + ' × ' + r.h + ' ' + r.u;
    const kinds = {
        authority: 'Authority page checked',
        reference: 'Reference · Backdropless',
        catalog: 'Unverified · Dopic',
        archive: 'Unverified · Elena Dev',
        directory: 'Unverified · directory',
        regional: 'Regional reference · verify locally',
    };
    const normalize = (x) =>
        x
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f.]/g, '')
            .trim();
    function link(url, title) {
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = title;
        return a;
    }
    function search() {
        const dims = v('country')
            .trim()
            .match(/^(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(mm|cm|in|px)?$/i);
        if (dims) {
            set('findW', dims[1]);
            set('findH', dims[2]);
            set('findUnit', dims[3]?.toLowerCase() || 'mm');
        }
        const query = dims ? '' : normalize(v('country')),
            type = v('purpose'),
            w = n('findW'),
            h = n('findH'),
            u = v('findUnit');
        const keys = Object.keys(countries),
            exact = query && keys.find((k) => [k, ...countries[k]].some((t) => normalize(t) === query));
        const keysFound = exact
            ? [exact]
            : keys.filter(
                  (k) =>
                      countries[k].some((t) => normalize(t).includes(query)) ||
                      k.toLowerCase().startsWith(query),
              );
        const possible = records.filter(
            (r) =>
                keysFound.includes(r.c) &&
                (!type || type === r.type) &&
                (!(w || h) || match(r, w, h, u, n('dpi') || 300)),
        );
        const found = possible.filter((r) => !on('official') || r.kind === 'authority');
        $('countryMatches').hidden = !(w || h) || !found.length;
        $('destinations').replaceChildren();
        for (const c of [...new Set(found.map((r) => r.c))].sort((a, b) =>
            countries[a][0].localeCompare(countries[b][0]),
        )) {
            const b = document.createElement('button');
            b.textContent = countries[c][0];
            b.onclick = () => {
                set('country', countries[c][0]);
                $('countryMatches').open = false;
                rows = 8;
                search();
            };
            $('destinations').append(b);
        }
        const list = $('matches');
        list.replaceChildren();
        if (query && !exact) {
            for (const k of keysFound.slice(0, 5)) {
                const b = document.createElement('button');
                b.textContent = countries[k][0] + ' →';
                b.onclick = () => {
                    set('country', countries[k][0]);
                    rows = 8;
                    search();
                };
                list.append(b);
            }
        }
        txt(
            'found',
            found.length +
                ' matching templates · ' +
                new Set(found.map((r) => r.c)).size +
                ' countries or territories' +
                (u === 'px' ? ' · print sizes at ' + (n('dpi') || 300) + ' DPI' : ''),
        );
        for (const r of found.slice(0, rows)) {
            const b = document.createElement('button');
            b.className = 'choice';
            b.setAttribute('aria-pressed', chosen === r);
            const title = document.createElement('b'),
                desc = document.createElement('span'),
                small = document.createElement('small');
            title.textContent = countries[r.c][0] + ' · ' + label(r);
            desc.textContent = r.name;
            small.textContent = kinds[r.kind] + (r.info ? ' · Read only' : '');
            b.append(title, desc, small);
            b.onclick = () => choose(r);
            list.append(b);
        }
        $('more').hidden = found.length <= rows;
        if (!found.length || exact || (query && found.length < possible.length)) {
            const panel = document.createElement('div');
            panel.className = 'fallback';
            if (!found.length)
                panel.textContent = possible.length
                    ? 'No authority-checked size for this search. Other references require independent confirmation. '
                    : 'No documented size for this search. Check the issuing office and enter its dimensions manually. ';
            if (found.length < possible.length) {
                const more = document.createElement('button');
                more.textContent = 'Include ' + (possible.length - found.length) + ' secondary references';
                more.onclick = () => {
                    $('official').checked = false;
                    rows = 8;
                    search();
                };
                panel.append(more);
            }
            if (exact && PassportCatalog.guidance[exact])
                panel.append(link(PassportCatalog.guidance[exact], 'Read the route guidance ↗ '));
            if (exact && capture[exact])
                panel.append(link(capture[exact], 'Passport capture may be in person. See source. '));
            if (exact) {
                const button = document.createElement('button');
                button.textContent = 'Custom · ' + countries[exact][0];
                button.onclick = () => custom(countries[exact][0]);
                panel.append(button);
            }
            list.append(panel);
        }
    }
    function reference() {
        const r = chosen,
            box = $('reference');
        box.replaceChildren();
        if (!r) return;
        const p = document.createElement('p');
        p.textContent =
            (r.note || 'Secondary template only. Confirm this size before use with the issuing authority.') +
            ' ' +
            (r.u === 'px' ? 'Physical size below is a conversion at your chosen DPI.' : '');
        box.append(
            p,
            link(
                r.src,
                r.kind === 'authority'
                    ? 'Issuing authority ↗'
                    : ['reference', 'directory', 'regional'].includes(r.kind)
                      ? 'Check source ↗'
                      : 'Dataset source ↗',
            ),
        );
    }
    function custom(name = '') {
        chosen = null;
        set('limit', '');
        txt('chosen', (name ? name + ' · ' : '') + 'Custom size');
        reference();
        search();
        update();
    }
    function sizeValues(w, h, u) {
        unit = u;
        set('unit', u);
        set('w', w);
        set('h', h);
    }
    function choose(r) {
        if (r.kind !== 'authority') resetFX();
        chosen = r;
        txt('chosen', countries[r.c][0] + ' · ' + r.name);
        reference();
        sizeValues(r.w, r.h, r.u);
        set('limit', r.max || '');
        set('format', 'JPEG');
        $('top').max = 30;
        set('head', Math.round((r.ratio || 0.71) * 100));
        set('top', Math.round((100 - n('head')) * 0.35));
        $('top').max = 100 - n('head');
        $('creative').checked = false;
        $('creativePanel').hidden = true;
        search();
        update(true);
        $('chosen').scrollIntoView({ block: 'center' });
    }
    for (const k of ['country', 'purpose', 'findW', 'findH', 'findUnit', 'official'])
        $(k).oninput = () => {
            if (k !== 'country' && /^\d/.test(v('country'))) set('country', '');
            rows = 8;
            search();
        };
    $('clearSearch').onclick = () => {
        for (const k of ['country', 'purpose', 'findW', 'findH']) set(k, '');
        $('official').checked = true;
        set('findUnit', 'mm');
        rows = 8;
        search();
    };
    $('more').onclick = () => {
        rows += 24;
        search();
    };
    $('custom').onclick = () => {
        custom();
        $('w').focus();
    };
    for (const b of root.querySelectorAll('[data-size]'))
        b.onclick = () => {
            sizeValues(...b.dataset.size.split(','));
            custom();
            update(true);
        };
    function unitChange() {
        if (dim) {
            const [w, h] = convert(dim, v('unit'));
            sizeValues(w, h, v('unit'));
        } else unit = v('unit');
        update();
    }
    $('unit').onchange = unitChange;
    function measure() {
        if (!Number.isInteger(n('dpi'))) throw Error('Use a whole number for DPI.');
        dim = dimensions(n('w'), n('h'), v('unit'), n('dpi'));
        $('measures').replaceChildren();
        for (const u of ['mm', 'cm', 'in', 'px']) {
            const row = document.createElement('div');
            row.textContent =
                convert(dim, u)
                    .map((x) => +x.toFixed(3))
                    .join(' × ') +
                ' ' +
                u;
            $('measures').append(row);
        }
    }
    function position(w, h) {
        return crop(source.width, source.height, w, h, quarter + n('angle'), n('zoom') / 100, cx, cy);
    }
    function center() {
        if (!source) return;
        cx = source.width / 2;
        cy = source.height / 2;
        quarter = 0;
        set('zoom', 100);
        set('angle', 0);
    }
    function align() {
        if (!source || !dim) return;
        center();
        if (face) {
            const [w, h] = dim.px,
                ratio = n('head') / 100;
            const scale = Math.min((h * ratio * 0.68) / face.h, (w * 0.76) / face.w);
            set('zoom', clamp(Math.round((100 * scale) / position(w, h).min), 100, 800));
            cx = face.x;
            cy = face.y + ((0.5 - (n('top') / 100 + ratio * 0.63)) * h) / position(w, h).scale;
        }
    }
    function draw(c) {
        const w = c.width,
            h = c.height,
            g = c.getContext('2d'),
            p = position(w, h);
        g.save();
        g.fillStyle = 'white';
        g.fillRect(0, 0, w, h);
        g.translate(w / 2, h / 2);
        g.rotate(p.rad);
        g.scale(p.scale, p.scale);
        g.translate(-p.x, -p.y);
        g.imageSmoothingQuality = 'high';
        g.drawImage(source, 0, 0);
        g.restore();
        if (!on('creative')) return;
        if (mask && v('bg') !== 'original') {
            const m = canvas(w, h),
                mg = m.getContext('2d');
            mg.translate(w / 2, h / 2);
            mg.rotate(p.rad);
            mg.scale(p.scale, p.scale);
            mg.translate(-p.x, -p.y);
            mg.drawImage(mask, 0, 0, source.width, source.height);
            mg.setTransform(1, 0, 0, 1, 0, 0);
            mg.globalCompositeOperation = 'source-in';
            mg.drawImage(c, 0, 0);
            if (v('bg') === 'solid') {
                g.fillStyle = v('color');
                g.fillRect(0, 0, w, h);
            } else {
                const blur = canvas(w, h),
                    bg = blur.getContext('2d');
                if (!('filter' in bg)) throw Error('Blur unavailable in this browser. Choose Original.');
                bg.filter = 'blur(' + Math.max(0.5, (n('blur') * w) / 420) + 'px)';
                bg.drawImage(c, 0, 0);
                g.drawImage(blur, 0, 0);
            }
            g.drawImage(m, 0, 0);
        }
        const img = g.getImageData(0, 0, w, h),
            d = img.data,
            look = v('look');
        let lift = n('brightness'),
            contrast = n('contrast') / 100,
            sat = n('saturation') / 100,
            tint = 0;
        if (look === 'enhance') {
            let total = 0,
                count = 0;
            for (let i = 0; i < d.length; i += 40) {
                total += 0.213 * d[i] + 0.715 * d[i + 1] + 0.072 * d[i + 2];
                count++;
            }
            lift += clamp((140 - total / count) * 0.32, -18, 18);
            contrast *= 1.06;
            sat *= 1.05;
        }
        if (look === 'warm') tint = 15;
        if (look === 'cool') tint = -15;
        if (look === 'mono') sat = 0;
        if (look === 'soft') contrast *= 0.84;
        for (let i = 0; i < d.length; i += 4) {
            const l = 0.213 * d[i] + 0.715 * d[i + 1] + 0.072 * d[i + 2];
            for (let j = 0; j < 3; j++)
                d[i + j] = (l + (d[i + j] - l) * sat - 128) * contrast + 128 + lift + (1 - j) * tint;
        }
        g.putImageData(img, 0, 0);
    }
    function resize() {
        if (!dim) return;
        const [w, h] = dim.px,
            scale = Math.min(($('stage').clientWidth - 24) / w, Math.min(510, innerHeight * 0.6) / h);
        $('frame').style.width = Math.max(1, w * scale) + 'px';
    }
    new ResizeObserver(resize).observe($('stage'));
    function update(auto = false) {
        clearTimeout(job);
        cancelAnimationFrame(raf);
        revision++;
        latest = null;
        $('download').disabled = $('proof').disabled = $('print').disabled = true;
        $('live').hidden = true;
        $('live').removeAttribute('src');
        if (url) {
            URL.revokeObjectURL(url);
            url = null;
            $('encoded').removeAttribute('src');
        }
        $('compression').hidden = v('format') !== 'JPEG';
        $('guide').hidden = !on('showGuide');
        for (const [k, id, suffix] of [
            ['zv', 'zoom', '%'],
            ['av', 'angle', '°'],
            ['hv', 'head', '%'],
            ['tv', 'top', '%'],
            ['bv', 'brightness', ''],
            ['cv', 'contrast', '%'],
            ['sv', 'saturation', '%'],
            ['qv', 'quality', '%'],
        ])
            txt(k, v(id) + suffix);
        $('guide').style.top = n('top') + '%';
        $('guide').style.height = n('head') + '%';
        txt('actual', '');
        txt('notice', '');
        txt('printStatus', '');
        try {
            measure();
        } catch (e) {
            dim = null;
            txt('measures', e.message);
            return;
        }
        if (!source) return;
        if (auto) align();
        txt('notice', on('creative') ? 'Personal edits enabled.' : '');
        txt('zv', v('zoom') + '%');
        txt('av', v('angle') + '°');
        const [w, h] = dim.px,
            s = Math.min(1, 900 / Math.max(w, h));
        const pw = Math.max(1, Math.round(w * s)),
            ph = Math.max(1, Math.round(h * s));
        if (preview.width !== pw || preview.height !== ph) {
            preview.width = pw;
            preview.height = ph;
        }
        resize();
        raf = requestAnimationFrame(() => {
            try {
                draw(preview);
            } catch (e) {
                txt('notice', e.message);
                return;
            }
        });
        if (chosen?.info) {
            txt('notice', 'Guidance only. The service requests an uncropped original.');
            return;
        }
        if (v('format') === 'JPEG' && v('limit') !== '' && n('limit') < 1) {
            txt('notice', 'Enter a limit of at least 1 KB or leave it blank.');
            return;
        }
        txt('actual', 'Measuring output…');
        job = setTimeout(() => encode(revision), 180);
    }
    async function encode(id) {
        try {
            const d = dim,
                c = canvas(...d.px),
                jpeg = v('format') === 'JPEG',
                mime = jpeg ? 'image/jpeg' : 'image/png',
                limit = jpeg ? n('limit') * 1000 : 0;
            draw(c);
            async function attempt(q) {
                if (id !== revision) throw Error('Changed');
                const blob = await new Promise((resolve, reject) =>
                    c.toBlob(
                        (b) => (b && b.type === mime ? resolve(b) : reject(Error('Encoding failed.'))),
                        mime,
                        q / 100,
                    ),
                );
                return new Blob([density(new Uint8Array(await blob.arrayBuffer()), d.dpi, jpeg)], {
                    type: mime,
                });
            }
            const { file, quality } = await compress(n('quality'), limit, attempt);
            if (id !== revision) return;
            const test = await createImageBitmap(file);
            const ok = test.width === d.px[0] && test.height === d.px[1];
            test.close();
            if (!ok) throw Error('Output dimensions changed.');
            if (id !== revision) return;
            const alerts = [];
            if (on('creative'))
                alerts.push('Personal edit. Check restrictions on filters and background changes.');
            if (limit && file.size > limit)
                alerts.push('Target missed. Reduce dimensions only if permitted.');
            if (chosen?.min && file.size < chosen.min * 1000)
                alerts.push('Below the stated minimum file size.');
            if (chosen?.max && file.size > chosen.max * 1000)
                alerts.push('Above the stated maximum file size.');
            if (chosen?.u === 'px' && !jpeg)
                alerts.push('Check accepted file types. The application may require JPEG.');
            if (position(...d.px).scale > 1.01)
                alerts.push('Upscaled. A higher-resolution original may give better detail.');
            if (chosen?.kind === 'catalog' || chosen?.kind === 'archive' || chosen?.kind === 'directory')
                alerts.push('Unverified reference. Check your issuing office.');
            txt('notice', alerts.join(' '));
            txt(
                'actual',
                d.px.join(' × ') +
                    ' px · ' +
                    file.size.toLocaleString() +
                    ' bytes · ' +
                    (file.size / 1000).toFixed(1) +
                    ' KB' +
                    (jpeg ? ' · JPEG ' + quality + '%' : ' · PNG') +
                    (limit && file.size <= limit ? ' · Target met' : ''),
            );
            latest = { file, d, jpeg };
            url = URL.createObjectURL(file);
            $('encoded').src = url;
            $('live').onload = () => {
                if (id === revision) $('live').hidden = false;
            };
            $('live').src = url;
            $('download').disabled = $('proof').disabled = false;
            layout();
        } catch (e) {
            if (id === revision) {
                txt('actual', '');
                txt('notice', e.message);
            }
        }
    }
    function layout() {
        $('print').disabled = true;
        if (!latest) return;
        try {
            let paper = v('paper').split(',').map(Number);
            if (v('orientation') === 'Landscape') paper.reverse();
            for (const k of ['copies', 'gap', 'margin'])
                if (!v(k) || !$(k).checkValidity()) throw Error('Check copies, gap and margin.');
            const points = sheet(latest.d, ...paper, n('gap'), n('margin'), n('copies'));
            txt('printStatus', points.length + ' of ' + n('copies') + ' requested copies fit on one sheet.');
            $('print').disabled = false;
            return { paper, points };
        } catch (e) {
            txt('printStatus', e.message);
        }
    }
    function download(blob, name) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    $('print').onclick = async () => {
        const plan = layout();
        if (!plan) return;
        const { d, file, jpeg } = latest,
            id = revision;
        try {
            const doc = await PDFLib.PDFDocument.create(),
                factor = 72 / 25.4,
                page = doc.addPage(plan.paper.map((x) => x * factor));
            const image = await doc[jpeg ? 'embedJpg' : 'embedPng'](await file.arrayBuffer());
            for (const [left, bottom] of plan.points) {
                const rect = {
                    x: left * factor,
                    y: bottom * factor,
                    width: d.mm[0] * factor,
                    height: d.mm[1] * factor,
                };
                page.drawImage(image, rect);
                if (on('marks'))
                    page.drawRectangle({
                        ...rect,
                        borderWidth: 0.25,
                        borderColor: PDFLib.rgb(0.55, 0.55, 0.55),
                    });
            }
            const bytes = await doc.save();
            if (id === revision) download(new Blob([bytes], { type: 'application/pdf' }), 'photo-sheet.pdf');
        } catch (e) {
            txt('printStatus', e.message);
        }
    };
    $('download').onclick = () => {
        if (latest) download(latest.file, 'photo-' + latest.d.px.join('x') + (latest.jpeg ? '.jpg' : '.png'));
    };
    $('proof').onclick = () => {
        $('inspect').hidden = !$('inspect').hidden;
        txt('proof', $('inspect').hidden ? 'Inspect encoded file' : 'Hide encoded file');
    };
    function worker(fn) {
        const blob = URL.createObjectURL(
            new Blob(['(' + fn.toString() + ')()'], { type: 'text/javascript' }),
        );
        try {
            return new Worker(blob);
        } finally {
            URL.revokeObjectURL(blob);
        }
    }
    function stopFace() {
        faceWorker?.terminate();
        faceWorker = null;
        loading = false;
        $('auto').disabled = false;
    }
    function detect() {
        if (!source || loading) return;
        loading = true;
        $('auto').disabled = true;
        moved = false;
        say('Loading face detection on your device…');
        const c = canvas(320, 240),
            g = c.getContext('2d'),
            scale = Math.min(320 / source.width, 240 / source.height),
            x = (320 - source.width * scale) / 2,
            y = (240 - source.height * scale) / 2;
        g.fillStyle = '#808080';
        g.fillRect(0, 0, 320, 240);
        g.drawImage(source, x, y, 320 - 2 * x, 240 - 2 * y);
        const pixels = g.getImageData(0, 0, 320, 240).data;
        try {
            const w = (faceWorker = worker(photoFaceWorker));
            function failed() {
                if (w !== faceWorker) return;
                stopFace();
                say('Automatic detection unavailable. Center the face manually using the guides.');
            }
            w.onerror = failed;
            setTimeout(failed, 60000);
            w.onmessage = ({ data }) => {
                if (w !== faceWorker) return;
                if (data.error) return failed();
                stopFace();
                if (data.faces.length !== 1) {
                    face = null;
                    say(
                        data.faces.length
                            ? 'Multiple faces. Use a single-person photo.'
                            : 'No face detected. Drag and zoom manually.',
                    );
                    return;
                }
                const f = data.faces[0];
                face = { x: (f.x - x) / scale, y: (f.y - y) / scale, w: f.w / scale, h: f.h / scale };
                if (!moved) {
                    update(true);
                    say('Face centered automatically. Check crown, chin, eyes and margins. Drag to refine.');
                } else say('Face found. Kept your manual placement. Choose Auto crop to align again.');
            };
            w.postMessage({ runtime, url: new URL('vendor/face.onnx', base).href, pixels }, [pixels.buffer]);
        } catch {
            stopFace();
            say('Position the face manually.');
        }
    }
    function finishAI() {
        maskWorker?.terminate();
        maskWorker = null;
        txt('ai', mask ? 'Rebuild background mask' : 'Load portrait AI & isolate background');
    }
    $('ai').onclick = () => {
        if (!source) {
            txt('aiStatus', 'Choose a portrait first.');
            return;
        }
        if (maskWorker) {
            finishAI();
            txt('aiStatus', 'Canceled.');
            return;
        }
        const c = canvas(512, 512),
            g = c.getContext('2d');
        g.drawImage(source, 0, 0, 512, 512);
        const pixels = g.getImageData(0, 0, 512, 512).data;
        try {
            const w = (maskWorker = worker(photoZoneInference));
            txt('ai', 'Cancel AI');
            function fail() {
                if (w === maskWorker) {
                    finishAI();
                    txt('aiStatus', 'Model unavailable. Original background retained.');
                }
            }
            w.onerror = fail;
            setTimeout(fail, 120000);
            w.onmessage = ({ data }) => {
                if (w !== maskWorker) return;
                if (data.status) return txt('aiStatus', data.status);
                if (data.error) return fail();
                mask = canvas(data.w, data.h);
                const mg = mask.getContext('2d'),
                    alpha = mg.createImageData(data.w, data.h);
                for (let i = 0; i < data.mask.length; i++) alpha.data[i * 4 + 3] = data.mask[i];
                mg.putImageData(alpha, 0, 0);
                finishAI();
                $('bgControls').hidden = false;
                set('bg', 'blur');
                txt('aiStatus', 'Mask ready. Inspect edges before saving.');
                update();
            };
            w.postMessage({ base: runtime, pixels, w: 512, h: 512, model: 'modnet' }, [pixels.buffer]);
        } catch {
            finishAI();
            txt('aiStatus', 'Could not start portrait AI.');
        }
    };
    function resetFX() {
        finishAI();
        $('creative').checked = false;
        $('creativePanel').hidden = true;
        for (const [k, value] of Object.entries({
            look: 'none',
            bg: 'original',
            brightness: 0,
            contrast: 100,
            saturation: 100,
            blur: 9,
            color: '#ffffff',
        }))
            set(k, value);
    }
    function clear() {
        token++;
        stopFace();
        source?.close();
        source = face = mask = drag = null;
        resetFX();
        $('bgControls').hidden = true;
        txt('aiStatus', 'Optional download · portrait model 6.6 MB plus shared runtime.');
        $('frame').hidden = true;
        $('placeholder').hidden = false;
        preview.width = 1;
        preview.height = 1;
        txt('filename', 'JPEG, PNG, WebP, AVIF or BMP');
        say('Open a photo for automatic alignment.');
        update();
    }
    async function open(file) {
        if (!file) return;
        const id = ++token;
        try {
            if (!/^image\/(jpeg|png|webp|avif|bmp)$/.test(file.type) || file.size > 60000000)
                throw Error('Choose a supported photo under 60 MB.');
            const img = await createImageBitmap(file);
            if (id !== token) {
                img.close();
                return;
            }
            if (img.width * img.height > 50000000) {
                img.close();
                throw Error('Choose a photo up to 50 MP.');
            }
            clear();
            source = img;
            txt('filename', file.name + ' · ' + img.width + ' × ' + img.height);
            $('frame').hidden = false;
            $('placeholder').hidden = true;
            center();
            update();
            detect();
        } catch (e) {
            say(e.message);
        }
    }
    $('open').onclick = () => $('file').click();
    $('file').onchange = (e) => {
        open(e.target.files[0]);
        e.target.value = '';
    };
    $('clear').onclick = clear;
    root.ondragover = (e) => e.preventDefault();
    root.ondrop = (e) => {
        e.preventDefault();
        open(e.dataTransfer.files[0]);
    };
    document.addEventListener('paste', (e) => {
        if (e.clipboardData.files.length) open(e.clipboardData.files[0]);
    });
    $('center').onclick = () => {
        moved = true;
        center();
        update();
    };
    $('auto').onclick = () => {
        if (face) {
            moved = false;
            update(true);
            say('Automatic placement restored. Check the guides.');
        } else detect();
    };
    for (const k of ['left', 'right'])
        $(k).onclick = () => {
            moved = true;
            quarter += k === 'left' ? -90 : 90;
            update();
        };
    function move(x, y) {
        const p = position(preview.width, preview.height);
        cx = p.x - (p.cos * x + p.sin * y) / p.scale;
        cy = p.y - (-p.sin * x + p.cos * y) / p.scale;
        moved = true;
        update();
    }
    preview.onpointerdown = (e) => {
        if (source && e.isPrimary && dim) {
            preview.setPointerCapture(e.pointerId);
            drag = { x: e.clientX, y: e.clientY };
        }
    };
    preview.onpointermove = (e) => {
        if (!drag || !e.isPrimary) return;
        const r = preview.getBoundingClientRect();
        move(
            ((e.clientX - drag.x) * preview.width) / r.width,
            ((e.clientY - drag.y) * preview.height) / r.height,
        );
        drag = { x: e.clientX, y: e.clientY };
    };
    preview.onlostpointercapture = preview.onpointercancel = preview.onpointerup = () => (drag = null);
    preview.onkeydown = (e) => {
        const vec = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (vec && source) {
            e.preventDefault();
            move(...vec.map((x) => x * (e.shiftKey ? 10 : 1)));
        }
    };
    for (const k of ['w', 'h'])
        $(k).oninput = () => {
            if (chosen) {
                chosen = null;
                txt('chosen', 'Custom size');
                reference();
                search();
            }
            update();
        };
    $('dpi').oninput = () => {
        if (chosen && chosen.u !== v('unit') && n('dpi') > 0) {
            const { w, h, u } = chosen;
            try {
                const pair = convert(dimensions(w, h, u, n('dpi')), v('unit'));
                sizeValues(...pair, v('unit'));
            } catch {
                sizeValues(w, h, u);
            }
        }
        search();
        update();
    };
    for (const k of [
        'format',
        'limit',
        'quality',
        'look',
        'bg',
        'brightness',
        'contrast',
        'saturation',
        'blur',
        'color',
        'showGuide',
        'zoom',
        'angle',
        'top',
        'head',
    ])
        $(k).oninput = () => {
            if (k === 'zoom' || k === 'angle') moved = true;
            if (k === 'head' || k === 'top') $('top').max = 100 - n('head');
            update();
        };
    $('creative').onchange = () => {
        $('creativePanel').hidden = !on('creative');
        if (!on('creative')) finishAI();
        update();
    };
    $('resetFX').onclick = () => {
        resetFX();
        update();
    };
    for (const k of ['paper', 'orientation', 'margin', 'copies', 'gap', 'marks']) $(k).oninput = layout;
    search();
    update();
})();
