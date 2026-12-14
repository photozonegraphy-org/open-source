'use strict';
(() => {
    const root = new URL('../', document.currentScript.src).href,
        ui = document.querySelector('.pzcert'),
        $ = (id) => ui.querySelector('#' + id),
        all = (q) => [...ui.querySelectorAll(q)],
        D = CertDesign,
        R = certificateRender(root),
        A = certData(),
        host = ui.classList.contains('live'),
        left = $('options'),
        right = $('properties'),
        page = $('page'),
        viewport = $('viewport');
    let doc,
        fonts,
        tab = 'Templates',
        selected = -1,
        zoom = 1,
        grid = false,
        snap = true,
        placement = false,
        drag,
        job,
        undo = [],
        redo = [],
        serial = 0,
        expires = 0,
        saveTimer,
        editing,
        version = 0;
    const thumbs = new Map(),
        formats = { format: 'PDF', dpi: 300, quality: 100, batch: false };
    const H = () => (1200 * doc.mh) / doc.mw,
        ratio = () => doc.mw / 1200,
        el = () => doc.items[selected],
        row = (i = doc.indexRow) => ({
            course: doc.course,
            date: doc.date,
            ...doc.rows[i],
            number: String(i + 1),
        }),
        clamp = (x, l, h) => Math.min(h, Math.max(l, x));
    function msg(t = '', error = false, k = 'note') {
        $(k).textContent = t;
        $(k).classList.toggle('error', error);
    }
    const fail = (e) => msg(e.message || String(e), true),
        status = (t, err = false) => msg(t, err, 'status');
    const icons = {
        Templates: 'M3 3h18v18H3zM3 10h18M11 10v11',
        Page: 'M5 3h10l4 4v14H5zM15 3v5h4M8 13h8M8 17h8',
        Text: 'M4 8V4h16v4M12 4v16M8 20h8',
        Elements: 'M3 3h7v7H3zM15 4l6 6h-8zM3 20l4-7 4 7zM21 17a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
        Uploads: 'M12 16V3M6 9l6-6 6 6M4 14v7h16v-7',
        Recipients: 'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2a7 5 0 0 1 14 0v2M17 5q6 3 0 6M19 15q3 2 2 6',
        'QR codes': 'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h4v4M14 21h2M21 13h-1',
        Layers: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
        Assistant: 'M3 18l12-12 3 3-12 12H3zM11 10l3 3M4 4v6M1 7h6M19 14v6M16 17h6',
        Export: 'M4 16v5h16v-5M12 3v13M7 11l5 5 5-5',
    };
    function node(tag, text = '', cls = '') {
        const v = document.createElement(tag);
        v.textContent = text;
        v.className = cls;
        return v;
    }
    function btn(text, fn, cls = '') {
        const b = node('button', text, cls);
        b.onclick = () => {
            try {
                Promise.resolve(fn()).catch(fail);
            } catch (e) {
                fail(e);
            }
        };
        return b;
    }
    const line = (...nodes) => {
            const v = node('div', '', 'row');
            v.append(...nodes);
            return v;
        },
        pair = (...nodes) => {
            const v = line(...nodes);
            v.className = 'twins';
            return v;
        },
        p = (t) => node('p', t),
        title = (t) => node('h3', t);
    function field(label, value, change, opts = {}) {
        const l = node('label', label),
            i = node(opts.list ? 'select' : opts.area ? 'textarea' : 'input');
        if (opts.id) i.id = opts.id;
        if (opts.list)
            for (let a of opts.list) {
                if (!Array.isArray(a)) a = [a, a];
                i.add(new Option(a[1], a[0]));
            }
        else if (!opts.area) i.type = opts.type || 'text';
        if (opts.min != null) {
            i.min = opts.min;
            i.max = opts.max;
            i.step = opts.step || 1;
        }
        if (opts.type === 'checkbox') {
            i.checked = value;
            l.prepend(i);
        } else {
            if (!opts.list) i.maxLength = opts.maxLength || 3000;
            if (opts.type === 'range') l.append(node('output', value));
            i.value = value;
            l.append(i);
        }
        i[opts.lazy ? 'onchange' : 'oninput'] = () => {
            let v = opts.type === 'checkbox' ? i.checked : i.value;
            if (opts.min != null) {
                if (v === '') return;
                v = clamp(Number(v), opts.min, opts.max);
            }
            if (opts.type === 'range') l.querySelector('output').value = v;
            try {
                change(v, i);
            } catch (e) {
                fail(e);
            }
        };
        return l;
    }
    const range = (l, v, f, min, max, step = 1) => field(l, v, f, { type: 'range', min, max, step }),
        num = (l, v, f, min = 1, max = 9999) =>
            field(l, Math.round(v * 100) / 100, f, { type: 'number', min, max, step: 0.1, lazy: true }),
        choice = (l, v, f, list, id) => field(l, v, f, { list, id });
    for (const [k, path] of Object.entries(icons)) {
        const b = btn(k, () => open(k));
        b.dataset.tool = k;
        b.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24"><path d="' + path + '"/></svg>');
        $('rail').append(b);
    }
    function clean() {
        const used = new Set(doc.items.flatMap((e) => [e.asset, e.original, e.logo]));
        for (const k of Object.keys(doc.assets)) if (!used.has(k)) delete doc.assets[k];
    }
    function snapshot() {
        return {
            ...doc,
            assets: { ...doc.assets },
            items: doc.items.map((e) => ({ ...e })),
            rows: doc.rows.map((r) => ({ ...r })),
        };
    }
    function remember(key) {
        if (!key || key !== editing) {
            undo.push(snapshot());
            if (undo.length > 30) undo.shift();
        }
        editing = key;
        redo = [];
    }
    ui.addEventListener('focusout', () => (editing = null));
    function saveLater() {
        version++;
        clearTimeout(saveTimer);
        expires = Date.now() + A.ttl;
        status('Saving locally…');
        saveTimer = setTimeout(persist, 350);
    }
    async function persist() {
        if (!expires) return;
        const n = ++version;
        try {
            await A.store('save', doc);
            if (n === version) status('Saved in this browser · 24 hours');
        } catch {
            status('Local storage unavailable · save a project', true);
        }
    }
    window.addEventListener('pagehide', () => {
        if ($('status').textContent === 'Saving locally…') {
            clearTimeout(saveTimer);
            persist();
        }
    });
    function changed(refresh = false) {
        clean();
        saveLater();
        render();
        if (refresh) {
            properties();
            options();
            recipients();
        }
    }
    function edit(fn, key, refresh = false) {
        remember(key);
        fn();
        changed(refresh);
    }
    function restore(from, to) {
        if (!from.length) return;
        editing = null;
        to.push(snapshot());
        doc = from.pop();
        extras.clear();
        selected = -1;
        changed(true);
    }
    function recipients() {
        const sel = $('recipient');
        sel.replaceChildren(...doc.rows.map((v, i) => new Option(v.name, i)));
        sel.value = doc.indexRow;
        $('counter').textContent = doc.indexRow + 1 + ' of ' + doc.rows.length;
        $('prev').disabled = doc.indexRow === 0;
        $('next').disabled = doc.indexRow === doc.rows.length - 1;
    }
    function preview(i) {
        doc.indexRow = clamp(i, 0, doc.rows.length - 1);
        recipients();
        render();
        saveLater();
        if (tab === 'QR codes') options();
    }
    let panX = 0,
        panY = 0,
        space = false,
        hand = false,
        panning = null,
        extras = new Set();
    const members = () =>
        [el(), ...extras].filter((e) => e && !e.locked && !e.hidden && doc.items.includes(e));
    const handles = $('selection');
    handles.replaceChildren();
    for (const [key, x, y, cursor] of [
        ['se', 1, 1, 'nwse'],
        ['s', 0, 1, 'ns'],
        ['sw', -1, 1, 'nesw'],
        ['w', -1, 0, 'ew'],
        ['nw', -1, -1, 'nwse'],
        ['n', 0, -1, 'ns'],
        ['ne', 1, -1, 'nesw'],
        ['e', 1, 0, 'ew'],
        ['rotate', 0, -1, 'grab'],
    ]) {
        const h = node('span');
        h.dataset.handle = key;
        h.dataset.x = x;
        h.dataset.y = y;
        Object.assign(h.style, {
            left: (x + 1) * 50 + '%',
            top: key === 'rotate' ? '-24px' : (y + 1) * 50 + '%',
            cursor: cursor === 'grab' ? cursor : cursor + '-resize',
        });
        h.title = key === 'rotate' ? 'Rotate · Shift snaps to 15°' : 'Resize · Shift locks proportions';
        handles.append(h);
    }
    const extrasBox = node('div', '', 'extras'),
        guides = [node('i', '', 'verticalGuide'), node('i', '', 'horizontalGuide')];
    for (const g of guides) g.hidden = true;
    page.append(extrasBox, ...guides);
    const handButton = btn('Pan', () => {
        hand = !hand;
        cursor();
    });
    handButton.id = 'pan';
    handButton.title = 'Pan with the mouse or hold Space';
    $('grid').before(handButton);
    function cursor() {
        handButton.setAttribute('aria-pressed', hand);
        viewport.style.cursor = panning ? 'grabbing' : hand || space ? 'grab' : 'default';
        page.style.cursor = placement ? 'crosshair' : viewport.style.cursor;
    }
    function fit() {
        if (!doc) return;
        const w = viewport.clientWidth,
            h = viewport.clientHeight,
            k = Math.max(0.01, Math.min((w - 54) / 1200, (h - 54) / H())) * zoom;
        const width = k * 1200,
            height = k * H();
        panX = clamp(panX, -(width + w) / 2 + 45, (width + w) / 2 - 45);
        panY = clamp(panY, -(height + h) / 2 + 45, (height + h) / 2 - 45);
        Object.assign(page.style, {
            width: width + 'px',
            height: height + 'px',
            left: (w - width) / 2 + panX + 'px',
            top: (h - height) / 2 + panY + 'px',
        });
        $('fit').textContent = zoom === 1 && !panX && !panY ? 'Fit' : Math.round(zoom * 100) + '%';
        $('fit').title = 'Fit page · double-click the workspace to reset';
        $('dims').textContent = +doc.mw.toFixed(1) + ' × ' + +doc.mh.toFixed(1) + ' mm';
    }
    function resetCamera() {
        zoom = 1;
        panX = panY = 0;
        fit();
    }
    function zoomBy(factor, e) {
        if (!doc || drag || job) return;
        const b = viewport.getBoundingClientRect(),
            x = e ? e.clientX - b.left - b.width / 2 : 0,
            y = e ? e.clientY - b.top - b.height / 2 : 0,
            next = clamp(zoom * factor, 0.35, 10),
            z = next / zoom;
        panX = x - (x - panX) * z;
        panY = y - (y - panY) * z;
        zoom = next;
        fit();
    }
    viewport.addEventListener(
        'wheel',
        (e) => {
            if (!e.deltaY || job || !doc) return;
            e.preventDefault();
            if (e.shiftKey) {
                panX -= e.deltaY;
                fit();
            } else zoomBy(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -250, 250) * 0.0018), e);
        },
        { passive: false },
    );
    viewport.addEventListener(
        'pointerdown',
        (e) => {
            if (
                job ||
                drag ||
                panning ||
                placement ||
                !(e.button === 1 || (e.button === 0 && (space || hand || e.target === viewport)))
            )
                return;
            e.preventDefault();
            e.stopPropagation();
            page.focus({ preventScroll: true });
            panning = { id: e.pointerId, x: e.clientX - panX, y: e.clientY - panY };
            viewport.setPointerCapture(e.pointerId);
            cursor();
        },
        true,
    );
    viewport.addEventListener('pointermove', (e) => {
        if (e.pointerId !== panning?.id) return;
        panX = e.clientX - panning.x;
        panY = e.clientY - panning.y;
        fit();
    });
    viewport.addEventListener('lostpointercapture', (e) => {
        if (e.pointerId === panning?.id) {
            panning = null;
            cursor();
        }
    });
    viewport.ondblclick = (e) => {
        if (e.target === viewport) resetCamera();
    };
    window.addEventListener('keydown', (e) => {
        if (
            e.code === 'Space' &&
            viewport.matches(':hover') &&
            !job &&
            !drag &&
            !['TEXTAREA', 'INPUT', 'SELECT'].includes(e.target.tagName)
        ) {
            e.preventDefault();
            space = true;
            cursor();
        }
    });
    function releaseSpace() {
        space = false;
        cursor();
    }
    window.addEventListener('keyup', (e) => {
        if (e.code === 'Space') releaseSpace();
    });
    window.addEventListener('blur', releaseSpace);
    new ResizeObserver(fit).observe(viewport);
    function boxStyle(e) {
        return {
            left: (e.x - e.w / 2) / 12 + '%',
            top: ((e.y - e.h / 2) * 100) / H() + '%',
            width: e.w / 12 + '%',
            height: (e.h * 100) / H() + '%',
            transform: 'rotate(' + e.angle + 'deg)',
        };
    }
    function outline() {
        const e = el();
        if (!e) extras.clear();
        extrasBox.replaceChildren();
        for (const other of extras) {
            if (other === e || !doc.items.includes(other) || other.hidden || other.locked) {
                extras.delete(other);
                continue;
            }
            const b = node('i');
            Object.assign(b.style, boxStyle(other));
            extrasBox.append(b);
        }
        handles.hidden = !e || e.hidden || placement;
        if (handles.hidden) return;
        Object.assign(handles.style, boxStyle(e));
        for (const h of handles.children)
            h.hidden =
                e.locked ||
                extras.size > 0 ||
                (e.type === 'qr' &&
                    (h.dataset.handle === 'rotate' || h.dataset.x === '0' || h.dataset.y === '0')) ||
                ((e.h * page.clientWidth) / 1200 < 35 && h.dataset.y === '0');
    }
    async function render() {
        const token = ++serial;
        $('undo').disabled = !undo.length;
        $('redo').disabled = !redo.length;
        fit();
        outline();
        try {
            const scene = await R.build(doc, row());
            if (token !== serial) return;
            $('drawing').innerHTML = R.svg(scene);
            if (scene.items.some((x) => x.fallback))
                msg(
                    'Some characters use the browser’s fallback font. Check their appearance before printing.',
                );
        } catch (e) {
            if (token === serial) fail(e);
        }
    }
    function choose(i) {
        extras.clear();
        selected = i;
        editing = null;
        outline();
        properties();
        if (tab === 'Layers') options();
    }
    function add(e) {
        extras.clear();
        if (doc.items.length >= 180) throw Error('Maximum 180 layers.');
        edit(
            () => {
                doc.items.push(e);
                selected = doc.items.length - 1;
            },
            null,
            true,
        );
    }
    function remove() {
        groupAction('delete');
    }
    function duplicate() {
        groupAction('copy');
    }
    function open(k) {
        placement = false;
        page.style.cursor = '';
        tab = k;
        msg();
        options();
        left.scrollTop = 0;
    }
    function template(i, t, extra) {
        const design = D.make(i, t, undefined, undefined, extra);
        extras.clear();
        edit(
            () => {
                Object.assign(doc, design);
                panX = panY = 0;
                selected = -1;
                zoom = 1;
            },
            null,
            true,
        );
    }
    function theme(i) {
        const old = D.themes[doc.theme],
            next = D.themes[i];
        edit(
            () => {
                doc.theme = i;
                doc.paper = next[1];
                for (const e of doc.items) {
                    const k = old.indexOf(e.ink);
                    if (k >= 1 && k <= 3) e.ink = next[k];
                }
            },
            null,
            true,
        );
    }
    function resize(w, h) {
        if (Math.max(w / h, h / w) > 4) throw Error('Choose an aspect ratio between 1:4 and 4:1.');
        edit(
            () => {
                const sy = ((h / w) * 1200) / H();
                for (const e of doc.items) {
                    e.y *= sy;
                    if (e.type === 'shape' && ['Frame', 'Rectangle', 'Line'].includes(e.kind)) e.h *= sy;
                    else if (e.type === 'text') e.h *= Math.min(1.35, sy);
                    else if (e.h > (h / w) * 1150) {
                        e.w *= ((h / w) * 1150) / e.h;
                        e.h = (h / w) * 1150;
                    }
                }
                doc.mw = w;
                doc.mh = h;
                zoom = 1;
            },
            null,
            true,
        );
        msg('Review the resized layout before export.');
    }
    function props(e, key, val, refresh = false) {
        edit(
            () => {
                e[key] = val;
                if (key === 'w' && e.type === 'qr') e.h = val;
            },
            key,
            refresh,
        );
    }
    function arrangement(e) {
        const box = node('details');
        box.append(node('summary', 'Position & repeat'));
        let spacing = 5,
            count = 3;
        const pad = () => spacing / ratio();
        const position = (x, y) =>
            edit(
                () => {
                    e.x = x;
                    e.y = y;
                },
                null,
                true,
            );
        const grid = node('div', '', 'pinGrid');
        for (let y = 0; y < 3; y++)
            for (let x = 0; x < 3; x++) {
                const axis = (a, size, length) =>
                    a === 1 ? length / 2 : a === 0 ? size / 2 + pad() : length - size / 2 - pad();
                const pin = btn(['↖', '↑', '↗', '←', '•', '→', '↙', '↓', '↘'][y * 3 + x], () =>
                    position(axis(x, e.w, 1200), axis(y, e.h, H())),
                );
                pin.title = ['Top', 'Middle', 'Bottom'][y] + ' ' + ['left', 'center', 'right'][x];
                grid.append(pin);
            }
        function repeat(axis) {
            const limit = axis === 'x' ? 1200 : H(),
                size = axis === 'x' ? e.w : e.h;
            if (doc.items.length + count - 1 > 180 || count * size + 2 * pad() > limit)
                throw Error('Reduce the count, margin or layer size.');
            edit(
                () => {
                    for (let i = 0; i < count; i++) {
                        const item = i ? { ...e } : e;
                        item[axis] = pad() + size / 2 + (i * (limit - 2 * pad() - size)) / (count - 1);
                        if (i) doc.items.push(item);
                    }
                },
                null,
                true,
            );
        }
        box.append(
            num('Edge margin (mm)', spacing, (v) => (spacing = v), 0, Math.min(doc.mw, doc.mh) / 3),
            grid,
            field('Total copies', count, (v) => (count = +v), { list: [2, 3, 4, 5, 6, 8, 10, 12, 16, 20] }),
            pair(
                btn('Row', () => repeat('x')),
                btn('Column', () => repeat('y')),
            ),
        );
        return box;
    }
    function properties() {
        right.replaceChildren();
        const e = el(),
            append = (...v) => right.append(...v);
        if (extras.size && e) {
            append(
                node('h2', members().length + ' layers'),
                p('Drag any selected layer to move the set. Shift-click to change the selection.'),
                title('Align'),
                pair(
                    ...['Left', 'Right', 'Top', 'Bottom', 'Center X', 'Center Y'].map((label, i) =>
                        btn(label, () =>
                            groupAction(['minX', 'maxX', 'minY', 'maxY', 'centerX', 'centerY'][i]),
                        ),
                    ),
                ),
                title('Distribute centers'),
                line(
                    btn('Across', () => groupAction('spaceX')),
                    btn('Down', () => groupAction('spaceY')),
                ),
                line(btn('Duplicate', duplicate), btn('Remove', remove)),
                btn('Deselect', () => choose(-1)),
            );
            return;
        }
        if (!e) {
            append(
                node('h2', 'Document'),
                p(
                    'Scroll over the page to zoom. Hold Space or the middle button to pan. Shift-click layers to align or move them together.',
                ),
                title('Certificate details'),
                field('Program or recognition', doc.course, (v) => edit(() => (doc.course = v), 'course'), {
                    area: true,
                }),
                field('Issue date', doc.date, (v) => edit(() => (doc.date = v), 'date')),
                btn('Edit recipients', () => open('Recipients')),
                title('Quick actions'),
                btn('Add text', () => newText('Edit this text')),
                btn('Upload a logo', () => $('upload').click()),
                btn('Place QR code', () => open('QR codes')),
                btn('Page & colors', () => open('Page')),
                p('Use Layers to select fine details, move them forward or hide them.'),
            );
            return;
        }
        const set = (key, v) => props(e, key, v),
            slider = (l, k, min, max) => range(l, e[k], (v) => set(k, v), min, max);
        append(
            node('h2', e.kind || { image: 'Image', text: 'Text', qr: 'QR code' }[e.type]),
            line(
                btn('Deselect', () => choose(-1)),
                btn(e.locked ? 'Unlock' : 'Lock', () => props(e, 'locked', !e.locked, true)),
            ),
        );
        if (e.locked) return;
        if (e.type === 'text') {
            append(field('Text or merge fields', e.txt, (v) => set('txt', v), { area: true, id: 'copy' }));
            const list = choice(
                'Font family',
                e.font,
                (v) => set('font', v),
                fonts.map(([id, n]) => [id, n]),
                'family',
            );
            append(
                field(
                    'Search ' + fonts.length + ' fonts',
                    '',
                    (v) => {
                        const i = list.querySelector('select');
                        i.replaceChildren(
                            ...fonts
                                .filter((f) => f[1].toLowerCase().includes(v.toLowerCase()))
                                .map(([id, n]) => new Option(n, id)),
                        );
                        i.value = e.font;
                    },
                    { id: 'fontSearch' },
                ),
                list,
                choice('Alignment', e.align, (v) => set('align', v), ['Left', 'Center', 'Right']),
                range('Tracking', e.spacing, (v) => set('spacing', v), -3, 16, 0.1),
                field('Embolden', e.bold || false, (v) => set('bold', v), { type: 'checkbox' }),
                p('Text fits the box automatically. Resize the box to set the maximum letter height.'),
            );
        }
        if (e.type === 'text' || e.type === 'shape') {
            const box = node('details', '', 'fx');
            box.open = !!e.fx && e.fx !== 'None';
            box.append(
                node('summary', 'Vector effects'),
                choice(
                    'Treatment',
                    e.fx || 'None',
                    (v) => set('fx', v),
                    [
                        'None',
                        'Shadow',
                        'Keyline',
                        'Outline',
                        'Extrude',
                        'Inline',
                        'Engraved',
                        'Echo',
                        'Duotone',
                        'Relief',
                        'Misprint',
                        'Halo',
                        'Letterpress',
                        'Trail',
                        'Stencil',
                        'Offset',
                    ],
                    'treatment',
                ),
                field('Accent color', e.accent || '#b78a43', (v) => set('accent', v), { type: 'color' }),
                range('Offset', e.depth ?? 4, (v) => set('depth', v), 0, 24, 0.5),
                range('Direction (°)', e.bearing ?? 45, (v) => set('bearing', v), -180, 180),
                range('Line thickness', e.weight ?? 1.5, (v) => set('weight', v), 0.1, 12, 0.1),
                p('Effects apply to vector paths. Font fallback characters use a bitmap.'),
            );
            append(box);
        }
        if (e.type === 'image') {
            append(
                title('Crop and mask'),
                choice('Mask', e.mask, (v) => set('mask', v), [
                    'Rectangle',
                    'Oval',
                    'Diamond',
                    'Hexagon',
                    'Star',
                    'Shield',
                ]),
                field('Fill frame', e.cover, (v) => set('cover', v), { type: 'checkbox' }),
                slider('Zoom (%)', 'zoom', 25, 400),
                slider('Horizontal crop', 'panX', -100, 100),
                slider('Vertical crop', 'panY', -100, 100),
                slider('Brightness', 'brightness', 0, 200),
                slider('Contrast', 'contrast', 0, 200),
                slider('Grayscale', 'gray', 0, 100),
                title('Image effects'),
                range('Saturation', e.sat ?? 100, (v) => set('sat', v), 0, 250),
                range('Sepia', e.sepia ?? 0, (v) => set('sepia', v), 0, 100),
                range('Invert', e.negative ?? 0, (v) => set('negative', v), 0, 100),
                range('Hue (°)', e.hue ?? 0, (v) => set('hue', v), -180, 180),
                range('Soft focus', e.blur ?? 0, (v) => set('blur', v), 0, 15, 0.5),
                line(
                    btn('Flip X', () => set('flipX', !e.flipX)),
                    btn('Flip Y', () => set('flipY', !e.flipY)),
                ),
                btn('Reset image effects', () =>
                    edit(
                        () =>
                            Object.assign(e, {
                                brightness: 100,
                                contrast: 100,
                                gray: 0,
                                flipX: false,
                                flipY: false,
                                sepia: 0,
                                negative: 0,
                                blur: 0,
                                hue: 0,
                                sat: 100,
                            }),
                        null,
                        true,
                    ),
                ),
                title('Remove background'),
                p('Runs locally. Shared runtime adds about 12 MB on first use.'),
                btn('Object · 4.6 MB', () => mask(false)),
                btn('Portrait · 6.6 MB', () => mask(true)),
                btn('Restore original', () => props(e, 'asset', e.original, true)),
            );
        }
        if (e.type === 'qr')
            append(
                e.logo
                    ? p('High error correction · H')
                    : choice('Error correction', e.ecc, (v) => set('ecc', v), ['L', 'M', 'Q', 'H']),
                btn(e.logo ? 'Replace QR logo' : 'Upload QR logo', () => {
                    const file = node('input');
                    file.type = 'file';
                    file.accept = 'image/png,image/jpeg,image/webp';
                    file.onchange = () => {
                        if (file.files[0]) upload(file.files[0], e);
                    };
                    file.click();
                }),
                ...(e.logo
                    ? [
                          range('Logo width (%)', e.logoSize ?? 14, (v) => set('logoSize', v), 8, 18),
                          btn('Remove QR logo', () => edit(() => delete e.logo, null, true)),
                          p('A logo covers some modules. Test scans at print size for every link.'),
                      ]
                    : []),
                btn('Edit verification link', () => open('QR codes')),
                p('Keep the white margin unobstructed. Test a printed sample.'),
            );
        if (!['qr', 'image'].includes(e.type))
            append(field('Color', e.ink, (v) => set('ink', v), { type: 'color' }));
        if (D.ornaments.has(e.kind))
            append(
                field(
                    'Secondary color',
                    e.secondary || certArt(e.kind, 1, 1).find((p) => p[3])?.[3] || '#118b82',
                    (v) => set('secondary', v),
                    { type: 'color' },
                ),
                field('Single ink', !!e.mono, (v) => set('mono', v), { type: 'checkbox' }),
            );
        if (e.kind === 'Frame') append(slider('Rule thickness', 'stroke', 0.5, 12));
        const mm = (label, key, min, max) =>
            num(label, e[key] * ratio(), (v) => set(key, v / ratio()), min, max);
        append(
            title('Position & size · mm'),
            pair(mm('Center X', 'x', 0, doc.mw), mm('Center Y', 'y', 0, doc.mh)),
            pair(
                mm('Width', 'w', 0.1, doc.mw * 2),
                ...(e.type === 'qr' ? [] : [mm('Height', 'h', 0.1, doc.mh * 2)]),
            ),
            line(
                btn('Center X', () => props(e, 'x', 600, true)),
                btn('Center Y', () => props(e, 'y', H() / 2, true)),
            ),
        );
        if (e.type !== 'qr')
            append(slider('Rotation (°)', 'angle', -180, 180), slider('Opacity (%)', 'opacity', 0, 100));
        append(
            arrangement(e),
            line(btn('Duplicate', duplicate), btn('Remove', remove)),
            line(
                btn('Lower', () => move(-1)),
                btn('Raise', () => move(1)),
            ),
        );
    }
    function move(step) {
        if (!el()) return;
        const i = clamp(selected + step, 0, doc.items.length - 1);
        edit(
            () => {
                const e = doc.items.splice(selected, 1)[0];
                doc.items.splice(i, 0, e);
                selected = i;
            },
            null,
            true,
        );
    }
    function newText(t, font = 'inter', height = 54) {
        add(D.text(t, 600, H() / 2, 770, height, font, D.themes[doc.theme][2]));
        $('copy')?.select();
    }

    const tokens = (t) =>
        String(t)
            .toLowerCase()
            .match(/[a-z0-9]+/g) || [];
    const ignored = new Set(
        tokens(
            'a an and the of for to me please any is this my design designs certificate certificates template templates with has have that having some in on at as from elements element like showing can you make create i want need find show give',
        ),
    );
    const aliases = {
        photo: 'photography',
        photos: 'photography',
        photographic: 'photography',
        photographer: 'photography',
        pictures: 'photography',
        thanks: 'appreciation',
        gratitude: 'appreciation',
        school: 'education',
        prize: 'award',
        college: 'university',
        crimson: 'red',
        scarlet: 'red',
        round: 'circle',
        grey: 'gray',
        centre: 'center',
        conrer: 'corner',
        corner: 'corner',
        cornor: 'corner',
    };
    function distance(a, b) {
        let prev = Array.from({ length: b.length + 1 }, (_, i) => i),
            older;
        for (let i = 1; i <= a.length; i++) {
            const row = [i];
            for (let j = 1; j <= b.length; j++) {
                row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
                if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
                    row[j] = Math.min(row[j], older[j - 2] + 1);
            }
            older = prev;
            prev = row;
        }
        return prev[b.length];
    }
    function dictionary(words) {
        const set = new Set(words),
            cache = new Map();
        return (key) => {
            if (set.has(key) || key.length < 3 || key.length > 28 || /\d/.test(key)) return key;
            if (cache.has(key)) return cache.get(key);
            let limit = key.length > 7 ? 2 : 1,
                best = key;
            for (const w of set) {
                if (Math.abs(w.length - key.length) > limit || w.length < 3) continue;
                const d = distance(key, w);
                if (d <= limit) {
                    best = w;
                    limit = d - 1;
                    if (!limit) break;
                }
            }
            if (cache.size > 1500) cache.clear();
            cache.set(key, best);
            return best;
        };
    }
    const searchDocs = D.layouts.map(([label, title, , , theme, description], i) => {
        const m = D.library[i - 32],
            size =
                m?.size || ([15, 30, 31].includes(i) ? 'Badge' : i === 12 || i === 17 ? 'A4 portrait' : 'A4');
        const [w, h] = D.sizes[size];
        return new Set(
            tokens(
                [
                    label,
                    title,
                    D.themes[theme][0],
                    D.themes[theme][4],
                    m?.topic,
                    m?.icon,
                    m ? (m.series == null ? D.occasions[m.b][3] : '') : description,
                    size,
                    w === h ? 'square' : w > h ? 'landscape horizontal' : 'portrait vertical',
                ].join(' '),
            ),
        );
    });
    const artDocs = D.elements.map(
        (k) =>
            new Set(
                tokens(k + (k === 'Oval' ? ' circle round disc' : k === 'Rectangle' ? ' square box' : '')),
            ),
    );
    const correctSearch = dictionary(
        [...searchDocs, ...artDocs].flatMap((s) => [...s]).concat([...ignored, ...Object.keys(aliases)]),
    );
    function query(t) {
        return [
            ...new Set(
                tokens(t)
                    .map((w) => aliases[w] || correctSearch(w))
                    .map((w) => aliases[w] || w)
                    .filter((w) => !ignored.has(w)),
            ),
        ];
    }
    function matches(words, i, isTemplate = true) {
        const set = (isTemplate ? searchDocs : artDocs)[i];
        return words.every((w) => set.has(w) || [...set].some((s) => s.startsWith(w)));
    }
    const semanticLabels = [...new Set(D.library.map((v) => v.topic))],
        awardLabels = [...new Set(D.layouts.map((v) => v[1]))];
    async function semanticSearch(state) {
        const prompt = state.q.trim();
        if (!prompt) throw Error('Describe the design you want in the template search box.');
        await task('Searching by meaning…', async (j) => {
            const {
                ranks: [topics, awards, colors],
                graph,
            } = await run(j, certificateAssistant, {
                root,
                prompt,
                engine: memory.engine,
                neighbors: true,
                groups: [semanticLabels, awardLabels, D.themes.map((t) => t[4])],
            });
            if (j.cancelled) return;
            const words = query(prompt);
            const priorities = new Map();
            for (const [i, entry] of D.layouts.entries()) {
                const meta = D.library[i - 32];
                const wordScore = words.reduce((n, w) => n + (searchDocs[i].has(w) ? 10 : 0), 0);
                const a = awards.indexOf(awardLabels.indexOf(entry[1]));
                const b = meta ? topics.indexOf(semanticLabels.indexOf(meta.topic)) : 99;
                const c = colors.indexOf(entry[4]);
                priorities.set(i, wordScore + 6 / (1 + a) + 8 / (1 + b) + 3 / (1 + c));
            }
            state.neural = { priorities, graph };
            state.page = 0;
            options();
            left.scrollTop = 0;
        });
    }
    function nextResults(state, dir) {
        state.page += dir;
        options();
        left.scrollTop = 0;
        $('collection')?.focus({ preventScroll: true });
    }
    function relatives(i) {
        const row = D.library[i - 32],
            words = searchDocs[i],
            scores = [];
        for (let j = 0; j < searchDocs.length; j++) {
            if (i === j) continue;
            const other = D.library[j - 32];
            let score = D.layouts[i][4] === D.layouts[j][4] ? 4 : 0;
            if (row && other) {
                const sim = galleryState.Templates.neural?.graph[semanticLabels.indexOf(row.topic)];
                if (sim) {
                    const rank = sim.indexOf(semanticLabels.indexOf(other.topic));
                    if (rank >= 0) score += 6 / (1 + rank);
                }
                if (row.a === other.a) score += 3;
                if (row.topic === other.topic) score += 5;
                if (row.size === other.size) score += 3;
            }
            for (const w of words) if (!ignored.has(w) && searchDocs[j].has(w)) score++;
            scores.push([score, j]);
        }
        return scores
            .sort((a, b) => b[0] - a[0])
            .slice(0, 4)
            .map((a) => a[1]);
    }
    const previews = new IntersectionObserver(
        (list) => {
            for (const entry of list)
                if (entry.isIntersecting) {
                    const b = entry.target;
                    previews.unobserve(b);
                    if (b.isConnected) b.paintPreview();
                }
        },
        { root: left, rootMargin: '280px' },
    );
    const galleryState = {
        Templates: { q: '', filter: 'All formats', page: 0 },
        Elements: { q: '', filter: 'All collections', page: 0 },
    };
    const stars = new Set();
    try {
        for (const s of JSON.parse(localStorage.getItem('pz-cert-stars') || '[]')) stars.add(s);
    } catch {}
    function gallery(append) {
        const isTemplate = tab === 'Templates',
            state = galleryState[tab],
            size = isTemplate ? 60 : 48,
            group = isTemplate
                ? ['All formats', 'Favorites', ...new Set(D.library.map((v) => v.size)), 'Originals']
                : ['All collections', 'Favorites', 'Basics', ...D.sets];
        const results = node('div', '', 'catalog ' + (isTemplate ? 'layouts' : 'objects')),
            counter = node('span');
        const prev = btn('‹', () => {
                state.page--;
                draw();
            }),
            next = btn('›', () => {
                state.page++;
                draw();
            });
        prev.setAttribute('aria-label', 'Previous results');
        next.setAttribute('aria-label', 'Next results');
        const reset = () => {
            state.page = 0;
            draw();
        };
        append(
            field(
                isTemplate ? 'Find a template' : 'Find an element',
                state.q,
                (v) => {
                    state.q = v;
                    state.neural = null;
                    reset();
                },
                { id: isTemplate ? 'templateFilter' : 'elementFilter' },
            ),
            choice(
                isTemplate ? 'Format' : 'Collection',
                state.filter,
                (v) => {
                    state.filter = v;
                    reset();
                },
                group,
                'collection',
            ),
            line(prev, counter, next),
            results,
        );
        counter.setAttribute('role', 'status');
        const filters = node('details', '', 'searchTools');
        filters.append(node('summary', isTemplate ? 'AI search & filters' : 'Display & filters'));
        if (isTemplate) {
            filters.append(
                choice(
                    'Color theme',
                    state.color || 'Any',
                    (v) => {
                        state.color = v;
                        reset();
                    },
                    ['Any', ...D.themes.map((t) => t[0])],
                    'colorFilter',
                ),
                choice(
                    'Occasion',
                    state.award || 'Any',
                    (v) => {
                        state.award = v;
                        reset();
                    },
                    ['Any', ...awardLabels].sort((a, b) =>
                        a === 'Any' ? -1 : b === 'Any' ? 1 : a.localeCompare(b),
                    ),
                    'awardFilter',
                ),
                glow(btn('Search with AI', () => semanticSearch(state))),
                p(
                    'Uses ' +
                        engines.find((a) => a[0] === memory.engine)[1] +
                        ' on demand. Change models in Assistant.',
                ),
            );
        }
        const wide = field(
            'Large thumbnails',
            !!state.wide,
            (v) => {
                state.wide = v;
                results.classList.toggle('largeCards', v);
            },
            { type: 'checkbox' },
        );
        results.classList.toggle('largeCards', !!state.wide);
        filters.append(
            wide,
            btn('Clear filters', () => {
                Object.assign(state, {
                    q: '',
                    filter: group[0],
                    award: 'Any',
                    color: 'Any',
                    page: 0,
                    neural: null,
                    last: null,
                });
                options();
            }),
        );
        results.before(filters);
        const foot = node('div', '', 'catalogFoot');
        results.after(foot);
        const related = node('div', '', 'related');
        if (isTemplate && state.last != null) {
            related.append(title('Similar layouts'));
            for (const j of relatives(state.last))
                related.append(
                    btn(D.layouts[j][0] + ' · ' + D.themes[D.layouts[j][4]][0], () => {
                        state.last = j;
                        template(j);
                        left.scrollTop = 0;
                    }),
                );
            results.before(related);
        }
        const searchNote = node('p', '', 'searchNote');
        results.before(searchNote);
        const entries = isTemplate ? D.layouts : D.elements;
        function draw() {
            previews.disconnect();
            const words = query(state.q);
            const wordsNote = state.neural ? 'AI · ' + state.q : words.join(' ');
            counter.title = wordsNote;
            searchNote.textContent = wordsNote ? 'Matching ' + wordsNote : '';
            searchNote.hidden = !wordsNote;
            const ids = [];
            entries.forEach((entry, i) => {
                const meta = isTemplate ? D.library[i - 32] : D.ornaments.get(entry);
                const cat = isTemplate ? meta?.size || 'Originals' : meta?.k || 'Basics';
                const key = (isTemplate ? 'T' : 'E') + i;
                if (
                    state.filter === 'Favorites'
                        ? !stars.has(key)
                        : state.filter !== group[0] && cat !== state.filter
                )
                    return;
                if (
                    isTemplate &&
                    state.color &&
                    state.color !== 'Any' &&
                    D.themes[entry[4]][0] !== state.color
                )
                    return;
                if (isTemplate && state.award && state.award !== 'Any' && entry[1] !== state.award) return;
                if (state.neural || matches(words, i, isTemplate)) ids.push(i);
            });
            if (state.neural)
                ids.sort((a, b) => state.neural.priorities.get(b) - state.neural.priorities.get(a));
            state.page = clamp(state.page, 0, Math.max(0, Math.ceil(ids.length / size) - 1));
            prev.disabled = state.page === 0;
            next.disabled = (state.page + 1) * size >= ids.length;
            counter.textContent = ids.length
                ? state.page * size +
                  1 +
                  '–' +
                  Math.min((state.page + 1) * size, ids.length) +
                  ' of ' +
                  ids.length
                : 'No matches';
            foot.replaceChildren();
            if (ids.length > size) {
                const a = btn('Previous', () => nextResults(state, -1)),
                    b = btn('Next', () => nextResults(state, 1));
                a.disabled = prev.disabled;
                b.disabled = next.disabled;
                foot.append(
                    pair(a, b),
                    num(
                        'Go to page',
                        state.page + 1,
                        (v) => nextResults(state, Math.floor(v) - 1 - state.page),
                        1,
                        Math.ceil(ids.length / size),
                    ),
                );
            }
            if (!ids.length && isTemplate) foot.append(btn('Try AI search', () => semanticSearch(state)));
            results.replaceChildren();
            for (const i of ids.slice(state.page * size, state.page * size + size)) {
                const kind = entries[i],
                    key = (isTemplate ? 'T' : 'E') + i,
                    card = node('div', '', 'sample'),
                    star = btn(
                        stars.has(key) ? '★' : '☆',
                        () => {
                            if (stars.has(key)) stars.delete(key);
                            else stars.add(key);
                            try {
                                localStorage.setItem('pz-cert-stars', JSON.stringify([...stars]));
                            } catch {}
                            draw();
                        },
                        'favorite',
                    );
                star.setAttribute('aria-label', 'Favorite ' + (isTemplate ? kind[0] : kind));
                star.setAttribute('aria-pressed', stars.has(key));
                if (isTemplate) {
                    const b = btn(
                        kind[0],
                        () => {
                            state.last = i;
                            template(i);
                            left.scrollTop = 0;
                        },
                        'thumb',
                    );
                    b.setAttribute('aria-pressed', i === doc.index);
                    const design = D.make(i);
                    b.append(
                        node(
                            'small',
                            D.library[i - 32]?.size ||
                                Object.keys(D.sizes).find(
                                    (k) => D.sizes[k][0] === design.mw && D.sizes[k][1] === design.mh,
                                ) ||
                                'A4 portrait',
                        ),
                    );
                    card.append(b, star);
                    b.paintPreview = () => {
                        if (!thumbs.has(i)) {
                            if (thumbs.size >= 80) thumbs.delete(thumbs.keys().next().value);
                            thumbs.set(
                                i,
                                R.build(
                                    { ...design, link: A.link },
                                    {
                                        name: 'Alexandra Ellis',
                                        course: 'For outstanding work in documentary photography',
                                        date: '15 December 2026',
                                        code: '1234567890',
                                    },
                                ).then(R.svg),
                            );
                        }
                        thumbs
                            .get(i)
                            .then((svg) => {
                                if (b.isConnected) {
                                    b.insertAdjacentHTML('afterbegin', svg);
                                    b.querySelector('svg').setAttribute('aria-hidden', 'true');
                                }
                            })
                            .catch((e) => {
                                thumbs.delete(i);
                                fail(e);
                            });
                    };
                    previews.observe(b);
                } else {
                    const b = btn(kind, () => add(shapeFor(kind)), 'shape');
                    b.insertAdjacentHTML(
                        'afterbegin',
                        '<svg viewBox="-55 -55 110 110">' +
                            certArt(kind, 96, kind === 'Line' ? 5 : kind === 'Divider' ? 22 : 96)
                                .map(
                                    ([d, f, t, c]) =>
                                        '<path d="' +
                                        d +
                                        '" fill="' +
                                        (f ? c || 'currentColor' : 'none') +
                                        '" stroke="' +
                                        (f ? 'none' : c || 'currentColor') +
                                        '" stroke-width="' +
                                        (t || 1.2) +
                                        '"/>',
                                )
                                .join('') +
                            '</svg>',
                    );
                    card.append(b, star);
                }
                results.append(card);
            }
        }
        draw();
    }
    function shapeFor(kind) {
        return D.shape(
            kind,
            600,
            H() / 2,
            170,
            kind === 'Line' ? 3 : kind === 'Divider' ? 18 : 170,
            D.themes[doc.theme][3],
            kind === 'Frame' ? { stroke: 2 } : {},
        );
    }
    function options() {
        previews.disconnect();
        for (const b of all('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === tab);
        left.replaceChildren(node('h2', tab));
        const append = (...v) => left.append(...v);
        if (tab === 'Templates' || tab === 'Elements') {
            gallery(append);
        } else if (tab === 'Page') {
            append(
                choice(
                    'Paper size',
                    Object.keys(D.sizes).find((k) => D.sizes[k][0] === doc.mw && D.sizes[k][1] === doc.mh) ||
                        'Custom',
                    (v) => {
                        if (D.sizes[v]) resize(...D.sizes[v]);
                    },
                    [...Object.keys(D.sizes), 'Custom'],
                ),
                pair(
                    num('Width mm', doc.mw, (v) => resize(v, doc.mh), 25, 650),
                    num('Height mm', doc.mh, (v) => resize(doc.mw, v), 25, 650),
                ),
                btn('Swap orientation', () => resize(doc.mh, doc.mw)),
                field('Paper color', doc.paper, (v) => edit(() => (doc.paper = v), 'paper'), {
                    type: 'color',
                }),
                field('Snap to center & grid', snap, (v) => (snap = v), { type: 'checkbox' }),
                btn('Convert to badge', () => {
                    template(15, doc.theme, { title: 'EXCELLENCE' });
                }),
                btn('Blank page', () =>
                    edit(
                        () => {
                            doc.items = [];
                            selected = -1;
                        },
                        null,
                        true,
                    ),
                ),
                title('Color themes'),
            );
            for (const [i, t] of D.themes.entries()) {
                let b = btn(t[0], () => theme(i), 'theme');
                for (const c of t.slice(1, 4)) {
                    const sample = node('span', '', 'swatch');
                    sample.style.background = c;
                    b.prepend(sample);
                }
                append(b);
            }
        } else if (tab === 'Text') {
            append(
                btn('Add heading', () => newText('Certificate', 'cinzel', 82), 'main'),
                btn('Add paragraph', () => newText('Enter your wording', 'lora', 34)),
                btn('Signature text', () => newText('Signature', 'great-vibes', 65)),
                title('Insert dynamic text'),
                p('Fields update with each recipient.'),
            );
            for (const k of new Set([
                'name',
                'course',
                'date',
                'code',
                'number',
                ...doc.rows.flatMap((r) => Object.keys(r)),
            ]))
                append(
                    btn('{{' + k + '}}', () =>
                        newText(
                            '{{' + k + '}}',
                            k === 'name' ? 'cormorant-garamond' : 'inter',
                            k === 'name' ? 85 : 28,
                        ),
                    ),
                );
        } else if (tab === 'Uploads') {
            append(
                btn('Upload image', () => $('upload').click(), 'main'),
                p(
                    'Drop a PNG, JPEG or WebP on the editor. Keep transparency for logos and signatures. Up to 25 MB and 32 MP. Working images are resized to 3200 px on the long edge.',
                ),
                p(
                    'Select an image for cropping, shape masks, color controls and on-device AI background removal.',
                ),
            );
            for (const [i, e] of doc.items.entries())
                if (e.type === 'image') append(btn('Image layer ' + (i + 1), () => choose(i)));
        } else if (tab === 'Recipients') {
            const body = doc.rows.map((r) => {
                const { code, ...v } = r;
                return v;
            });
            const names = body.every((r) => Object.keys(r).length === 1 && !r.name.includes(','));
            let raw = names ? body.map((r) => r.name).join('\n') : Papa.unparse(body);
            const input = field('Names or CSV', raw, (v) => (raw = v), {
                area: true,
                id: 'roster',
                maxLength: 1000000,
            });
            input.lastChild.style.height = '175px';
            append(
                input,
                btn('Apply list', () => applyRows(raw), 'main'),
                btn('Import CSV', () => $('csv').click()),
                p(
                    'Up to 500 rows. Paste one name per line or use a header such as name,course,date,code. Supply codes as ten digits. Unchanged names keep their assigned IDs.',
                ),
                btn('CSV example', () =>
                    download(
                        new Blob(
                            [
                                'name,course,date,grade\r\nMina Patel,Design,15 December 2026,A\r\nAlex Lee,Design,15 December 2026,A',
                            ],
                            { type: 'text/csv' },
                        ),
                        'example.csv',
                    ),
                ),
                btn('Download register', register),
                btn('Verification links', () => open('QR codes')),
            );
        } else if (tab === 'QR codes') {
            let raw = doc.link;
            const url = field('URL pattern', raw, (v) => (raw = v), { area: true, id: 'pattern' });
            function saveLink() {
                const v = A.url(raw);
                url.lastChild.value = raw = v;
                edit(() => (doc.link = v));
            }
            append(
                url,
                btn('Save pattern', () => {
                    saveLink();
                    msg('URL pattern updated.');
                }),
                btn(
                    'Place QR',
                    () => {
                        saveLink();
                        placement = true;
                        page.style.cursor = 'crosshair';
                        outline();
                        msg('Click on the page to place the QR. Press Escape to cancel.');
                    },
                    'main',
                ),
                btn('Add ID text', () => newText('ID  {{code}}', 'inter', 22)),
                title('Selected recipient'),
                p(row().name + ' · ' + row().code),
                p(R.qrUrl(doc.link, row().code)),
                p(
                    'The link alone does not register a certificate. Register these IDs with your issuer before distribution.',
                ),
                btn('Download register', register),
                btn('Regenerate all IDs', () => {
                    if (confirm('Replace every ID? Previous QR links will differ.'))
                        edit(
                            () => {
                                let used = new Set(doc.rows.map((r) => r.code));
                                for (const r of doc.rows) {
                                    r.code = A.code(used);
                                    used.add(r.code);
                                }
                            },
                            null,
                            true,
                        );
                }),
            );
        } else if (tab === 'Layers') {
            append(p('Drag a layer up to bring it forward, or down to send it back.'));
            let moving = -1;
            for (let i = doc.items.length - 1; i >= 0; i--) {
                let e = doc.items[i],
                    b = btn(
                        i +
                            1 +
                            ' · ' +
                            (e.locked ? 'Locked · ' : '') +
                            (e.txt || e.kind || e.type).slice(0, 28),
                        () => choose(i),
                        'layer',
                    );
                b.draggable = !e.locked;
                b.ondragstart = (ev) => {
                    moving = i;
                    ev.dataTransfer.setData('text/plain', String(i));
                    ev.dataTransfer.effectAllowed = 'move';
                };
                b.ondragover = (ev) => {
                    if (moving !== -1) {
                        ev.preventDefault();
                        b.classList.add('dropLayer');
                    }
                };
                b.ondragleave = () => b.classList.remove('dropLayer');
                b.ondragend = () => {
                    moving = -1;
                    all('.dropLayer').forEach((n) => n.classList.remove('dropLayer'));
                };
                b.ondrop = (ev) => {
                    ev.preventDefault();
                    b.classList.remove('dropLayer');
                    if (moving === -1 || moving === i) return;
                    selected = moving;
                    extras.clear();
                    moving = -1;
                    move(i - selected);
                };
                b.setAttribute('aria-pressed', i === selected);
                append(b);
            }
            if (el())
                append(
                    line(
                        btn('To back', () => move(-180)),
                        btn('To front', () => move(180)),
                    ),
                    btn(el().hidden ? 'Show layer' : 'Hide layer', () =>
                        props(el(), 'hidden', !el().hidden, true),
                    ),
                );
        } else if (tab === 'Assistant') {
            assistantPanel(append);
        } else exportPanel();
    }
    function applyRows(raw) {
        const rows = A.rows(raw, doc.rows);
        edit(
            () => {
                doc.rows = rows;
                doc.indexRow = 0;
                formats.batch = rows.length > 1;
            },
            null,
            true,
        );
        msg(
            rows.length +
                ' recipients ready. Review each preview, then export the register and certificates.',
        );
    }
    const download = (blob, name) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    };
    function registerData() {
        const data = doc.rows.map((r, i) => ({ ...row(i), url: R.qrUrl(doc.link, r.code) }));
        return (
            '\uFEFF' +
            Papa.unparse(data, {
                columns: [...new Set(data.flatMap((r) => Object.keys(r)))],
                escapeFormulae: true,
            })
        );
    }
    function register() {
        download(new Blob([registerData()], { type: 'text/csv' }), 'certificate-register.csv');
    }
    function info(t, value) {
        $('progress').textContent = t;
        if (value == null) $('meter').removeAttribute('value');
        else $('meter').value = value;
    }
    async function task(label, fn) {
        if (job) return;
        const j = (job = {});
        msg();
        info(label);
        $('busy').hidden = false;
        for (const n of all('.top,.work')) n.inert = true;
        try {
            await fn(j);
        } catch (e) {
            if (!j.cancelled) fail(e);
        } finally {
            j.worker?.terminate();
            if (job === j) {
                job = null;
                $('busy').hidden = true;
                for (const n of all('.top,.work')) n.inert = false;
            }
        }
    }
    $('stop').onclick = () => {
        if (job) {
            job.cancelled = true;
            job.abort?.abort();
            job.worker?.terminate();
            job.reject?.(Error('Cancelled.'));
            info('Stopping…');
            msg('Cancelled.');
        }
    };
    function run(j, fn, data) {
        const u = URL.createObjectURL(new Blob(['(' + fn.toString() + ')()'], { type: 'text/javascript' }));
        const wr = (j.worker = new Worker(u));
        URL.revokeObjectURL(u);
        return new Promise((resolve, reject) => {
            j.reject = reject;
            wr.onerror = (e) => reject(Error(e.message || 'Worker unavailable.'));
            wr.onmessage = ({ data: r }) =>
                r.status ? info(r.status) : r.error ? reject(Error(r.error)) : resolve(r);
            wr.postMessage(data);
        });
    }
    const promptKey = 'pz-certificate-briefs-v1';
    const engines = [
        ['mini', 'MiniLM · 90.4 MB'],
        ['base', 'BGE Base Q8 · 110.1 MB'],
        ['small', 'BGE Small FP32 · 133.1 MB'],
        ['large', 'BGE Large Q8 · 337 MB'],
    ];
    let memory = { prompt: '', engine: 'mini', entries: [] },
        suggestions = [];
    function saveBrief() {
        pruneChoices();
        memory.until = Date.now() + A.ttl;
        memory.entries = memory.entries.filter((r) => r.at + A.ttl > Date.now()).slice(0, 20);
        try {
            localStorage.setItem(promptKey, JSON.stringify(memory));
        } catch {
            msg('Browser storage is unavailable. Download your prompts to keep them.', true);
        }
    }
    function eraseBriefs() {
        if ($('planReview')) $('planReview').hidden = true;
        if ($('quickCommand')) $('quickCommand').value = '';
        memory = { prompt: '', engine: 'mini', entries: [] };
        suggestions = [];
        try {
            localStorage.removeItem(promptKey);
        } catch {}
    }
    try {
        const v = JSON.parse(localStorage.getItem(promptKey));
        if (
            v?.until > Date.now() &&
            typeof v.prompt === 'string' &&
            engines.some(([k]) => k === v.engine) &&
            Array.isArray(v.entries)
        ) {
            memory = v;
            memory.entries = v.entries.filter(
                (r) =>
                    typeof r?.prompt === 'string' &&
                    engines.some(([k]) => k === r.engine) &&
                    r.at + A.ttl > Date.now(),
            );
            localStorage.setItem(promptKey, JSON.stringify(memory));
        } else eraseBriefs();
    } catch {
        eraseBriefs();
    }
    setInterval(() => {
        const now = Date.now();
        if (memory.until && memory.until <= now) {
            eraseBriefs();
            if (tab === 'Assistant') options();
        } else if (
            memory.art?.some((r) => r.at + A.ttl <= now) ||
            memory.entries.some((r) => r.at + A.ttl <= now)
        ) {
            pruneChoices();
            memory.entries = memory.entries.filter((r) => r.at + A.ttl > now);
            try {
                localStorage.setItem(promptKey, JSON.stringify(memory));
            } catch {}
            if (tab === 'Assistant') options();
        }
    }, 30000);
    const inks = {
        red: '#da2936',
        orange: '#ed7425',
        yellow: '#ffcf34',
        green: '#128455',
        blue: '#235ccc',
        navy: '#142744',
        black: '#111111',
        white: '#ffffff',
        gold: '#bc9035',
        silver: '#acb7c4',
        teal: '#007e80',
        purple: '#7737bc',
        pink: '#e44f89',
        gray: '#767b84',
        grey: '#767b84',
        violet: '#7138c4',
        cyan: '#0eaecc',
        burgundy: '#782641',
        brown: '#855637',
        coral: '#ef645a',
    };
    const names = [...D.elements].sort((a, b) =>
        a === 'Corner' ? 1 : b === 'Corner' ? -1 : b.length - a.length,
    );
    const withoutQuotes = (t) => t.trim().replace(/^["“]|["”]$/g, '');

    const commandWords = dictionary([
        ...tokens(
            'letterpress trail stencil offset love like want desire use called golden navy primary coral cyan rectangle display logo word create new first last below above pin place right align grid transparent picture artwork double dark light text royal across horizontally vertically row column across down evenly spaced stars hearts circles boxes rectangles squares triangles diamonds copies margin move nudge horizontal vertical inches duotone relief misprint halo medium tiny add draw insert place put make set change edit update replace rename create move rotate turn shrink duplicate copy delete remove send bring size width height degrees angle opacity apply background page paper color colour name recipient student date course program text heading title issue organization issuer selected layer shape element top left right bottom center upper lower corner middle round circle square box QR font larger smaller bigger small large tiny front back with from where this that here now please can you could would need like want give the into side by and then outline shadow echo extrude engraved inline keyline horizontal vertical logo object image positioned position fade scale percent of for back behind above below use border larger transparent current new resize',
        ),
        ...Object.keys(inks),
        ...D.elements.flatMap(tokens),
    ]);
    function cleanPhrase(input) {
        input = input
            .replace(
                /^make (?:the )?(?:recipient(?:'s)? )?name (?!color|font|size|larger|smaller)(?:be |to )?/i,
                'change name to ',
            )
            .replace(/^(?:please )?put (?!it |this |the selected )(?:a |an )?/i, 'add ');
        if (/^add (?!text)/i.test(input))
            input = input.replace(
                /\b(golden|crimson|disk|disc|roundel|scarlet)\b/gi,
                (w) =>
                    ({
                        golden: 'gold',
                        crimson: 'red',
                        disk: 'circle',
                        disc: 'circle',
                        roundel: 'roundel',
                        scarlet: 'red',
                    })[w.toLowerCase()],
            );
        const fixed = [];
        let protect = false;
        const s = input.replace(/["“][^"”]+["”]|#[a-f0-9]{6}|[a-z]+(?:'[a-z]+)?/gi, (word) => {
            if (protect || !/[a-z]/i.test(word[0])) return word;
            const k = word.toLowerCase(),
                v = commandWords(k);
            if (
                (v === 'to' || v === 'with') &&
                /^(?:please )?(?:set|change|rename|update|replace|edit)\b/i.test(input)
            )
                protect = true;
            if (
                [
                    'name',
                    'recipient',
                    'issuer',
                    'heading',
                    'title',
                    'course',
                    'program',
                    'date',
                    'text',
                    'font',
                ].includes(v) &&
                !/^add/i.test(input)
            )
                protect = true;
            if (v !== k) fixed.push(word + ' → ' + v);
            return k === v ? word : v;
        });
        return {
            fixed,
            s: s
                .trim()
                .replace(
                    /^(?:please |can you |could you |would you |i would like (?:you to )?|i want (?:you to )?|i need (?:you to )?|kindly )+/i,
                    '',
                )
                .replace(
                    /^(?:give me|throw in|pop in|include|position a|put a|make a|create a|insert a)\s+/i,
                    'add ',
                )
                .replace(
                    /^(?:a |an )?(?=(?:round|circle|rectangle|gold star|star|square|triangle|blue circle|red circle|green circle)\b)/i,
                    'add ',
                )
                .replace(/^copy\b/i, 'duplicate')
                .replace(/^(?:shrink|reduce)\b/i, 'make smaller')
                .replace(/^(?:enlarge|grow)\b/i, 'make larger')
                .replace(/^(?:move|put|place|position)\s+(?:it|this|the selected layer)\b/i, 'move it')
                .replace(/^(?:rename|change)\s+(?:the )?recipient(?:'s)?\s+to /i, 'change name to ')
                .replace(
                    /^(?:change|set)\s+(?:the )?(?:recipient |student )?name (?:as|is|=) /i,
                    'change name to ',
                )
                .replace(/^([a-z]+)\s*:\s*/i, 'set $1 to '),
        };
    }

    let planner, writerTimer;
    function stopPlanner() {
        clearTimeout(writerTimer);
        planner?.terminate();
        planner = null;
    }
    function planWorker(j, prompt) {
        clearTimeout(writerTimer);
        if (!planner) {
            const url = URL.createObjectURL(
                new Blob(['(' + certificateWriter.toString() + ')()'], { type: 'text/javascript' }),
            );
            planner = new Worker(url, { type: 'module' });
            URL.revokeObjectURL(url);
        }
        return new Promise((resolve, reject) => {
            j.reject = reject;
            j.abort = { abort: stopPlanner };
            planner.onerror = (e) => {
                stopPlanner();
                reject(Error(e.message || 'Text model could not start.'));
            };
            planner.onmessage = ({ data }) => {
                if (data.status) {
                    info(data.status);
                    return;
                }
                if (data.error) {
                    stopPlanner();
                    reject(Error(data.error));
                    return;
                }
                writerTimer = setTimeout(stopPlanner, 300000);
                resolve(data.plan);
            };
            planner.postMessage({ root, prompt });
        });
    }
    function reviewPlan(original, output) {
        const normalize = (t) =>
            t
                .trim()
                .replace(/(?:^|\n)\s*(?:[-*]|\d+[.)])\s+/g, '\n')
                .replace(/\n+/g, '; ')
                .replace(/^;\s*/, '')
                .trim();
        const proposed = normalize(output);
        let issue, plan;
        const literal = [...original.matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1]);
        const name = original.match(
            /\b(?:name|recipient)\s+(?:(?:is|as|to|should be)\s+)?([^;\n]+?)(?=\s+(?:and|then)\s+(?:add|set|change|move|insert|make)|[;.\n]|$)/i,
        )?.[1];
        if (name && !/^(color|font|size|larger|smaller)\b/i.test(name)) literal.push(withoutQuotes(name));
        for (const candidate of [proposed, original]) {
            try {
                const draft = applyCommands(candidate, true);
                const originalValues = literal.every((v) => candidate.includes(v));
                if (
                    !originalValues ||
                    draft.values.some((t) => !original.toLowerCase().includes(t.toLowerCase()))
                )
                    throw Error('Check the exact names and wording.');
                if (draft.deleted && !/\b(delete|remove)\b/i.test(original))
                    throw Error('Unexpected removal.');
                plan = draft;
                break;
            } catch (e) {
                issue = e;
            }
        }
        if (!plan)
            throw Error(
                'Could not verify these edits. ' +
                    issue.message +
                    ' Try quoting names or splitting the request.',
            );
        $('brief').value = memory.prompt = plan.commands.join('; ');
        saveBrief();
        const box = $('planReview');
        box.hidden = false;
        box.replaceChildren(
            title('Review before applying'),
            p(original),
            ...plan.logs.map((t) => p(t)),
            btn('Restore request', () => {
                memory.prompt = original;
                $('brief').value = original;
                saveBrief();
                box.hidden = true;
            }),
        );
        left.scrollTop = 0;
        msg('Check the commands and select Apply edits. Your design is unchanged.');
    }
    function writePlan(prompt) {
        if (!prompt.trim()) throw Error('Describe your changes first.');
        saveCommand(prompt);
        return task('Starting Qwen on this device…', async (j) => {
            const draft = await planWorker(j, prompt);
            if (!j.cancelled) reviewPlan(prompt, draft);
        });
    }
    async function compose(prompt) {
        if (!prompt.trim()) throw Error('Describe the edits first.');
        if (!globalThis.LanguageModel || (await LanguageModel.availability()) === 'unavailable')
            throw Error(
                'Local text generation is unavailable in this browser. Use Interpret edit with AI or Apply edits.',
            );
        saveCommand(prompt);
        await task('Planning edits on this device…', async (j) => {
            const abort = new AbortController();
            j.abort = abort;
            const session = await LanguageModel.create({
                signal: abort.signal,
                monitor(m) {
                    m.addEventListener('downloadprogress', (e) =>
                        info('Downloading browser model · ' + Math.round(e.loaded * 100) + '%'),
                    );
                },
            });
            try {
                const schema = { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 10 };
                const response = await session.prompt(
                    'Translate this certificate edit request to an ordered list of English editor commands. No commentary. Use exact names and quoted text. Commands may add [color] [element] [width in mm] [position], add text "..." [position], change name/title/course/issuer/date/text to "...", move it to top left, rotate it 20 degrees, set opacity to 50%, set background to #FFFFFF, make it blue, duplicate selected, bring to front, send to back, apply shadow. Use only requested edits. Elements include ' +
                        D.elements.slice(0, 64).join(', ') +
                        '. Request: ' +
                        prompt,
                    { responseConstraint: schema, signal: abort.signal },
                );
                if (j.cancelled) return;
                reviewPlan(prompt, JSON.parse(response).join('; '));
            } finally {
                session.destroy();
            }
        });
    }
    function commandStep(raw, work, state) {
        const cmd = raw
            .trim()
            .replace(
                /^(add|draw|insert|place)\s+(\d+\s+)?((?:[a-z]+\s+){0,3})(circles|stars|triangles|rectangles|squares|hearts|diamonds|boxes)\b/i,
                (_, action, count, prefix, word) =>
                    action + ' ' + (count || '') + prefix + (word === 'boxes' ? 'box' : word.slice(0, -1)),
            )
            .replace(/^please\s+/i, '')
            .replace(/[.!]$/, '');
        const lower = cmd
            .toLowerCase()
            .replace(/["“][^"”]*["”]/g, ' ')
            .replace(/conrer|cornor/g, 'corner')
            .replace(/\b(?:upper|north)\b/g, 'top')
            .replace(/\b(?:lower|south)\b/g, 'bottom')
            .replaceAll('centre', 'center');
        const normalized = ' ' + lower.replace(/[^a-z0-9]+/g, ' ') + ' ',
            has = (k) => normalized.includes(' ' + k + ' ');
        const value = cmd.match(
            /^(?:change|update|set|edit|replace|rename)\s+(?:the\s+)?(?:(?:current|recipient|student|recipient's)\s+)*(name|course|date|title|heading|text|issuer|organization|program|issue date|recipient)\s+(?:to\s+|with\s+|:\s*)?(.+)$/i,
        );
        const h = (1200 * work.mh) / work.mw,
            layers = work.items,
            person = work.rows[work.indexRow];
        const target = () => {
            const e = layers[state.i];
            if (!e || e.locked) throw Error('Select one unlocked layer first.');
            return e;
        };
        if (value && !/^(?:color|colour|font|size)\b/i.test(value[2])) {
            const k = value[1].toLowerCase(),
                v = withoutQuotes(value[2]);
            if (!v || v.length > 500) throw Error('Use 1–500 characters.');
            if (['name', 'recipient', 'course', 'date', 'issue date', 'program'].includes(k)) {
                const key =
                    k === 'recipient' ? 'name' : k === 'program' ? 'course' : k === 'issue date' ? 'date' : k;
                person[key] = v;
                return 'Updated ' + key + ' for recipient ' + (work.indexRow + 1);
            }
            const e =
                k === 'text'
                    ? target()
                    : layers.find(
                          (x) =>
                              x.type === 'text' &&
                              x.y / h > (['title', 'heading'].includes(k) ? 0.25 : 0.11) &&
                              x.y / h < (['title', 'heading'].includes(k) ? 0.39 : 0.25) &&
                              !x.txt.includes('{{'),
                      );
            if (!e || e.type !== 'text' || e.locked)
                throw Error('Select that text layer and use “change text to …”.');
            e.txt = v;
            state.i = layers.indexOf(e);
            return 'Updated ' + k;
        }
        const color = lower.match(/#[a-f0-9]{6}\b/)?.[0] || inks[Object.keys(inks).find(has)];
        if ((has('background') || has('paper') || has('page color')) && color) {
            work.paper = color;
            return 'Changed paper color';
        }
        const axisX = has('left') ? 0 : has('right') ? 1 : has('center') || has('middle') ? 0.5 : null;
        const axisY = has('top') ? 0 : has('bottom') ? 1 : has('center') || has('middle') ? 0.5 : null;
        const insert = /^(?:add|insert|draw|put|place|create|make me)\b/i.test(lower);
        let e;
        if (insert) {
            const text = cmd.match(/["“]([^"”]+)["”]/)?.[1];
            if (text && (has('text') || has('heading') || has('title') || has('caption')))
                e = D.text(text, 600, h / 2, 570, has('heading') ? 70 : 45, 'inter', D.themes[work.theme][2]);
            else if (has('qr')) e = D.qr(600, h / 2, 145);
            else {
                const kind =
                    has('round') || has('circle') || has('disc')
                        ? 'Oval'
                        : has('square') || has('box')
                          ? 'Rectangle'
                          : names.find((k) => has(k.toLowerCase()));
                if (!kind) throw Error('Use an element name or choose Suggest element with AI.');
                e = shapeFor(kind);
                if (kind === 'Frame') {
                    e.w = 1152;
                    e.h = h - 48;
                }
                if (kind === 'Divider') {
                    e.w = 380;
                    e.h = 24;
                }
            }
            layers.push(e);
            state.i = layers.length - 1;
        } else {
            const key = ['name', 'date', 'course', 'code'].find(has);
            if (key) {
                state.i = layers.findIndex((o) => o.txt?.includes('{{' + key + '}}'));
            } else if (!has('selected')) {
                const kind = has('circle') || has('round') ? 'Oval' : names.find((k) => has(k.toLowerCase()));
                if (kind || has('qr'))
                    state.i = layers.findLastIndex((o) => (kind ? o.kind === kind : o.type === 'qr'));
            }
            e = target();
            if (
                /^(remove|delete)\s+(?:it|this|selected|the selected|selected layer|this layer|the selected layer)$/i.test(
                    cmd,
                )
            ) {
                layers.splice(state.i, 1);
                state.i = -1;
                return 'Removed layer';
            }
            if (/^duplicate\b/.test(lower)) {
                e = { ...e, x: e.x + 20, y: e.y + 20 };
                layers.push(e);
                state.i = layers.length - 1;
                return 'Duplicated layer';
            }
            if (/^(bring|send|move)\b/.test(lower) && (has('front') || has('back'))) {
                layers.splice(state.i, 1);
                if (has('front')) layers.push(e);
                else layers.unshift(e);
                state.i = layers.indexOf(e);
                return 'Changed layer order';
            }
        }
        let changed = insert;
        const angle = lower.match(
            /(?:rotate|turn|rotation)\s*(?:it |by |to |selected |layer )*(-?\d+(?:\.\d+)?)/,
        );
        if (angle) {
            e.angle = Number(angle[1]) % 360;
            changed = true;
        }
        const opacity = lower.match(/(?:opacity\s*(?:to |at )?(\d+)|(\d+)%?\s+opacity)/);
        if (opacity) {
            e.opacity = clamp(+(opacity[1] || opacity[2]), 0, 100);
            changed = true;
        }
        if (color) {
            e.ink = color;
            changed = true;
        }
        const nudge = lower.match(/^(?:move|nudge)\b.*?(\d+(?:\.\d+)?)\s*(mm|cm|px|inches)\b/);
        if (nudge) {
            const amount =
                (+nudge[1] * { mm: 1, cm: 10, px: work.mw / 1200, inches: 25.4 }[nudge[2]] * 1200) / work.mw;
            if (!has('left') && !has('right') && !has('up') && !has('down'))
                throw Error('Specify a direction for the move.');
            e.x += amount * (has('left') ? -1 : has('right') ? 1 : 0);
            e.y += amount * (has('up') ? -1 : has('down') ? 1 : 0);
            if (e.x < 0 || e.x > 1200 || e.y < 0 || e.y > h)
                throw Error('Move would take the center off the page.');
            return 'Moved layer';
        }
        const size = lower.match(/(\d+(?:\.\d+)?)\s*(mm|px|cm|inches)\b/);
        if (size) {
            const w =
                (+size[1] * { mm: 1, cm: 10, inches: 25.4, px: work.mw / 1200 }[size[2]] * 1200) / work.mw;
            if (w < 1 || w > 1200 || (w * e.h) / e.w > h) throw Error('Choose a width that fits the page.');
            e.h *= w / e.w;
            e.w = w;
            changed = true;
        } else if (['larger', 'bigger', 'smaller', 'small', 'large', 'tiny'].some(has)) {
            const k = has('tiny')
                ? 0.35
                : has('small')
                  ? 0.56
                  : has('smaller')
                    ? 0.8
                    : has('large')
                      ? 1.6
                      : 1.25;
            e.w *= k;
            e.h *= k;
            changed = true;
        }
        const fx = [
            'Shadow',
            'Keyline',
            'Outline',
            'Extrude',
            'Inline',
            'Engraved',
            'Echo',
            'Duotone',
            'Relief',
            'Misprint',
            'Halo',
            'Letterpress',
            'Trail',
            'Stencil',
            'Offset',
        ].find((x) => has(x.toLowerCase()));
        if (fx && ['shape', 'text'].includes(e.type)) {
            e.fx = has('remove') ? 'None' : fx;
            changed = true;
        }
        if (has('font') && e.type === 'text') {
            const font = fonts
                .filter(([id, name]) => has(name.toLowerCase()) || has(id.replaceAll('-', ' ')))
                .sort((a, b) => b[1].length - a[1].length)[0];
            if (!font) throw Error('Use a font name from the font menu.');
            e.font = font[0];
            changed = true;
        }
        if (axisX != null || axisY != null) {
            const pos = (n, d, a) => d / 2 + 24 + (n - d - 48) * a;
            if (insert || axisX != null) e.x = pos(1200, e.w, axisX ?? 0.5);
            if (insert || axisY != null) e.y = pos(h, e.h, axisY ?? 0.5);
            changed = true;
        }
        const howMany = insert && lower.match(/^(?:add|draw|insert|place)\s+(\d+)\s+(?!mm|cm|inches|px)/);
        if (howMany) {
            const count = +howMany[1];
            if (count < 1 || count > 60 || layers.length + count - 1 > 180)
                throw Error('Choose 1–60 copies within the 180 layer limit.');
            const vertical = has('column') || has('vertical'),
                length = vertical ? h : 1200;
            const cell = (length - 48) / count,
                k = Math.min(1, (0.9 * cell) / (vertical ? e.h : e.w));
            e.w *= k;
            e.h *= k;
            for (let i = 0; i < count; i++) {
                const copy = i ? { ...e } : e;
                copy[vertical ? 'y' : 'x'] = 24 + (i + 0.5) * cell;
                if (i) layers.push(copy);
            }
            return 'Added ' + count + ' layers';
        }
        if (!changed) throw Error('Try “add a gold circle top right” or “change the name to Alymo Laiba”.');
        return (insert ? 'Added ' : 'Updated ') + (e.kind || e.type);
    }
    function applyCommands(prompt, dry = false) {
        const work = snapshot(),
            state = { i: selected },
            parts = prompt.match(/(?:["“][^"”]*["”]|[^;"“\n])+/g) || [];
        if (!parts.length || !prompt.trim() || prompt.length > 600) throw Error('Type a command first.');
        if ((prompt.match(/["“”]/g) || []).length % 2) throw Error('Close the quotation marks.');
        if (members().length > 1) throw Error('Deselect the group before editing with commands.');
        const logs = [],
            commands = [];
        for (const part of parts) {
            const pieces = part.split(
                /\s+(?:and then|then|and)\s+(?=(?:add|insert|change|set|move|rotate|make|draw|place)\b)(?=(?:[^"“”]*["“”][^"“”]*["“”])*[^"“”]*$)/i,
            );
            for (const s of pieces)
                if (s.trim()) {
                    const { s: corrected, fixed } = cleanPhrase(s.trim());
                    commands.push(corrected);
                    logs.push(...fixed, commandStep(corrected, work, state));
                }
        }
        if (!logs.length) throw Error('Enter a command.');
        A.validate(work, fonts);
        if (dry) {
            const values = [];
            for (const key of ['name', 'course', 'date'])
                if (work.rows[work.indexRow][key] !== doc.rows[doc.indexRow][key])
                    values.push(work.rows[work.indexRow][key]);
            for (const e of work.items)
                if (e.type === 'text' && !doc.items.some((t) => t.txt === e.txt)) values.push(e.txt);
            return { values, deleted: work.items.length < doc.items.length, commands, logs };
        }
        saveCommand(prompt);
        edit(
            () => {
                doc = work;
                selected = state.i;
                extras.clear();
            },
            null,
            true,
        );
        msg(logs.join(' · ') + '. Undo to revert.');
    }
    function saveCommand(prompt) {
        memory.prompt = prompt;
        const engine = memory.engine;
        memory.entries = [
            { prompt, engine, at: Date.now() },
            ...memory.entries.filter((r) => r.prompt !== prompt || r.engine !== engine),
        ];
        saveBrief();
    }
    async function interpret(prompt) {
        if (!prompt.trim()) throw Error('Describe an edit to suggest.');
        saveCommand(prompt);
        const actions = [
            ['make the selected item larger bigger enlarge grow increase scale', 'Make it larger'],
            ['reduce shrink decrease the size make it smaller', 'Make it smaller'],
            ['place it in the middle center of the page', 'Move it to the center'],
            ['fade reduce opacity translucent semi transparent', 'Set opacity to 50%'],
            ['restore visibility solid fully opaque', 'Set opacity to 100%'],
            ['another copy duplicate clone selected layer', 'Duplicate selected'],
            ['send behind the other layers underneath', 'Send to back'],
            ['bring above everything on top of layers', 'Bring to front'],
            ['apply soft shadow behind letters and artwork', 'Apply shadow'],
            ['outline border around the letters', 'Apply outline'],
            ['engraved effect etched embossed', 'Apply engraved'],
            ['insert scannable verification code', 'Add QR bottom right'],
            ['add a gold award medal', 'Add gold seal bottom center'],
            ['add round shape circle dot', 'Add circle'],
            ['add a rectangular square box', 'Add square'],
            ['add a horizontal separator dividing line', 'Add divider'],
            ['insert graduation hat education school symbol', 'Add graduation cap'],
            ['winner award prize contest cup', 'Add trophy'],
            ['insert ornamental flower bloom', 'Add Blossom 13'],
            ['minimal decorative line border frame', 'Add frame'],
            ['position the selected item in a corner', 'Move it'],
        ];
        const words = prompt.toLowerCase().match(/[a-z]+|#[\da-f]{6}/g) || [];
        const modifiers = words.filter((v) =>
            ['left', 'right', 'top', 'bottom', 'center', 'upper', 'lower', 'middle'].includes(v),
        );
        const color = words.find((w) => Object.hasOwn(inks, w) || w.startsWith('#'));
        if (color)
            actions.push(
                ['change selected item color tint paint', 'Make it ' + color],
                ['change background color page paper', 'Set background to ' + color],
            );
        await task('Interpreting edit…', async (j) => {
            const {
                ranks: [order],
            } = await run(j, certificateAssistant, {
                root,
                engine: memory.engine,
                prompt,
                groups: [actions.map((a) => a[0])],
            });
            if (j.cancelled) return;
            const out = $('artSuggestions');
            out.replaceChildren(title('Review suggested edits'));
            for (const i of order) {
                let edit = actions[i][1];
                if (edit === 'Move it' && !modifiers.length) continue;
                if (edit.startsWith('Add ') || edit === 'Move it') {
                    if (modifiers.length)
                        edit = edit.replace(/ bottom (right|center)/, '') + ' ' + modifiers.join(' ');
                    if (color) edit = edit.replace('gold ', '') + ' ' + color;
                }
                out.append(btn(edit, () => applyCommands(edit)));
                if (out.children.length === 4) break;
            }
            out.scrollIntoView({ block: 'nearest' });
        });
    }
    const artPool = [
        ...D.elements.slice(0, 64),
        ...D.sets.map((k, i) => k + ' ' + String(1 + ((i * 7) % 25)).padStart(2, '0')),
    ];
    const representativeCount = artPool.length;
    const seedNames = new Set(artPool);
    for (const name of D.elements) if (!seedNames.has(name)) artPool.push(name);
    function pruneChoices() {
        memory.art = Array.isArray(memory.art)
            ? memory.art.filter(
                  (v) =>
                      v?.at + A.ttl > Date.now() &&
                      Array.isArray(v.ids) &&
                      v.ids.every((i) => Number.isInteger(i) && artPool[i]) &&
                      typeof v.prompt === 'string',
              )
            : [];
    }
    function choiceLog() {
        pruneChoices();
        const out = node('div', '', 'artLog');
        if (memory.art.length) out.append(title('Element suggestions · ' + memory.art.length));
        for (const [idx, row] of memory.art.entries()) {
            const area = node('details');
            area.open = idx === 0;
            const summary = node('summary', row.prompt.slice(0, 84));
            area.append(summary);
            if (row.pick != null) area.append(p('Used ' + artPool[row.pick]));
            const grid = node('div', '', 'twins');
            for (const i of row.ids) {
                const kind = artPool[i];
                const b = btn(
                    kind,
                    () => {
                        const item = shapeFor(kind);
                        const hints = tokens(row.prompt);
                        const c = hints.find((v) => Object.hasOwn(inks, v));
                        if (c) item.ink = inks[c];
                        if (hints.includes('top') || hints.includes('upper')) item.y = item.h / 2 + 24;
                        if (hints.includes('bottom') || hints.includes('lower'))
                            item.y = H() - item.h / 2 - 24;
                        if (hints.includes('left')) item.x = item.w / 2 + 24;
                        if (hints.includes('right')) item.x = 1200 - item.w / 2 - 24;
                        if (doc.items.length >= 180) throw Error('Maximum 180 layers.');
                        row.pick = i;
                        const used = new Set(memory.art.flatMap((a) => a.ids));
                        const ranked = row.near?.[i] || [];
                        const family = D.ornaments.get(kind);
                        const alternate = family
                            ? Array.from({ length: 24 }, (_, n) =>
                                  artPool.indexOf(
                                      family.k + ' ' + String(((family.v + n + 1) % 25) + 1).padStart(2, '0'),
                                  ),
                              ).filter((id) => id >= 0)
                            : [];
                        const ids = [
                            ...new Set([
                                ...ranked.slice(0, 2),
                                ...alternate.slice(0, 2),
                                ...ranked,
                                ...alternate,
                                ...(memory.graph?.[i] || []),
                            ]),
                        ]
                            .filter((id) => !used.has(id))
                            .slice(0, 4);
                        if (ids.length < 4)
                            for (let j = 0; j < artPool.length && ids.length < 4; j++) {
                                const k = (i + j + 1) % artPool.length;
                                if (!used.has(k) && !ids.includes(k)) ids.push(k);
                            }
                        if (ids.length) {
                            const near = Object.fromEntries(
                                ids.map((id) => [
                                    id,
                                    memory.graph?.[id] ||
                                        memory.graph?.[
                                            64 + D.sets.indexOf(D.ornaments.get(artPool[id])?.k)
                                        ] ||
                                        [],
                                ]),
                            );
                            memory.art.unshift({
                                prompt: row.prompt,
                                at: Date.now(),
                                ids,
                                near,
                                source: kind,
                            });
                        }
                        saveBrief();
                        add(item);
                        $('options').querySelector('.artLog')?.scrollIntoView({ block: 'nearest' });
                    },
                    'shape',
                );
                b.setAttribute('aria-pressed', row.pick === i);
                b.insertAdjacentHTML(
                    'afterbegin',
                    '<svg viewBox="-55 -55 110 110">' +
                        certArt(kind, 96, 96)
                            .map(
                                ([d, f, t, c]) =>
                                    '<path d="' +
                                    d +
                                    '" fill="' +
                                    (f ? c || 'currentColor' : 'none') +
                                    '" stroke="' +
                                    (f ? 'none' : c || 'currentColor') +
                                    '" stroke-width="' +
                                    (t || 1) +
                                    '"/>',
                            )
                            .join('') +
                        '</svg>',
                );
                grid.append(b);
            }
            if (row.source) area.append(p('Similar to ' + row.source));
            area.append(grid);
            out.append(area);
        }
        return out;
    }
    function recommend(prompt) {
        if (!prompt.trim()) throw Error('Describe the symbol you need.');
        saveCommand(prompt);
        task('Matching artwork…', async (j) => {
            const descriptions = [
                'rectangle square box',
                'oval round circle',
                'line underline',
                'diamond jewel',
                'triangle',
                'hexagon',
                'star winner',
                'rosette flower',
                'seal award',
                'laurel wreath champion',
                'branch nature',
                'sunburst light',
                'ribbon prize',
                'banner',
                'shield security protection',
                'book reading education',
                'crown royal king',
                'camera photography',
                'aperture lens',
                'corner decoration',
                'flourish ornament',
                'divider horizontal',
                'cross first aid',
                'wave sea',
                'orbit science planet',
                'frame border',
            ];
            const {
                ranks: [ids],
                graph,
            } = await run(j, certificateAssistant, {
                root,
                engine: memory.engine,
                prompt,
                neighbors: true,
                groups: [
                    artPool
                        .slice(0, representativeCount)
                        .map((k, i) => descriptions[i] || k.replace(/\d+$/, '')),
                ],
            });
            if (j.cancelled) return;
            pruneChoices();
            const picks = memory.art.filter((r) => r.pick != null).slice(0, 6);
            const scores = ids.map((id, n) => ({
                id,
                score:
                    n -
                    picks.reduce((s, r) => {
                        const family = D.ornaments.get(artPool[r.pick]);
                        const pos = graph[family ? 64 + D.sets.indexOf(family.k) : r.pick]?.indexOf(id) ?? -1;
                        return s + (pos >= 0 ? Math.max(0, 4 - pos * 0.25) : 0);
                    }, 0),
            }));
            const best = scores
                .sort((a, b) => a.score - b.score)
                .slice(0, 4)
                .map((x) => x.id);
            memory.graph = graph;
            memory.art.unshift({
                prompt,
                at: Date.now(),
                ids: best,
                near: Object.fromEntries(best.map((id) => [id, graph[id]])),
            });
            saveBrief();
            options();
            $('options').querySelector('.artLog')?.scrollIntoView({ block: 'nearest' });
        });
    }
    const sparkle =
        '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M10 2Q10 12 1 13Q10 14 10 23Q11 14 20 13Q11 12 10 2M19 0Q19 5 14 6Q19 7 19 12Q20 7 24 6Q20 5 19 0"/></svg>';
    function glow(b) {
        b.classList.add('spark');
        b.insertAdjacentHTML('afterbegin', sparkle);
        return b;
    }
    const quick = node('div', '', 'commandBar');
    const quickInput = node('input');
    quickInput.id = 'quickCommand';
    quickInput.placeholder = 'Add a gold circle at the top right…';
    quickInput.maxLength = 600;
    quickInput.setAttribute('aria-label', 'Edit by command');
    const launch = glow(
        btn('Assistant', () => {
            if (quickInput.value) {
                memory.prompt = quickInput.value;
                saveBrief();
            }
            open('Assistant');
            $('brief').focus();
        }),
    );
    const apply = btn('Apply', () => {
        applyCommands(quickInput.value);
        quickInput.value = '';
    });
    quick.append(launch, quickInput, apply);
    $('viewport').before(quick);
    quickInput.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.isComposing) apply.click();
    };
    quickInput.oninput = () => {
        memory.prompt = quickInput.value;
        saveBrief();
        if ($('brief')) {
            $('brief').value = quickInput.value;
            $('planReview').hidden = true;
        }
    };
    ui.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            quickInput.focus();
            quickInput.select();
        }
    });
    const rail = $('rail');
    rail.prepend(rail.querySelector('[data-tool=Assistant]'));
    $('download').before($('keep'));
    const access = btn('View', () => {
        const pop = $('viewMenu');
        pop.hidden = !pop.hidden;
        access.setAttribute('aria-expanded', !pop.hidden);
    });
    access.id = 'viewButton';
    access.setAttribute('aria-expanded', 'false');
    access.setAttribute('aria-controls', 'viewMenu');
    const view = node('div', '', 'viewMenu');
    view.hidden = true;
    view.id = 'viewMenu';
    const flags = ['Strong contrast', 'Larger controls', 'Reduce motion', 'Quiet canvas'];
    for (const [i, label] of flags.entries()) {
        const key = 'certView' + i;
        let on = false;
        try {
            on = localStorage.getItem(key) === 'true';
        } catch {}
        ui.classList.toggle(key, on);
        view.append(
            field(
                label,
                on,
                (v) => {
                    ui.classList.toggle(key, v);
                    try {
                        localStorage.setItem(key, String(v));
                    } catch {}
                    fit();
                },
                { type: 'checkbox' },
            ),
        );
    }
    view.append(
        p(
            'Ctrl or ⌘ + K for commands. [ and ] move a layer back or forward. Shift moves it to the edge of the stack. Use arrows to nudge, Shift for larger steps. Press Escape to deselect.',
        ),
    );
    $('download').before(access);
    ui.querySelector('.top').after(view);
    $('rail').setAttribute('role', 'navigation');
    $('page').setAttribute('aria-describedby', 'note');
    $('options').setAttribute('role', 'region');
    $('options').setAttribute('aria-label', 'Tool settings');
    $('properties').setAttribute('role', 'region');
    $('properties').setAttribute('aria-label', 'Layer and document properties');
    for (const [id, key] of [
        ['undo', 'Control+Z'],
        ['redo', 'Control+Y'],
        ['quickCommand', 'Control+K'],
    ])
        $(id).setAttribute('aria-keyshortcuts', key);

    $('project').before($('clear'));
    $('undo').before($('project'));
    function assistantPanel(append) {
        append(
            field(
                'Command or design brief',
                memory.prompt,
                (v) => {
                    memory.prompt = v;
                    $('planReview').hidden = true;
                    quickInput.value = '';
                    saveBrief();
                },
                { area: true, maxLength: 600, id: 'brief' },
            ),
            Object.assign(node('div', '', 'review'), { id: 'planReview', hidden: true }),
            btn('Apply edits', () => applyCommands(memory.prompt), 'main'),
            btn('Preview changes', () => {
                const d = applyCommands(memory.prompt, true);
                const box = $('planReview');
                box.hidden = false;
                box.replaceChildren(title('Proposed changes'), ...d.logs.map((t) => p(t)));
            }),
            p('Edit the current page instantly. Separate commands with a semicolon.'),
            choice(
                'Try a command',
                '',
                (v) => {
                    if (v) {
                        memory.prompt = v;
                        $('brief').value = v;
                        saveBrief();
                    }
                },
                [
                    ['', 'Choose an example…'],
                    'Add a round shape in the top right corner',
                    'Change the name to Alymo Laiba',
                    'Add a gold star bottom left',
                    'Add text "With distinction" top center',
                    'Add QR bottom right',
                    'Set background to #eef4ff',
                    'Rotate it 15 degrees',
                    'Make it larger',
                    'Set opacity to 60%',
                    'Bring to front',
                ],
            ),
            title('Model assistance'),
            p(
                'Choose a model for icon suggestions or a new editable design. Creating a design replaces this page.',
            ),
            choice(
                'Design model',
                memory.engine,
                (v) => {
                    memory.engine = v;
                    saveBrief();
                    options();
                },
                engines,
                'engine',
            ),
            p(
                (memory.engine === 'mini'
                    ? 'MiniLM loads from PhotoZone.'
                    : 'BGE downloads from Hugging Face. Use a desktop for Large.') +
                    ' Runs on this device with an additional 12 MB runtime. Downloads start on the first model request.',
            ),
            glow(btn('Plan with Qwen · ~542 MB', () => writePlan(memory.prompt))),
            p(
                'Optional English text generator for desktop. Model files download from Hugging Face. Runs locally and stays in memory for five idle minutes. If browser storage is full, the next session may download it again.',
            ),
            glow(btn('Plan custom edits', () => compose(memory.prompt))),
            p(
                'Optional browser text model. May download several GB on supported devices. Review the plan before applying.',
            ),
            glow(btn('Interpret edit with AI', () => interpret(memory.prompt))),
            glow(btn('Suggest element with AI', () => recommend(memory.prompt))),
            Object.assign(node('div'), { id: 'artSuggestions' }),
            choiceLog(),
            p(
                'Try “Letter portrait, navy and gold, titled "Honors in Music", issued by "North School", with QR”.',
            ),
            glow(
                btn(
                    'Create with AI',
                    () =>
                        /^(?:please )?(add|place|put|draw|insert|change|set|edit|rotate|move|rename|update|duplicate|delete|remove)\b/i.test(
                            memory.prompt.trim(),
                        )
                            ? applyCommands(memory.prompt)
                            : assist(memory.prompt),
                    'main',
                ),
            ),
        );
        if (suggestions.length) {
            append(title('Alternate designs'));
            for (const design of suggestions)
                append(
                    btn(D.layouts[design.index][0] + ' · ' + D.themes[design.theme][0], () =>
                        useDesign(design),
                    ),
                );
        }
        append(
            title('Saved commands'),
            p(
                'This browser keeps your current prompt and up to 20 submitted briefs for 24 hours. Prompts are separate from project files.',
            ),
        );
        for (const r of memory.entries)
            append(
                btn(
                    r.prompt,
                    () => {
                        memory.prompt = r.prompt;
                        memory.engine = r.engine;
                        saveBrief();
                        options();
                        left.scrollTop = 0;
                    },
                    'savedBrief',
                ),
            );
        append(
            btn('Download commands', () =>
                download(
                    new Blob([JSON.stringify(memory, null, 2)], { type: 'application/json' }),
                    'certificate-briefs.json',
                ),
            ),
            btn('Clear commands', () => {
                eraseBriefs();
                quickInput.value = '';
                options();
            }),
            btn('Remove cached AI weights', async () => {
                stopPlanner();
                await caches.delete('pz-writer-v1');
                await caches.delete('pz-cert-weights-v1');
                msg('Removed the design model cache. Browser HTTP caching may still apply.');
            }),
        );
    }
    function useDesign(spec) {
        extras.clear();
        const { index, theme, portrait, title, org, qr, size } = spec;
        const design = D.make(index, theme, size, portrait, { title, org, qr });
        if (qr === false) design.items = design.items.filter((e) => e.type !== 'qr');
        if (qr && !design.items.some((e) => e.type === 'qr')) {
            const h = (1200 * design.mh) / design.mw;
            const size = Math.min(1200, h) * 0.105;
            const badge = [15, 30, 31].includes(index);
            if (badge || index === 26) {
                const y = badge ? 0.742 : 0.815;
                design.items = design.items.filter(
                    (e) => Math.abs(e.y - h * y) > 0.1 || Math.abs(e.x - (badge ? 600 : 978)) > 0.1,
                );
                design.items.push(D.qr(badge ? 600 : 978, badge ? h * 0.773 : h * 0.815, size));
            } else {
                const name = design.items.find((e) => e.txt === '{{name}}');
                if (name) name.w = Math.min(name.w, Math.max(100, 2 * (name.x - 235)));
                design.items.push(D.qr(164, h * 0.555, size));
            }
        }
        edit(
            () => {
                Object.assign(doc, design);
                selected = -1;
                zoom = 1;
                panX = panY = 0;
            },
            null,
            true,
        );
        msg(
            'Created ' +
                D.layouts[index][0] +
                ' · ' +
                D.themes[theme][0] +
                '. Review placement before printing.',
        );
    }
    function assist(prompt) {
        prompt = prompt.trim();
        if (!prompt) throw Error('Describe an occasion, style and colors.');
        const engine = memory.engine;
        memory.entries = [
            { prompt, engine, at: Date.now() },
            ...memory.entries.filter((r) => r.prompt !== prompt || r.engine !== engine),
        ];
        saveBrief();
        task('Reading design brief…', async (j) => {
            const titles = [
                'Certificate of Achievement',
                'Certificate of Appreciation',
                'Certificate of Completion',
                'Certificate of Participation',
                'Award of Excellence',
                'Certificate of Membership',
                'Exhibition Selection',
                'Diploma of Honor',
                'First Prize',
                'Certificate of Service',
                'Volunteer Award',
                'Scholarship Award',
                'Professional Accreditation',
                'Certificate of Attendance',
                'Outstanding Contribution',
            ];
            const org = prompt.match(
                /(?:issued by|issuer|organization|organisation|from)\s*:?\s*["“]([^"”]{1,100})["”]/i,
            )?.[1];
            const heading =
                prompt.match(/(?:title[d]?|heading|named)\s*:?\s*["“]([^"”]{1,110})["”]/i)?.[1] ||
                [...prompt.matchAll(/["“]([^"”]{1,110})["”]/g)].map((m) => m[1]).find((x) => x !== org);
            const body = prompt.replace(/["“][^"”]+["”]/g, ' ').trim() || prompt;
            const {
                ranks: [layouts, palettes, awards, topics],
            } = await run(j, certificateAssistant, {
                root,
                engine,
                prompt: body,
                groups: [
                    D.layouts.slice(0, 32).map((x) => x[5]),
                    D.themes.map((x) => x[4]),
                    titles,
                    D.occasions.map((r) => r.join(' ')),
                ],
            });
            if (j.cancelled) return;
            const lower = body.toLowerCase(),
                words = lower.match(/[a-z]+/g) || [],
                has = (v) => words.includes(v);
            let exact = D.layouts.findIndex((t) => lower.includes(t[0].toLowerCase() + ' template'));
            const theme = D.themes.findIndex((x) => has(x[0].toLowerCase()));
            const colors = [
                [0, 'navy'],
                [1, 'green'],
                [2, 'burgundy'],
                [3, 'monochrome'],
                [4, 'blue'],
                [5, 'purple'],
                [6, 'copper'],
                [7, 'midnight'],
                [8, 'emerald'],
                [9, 'black'],
                [10, 'red'],
                [11, 'teal'],
                [12, 'sky'],
                [13, 'pink'],
            ];
            const color = theme >= 0 ? theme : colors.find(([i, k]) => has(k))?.[0];
            const title =
                heading ||
                titles.find((t) => lower.includes(t.toLowerCase())) ||
                titles.find((t) => has(t.split(' ').at(-1).toLowerCase())) ||
                titles[awards[0]];
            const portrait = has('portrait') ? true : has('landscape') ? false : undefined,
                qr = /\b(no|without|remove)\s+(?:a\s+)?qr\b/i.test(body)
                    ? false
                    : has('qr')
                      ? true
                      : undefined;
            const family = D.families.findIndex((k) => lower.includes(k.toLowerCase() + ' template'));
            const format =
                [
                    'Instagram square',
                    'Instagram portrait',
                    'Letter portrait',
                    'A4 portrait',
                    'Letter',
                    'A5',
                    'Tabloid',
                    'Wide',
                    'A3',
                    'A4',
                ].find((k) => lower.includes(k.toLowerCase())) || (has('square') ? 'Instagram square' : '');
            const relevant = query(body).filter(
                (w) =>
                    ![
                        'title',
                        'titled',
                        'named',
                        'issued',
                        'by',
                        'qr',
                        'link',
                        'without',
                        'no',
                        'code',
                        'heading',
                        'organization',
                        'issuer',
                    ].includes(w),
            );
            const smart = D.layouts.map((_, i) => i).filter((i) => relevant.length && matches(relevant, i));
            const picks = topics.flatMap((b) =>
                D.library
                    .map((r, i) =>
                        r.b === b && (family < 0 || family === r.a) && (!format || r.size === format)
                            ? i + 32
                            : -1,
                    )
                    .filter((i) => i >= 0),
            );
            if (smart.length && exact < 0 && !has('badge')) {
                exact = smart[0];
                picks.unshift(...smart.slice(0, 4));
            }
            if (exact < 0 && (format || family >= 0) && picks.length) exact = picks[0];
            const order = has('badge')
                ? [...new Set([exact, ...layouts, 15, 30, 31].filter((i) => [15, 30, 31].includes(i)))]
                : [
                      ...new Set([
                          ...(exact >= 0 ? [exact] : []),
                          ...(smart.length || format || family >= 0
                              ? picks
                              : [layouts.find((i) => i !== 15 && i < 30), ...picks.slice(0, 2)]),
                          ...layouts.filter((i) => i !== 15 && i < 30),
                      ]),
                  ];
            const variants = Array.from({ length: 3 }, (_, i) => ({
                index: order[i % order.length],
                size: !has('badge') && format ? format : undefined,
                theme:
                    color != null && order.length > 1
                        ? color
                        : [...new Set([color, ...palettes].filter((v) => v != null))][i],
                title,
                org,
                portrait,
                qr,
            }));
            suggestions = variants;
            useDesign(variants[0]);
        });
    }
    function storeImage(c) {
        const id = crypto.randomUUID();
        doc.assets[id] = c.toDataURL();
        return id;
    }
    function upload(f, qrTarget) {
        task('Reading image…', async (j) => {
            if (f.size > 25e6 || !['image/jpeg', 'image/png', 'image/webp'].includes(f.type))
                throw Error('Use PNG, JPEG or WebP up to 25 MB.');
            const b = await createImageBitmap(f);
            try {
                if (b.width * b.height > 32e6) throw Error('Upload images up to 32 MP.');
                const z = Math.min(1, (qrTarget ? 512 : 3200) / Math.max(b.width, b.height)),
                    c = R.canvas(b.width * z, b.height * z);
                c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
                if (j.cancelled) return;
                if (qrTarget) {
                    if (doc.items.includes(qrTarget))
                        edit(
                            () => {
                                qrTarget.logo = storeImage(c);
                                qrTarget.ecc = 'H';
                            },
                            null,
                            true,
                        );
                    return;
                }
                const id = storeImage(c),
                    size = Math.min(375 / c.width, (H() * 0.35) / c.height);
                add({
                    type: 'image',
                    asset: id,
                    original: id,
                    x: 600,
                    y: H() / 2,
                    w: c.width * size,
                    h: c.height * size,
                    opacity: 100,
                    angle: 0,
                    ink: '#111111',
                    cover: false,
                    mask: 'Rectangle',
                    panX: 0,
                    panY: 0,
                    zoom: 100,
                    brightness: 100,
                    contrast: 100,
                    gray: 0,
                });
            } finally {
                b.close();
            }
        });
    }
    function mask(portrait) {
        const e = el();
        task('Preparing background removal…', async (j) => {
            const b = await R.image(doc.assets[e.original]),
                scale = Math.min(512 / Math.min(b.width, b.height), 768 / Math.max(b.width, b.height));
            const dim = (x) => (portrait ? Math.max(32, Math.round((x * scale) / 32) * 32) : 320),
                w = dim(b.width),
                h = dim(b.height),
                c = R.canvas(w, h),
                p = c.getContext('2d');
            p.fillStyle = 'white';
            p.fillRect(0, 0, w, h);
            p.drawImage(b, 0, 0, w, h);
            if (j.cancelled) return;
            const result = await run(j, window.photoZoneInference, {
                base: new URL('../content-aware-fill/vendor/', root).href,
                model: portrait ? 'modnet' : 'u2netp',
                pixels: p.getImageData(0, 0, w, h).data,
                w,
                h,
            });
            if (j.cancelled) return;
            c.width = result.w;
            c.height = result.h;
            const im = p.createImageData(c.width, c.height);
            result.mask.forEach((v, i) => (im.data[i * 4 + 3] = v));
            p.putImageData(im, 0, 0);
            const output = R.canvas(b.width, b.height),
                ctx = output.getContext('2d');
            ctx.drawImage(b, 0, 0);
            ctx.globalCompositeOperation = 'destination-in';
            ctx.drawImage(c, 0, 0, b.width, b.height);
            edit(
                () => {
                    e.asset = storeImage(output);
                },
                null,
                true,
            );
            msg('Background removed. Use Restore original to revert.');
        });
    }
    function preflight() {
        const problems = new Set(),
            rows = formats.batch ? doc.rows.map((r, i) => row(i)) : [row()];
        for (const e of doc.items.filter((e) => !e.hidden)) {
            if (e.type === 'qr' && e.w * ratio() < 20)
                problems.add('A QR is smaller than 20 mm. Test its print size.');
            if (
                e.x - e.w / 2 < -0.1 ||
                e.y - e.h / 2 < -0.1 ||
                e.x + e.w / 2 > 1200.1 ||
                e.y + e.h / 2 > H() + 0.1
            )
                problems.add('A layer reaches outside the page.');
            if (e.type === 'text')
                for (const [, field] of e.txt.matchAll(/\{\{([\w-]+)\}\}/g))
                    if (rows.some((r) => !Object.hasOwn(r, field) || !r[field]))
                        problems.add('Missing values for ' + field + '.');
        }
        return [...problems].join(' ');
    }
    function exportPanel() {
        const pdf = formats.format.includes('PDF');
        left.append(
            choice(
                'Format',
                formats.format,
                (v) => {
                    formats.format = v;
                    options();
                },
                ['PDF', 'CMYK PDF', 'SVG', 'PNG', 'JPEG'],
                'format',
            ),
            choice(
                'Recipients',
                formats.batch ? 'All' : 'Current',
                (v) => {
                    formats.batch = v === 'All';
                    options();
                },
                ['Current', 'All'],
                'scope',
            ),
            choice(
                'Raster resolution',
                formats.dpi,
                (v) => {
                    formats.dpi = +v;
                    options();
                },
                [150, 300, 450, 600].map((v) => [v, v + ' dpi']),
                'dpi',
            ),
        );
        if (['PNG', 'JPEG'].includes(formats.format))
            left.append(
                p(
                    Math.round((doc.mw * formats.dpi) / 25.4) +
                        ' × ' +
                        Math.round((doc.mh * formats.dpi) / 25.4) +
                        ' pixels',
                ),
            );
        if (formats.format === 'JPEG')
            left.append(range('JPEG quality', formats.quality, (v) => (formats.quality = v), 60, 100));
        left.append(
            p(
                pdf
                    ? 'One PDF, one page per recipient. Text and ornaments are vector where supported. Resolution controls raster content.'
                    : 'All recipients are packaged in a ZIP with a CSV register. Output resolution is based on the physical page size.',
            ),
            btn('Download ' + formats.format, () => output(false), 'main'),
        );
        const issues = preflight();
        if (issues) left.append(title('Check before printing'), p(issues));
        if (host) left.append(btn('Save to Cloud', () => output(true)));
        left.append(
            btn('Download register', register),
            p(
                'CMYK uses DeviceCMYK without an ICC profile. Confirm print requirements before production. Font fallback and images may be rasterized.',
            ),
            p('For large batches, PDF is recommended. Raster batches are limited by available memory.'),
        );
    }
    const scripts = new Map();
    function script(path) {
        if (!scripts.has(path))
            scripts.set(
                path,
                new Promise((yes, no) => {
                    const s = node('script');
                    s.src = new URL(path, root);
                    s.onload = yes;
                    s.onerror = () => {
                        scripts.delete(path);
                        no(Error('Export library unavailable.'));
                    };
                    document.head.append(s);
                }),
            );
        return scripts.get(path);
    }
    // Store physical resolution as PNG pHYs or JPEG JFIF density.
    async function density(blob, dpi) {
        const b = new Uint8Array(await blob.arrayBuffer());
        if (blob.type === 'image/jpeg') {
            if (String.fromCharCode(...b.subarray(6, 10)) === 'JFIF') {
                b[13] = 1;
                const view = new DataView(b.buffer);
                view.setUint16(14, dpi);
                view.setUint16(16, dpi);
                return new Blob([b], { type: blob.type });
            }
            return blob;
        }
        const chunk = new Uint8Array(21),
            v = new DataView(chunk.buffer);
        v.setUint32(0, 9);
        chunk.set([112, 72, 89, 115], 4);
        v.setUint32(8, Math.round(dpi / 0.0254));
        v.setUint32(12, Math.round(dpi / 0.0254));
        chunk[16] = 1;
        let crc = -1;
        for (const byte of chunk.subarray(4, 17)) {
            crc ^= byte;
            for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
        }
        v.setUint32(17, ~crc);
        const blocks = [b.slice(0, 33), chunk],
            dv = new DataView(b.buffer);
        for (let pos = 33; pos + 12 <= b.length;) {
            let next = pos + 12 + dv.getUint32(pos);
            if (dv.getUint32(pos + 4) !== 0x70485973) blocks.push(b.subarray(pos, next));
            pos = next;
        }
        return new Blob(blocks, { type: blob.type });
    }
    function output(cloud) {
        task('Preparing files…', async (j) => {
            const { batch, format, dpi, quality } = formats,
                isPDF = format.includes('PDF'),
                count = batch ? doc.rows.length : 1;
            const pixels = doc.mw * doc.mh * (dpi / 25.4) ** 2;
            if (!isPDF && format !== 'SVG' && pixels > 42000000)
                throw Error('Choose a lower resolution for this paper size (42 MP per image).');
            if (isPDF) await script('../csv-to-pdf/vendor/pdfkit.standalone.js');
            else if (batch) await script('../qr-generator/vendor/jszip/jszip.min.js');
            const pdf = isPDF ? R.pdf(format === 'CMYK PDF') : null,
                zip = batch && !isPDF ? new JSZip() : null;
            const ext = isPDF ? 'pdf' : format === 'JPEG' ? 'jpg' : format.toLowerCase();
            let file,
                total = 0,
                fallback = false;
            const scale = (dpi * ratio()) / 25.4,
                cache = new Map();
            for (let i = 0; i < count; i++) {
                if (j.cancelled) return;
                info('Rendering ' + (i + 1) + ' / ' + count, i / count);
                await new Promise((ok) => setTimeout(ok, 0));
                const r = row(batch ? i : doc.indexRow),
                    scene = await R.build(doc, r, scale, cache);
                fallback ||= scene.items.some((x) => x.fallback);
                if (isPDF) {
                    pdf.add(scene);
                    continue;
                }
                if (format === 'SVG') file = new Blob([R.svg(scene)], { type: 'image/svg+xml' });
                else {
                    const c = R.raster(scene, dpi);
                    file = await new Promise((done) =>
                        c.toBlob(done, format === 'PNG' ? 'image/png' : 'image/jpeg', quality / 100),
                    );
                    c.width = 1;
                }
                if (!file) throw Error('Encoding failed. Try a smaller output.');
                if (['PNG', 'JPEG'].includes(format)) file = await density(file, dpi);
                total += file.size;
                if (total > 250e6) throw Error('ZIP exceeds 250 MB. Export smaller batches or choose PDF.');
                if (zip) zip.file(String(i + 1).padStart(3, '0') + '-' + r.code + '.' + ext, file);
            }
            if (j.cancelled) return;
            if (pdf) file = await pdf.finish();
            if (zip) {
                zip.file('register.csv', registerData());
                file = await zip.generateAsync({ type: 'blob' }, (v) =>
                    info('Packaging files…', v.percent / 100),
                );
            }
            if (j.cancelled) return;
            const name =
                (batch ? 'certificates' : 'certificate-' + row().code) +
                (format === 'CMYK PDF' ? '-cmyk' : '') +
                '.' +
                (zip ? 'zip' : ext);
            if (cloud) {
                if (!window.PZCCloudSave) throw Error('Cloud service unavailable. Download a local copy.');
                $('stop').disabled = true;
                try {
                    await window.PZCCloudSave.save([{ name, blob: file }], { folder: 'Tools/Certificates' });
                } finally {
                    $('stop').disabled = false;
                }
            } else download(file, name);
            msg(
                count +
                    ' certificate(s) · ' +
                    (file.size / 1e6).toFixed(2) +
                    ' MB' +
                    (fallback ? ' · Check fallback characters before printing.' : ''),
            );
        });
    }
    function point(e) {
        const b = page.getBoundingClientRect();
        return [((e.clientX - b.left) * 1200) / b.width, ((e.clientY - b.top) * H()) / b.height];
    }
    function local(e, x, y) {
        const a = (-e.angle * Math.PI) / 180;
        return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    }
    function hit(x, y) {
        for (let i = doc.items.length - 1; i >= 0; i--) {
            let e = doc.items[i];
            if (e.hidden || e.locked) continue;
            const [u, v] = local(e, x - e.x, y - e.y),
                dx = e.w / 2 - Math.abs(u),
                dy = e.h / 2 - Math.abs(v);
            if (dx >= -3 && dy >= -3 && (e.kind !== 'Frame' || Math.min(dx, dy) < 9)) return i;
        }
        return -1;
    }
    function groupAction(mode) {
        const layers = members();
        if (!layers.length) return;
        if (mode === 'copy' && doc.items.length + layers.length > 180) throw Error('Maximum 180 layers.');
        edit(
            () => {
                if (mode === 'copy') {
                    const list = doc.items
                        .filter((e) => layers.includes(e))
                        .map((e) => ({ ...e, x: e.x + 18, y: e.y + 18 }));
                    doc.items.push(...list);
                    selected = doc.items.length - 1;
                    extras = new Set(list.slice(0, -1));
                } else if (mode === 'delete') {
                    doc.items = doc.items.filter((e) => !layers.includes(e));
                    selected = -1;
                    extras.clear();
                } else {
                    const axis = mode.endsWith('X') ? 'x' : 'y',
                        size = axis === 'x' ? 'w' : 'h';
                    const low = Math.min(...layers.map((e) => e[axis] - e[size] / 2)),
                        high = Math.max(...layers.map((e) => e[axis] + e[size] / 2));
                    if (mode.startsWith('space')) {
                        layers.sort((a, b) => a[axis] - b[axis]);
                        const start = layers[0][axis],
                            step = (layers.at(-1)[axis] - start) / (layers.length - 1);
                        layers.forEach((item, i) => (item[axis] = start + i * step));
                    } else
                        for (const item of layers)
                            item[axis] = mode.startsWith('min')
                                ? low + item[size] / 2
                                : mode.startsWith('max')
                                  ? high - item[size] / 2
                                  : (low + high) / 2;
                }
            },
            null,
            true,
        );
    }
    function snapAxis(axis, v, n, dim, off) {
        if (!snap || off) return v;
        const target = [0, n / 2, n];
        if (page.classList.contains('grid')) target.push((Math.round((v * 20) / n) * n) / 20);
        for (const e of doc.items) {
            if (e.hidden || drag.sources.some((o) => o.item === e)) continue;
            const size = (axis === 'x' ? e.w : e.h) / 2;
            target.push(e[axis], e[axis] + size, e[axis] - size);
        }
        let best = (5 * 1200) / page.clientWidth,
            delta = 0,
            line;
        for (const edge of [0, -dim / 2, dim / 2])
            for (const t of target) {
                const diff = t - v - edge;
                if (Math.abs(diff) < best) {
                    delta = diff;
                    best = Math.abs(diff);
                    line = t;
                }
            }
        if (line != null) {
            const g = guides[axis === 'x' ? 0 : 1];
            g.hidden = false;
            g.style[axis === 'x' ? 'left' : 'top'] = (100 * line) / n + '%';
        }
        return v + delta;
    }
    page.onpointerdown = (e) => {
        if (e.button !== 0 || drag || job || !doc) return;
        page.focus({ preventScroll: true });
        const [x, y] = point(e);
        if (placement) {
            placement = false;
            cursor();
            const size = Math.min(1200, H()) * 0.16;
            add(D.qr(clamp(x, size / 2, 1200 - size / 2), clamp(y, size / 2, H() - size / 2), size));
            msg('QR added for every recipient. Keep the white margin clear.');
            return;
        }
        const handle = e.target.dataset.handle;
        if (!handle) {
            const i = hit(x, y),
                item = doc.items[i];
            if (e.shiftKey && item && el() && !el().locked) {
                if (item === el()) {
                    if (extras.size) {
                        selected = doc.items.indexOf([...extras].pop());
                        extras.delete(el());
                    }
                } else if (extras.has(item)) extras.delete(item);
                else extras.add(item);
                outline();
                properties();
                return;
            }
            if (!item || !members().includes(item)) choose(i);
            if (!el() || el().locked) return;
            if ((e.ctrlKey || e.metaKey) && !handle) duplicate();
        }
        if (!el() || el().locked) return;
        drag = {
            id: e.pointerId,
            x,
            y,
            initial: { ...el() },
            handle,
            sx: +e.target.dataset.x,
            sy: +e.target.dataset.y,
            sources: members().map((item) => ({ item, x: item.x, y: item.y })),
        };
        page.setPointerCapture(e.pointerId);
    };
    page.onpointermove = (e) => {
        if (!doc) return;
        const [x, y] = point(e);
        if (!drag) {
            if (!placement && !hand && !space) page.style.cursor = hit(x, y) >= 0 ? 'move' : 'default';
            return;
        }
        if (e.pointerId !== drag.id) return;
        const item = el(),
            d = drag.initial,
            dx = x - drag.x,
            dy = y - drag.y;
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 0.6) return;
        if (!drag.moved) {
            remember();
            drag.moved = true;
        }
        guides.forEach((g) => (g.hidden = true));
        if (drag.handle === 'rotate') {
            const ang =
                d.angle +
                ((Math.atan2(y - d.y, x - d.x) - Math.atan2(drag.y - d.y, drag.x - d.x)) * 180) / Math.PI;
            const step = e.shiftKey ? 15 : 0.1;
            item.angle = +(((Math.round(ang / step) * step + 540) % 360) - 180).toFixed(1);
            msg('Rotation · ' + item.angle + '°');
        } else if (drag.handle) {
            const [a, b] = local(d, dx, dy),
                { sx, sy } = drag,
                mult = e.altKey ? 2 : 1;
            let w = sx ? clamp(d.w + sx * a * mult, 2, 2400) : d.w,
                h = sy ? clamp(d.h + sy * b * mult, 0.2, H() * 2) : d.h;
            if (d.type === 'qr' || e.shiftKey) {
                const z = Math.min(
                    2400 / d.w,
                    (H() * 2) / d.h,
                    !sx || (sy && Math.abs(h / d.h - 1) > Math.abs(w / d.w - 1)) ? h / d.h : w / d.w,
                );
                w = z * d.w;
                h = z * d.h;
            }
            const [u, v] = local({ angle: -d.angle }, (sx * (w - d.w)) / 2, (sy * (h - d.h)) / 2);
            item.w = w;
            item.h = h;
            item.x = d.x + (e.altKey ? 0 : u);
            item.y = d.y + (e.altKey ? 0 : v);
            msg('Size · ' + (w * ratio()).toFixed(1) + ' × ' + (h * ratio()).toFixed(1) + ' mm');
        } else {
            let mx = snapAxis('x', d.x + dx, 1200, d.w, e.altKey) - d.x,
                my = snapAxis('y', d.y + dy, H(), d.h, e.altKey) - d.y;
            if (e.shiftKey) {
                if (Math.abs(dx) > Math.abs(dy)) my = 0;
                else mx = 0;
            }
            for (const src of drag.sources) {
                mx = clamp(mx, -src.x, 1200 - src.x);
                my = clamp(my, -src.y, H() - src.y);
            }
            for (const src of drag.sources) {
                src.item.x = src.x + mx;
                src.item.y = src.y + my;
            }
            msg(
                'Center · ' +
                    (item.x * ratio()).toFixed(1) +
                    ' × ' +
                    (item.y * ratio()).toFixed(1) +
                    ' mm · Alt bypasses snapping',
            );
        }
        outline();
        for (const { item } of drag.sources) {
            const g = $('drawing').querySelector('[data-item="' + doc.items.indexOf(item) + '"]');
            if (g)
                g.setAttribute(
                    'transform',
                    'translate(' + item.x + ' ' + item.y + ') rotate(' + item.angle + ')',
                );
        }
        if (drag.handle && drag.handle !== 'rotate') render();
    };
    function finish(e) {
        if (!drag || drag.id !== e.pointerId) return;
        const moved = drag.moved;
        drag = null;
        guides.forEach((g) => (g.hidden = true));
        if (moved) {
            changed();
            properties();
        }
    }
    page.onlostpointercapture = page.onpointerup = page.onpointercancel = finish;
    page.ondblclick = () => {
        if (el()?.type === 'text') $('copy')?.select();
    };
    ui.onkeydown = (e) => {
        if (job || drag || !doc || ['TEXTAREA', 'INPUT', 'SELECT'].includes(e.target.tagName)) return;
        const k = e.key.toLowerCase();
        if (k === 'escape' && !view.hidden) {
            view.hidden = true;
            access.setAttribute('aria-expanded', 'false');
            access.focus();
            return;
        }
        if (k === 'escape') {
            placement = false;
            page.style.cursor = '';
            choose(-1);
            msg();
        }
        if (e.ctrlKey || e.metaKey) {
            if (k === 'z') {
                e.preventDefault();
                $(e.shiftKey ? 'redo' : 'undo').click();
            }
            if (k === 'd') {
                e.preventDefault();
                duplicate();
            }
            if (k === 'y') {
                e.preventDefault();
                $('redo').click();
            }
            return;
        }
        if (!el() || el().locked) return;
        if (
            (k === '[' || k === ']' || e.code === 'BracketLeft' || e.code === 'BracketRight') &&
            !extras.size
        ) {
            e.preventDefault();
            move((e.code === 'BracketLeft' || k === '[' ? -1 : 1) * (e.shiftKey ? 180 : 1));
            msg('Layer ' + (selected + 1) + ' of ' + doc.items.length + ' from the back.');
            return;
        }
        if (['delete', 'backspace'].includes(k)) {
            e.preventDefault();
            remove();
        }
        if (k.startsWith('arrow')) {
            e.preventDefault();
            const step = e.shiftKey ? 10 : 1;
            edit(() => {
                for (const e of members()) {
                    e.x = clamp(e.x + step * ((k === 'arrowright') - (k === 'arrowleft')), 0, 1200);
                    e.y = clamp(e.y + step * ((k === 'arrowdown') - (k === 'arrowup')), 0, H());
                }
            }, 'arrow');
            properties();
        }
    };
    $('fit').onclick = resetCamera;
    $('zoomIn').onclick = () => zoomBy(1.25);
    $('zoomOut').onclick = () => zoomBy(0.8);
    $('grid').onclick = () => $('grid').setAttribute('aria-pressed', page.classList.toggle('grid'));
    $('expand').onclick = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await ui.querySelector('.studio').requestFullscreen();
        } catch {
            msg('Fullscreen unavailable.', true);
        }
    };
    document.addEventListener(
        'fullscreenchange',
        () => ($('expand').textContent = document.fullscreenElement ? 'Exit' : 'Expand'),
    );
    $('undo').onclick = () => restore(undo, redo);
    $('redo').onclick = () => restore(redo, undo);
    $('next').onclick = () => preview(doc.indexRow + 1);
    $('prev').onclick = () => preview(doc.indexRow - 1);
    $('recipient').onchange = (e) => preview(+e.target.value);
    $('project').onclick = () => $('json').click();
    $('download').onclick = () => open('Export');
    $('keep').onclick = () => {
        clean();
        download(
            new Blob([JSON.stringify({ version: 'PZCert1', doc })], { type: 'application/json' }),
            'certificate-project.json',
        );
    };
    function replace(value) {
        panX = panY = 0;
        extras.clear();
        page.style.cursor = '';
        doc = value;
        undo = [];
        redo = [];
        selected = -1;
        placement = false;
        drag = null;
        zoom = 1;
        editing = null;
        R.release();
        formats.batch = doc.rows.length > 1;
        open('Templates');
        properties();
        recipients();
        render();
    }
    for (const k of ['json', 'csv', 'upload'])
        $(k).onchange = async (e) => {
            const file = e.target.files[0];
            e.target.value = '';
            if (!file) return;
            try {
                if (k === 'upload') return upload(file);
                if (file.size > (k === 'csv' ? 1e6 : 80e6)) throw Error('Choose a smaller file.');
                const text = await file.text();
                if (k === 'csv') applyRows(text);
                else {
                    const data = JSON.parse(text);
                    if (data.version !== 'PZCert1') throw Error('Choose a Certificate Maker JSON project.');
                    A.validate(data.doc, fonts);
                    if (confirm('Open this project and replace the current draft?')) {
                        replace(data.doc);
                        saveLater();
                    }
                }
            } catch (e) {
                fail(e);
            }
        };
    ui.ondragover = (e) => e.preventDefault();
    ui.ondrop = (e) => {
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        if (f && doc && !job) upload(f);
    };
    async function clear() {
        eraseBriefs();
        clearTimeout(saveTimer);
        version++;
        expires = 0;
        replace(A.fresh());
        try {
            await A.store('clear');
            status('No saved draft');
        } catch {
            status('Storage unavailable', true);
        }
    }
    $('clear').onclick = () => {
        if (confirm('Delete this browser’s draft, saved images, codes, names and AI commands?')) clear();
    };
    async function start() {
        ui.querySelector('.work').inert = true;
        ui.querySelector('.top').inert = true;
        fonts = await (await fetch(root + 'fonts/catalog.json?v=1470')).json();
        let current;
        try {
            current = await A.store('load');
            if (current) A.validate(current.value, fonts);
            status(
                current
                    ? 'Draft restored · expires ' + new Date(current.expires).toLocaleString()
                    : 'Local autosave · 24 hours',
            );
        } catch {
            current = null;
            status('Draft unavailable · save a project', true);
        }
        replace(current?.value || A.fresh());
        expires = current?.expires || 0;
        ui.querySelector('.work').inert = false;
        ui.querySelector('.top').inert = false;
        msg(
            'Wheel zooms at the pointer · Space + drag pans · Shift-click selects more · Ctrl + drag duplicates',
        );
        setInterval(async () => {
            if (expires && Date.now() >= expires && !job) {
                try {
                    const current = await A.store('load');
                    if (!current) {
                        expires = 0;
                        replace(A.fresh());
                        status('Draft expired.');
                    }
                } catch {
                    status('Could not check draft storage', true);
                }
            }
        }, 30000);
    }
    start().catch(fail);
})();
