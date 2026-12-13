(() => {
    'use strict';
    const base = new URL('../', document.currentScript.src),
        root = document.querySelector('.wm'),
        $ = (id) => root.querySelector('#' + id),
        all = (q) => root.querySelectorAll(q),
        val = (id) => $(id).value;
    const { canvas, clamp, dimensions, photo, stamp, logoPixels, tokens } = WMRender;
    const notify = (m) => ($('status').textContent = m);
    const defaults = {
        text: '© {year} Your Name',
        font: 'great-vibes',
        bold: false,
        italic: false,
        tracking: 0,
        leading: 125,
        align: 'center',
        ink: '#ffffff',
        end: '#80f5d4',
        gradient: false,
        stroke: 0,
        outlineInk: '#101d27',
        shadow: true,
        shadowInk: '#11151d',
        soft: 1.3,
        offset: 0.4,
        plate: false,
        paper: '#101c27',
        paperAlpha: 65,
        padding: 5,
        radius: 3,
        size: 25,
        opacity: 85,
        angle: 0,
        x: 95,
        y: 95,
        blend: 'source-over',
        repeat: 'single',
        gapX: 35,
        gapY: 25,
        key: false,
        keyColor: '#ffffff',
        threshold: 26,
        feather: 15,
        tint: false,
        shading: false,
        trim: true,
        mirror: false,
        visible: true,
        cutLeft: 0,
        cutRight: 0,
        cutTop: 0,
        cutBottom: 0,
    };
    const clean = { brightness: 100, contrast: 100, saturation: 100, sepia: 0, gray: 0, hue: 0 };
    const fonts = window.WMFonts,
        loaded = new Map(),
        bitmaps = new WeakMap();
    let items = [],
        current = 0,
        layers = [{ ...defaults }],
        active = 0,
        fx = { ...clean },
        past = [],
        future = [],
        group = '',
        tab = 'style',
        crop = null,
        zoom = 1,
        px = 0,
        py = 0,
        pan = false,
        before = false,
        drag = null,
        boxes = [],
        frame = 0,
        busy = false,
        cancelled = false,
        cancelAI,
        replace = false;
    const layer = () => layers[active],
        item = () => items[current],
        preview = $('preview'),
        stage = $('stage');
    let background = canvas(1, 1),
        dirty = true;
    function fields(parent, rows) {
        for (const [key, title, a, b, c = 1] of rows) {
            const label = document.createElement('label'),
                select = Array.isArray(a),
                range = typeof a === 'number';
            const el = document.createElement(select ? 'select' : 'input');
            el.dataset.key = key;
            el.id = key;
            if (select) for (const o of a) el.add(new Option(...(Array.isArray(o) ? o : [o, o])));
            else el.type = range ? 'range' : a;
            if (range) {
                el.min = a;
                el.max = b;
                el.step = c;
                const out = document.createElement('output');
                out.htmlFor.add(key);
                label.append(out);
            }
            if (a === 'checkbox') {
                label.className = 'check';
                label.append(el, title);
            } else label.append(title, el);
            $(parent).append(label);
        }
    }
    fields('typography', [
        ['align', 'Line alignment', ['left', 'center', 'right']],
        ['tracking', 'Letter spacing', -8, 38],
        ['leading', 'Line height (%)', 75, 200],
        ['gradient', 'Gradient lettering', 'checkbox'],
        ['end', 'Second color', 'color'],
        ['stroke', 'Outline thickness', 0, 12, 0.5],
        ['outlineInk', 'Outline color', 'color'],
    ]);
    fields('logoTools', [
        ['key', 'Remove a color', 'checkbox'],
        ['keyColor', 'Color to remove', 'color'],
        ['threshold', 'Tolerance', 0, 245],
        ['feather', 'Soften transition', 0, 80],
        ['trim', 'Trim transparent padding', 'checkbox'],
        ['mirror', 'Mirror logo', 'checkbox'],
        ['tint', 'Recolor logo', 'checkbox'],
        ['shading', 'Preserve shading', 'checkbox'],
    ]);
    fields('logoCrop', [
        ['cutLeft', 'Left inset (%)', 0, 49],
        ['cutRight', 'Right inset (%)', 0, 49],
        ['cutTop', 'Top inset (%)', 0, 49],
        ['cutBottom', 'Bottom inset (%)', 0, 49],
    ]);
    fields('common', [
        ['ink', 'Watermark color', 'color'],
        ['size', 'Width (% of photo)', 2, 100, 0.5],
        ['opacity', 'Opacity (%)', 0, 100],
        ['angle', 'Rotation (°)', -180, 180],
        [
            'blend',
            'Blend mode',
            [
                ['Normal', 'source-over'],
                'multiply',
                'screen',
                'overlay',
                'soft-light',
                'hard-light',
                'darken',
                'lighten',
                'difference',
                'exclusion',
                'color',
                'luminosity',
            ],
        ],
    ]);
    fields('decoration', [
        ['shadow', 'Drop shadow', 'checkbox'],
        ['shadowInk', 'Shadow color', 'color'],
        ['soft', 'Blur', 0, 9, 0.1],
        ['offset', 'Offset', -6, 6, 0.1],
        ['plate', 'Background panel', 'checkbox'],
        ['paper', 'Panel color', 'color'],
        ['paperAlpha', 'Panel opacity', 0, 100],
        ['padding', 'Padding', 0, 30],
        ['radius', 'Round corners', 0, 30],
    ]);
    fields('position', [
        ['x', 'Horizontal (%)', 0, 100, 0.1],
        ['y', 'Vertical (%)', 0, 100, 0.1],
        [
            'repeat',
            'Pattern',
            [
                ['Single', 'single'],
                ['Grid', 'grid'],
                ['Staggered', 'stagger'],
                ['Horizontal row', 'row'],
                ['Vertical column', 'column'],
            ],
        ],
        ['gapX', 'Column spacing (%)', 5, 100],
        ['gapY', 'Row spacing (%)', 5, 100],
    ]);
    fields('adjust', [
        ['brightness', 'Brightness', 0, 200],
        ['contrast', 'Contrast', 0, 200],
        ['saturation', 'Saturation', 0, 220],
        ['gray', 'Grayscale', 0, 100],
        ['sepia', 'Sepia', 0, 100],
        ['hue', 'Hue (°)', -180, 180],
    ]);
    const palette = document.createElement('div');
    palette.className = 'row palette';
    const hexInput = document.createElement('input');
    hexInput.type = 'text';
    hexInput.maxLength = 7;
    hexInput.setAttribute('aria-label', 'Watermark hex color');
    palette.append(hexInput);
    function setInk(hex) {
        $('ink').value = hex;
        $('ink').oninput();
        group = '';
    }
    hexInput.onchange = () => {
        const c = hexInput.value.replace(/^#/, '');
        if (/^[0-9a-f]{6}$/i.test(c)) setInk('#' + c);
        else hexInput.value = layer().ink;
    };
    for (const color of ['#ffffff', '#101822', '#df2640', '#fbc654', '#00a77d', '#1875ee', '#864de0']) {
        const b = document.createElement('button');
        b.style.background = color;
        b.setAttribute('aria-label', 'Use ' + color);
        b.title = color;
        b.onclick = () => setInk(color);
        palette.append(b);
    }
    $('ink').parentNode.after(palette);
    function catalogue() {
        const select = $('font'),
            groups = new Map();
        select.replaceChildren();
        for (const f of fonts) {
            if (!f.name.toLowerCase().includes(val('search').trim().toLowerCase())) continue;
            if (!groups.has(f.group)) {
                const g = document.createElement('optgroup');
                g.label = f.group;
                select.append(g);
                groups.set(f.group, g);
            }
            groups.get(f.group).append(new Option(f.name, f.slug));
        }
        if (!select.options.length) select.add(new Option('No matching fonts', ''));
        select.value = layer().font;
    }
    $('search').oninput = catalogue;
    function loadFont(slug) {
        if (!loaded.has(slug)) {
            const f = fonts.find((o) => o.slug === slug);
            const task = Promise.all(
                f.subsets.map(async (s) => {
                    const face = new FontFace(
                        'wm-' + slug,
                        'url("' + new URL('fonts/' + slug + '-' + s + '.woff2', base) + '")',
                    );
                    await face.load();
                    document.fonts.add(face);
                }),
            )
                .then(() => refresh())
                .catch(() => {
                    loaded.delete(slug);
                    throw Error('Could not load ' + f.name + '. Choose another font or retry.');
                });
            loaded.set(slug, task);
        }
        return loaded.get(slug);
    }
    function fontReady() {
        return Promise.all(layers.filter((l) => l.visible && !l.logo).map((l) => loadFont(l.font)));
    }
    function state() {
        return {
            layers: layers.map((l) => ({ ...l })),
            active,
            fx: { ...fx },
            current,
            edits: items.map((i) => ({ crop: i.crop.slice(), turn: i.turn, flipH: i.flipH, flipV: i.flipV })),
        };
    }
    function save(key = '') {
        if (key && group === key) return;
        group = key;
        past.push(state());
        if (past.length > 30) past.shift();
        future = [];
        buttons();
    }
    function restore(a, b) {
        if (!a.length || busy) return;
        b.push(state());
        const s = a.pop();
        ({ layers, active, fx, current } = s);
        s.edits.forEach((e, i) => Object.assign(items[i], e));
        group = '';
        crop = null;
        before = false;
        fit();
        sync(true);
    }
    function buttons() {
        $('undo').disabled = !past.length;
        $('redo').disabled = !future.length;
        for (const id of ['download', 'zip', 'cloud', 'copy', 'compare', 'remove'])
            $(id).disabled = !item() || !!crop;
        for (const id of ['left', 'right', 'flipH', 'flipV', 'crop', 'uncrop']) $(id).disabled = !item();
        $('cloud').hidden = !root.hasAttribute('data-cloud');
        $('delete').disabled = layers.length === 1;
        $('copy').hidden = !navigator.clipboard?.write || !window.ClipboardItem;
        $('controls').hidden = !item();
        preview.hidden = !item();
        $('welcome').hidden = !!item();
        $('box').hidden = !crop;
        $('customRatio').hidden = val('ratio') !== 'Custom';
        $('customSize').hidden = val('limit') !== 'custom';
        $('qualityValue').value = val('quality');
        $('pan').setAttribute('aria-pressed', pan);
        $('compare').setAttribute('aria-pressed', before);
        $('format').disabled = $('overlay').checked;
        $('quality').disabled = val('format') === 'PNG';
        $('matte').disabled = val('format') !== 'JPG';
        $('zip').textContent = items.length ? 'ZIP (' + items.length + ')' : 'Batch ZIP';
    }
    function sync(full = false) {
        const l = layer();
        buttons();
        if (full) {
            $('search').value = '';
            catalogue();
            $('current').replaceChildren(
                ...items.map((o, i) => new Option(i + 1 + ' / ' + items.length + ' · ' + o.name, i)),
            );
            $('current').value = current;
        }
        $('layers').replaceChildren(
            ...layers.map(
                (o, i) =>
                    new Option(
                        i +
                            1 +
                            ' · ' +
                            (o.visible ? '' : 'Hidden · ') +
                            (o.logo ? o.logoName : o.text.slice(0, 35) || 'Text'),
                        i,
                    ),
            ),
        );
        $('layers').value = active;
        $('show').textContent = l.visible ? 'Hide' : 'Show';
        $('logoStyle').hidden = !l.logo;
        $('textStyle').hidden = !!l.logo;
        for (const el of all('[data-key]')) {
            const key = el.dataset.key,
                v = key in fx ? fx[key] : l[key];
            if (el.type === 'checkbox') el.checked = v;
            else if (el.value !== String(v)) el.value = v;
            if (el.type === 'range') el.parentNode.querySelector('output').value = v;
        }
        for (const [keys, show] of [
            ['ink', !l.logo || l.tint],
            ['end', l.gradient],
            ['outlineInk', l.stroke],
            ['shadowInk soft offset', l.shadow],
            ['paper paperAlpha padding radius', l.plate],
            ['keyColor threshold feather', l.key],
            ['shading', l.tint],
            ['gapX', !['column', 'single'].includes(l.repeat)],
            ['gapY', !['row', 'single'].includes(l.repeat)],
        ])
            for (const k of keys.split(' ')) $(k).parentNode.hidden = !show;
        palette.hidden = !!l.logo && !l.tint;
        hexInput.value = l.ink;
        if (!l.logo) {
            $('specimen').style.fontFamily = 'wm-' + l.font + ',sans-serif';
            $('specimen').textContent =
                tokens(l.text, item() || { name: 'Photo' }, current) || 'Your signature';
            loadFont(l.font).catch((e) => notify(e.message));
        }
        fontReady().catch((e) => notify(e.message));
        refresh(full);
    }
    function panel(name) {
        tab = name;
        if (name !== 'photo' && crop) {
            crop = null;
            fit();
            refresh(true);
        }
        for (const b of all('[data-tab]')) {
            const on = b.dataset.tab === name;
            b.setAttribute('aria-pressed', on);
            $(b.dataset.tab).hidden = !on;
        }
        buttons();
    }
    for (const b of all('[data-tab]')) b.onclick = () => panel(b.dataset.tab);
    for (const el of all('[data-key]')) {
        el.oninput = () => {
            const k = el.dataset.key;
            if (k === 'font' && !el.value) return;
            save(k);
            before = false;
            const obj = k in fx ? fx : layer();
            obj[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
            if (obj === fx) dirty = true;
            sync();
        };
        el.onchange = () => (group = '');
    }
    for (const b of all('[data-token]'))
        b.onclick = () => {
            const t = $('text');
            t.setRangeText(b.dataset.token, t.selectionStart, t.selectionEnd, 'end');
            t.oninput();
            t.focus();
        };
    function select(i) {
        active = i;
        before = false;
        panel('style');
        sync(true);
    }
    function add(l) {
        if (layers.length >= 10) return notify('Up to 10 layers per design.');
        save();
        if (l.logo && layers.length === 1 && !layer().logo && layer().text === defaults.text) layers[0] = l;
        else layers.push(l);
        select(layers.length - 1);
    }
    $('addText').onclick = () => add({ ...defaults, text: 'Your text', x: 50, y: 50, font: 'manrope' });
    $('layers').onchange = () => select(+val('layers'));
    $('delete').onclick = () => {
        save();
        layers.splice(active, 1);
        select(Math.max(0, active - 1));
    };
    $('raise').onclick = () => {
        save();
        layers.push(...layers.splice(active, 1));
        select(layers.length - 1);
    };
    $('show').onclick = () => {
        save();
        layer().visible = !layer().visible;
        sync();
    };
    $('duplicate').onclick = () => add({ ...layer(), y: layer().y > 50 ? layer().y - 10 : layer().y + 10 });
    $('reset').onclick = () => {
        save();
        const l = layer();
        layers[active] = {
            ...defaults,
            ...(l.logo
                ? { logo: l.original, original: l.original, logoName: l.logoName, shadow: false }
                : { text: l.text }),
        };
        sync(true);
    };
    $('undo').onclick = () => restore(past, future);
    $('redo').onclick = () => restore(future, past);
    for (const y of [4, 50, 96])
        for (const x of [4, 50, 96]) {
            const btn = document.createElement('button');
            btn.textContent =
                { 4: 'Top', 50: 'Middle', 96: 'Bottom' }[y] +
                ' ' +
                { 4: 'left', 50: 'center', 96: 'right' }[x];
            btn.onclick = () => {
                save();
                Object.assign(layer(), { x, y });
                sync();
            };
            $('anchors').append(btn);
        }
    for (const b of all('[data-layout]'))
        b.onclick = () => {
            const layouts = {
                signature: { size: 25, x: 95, y: 95, opacity: 85 },
                proof: {
                    size: 24,
                    x: 50,
                    y: 50,
                    opacity: 38,
                    angle: -25,
                    repeat: 'stagger',
                    gapX: 32,
                    gapY: 24,
                },
                center: { size: 44, x: 50, y: 50, opacity: 62 },
                credit: { size: 20, x: 3, y: 96, plate: true },
            };
            save();
            Object.assign(layer(), { repeat: 'single', angle: 0, plate: false }, layouts[b.dataset.layout]);
            sync();
        };
    for (const b of all('[data-fx]'))
        b.onclick = () => {
            save();
            fx = {
                ...clean,
                ...{
                    mono: { gray: 100 },
                    warm: { sepia: 30, saturation: 115 },
                    punch: { contrast: 120, saturation: 140 },
                }[b.dataset.fx],
            };
            sync(true);
        };
    function mark(l) {
        if (!l.logo) return null;
        const key = [
            l.tint,
            l.ink,
            l.shading,
            l.trim,
            l.threshold,
            l.feather,
            l.keyColor,
            l.key,
            l.cutLeft,
            l.cutRight,
            l.cutTop,
            l.cutBottom,
        ].join();
        let cache = bitmaps.get(l);
        if (!cache || cache.src !== l.logo || cache.key !== key) {
            cache = { src: l.logo, key, output: logoPixels(l.logo, l) };
            bitmaps.set(l, cache);
        }
        return cache.output;
    }
    function refresh(full = false) {
        if (full) dirty = true;
        if (!frame) frame = requestAnimationFrame(draw);
    }
    function fit() {
        zoom = 1;
        px = py = 0;
        place();
    }
    function place() {
        if (!item() || !stage.clientWidth) return;
        const scale = zoom * Math.min(stage.clientWidth / preview.width, stage.clientHeight / preview.height);
        const w = scale * preview.width,
            h = scale * preview.height;
        const a = Math.max(0, (w + stage.clientWidth) / 2 - 40),
            b = Math.max(0, (h + stage.clientHeight) / 2 - 40);
        px = clamp(px, -a, a);
        py = clamp(py, -b, b);
        Object.assign(preview.style, {
            width: w + 'px',
            height: h + 'px',
            transform: 'translate(' + px + 'px,' + py + 'px)',
            cursor: pan ? 'grab' : crop ? 'crosshair' : 'move',
        });
    }
    function limit() {
        return val('limit') === 'custom' ? clamp(+val('max'), 1, 16384) : Number(val('limit'));
    }
    function draw() {
        frame = 0;
        const o = item(),
            l = layer();
        if (l.logo) {
            const pic = mark(l),
                ctx = $('logoPreview').getContext('2d'),
                s = Math.min(260 / pic.width, 96 / pic.height);
            ctx.clearRect(0, 0, 260, 96);
            ctx.drawImage(
                pic,
                (260 - s * pic.width) / 2,
                (96 - s * pic.height) / 2,
                s * pic.width,
                s * pic.height,
            );
        }
        if (!o) {
            preview.width = background.width = 1;
            return;
        }
        if (dirty) {
            const [w, h] = crop
                ? [o.proxy.width, o.proxy.height]
                : dimensions(o, Math.min(1440, limit() || 1440));
            background = canvas(w, h);
            const scaled = {
                ...o,
                crop: o.crop.map((v, i) => v * (i % 2 ? o.proxy.height / o.height : o.proxy.width / o.width)),
            };
            photo(background.getContext('2d'), o.proxy, scaled, fx, !!crop);
            preview.width = w;
            preview.height = h;
            place();
            dirty = false;
        }
        const W = preview.width,
            H = preview.height,
            g = preview.getContext('2d');
        g.clearRect(0, 0, W, H);
        if (crop || before || !$('overlay').checked) g.drawImage(background, 0, 0);
        boxes = [];
        if (crop) {
            const [x, y, w, h] = crop.map((v, i) => v * (i % 2 ? H / o.height : W / o.width));
            g.fillStyle = '#081626a8';
            g.beginPath();
            g.rect(0, 0, W, H);
            g.rect(x, y, w, h);
            g.fill('evenodd');
            g.lineWidth = W / 450;
            g.strokeStyle = 'white';
            g.strokeRect(x, y, w, h);
        } else if (!before) boxes = layers.map((k) => (k.visible ? stamp(g, k, o, current, mark(k)) : null));
        if (!crop && val('format') === 'JPG') {
            g.save();
            g.globalCompositeOperation = 'destination-over';
            g.fillStyle = val('matte');
            g.fillRect(0, 0, W, H);
            g.restore();
        }
        $('dims').textContent = dimensions(o, limit()).join(' × ') + ' px';
    }
    new ResizeObserver(place).observe(stage);
    $('fit').onclick = fit;
    function magnify(s) {
        zoom = clamp(zoom * s, 1, 10);
        if (zoom === 1) fit();
        else place();
    }
    $('plus').onclick = () => magnify(1.3);
    $('minus').onclick = () => magnify(1 / 1.3);
    $('pan').onclick = () => {
        pan = !pan;
        buttons();
        place();
    };
    $('compare').onclick = () => {
        before = !before;
        buttons();
        refresh();
    };
    stage.onwheel = (e) => {
        if (item() && !e.ctrlKey) {
            e.preventDefault();
            magnify(e.deltaY > 0 ? 0.85 : 1.18);
        }
    };
    function point(e) {
        const r = preview.getBoundingClientRect();
        return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    }
    preview.onpointerdown = (e) => {
        if (drag || busy) return;
        e.preventDefault();
        preview.setPointerCapture(e.pointerId);
        const [x, y] = point(e),
            l = layer();
        drag = {
            id: e.pointerId,
            x,
            y,
            sx: e.clientX - px,
            sy: e.clientY - py,
            pan: pan || e.shiftKey || before,
            b: boxes[active],
            ox: l.x,
            oy: l.y,
        };
    };
    preview.onpointermove = (e) => {
        if (!drag || drag.id !== e.pointerId) return;
        if (drag.pan) {
            px = e.clientX - drag.sx;
            py = e.clientY - drag.sy;
            place();
            return;
        }
        const [x, y] = point(e);
        if (crop) {
            const o = item(),
                a = clamp(x, 0, 1),
                b = clamp(y, 0, 1);
            let w = Math.abs(a - drag.x) * o.width,
                h = Math.abs(b - drag.y) * o.height;
            const r = ratio();
            if (r) {
                w = Math.min(w, h * r);
                h = w / r;
            }
            crop = [drag.x * o.width - (a < drag.x ? w : 0), drag.y * o.height - (b < drag.y ? h : 0), w, h];
            boxUI();
            return;
        }
        const { b } = drag;
        if (!b) return;
        if (!drag.saved) {
            save();
            drag.saved = true;
        }
        const l = layer();
        l.x = clamp(
            Math.round((drag.ox + (((x - drag.x) * preview.width) / Math.max(0.01, b.dx)) * 100) * 10) / 10,
            0,
            100,
        );
        l.y = clamp(
            Math.round((drag.oy + (((y - drag.y) * preview.height) / Math.max(0.01, b.dy)) * 100) * 10) / 10,
            0,
            100,
        );
        for (const key of ['x', 'y']) {
            $(key).value = l[key];
            $(key).parentNode.querySelector('output').value = l[key];
        }
        refresh();
    };
    preview.onlostpointercapture = () => (drag = null);
    const boxKeys = ['x0', 'y0', 'cw', 'ch'];
    function boxUI(skip) {
        const o = item();
        crop = crop.map(Math.round);
        crop[2] = clamp(crop[2], 1, o.width);
        crop[3] = clamp(crop[3], 1, o.height);
        crop[0] = clamp(crop[0], 0, o.width - crop[2]);
        crop[1] = clamp(crop[1], 0, o.height - crop[3]);
        boxKeys.forEach((k, i) => {
            if (i !== skip) $(k).value = crop[i];
        });
        buttons();
        refresh();
    }
    function ratio() {
        if (val('ratio') === 'Free') return 0;
        const [w, h] =
            val('ratio') === 'Custom' ? [+val('rw'), +val('rh')] : val('ratio').split(':').map(Number);
        return w > 0 && h > 0 && isFinite(w / h) ? w / h : 0;
    }
    function beginCrop() {
        buttons();
        if (!item()) return;
        const o = item(),
            r = ratio();
        pan = before = false;
        if (r) {
            const w = Math.min(o.width, o.height * r),
                h = w / r;
            crop = [(o.width - w) / 2, (o.height - h) / 2, w, h];
        } else crop = o.crop.slice();
        fit();
        boxUI();
        refresh(true);
    }
    for (const k of ['ratio', 'rw', 'rh']) $(k).onchange = beginCrop;
    $('crop').onclick = beginCrop;
    boxKeys.forEach((k, i) => {
        $(k).oninput = () => {
            if (!crop) return;
            crop[i] = +val(k);
            const r = ratio();
            if (i >= 2 && r) {
                crop[2] = Math.min(item().width, item().height * r, i === 2 ? crop[2] : crop[3] * r);
                crop[3] = crop[2] / r;
            }
            boxUI(i);
        };
        $(k).onchange = () => {
            if (crop) boxUI();
        };
    });
    function finishCrop() {
        crop = null;
        fit();
        sync(true);
    }
    $('cancel').onclick = finishCrop;
    $('apply').onclick = () => {
        if (val('ratio') === 'Custom' && !ratio()) return notify('Choose positive dimensions.');
        save();
        item().crop = crop;
        finishCrop();
    };
    $('uncrop').onclick = () => {
        save();
        item().crop = [0, 0, item().width, item().height];
        finishCrop();
    };
    for (const k of ['left', 'right', 'flipH', 'flipV'])
        $(k).onclick = () => {
            save();
            const o = item();
            if (k.startsWith('flip')) o[k] = !o[k];
            else o.turn = (o.turn + (k === 'right' ? 1 : 3)) % 4;
            finishCrop();
        };
    function changePhoto(i) {
        current = i;
        before = pan = false;
        crop = drag = null;
        fit();
        sync(true);
    }
    $('current').onchange = () => changePhoto(+val('current'));
    function clearHistory() {
        past = [];
        future = [];
        group = '';
    }
    $('remove').onclick = () => {
        items.splice(current, 1);
        clearHistory();
        changePhoto(Math.max(0, current - 1));
    };
    $('clear').onclick = () => {
        items = [];
        layers = [{ ...defaults }];
        active = 0;
        fx = { ...clean };
        clearHistory();
        $('overlay').checked = false;
        $('filename').value = '{file}-marked';
        $('format').value = 'JPG';
        $('limit').value = '0';
        for (const f of fonts.filter((f) => f.face)) {
            document.fonts.delete(f.face);
            loaded.delete(f.slug);
        }
        while (fonts[0]?.face) fonts.shift();
        preview.width = background.width = $('logoPreview').width = 1;
        $('logoPreview').width = 260;
        panel('style');
        changePhoto(0);
        notify('Photos and watermark layers cleared.');
    };
    async function job(label, work, canCancel = true) {
        if (busy) return;
        busy = true;
        cancelled = false;
        $('workspace').inert = true;
        $('busy').hidden = false;
        $('progress').textContent = label;
        $('stop').hidden = !canCancel;
        try {
            await work();
        } catch (e) {
            notify(cancelled ? 'Canceled.' : e.message || 'Could not finish this operation.');
        } finally {
            busy = false;
            $('workspace').inert = false;
            $('busy').hidden = true;
            cancelAI = null;
        }
    }
    $('stop').onclick = () => {
        cancelled = true;
        cancelAI?.();
    };
    function check() {
        if (cancelled) throw Error('Canceled');
    }
    async function decode(file, logo = false) {
        if (
            !file ||
            file.size > 64 * 1024 * 1024 ||
            !/^image\/(png|jpeg|webp|bmp|avif|svg\+xml)$/.test(file.type)
        )
            throw Error('Use a supported image up to 64 MiB.');
        let img;
        if (file.type === 'image/svg+xml') {
            if (!logo || file.size > 2000000) throw Error('SVG is for logos up to 2 MB.');
            const url = URL.createObjectURL(file);
            try {
                const tag = new Image();
                tag.src = url;
                await tag.decode();
                const s = Math.min(2048 / Math.max(tag.naturalWidth, tag.naturalHeight), 4);
                img = canvas(tag.naturalWidth * s, tag.naturalHeight * s);
                img.getContext('2d').drawImage(tag, 0, 0, img.width, img.height);
            } finally {
                URL.revokeObjectURL(url);
            }
        } else img = await createImageBitmap(file);
        if (img.width * img.height > 32000000 || Math.max(img.width, img.height) > 16384) {
            img.close?.();
            throw Error('Use a photo up to 32 MP and 16,384 px per side.');
        }
        return img;
    }
    function scale(img, max) {
        const s = Math.min(1, max / Math.max(img.width, img.height)),
            c = canvas(img.width * s, img.height * s),
            g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, c.width, c.height);
        return c;
    }
    function openPhotos(list) {
        const files = Array.from(list);
        if (!files.length) return;
        job('Opening photos…', async () => {
            const batch = [];
            let skipped = '';
            for (const file of files.slice(0, 40 - items.length)) {
                check();
                $('progress').textContent = 'Reading ' + file.name;
                try {
                    const img = await decode(file);
                    const { width, height } = img;
                    batch.push({
                        file,
                        name: file.name,
                        width,
                        height,
                        proxy: scale(img, items.length + files.length > 12 ? 900 : 1440),
                        turn: 0,
                        crop: [0, 0, width, height],
                    });
                    img.close();
                } catch (e) {
                    skipped = e.message;
                }
            }
            check();
            if (batch.length) {
                const first = items.length;
                items.push(...batch);
                clearHistory();
                changePhoto(first);
            }
            notify(
                batch.length +
                    ' added. ' +
                    (batch.length < files.length
                        ? files.length - batch.length + ' skipped. ' + (skipped || 'Limit of 40 photos.')
                        : 'Drag the active watermark to position it.'),
            );
        });
    }
    $('open').onclick = $('browse').onclick = () => $('photos').click();
    $('photos').onchange = (e) => {
        openPhotos(e.target.files);
        e.target.value = '';
    };
    for (const k of ['dragover', 'drop', 'dragleave'])
        stage.addEventListener(k, (e) => {
            e.preventDefault();
            stage.classList.toggle('over', k === 'dragover');
            if (k === 'drop') openPhotos(e.dataTransfer.files);
        });
    document.addEventListener('paste', (e) => {
        if (!e.target.closest('textarea,input,[contenteditable]')) openPhotos(e.clipboardData.files);
    });
    $('addLogo').onclick = () => {
        replace = false;
        $('logoFile').click();
    };
    $('replace').onclick = () => {
        replace = true;
        $('logoFile').click();
    };
    $('logoFile').onchange = (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        job('Preparing logo…', async () => {
            const img = await decode(file, true);
            const logo = scale(img, 2048);
            img.close?.();
            check();
            const data = {
                logo,
                original: logo,
                logoName: file.name,
                key: false,
                tint: false,
                cutLeft: 0,
                cutRight: 0,
                cutTop: 0,
                cutBottom: 0,
            };
            if (replace) {
                save();
                Object.assign(layer(), data);
                sync();
            } else add({ ...defaults, ...data, size: 20, x: 94, y: 94, shadow: false, opacity: 100 });
        });
    };
    $('custom').onclick = () => $('fontFile').click();
    $('fontFile').onchange = (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        job('Loading font…', async () => {
            if (f.size > 10000000) throw Error('Use a font under 10 MB.');
            const slug = 'custom-' + fonts.length,
                face = new FontFace('wm-' + slug, await f.arrayBuffer());
            await face.load();
            check();
            document.fonts.add(face);
            loaded.set(slug, Promise.resolve());
            fonts.unshift({ slug, face, group: 'Local files', name: f.name });
            save();
            layer().font = slug;
            sync(true);
        });
    };
    $('original').onclick = () => {
        save();
        const l = layer();
        Object.assign(l, {
            logo: l.original,
            tint: false,
            key: false,
            cutLeft: 0,
            cutRight: 0,
            cutTop: 0,
            cutBottom: 0,
        });
        sync();
    };
    $('ai').onclick = () =>
        job('Starting on-device AI…', async () => {
            if (!window.photoZoneInference || location.protocol === 'file:')
                throw Error(
                    'Open the hosted editor or run the local server with the bg-remover folder alongside watermark.',
                );
            const l = layer(),
                src = l.original,
                c = canvas(320, 320),
                ctx = c.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, 320, 320);
            ctx.drawImage(src, 0, 0, 320, 320);
            const pixels = ctx.getImageData(0, 0, 320, 320).data;
            const url = URL.createObjectURL(
                new Blob(['(' + window.photoZoneInference.toString() + ')()'], { type: 'text/javascript' }),
            );
            let worker, timer;
            try {
                worker = new Worker(url);
                const data = await new Promise((resolve, reject) => {
                    cancelAI = () => reject(Error('Canceled'));
                    timer = setTimeout(() => reject(Error('AI timed out. Try Remove a color.')), 120000);
                    worker.onmessage = ({ data }) => {
                        if (data.status) $('progress').textContent = data.status;
                        else if (data.error) reject(Error(data.error + ' Try Remove a color.'));
                        else resolve(data);
                    };
                    worker.onerror = () =>
                        reject(Error('AI runtime unavailable. Check the background remover deployment.'));
                    worker.postMessage(
                        {
                            base: new URL('../bg-remover/vendor/', base).href,
                            model: 'u2netp',
                            pixels,
                            w: 320,
                            h: 320,
                        },
                        [pixels.buffer],
                    );
                });
                check();
                const mask = canvas(data.w, data.h),
                    g = mask.getContext('2d'),
                    buf = g.createImageData(data.w, data.h);
                data.mask.forEach((v, i) => (buf.data[i * 4 + 3] = v));
                g.putImageData(buf, 0, 0);
                const out = canvas(src.width, src.height),
                    dest = out.getContext('2d');
                dest.drawImage(src, 0, 0);
                dest.globalCompositeOperation = 'destination-in';
                dest.drawImage(mask, 0, 0, out.width, out.height);
                save();
                l.logo = out;
                l.key = false;
                sync();
                notify('AI applied. Check fine text or restore the original logo.');
            } finally {
                clearTimeout(timer);
                worker?.terminate();
                URL.revokeObjectURL(url);
            }
        });
    function encode(c, mime = 'image/png') {
        return new Promise((resolve, reject) =>
            c.toBlob(
                (b) =>
                    b?.type === mime
                        ? resolve(b)
                        : reject(Error('Encoding failed. Try PNG or a smaller output.')),
                mime,
                +val('quality') / 100,
            ),
        );
    }
    function download(blob, name) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    $('saveLogo').onclick = () =>
        job('Saving logo…', async () => download(await encode(mark(layer())), 'logo.png'), false);
    async function render(i, fmt, batch) {
        const o = items[i],
            [w, h] = dimensions(o, limit()),
            c = canvas(w, h),
            g = c.getContext('2d');
        if (!$('overlay').checked) {
            const original = await decode(o.file);
            try {
                check();
                photo(g, original, o, fx);
            } finally {
                original.close();
            }
        }
        for (const l of layers) if (l.visible) stamp(g, l, o, i, mark(l));
        if (fmt === 'JPG') {
            g.globalCompositeOperation = 'destination-over';
            g.fillStyle = val('matte');
            g.fillRect(0, 0, w, h);
        }
        const blob = await encode(c, 'image/' + (fmt === 'JPG' ? 'jpeg' : fmt.toLowerCase()));
        c.width = 1;
        const filename =
            tokens(val('filename'), o, i)
                .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
                .trim()
                .slice(0, 120)
                .replace(/^\.+|\.+$/g, '') || 'watermark';
        return {
            blob,
            name: (batch ? String(i + 1).padStart(3, '0') + '-' : '') + filename + '.' + fmt.toLowerCase(),
        };
    }
    function output(mode) {
        if (!item() || crop) return;
        if ($('overlay').checked && !layers.some((l) => l.visible && (l.logo || l.text.trim())))
            return notify('Show a watermark layer before exporting a transparent overlay.');
        job(
            'Preparing export…',
            async () => {
                if (val('limit') === 'custom' && (!$('max').checkValidity() || !val('max')))
                    throw Error('Enter a longest edge from 1 to 16,384.');
                await fontReady();
                check();
                const fmt = mode === 'copy' || $('overlay').checked ? 'PNG' : val('format');
                if (mode === 'zip') {
                    const zip = new JSZip();
                    let total = 0;
                    for (let i = 0; i < items.length; i++) {
                        check();
                        $('progress').textContent = 'Rendering ' + (i + 1) + ' / ' + items.length;
                        const { name, blob } = await render(i, fmt, true);
                        total += blob.size;
                        if (total > 300 * 1024 * 1024)
                            throw Error(
                                'ZIP exceeds 300 MiB. Reduce the export size or use a smaller batch.',
                            );
                        zip.file(name, blob);
                    }
                    check();
                    $('progress').textContent = 'Packing ZIP…';
                    const file = await zip.generateAsync({ type: 'blob' });
                    check();
                    download(file, 'watermarked-photos.zip');
                    notify(items.length + ' images exported.');
                    return;
                }
                const result = await render(current, fmt, false);
                check();
                if (mode === 'cloud') {
                    if (!window.PZCCloudSave?.save)
                        throw Error('Cloud is unavailable. Download a copy instead.');
                    $('workspace').inert = false;
                    $('busy').hidden = true;
                    await window.PZCCloudSave.save([result], { folder: 'Tools/Watermark' });
                    notify('See the Cloud notification for the save result.');
                } else if (mode === 'copy') {
                    await navigator.clipboard.write([new ClipboardItem({ 'image/png': result.blob })]);
                    notify('PNG copied.');
                } else {
                    download(result.blob, result.name);
                    notify(result.name + ' · ' + Math.ceil(result.blob.size / 1024) + ' KB');
                }
            },
            mode === 'zip',
        );
    }
    for (const k of ['download', 'cloud', 'copy', 'zip']) $(k).onclick = () => output(k);
    for (const k of ['format', 'quality', 'limit', 'max', 'overlay', 'matte'])
        $(k).oninput = () => {
            if ($('overlay').checked) $('format').value = 'PNG';
            buttons();
            refresh(k === 'limit' || k === 'max');
        };
    document.addEventListener('keydown', (e) => {
        if (
            busy ||
            drag ||
            e.target.closest('textarea,input,select,[contenteditable]') ||
            (!root.contains(e.target) && e.target !== document.body)
        )
            return;
        const k = e.key.toLowerCase();
        if (e.ctrlKey || e.metaKey) {
            if (['z', 'y'].includes(k)) {
                e.preventDefault();
                $(k === 'y' || e.shiftKey ? 'redo' : 'undo').click();
            }
            return;
        }
        if (k === 'escape' && crop) finishCrop();
        if (!crop && item() && k.startsWith('arrow')) {
            e.preventDefault();
            const l = layer(),
                axis = ['arrowleft', 'arrowright'].includes(k) ? 'x' : 'y';
            save();
            l[axis] = clamp(
                l[axis] + (['arrowleft', 'arrowup'].includes(k) ? -1 : 1) * (e.shiftKey ? 5 : 1),
                0,
                100,
            );
            sync();
        }
    });
    if (!('filter' in background.getContext('2d'))) {
        $('adjust').hidden = true;
        for (const b of all('[data-fx]')) b.disabled = true;
        $('photo').insertAdjacentHTML('beforeend', '<p>Photo adjustments need Canvas filter support.</p>');
    }
    panel('style');
    sync(true);
})();
