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
        Signatures: 'M3 18l4-1L21 3l-4-1L3 16zM3 22h18M11 18c7-6 6 4 10-1',
        Uploads: 'M12 16V3M6 9l6-6 6 6M4 14v7h16v-7',
        Recipients: 'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2a7 5 0 0 1 14 0v2M17 5q6 3 0 6M19 15q3 2 2 6',
        'QR codes': 'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h4v4M14 21h2M21 13h-1',
        Layers: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
        Assistant: 'M4 10v4M9 5v14M14 8v8M19 6v12',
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
        if (/\b(AI|Qwen)\b|^(Object|Portrait) ·/.test(text)) b.classList.add('aiAction');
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
            await A.store('save', book());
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
        scheduleReview();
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
        h.title =
            key === 'rotate'
                ? 'Rotate · Shift snaps to 15°'
                : 'Corners scale proportionally · Shift to stretch a single layer · Alt scales from center';
        handles.append(h);
    }
    const extrasBox = node('div', '', 'extras'),
        guides = [node('i', '', 'verticalGuide'), node('i', '', 'horizontalGuide')];
    for (const g of guides) g.hidden = true;
    page.append(extrasBox, ...guides);
    const handButton = btn('Pan', () => {
        if (interaction === 'View only') {
            hand = !hand;
            cursor();
        } else setMode(hand ? 'Edit' : 'Pan');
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
            k =
                Math.max(
                    0.01,
                    Math.min((w - 54) / 1200, (h - (prefs.active && prefs.visible ? 88 : 54)) / H()),
                ) * zoom;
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
            if (helper.contains(e.target) || !e.deltaY || job || !doc) return;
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
            if (interaction === 'Select' && e.button === 0 && !space && !hand && e.target === viewport) {
                page.onpointerdown(e);
                return;
            }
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
    function bounds(items) {
        let l = Infinity,
            t = Infinity,
            r = -Infinity,
            b = -Infinity;
        for (const e of items) {
            const a = (e.angle * Math.PI) / 180,
                c = Math.abs(Math.cos(a)),
                s = Math.abs(Math.sin(a)),
                w = (c * e.w + s * e.h) / 2,
                h = (c * e.h + s * e.w) / 2;
            l = Math.min(l, e.x - w);
            r = Math.max(r, e.x + w);
            t = Math.min(t, e.y - h);
            b = Math.max(b, e.y + h);
        }
        return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t, angle: 0 };
    }
    function scaledSources(list) {
        return list.map((item) => ({ ...item, item }));
    }
    function transformLayers(sources, box, k, ox = box.x, oy = box.y, rotation = 0) {
        const a = (rotation * Math.PI) / 180,
            c = Math.cos(a),
            s = Math.sin(a);
        for (const src of sources) {
            const dx = (src.x - ox) * k,
                dy = (src.y - oy) * k,
                e = src.item;
            Object.assign(e, {
                x: ox + c * dx - s * dy,
                y: oy + s * dx + c * dy,
                w: src.w * k,
                h: src.h * k,
                angle: ((src.angle + rotation + 540) % 360) - 180,
            });
            if (src.stroke) e.stroke = clamp(src.stroke * k, 0.1, 100);
            if (src.weight) e.weight = clamp(src.weight * k, 0.1, 12);
            if (src.depth) e.depth = clamp(src.depth * k, 0, 24);
        }
    }
    function limitScale(items, box, k, h) {
        const min = Math.max(
                ...items.map((e) => Math.max(0.01 / e.w, 0.01 / e.h)),
                Math.min(2 / box.w, 2 / box.h),
            ),
            max = Math.min(2400 / box.w, (h * 2) / box.h, ...items.map((e) => 10000 / Math.max(e.w, e.h)));
        return clamp(k, Math.min(1, min), Math.max(1, max));
    }
    function scaleSelection(k) {
        const list = members();
        if (!list.length) return;
        const box = bounds(list),
            z = limitScale(list, box, k, H());
        edit(() => transformLayers(scaledSources(list), box, z), null, true);
    }
    function sizePanel(append) {
        const list = members(),
            box = bounds(list);
        append(
            title('Scale selection'),
            line(
                btn('− 10%', () => scaleSelection(0.9)),
                btn('+ 10%', () => scaleSelection(1.1)),
            ),
            num('Scale (%)', 100, (v) => scaleSelection(v / 100), 1, 2000),
        );
        if (list.length > 1)
            append(
                pair(
                    num(
                        'Group width (mm)',
                        box.w * ratio(),
                        (v) => scaleSelection(v / ratio() / box.w),
                        0.1,
                        doc.mw * 2,
                    ),
                    num(
                        'Group height (mm)',
                        box.h * ratio(),
                        (v) => scaleSelection(v / ratio() / box.h),
                        0.1,
                        doc.mh * 2,
                    ),
                ),
            );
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
        const group = extras.size > 0;
        const box = group ? bounds(members()) : e;
        if (group) {
            const b = node('i');
            Object.assign(b.style, boxStyle(e));
            extrasBox.append(b);
        }
        Object.assign(handles.style, boxStyle(box));
        for (const h of handles.children)
            h.hidden =
                e.locked ||
                (group && h.dataset.handle !== 'rotate' && (!+h.dataset.x || !+h.dataset.y)) ||
                (!group &&
                    e.type === 'qr' &&
                    (h.dataset.handle === 'rotate' || h.dataset.x === '0' || h.dataset.y === '0')) ||
                ((box.h * page.clientWidth) / 1200 < 35 && h.dataset.y === '0');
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
            textBounds = new WeakMap();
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
        cropping = false;
        if (el()?.group && !el().locked)
            for (const t of doc.items)
                if (t !== el() && t.group === el().group && !t.locked && !t.hidden) extras.add(t);
        editing = null;
        outline();
        properties();
        if (tab === 'Layers' || tab === 'Signatures') options();
        showAdvice();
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
    const galleryUrl = host ? '/tools/certificate-templates' : './templates.html';
    async function browse() {
        if (expires) {
            clearTimeout(saveTimer);
            await persist();
            if ($('status').classList.contains('error'))
                throw Error('Download this project first. Browser storage is unavailable.');
        }
        location.assign(galleryUrl);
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
    let sheets = [null],
        sheetIndex = 0;
    function pages() {
        return sheets.map((v, i) => (i === sheetIndex ? doc : v));
    }
    function book() {
        return { ...doc, sheets, sheetIndex };
    }
    function validateBook(value) {
        A.validate(value, fonts);
        if (value.sheets !== undefined) {
            if (
                !Array.isArray(value.sheets) ||
                !value.sheets.length ||
                value.sheets.length > 24 ||
                !Number.isInteger(value.sheetIndex) ||
                value.sheets[value.sheetIndex] !== null
            )
                throw Error('Invalid page list');
            value.sheets.forEach((v, i) => {
                if (i !== value.sheetIndex) A.validate(v, fonts);
            });
        }
    }
    function visit(list, i) {
        const v = list[i];
        sheets = list;
        sheetIndex = i;
        sheets[i] = null;
        replace(v, true);
        open('Pages');
        saveLater();
    }
    function sheetNew(copy) {
        if (sheets.length >= 24) throw Error('Save this project before starting another. Maximum 24 pages.');
        const v = snapshot();
        v.pageName = '';
        if (!copy) {
            v.items = [];
            v.assets = {};
        }
        visit([...pages(), v], sheets.length);
    }
    function pageList(append) {
        append(
            pair(
                btn('New page', () => sheetNew(false)),
                btn('Duplicate page', () => sheetNew(true)),
            ),
            field(
                'Page name',
                doc.pageName || '',
                (v) => {
                    doc.pageName = v;
                    saveLater();
                },
                { maxLength: 80 },
            ),
            btn('Start from a template', () => open('Templates')),
            field('Keep design as one background', false, () => {}, { type: 'checkbox', id: 'flatImport' }),
            p(
                'Import your own licensed work. Editable import estimates text placement and uses substitute fonts.',
            ),
            btn('Import PDF or SVG', () => designFile.click()),
            btn('AI · match recipient text', inferFields),
            p(
                'Uses the Assistant model to suggest recipient names. Review before converting to merge fields.',
            ),
            title('Project pages'),
        );
        pages().forEach((v, i) => {
            const b = btn(i + 1 + ' · ' + (v.pageName || D.layouts[v.index][0]), () => {
                if (i !== sheetIndex) visit(pages(), i);
            });
            b.setAttribute('aria-pressed', i === sheetIndex);
            append(b);
        });
        function reorder(by) {
            let list = pages(),
                i = clamp(sheetIndex + by, 0, list.length - 1);
            list.splice(i, 0, ...list.splice(sheetIndex, 1));
            visit(list, i);
        }
        if (sheets.length > 1)
            append(
                pair(
                    btn('Move earlier', () => reorder(-1)),
                    btn('Move later', () => reorder(1)),
                ),
                btn('Use this recipient list on every page', () => {
                    if (confirm('Replace the recipient lists on other pages with this one?')) {
                        for (const v of sheets)
                            if (v) {
                                v.rows = structuredClone(doc.rows);
                                v.indexRow = 0;
                                v.link = doc.link;
                            }
                        saveLater();
                    }
                }),
                btn('Delete page', () => {
                    if (!confirm('Delete this page? This cannot be undone.')) return;
                    const list = pages();
                    list.splice(sheetIndex, 1);
                    visit(list, Math.min(list.length - 1, sheetIndex));
                }),
            );
        append(
            p('Each page has its own design and recipient list. Switching pages starts a new undo history.'),
            btn('Export', () => open('Export')),
        );
    }
    function fontPanel(e, set, append) {
        const list = choice('Typeface', e.font, (v) => set('font', v), [], 'family');
        const select = list.querySelector('select');
        let q = '',
            category = 'All';
        function filter() {
            const words = tokens(q);
            const options = fonts.filter(
                (f) =>
                    (category === 'All' || category === f[2]) &&
                    words.every((w) =>
                        (f[1] + ' ' + (f[5] || '').replaceAll('-', ' ')).toLowerCase().includes(w),
                    ),
            );
            const current = fonts.find((f) => f[0] === e.font);
            const visible = q || category !== 'All' ? options : fonts.filter((f) => f.length === 4);
            select.replaceChildren(
                ...[...new Set([current, ...visible])].map(
                    ([id, n, , , license, source]) =>
                        new Option(source ? n + ' · ' + source.replaceAll('-', ' ') : n, id),
                ),
            );
            select.value = e.font;
            matches.textContent =
                q || category !== 'All'
                    ? options.length + ' matching faces'
                    : '1,470 families · search by name, weight or italic';
        }
        const matches = p('');
        matches.setAttribute('role', 'status');
        append(
            field(
                'Search 13,470 faces',
                '',
                (v) => {
                    q = v;
                    filter();
                },
                { id: 'fontSearch' },
            ),
            choice(
                'Category',
                category,
                (v) => {
                    category = v;
                    filter();
                },
                ['All', ...new Set(fonts.map((f) => f[2]))],
            ),
            matches,
            list,
        );
        filter();
        const style = node('div', '', 'letterTools');
        for (const [key, label] of [
            ['bold', 'Bold'],
            ['italic', 'Italic'],
            ['underline', 'Underline'],
            ['strike', 'Strike'],
        ]) {
            const b = btn(label, () => props(e, key, !e[key], true));
            b.setAttribute('aria-pressed', !!e[key]);
            style.append(b);
        }
        append(
            num(
                'Text height limit (pt)',
                (e.h * ratio() * 72) / 25.4,
                (v) => props(e, 'h', (v * 25.4) / 72 / ratio(), true),
                1,
                Math.min(800, (doc.mh * 72) / 25.4),
            ),
            style,
            field('Highlight', !!e.highlight, (v) => props(e, 'highlight', v ? '#ffed86' : undefined, true), {
                type: 'checkbox',
            }),
        );
        if (e.highlight)
            append(field('Highlight color', e.highlight, (v) => set('highlight', v), { type: 'color' }));
        append(
            pair(
                btn('Uppercase', () =>
                    props(
                        e,
                        'txt',
                        e.txt.replace(/\{\{[^}]+\}\}|[^{}]+/g, (t) =>
                            t.startsWith('{{') ? t : t.toUpperCase(),
                        ),
                        true,
                    ),
                ),
                btn('Lowercase', () => props(e, 'txt', e.txt.toLowerCase(), true)),
            ),
        );
    }
    function scanPlacedCode(e) {
        return task('Checking QR on this page…', async (job) => {
            if (!window.jsQR) await script('../qr-generator/vendor/jsQR.js');
            const scale = Math.min(3, 3200 / Math.max(1200, H())),
                dpi = (25.4 * 1200 * scale) / doc.mw;
            const scene = await R.build(doc, row(), scale);
            if (job.cancelled) return;
            const source = R.raster(scene, dpi);
            const sample = R.canvas(680, 680),
                ctx = sample.getContext('2d');
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, 680, 680);
            ctx.translate(340, 340);
            ctx.rotate((-e.angle * Math.PI) / 180);
            const factor = 620 / e.w;
            ctx.drawImage(source, -e.x * factor, -e.y * factor, 1200 * factor, H() * factor);
            const code = window.jsQR(ctx.getImageData(0, 0, 680, 680).data, 680, 680);
            if (code?.data === R.qrUrl(doc.link, row().code)) {
                msg('QR matches this recipient. Check the final print with a phone, too.');
            } else
                msg(
                    'Could not confirm this QR. Try a solid white background, stronger contrast, more space or a smaller logo.',
                    true,
                );
        });
    }
    function qrControls(e, append) {
        const change = (k, v, refresh = false) => props(e, k, v, refresh);
        const pick = (label, k, def) => field(label, e[k] || def, (v) => change(k, v), { type: 'color' });
        const toggle = (label, k) => field(label, !!e[k], (v) => change(k, v, true), { type: 'checkbox' });
        const preset = (label, ink, end) =>
            btn(label, () =>
                edit(
                    () =>
                        Object.assign(e, {
                            ink,
                            qrEye: ink,
                            qrEnd: end || ink,
                            qrGradient: !!end,
                            qrAngle: 45,
                        }),
                    null,
                    true,
                ),
            );
        append(
            title('QR appearance'),
            btn('Test QR on page', () => scanPlacedCode(e)),
            pair(
                preset('Black', '#101820'),
                preset('Ocean', '#09205f', '#007060'),
                preset('Plum', '#230643', '#a11d44'),
                preset('Forest', '#042a28', '#066339'),
            ),
            pair(pick('Modules', 'ink', '#101820'), pick('Finder squares', 'qrEye', e.ink)),
            toggle('Gradient', 'qrGradient'),
        );
        if (e.qrGradient)
            append(
                pick('End color', 'qrEnd', '#00685b'),
                range('Gradient angle', e.qrAngle ?? 45, (v) => change('qrAngle', v), -180, 180),
            );
        append(toggle('Solid background', 'qrSolid'));
        if (e.qrSolid) append(pick('Background', 'qrPaper', '#ffffff'));
        else append(p('Transparent background. Use on a clear, light area or enable a solid background.'));
        append(
            range('Corner rounding', e.qrRound ?? 0, (v) => change('qrRound', v), 0, 40),
            range('Quiet zone (modules)', e.qrPad ?? 4, (v) => change('qrPad', v), 4, 12),
        );
        if (e.logo) append(toggle('Transparent logo plate', 'clearLogo'));
        append(
            btn('Apply style to all unlocked QR codes', () => {
                const keys = [
                    'ink',
                    'qrEye',
                    'qrEnd',
                    'qrAngle',
                    'qrGradient',
                    'qrSolid',
                    'qrPaper',
                    'qrRound',
                    'qrPad',
                    'clearLogo',
                ];
                edit(
                    () => {
                        for (const q of doc.items)
                            if (q.type === 'qr' && !q.locked) for (const k of keys) q[k] = e[k];
                    },
                    null,
                    true,
                );
            }),
        );
    }
    function qrWarning(e) {
        const lum = (c) =>
            [1, 3, 5].reduce((n, k, i) => {
                const s = parseInt(c.slice(k, k + 2), 16) / 255;
                return (
                    n +
                    [0.2126, 0.7152, 0.0722][i] * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)
                );
            }, 0);
        const bg = lum(e.qrSolid ? e.qrPaper || '#ffffff' : doc.paper);
        return (
            [e.ink, e.qrEye || e.ink, ...(e.qrGradient ? [e.qrEnd || '#00685b'] : [])].some(
                (c) => (bg + 0.05) / (lum(c) + 0.05) < 4.5,
            ) || e.opacity < 95
        );
    }
    function properties() {
        right.replaceChildren();
        const e = el(),
            append = (...v) => right.append(...v);
        if (extras.size && e) {
            append(
                node('h2', members().length + ' layers'),
                p('Drag any selected layer to move the set. Shift-click to change the selection.'),
                pair(
                    btn('Group', () => setGroup(true)),
                    btn('Ungroup', () => setGroup(false)),
                ),
                btn('Lock selection', selectionLock),
            );
            sizePanel(append);
            append(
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
                    'Scroll over the page to zoom. Hold Space or the middle button to pan. Drag a box on blank paper to select layers. Use Select mode to start anywhere. Shift-click to add or remove layers.',
                ),
                title('Certificate details'),
                field('Program or recognition', doc.course, (v) => edit(() => (doc.course = v), 'course'), {
                    area: true,
                }),
                field('Issue date', doc.date, (v) => edit(() => (doc.date = v), 'date')),
                btn('Edit recipients', () => open('Recipients')),
                title('Quick actions'),
                btn('Add text', () => newText('Edit this text')),
                btn('Upload a logo', () => {
                    const file = node('input');
                    file.type = 'file';
                    file.accept = allowedImages;
                    file.onchange = () => {
                        if (file.files[0]) upload(file.files[0], null, false, true);
                    };
                    file.click();
                }),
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
                btn(e.locked ? 'Unlock' : 'Lock', selectionLock),
            ),
        );
        if (e.locked) return;
        if (e.type === 'text') {
            append(field('Text or merge fields', e.txt, (v) => set('txt', v), { area: true, id: 'copy' }));
            fontPanel(e, set, append);
            append(
                choice('Alignment', e.align, (v) => set('align', v), ['Left', 'Center', 'Right']),
                range('Tracking', e.spacing, (v) => set('spacing', v), -3, 16, 0.1),
                field('Embolden', e.bold || false, (v) => set('bold', v), { type: 'checkbox' }),
                p('Text fits the box automatically. Resize the box to set the maximum letter height.'),
            );
        }
        if (e.type === 'shape') {
            const trim = node('details', '', 'cropTools');
            trim.append(node('summary', 'Crop element'));
            for (const k of ['Left', 'Right', 'Top', 'Bottom']) {
                const key = 'trim' + k[0];
                trim.append(range(k + ' (%)', e[key] || 0, (v) => set(key, v), 0, 49));
            }
            trim.append(
                btn('Reset crop', () =>
                    edit(() => Object.assign(e, { trimL: 0, trimR: 0, trimT: 0, trimB: 0 }), null, true),
                ),
            );
            append(trim);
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
                btn(cropping ? 'Finish crop' : 'Crop image', () => {
                    if (cropping) {
                        cropping = false;
                        properties();
                    } else startCrop(e);
                }),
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
                btn('Enhance signature', () => open('Signatures')),
                title('Remove background'),
                p('Runs locally. Shared runtime adds about 12 MB on first use.'),
                btn('Object · 4.6 MB', () => mask(false)),
                btn('Portrait · 6.6 MB', () => mask(true)),
                btn('Restore original', () => props(e, 'asset', e.original, true)),
            );
        }
        if (e.type === 'qr') qrControls(e, append);
        if (e.type === 'qr')
            append(
                e.logo
                    ? p('High error correction · H')
                    : choice('Error correction', e.ecc, (v) => set('ecc', v), ['L', 'M', 'Q', 'H']),
                btn(e.logo ? 'Replace QR logo' : 'Upload QR logo', () => {
                    const file = node('input');
                    file.type = 'file';
                    file.accept = allowedImages;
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
                p('Keep the clear margin unobstructed. Test a printed sample.'),
            );
        if (!['qr', 'image'].includes(e.type))
            append(field('Color', e.ink, (v) => set('ink', v), { type: 'color' }));
        const mark = D.ornaments.get(e.kind);
        if (mark?.science) {
            append(
                p(
                    mark.k +
                        ' · ' +
                        mark.science.title +
                        (mark.science.token ? ' · ' + mark.science.token : ''),
                ),
                choice(
                    'Symbol border',
                    D.scienceStyles[mark.finish],
                    (v) => props(e, 'kind', mark.science.title + ' · ' + v, true),
                    D.scienceStyles,
                    'scienceStyle',
                ),
            );
        }
        if (mark && !mark.science)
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
        sizePanel(append);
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
    const vocabulary = new Set();
    function tokenSet(text) {
        const words = tokens(text);
        for (const w of words) if (!/^\d+$/.test(w)) vocabulary.add(w);
        return ' ' + words.join(' ') + ' ';
    }
    // Share repeated metadata. Each word stores only its distinct field values.
    const searchField = new Map();
    function normField(value) {
        if (!searchField.has(value)) searchField.set(value, tokenSet(value));
        return searchField.get(value);
    }
    const searchDocs = D.layouts.map(([label, title, , , theme, description], i) => {
        const m = D.library[i - 32],
            size =
                m?.size || ([15, 30, 31].includes(i) ? 'Badge' : i === 12 || i === 17 ? 'A4 portrait' : 'A4');
        const [w, h] = D.sizes[size];
        const heading =
            m?.series >= 60
                ? normField(m.style) + normField(title) + normField(m.topic)
                : tokenSet(
                      [
                          label,
                          title,
                          m?.topic,
                          m?.icon,
                          m ? (m.series == null ? D.occasions[m.b][3] : '') : description,
                      ].join(' '),
                  );
        return (
            heading +
            normField(D.themes[theme][0] + ' ' + D.themes[theme][4]) +
            normField(
                size + ' ' + (w === h ? 'square' : w > h ? 'landscape horizontal' : 'portrait vertical'),
            ) +
            (m?.series >= 60 ? ' seal ' : '')
        );
    });
    const artDocs = D.elements.map((k) => {
        const s = D.ornaments.get(k);
        if (s?.science)
            return (
                normField(
                    s.science.title +
                        ' ' +
                        s.k +
                        ' ' +
                        s.science.token.normalize('NFKC') +
                        (' ' +
                            (s.k === 'Mathematics'
                                ? 'math symbol'
                                : s.k === 'Physics'
                                  ? 'physics formula'
                                  : s.k === 'Periodic table' || s.k === 'Atomic numbers'
                                    ? 'chemistry periodic table'
                                    : 'science')),
                ) + normField(D.scienceStyles[s.finish])
            );
        return tokenSet(
            k +
                (k === 'Oval'
                    ? ' circle round disc'
                    : k === 'Rectangle'
                      ? ' square box'
                      : D.ornaments.get(k)?.symbol
                        ? ' social brand logo icon'
                        : ''),
        );
    });
    const correctSearch = dictionary([...vocabulary, ...ignored, ...Object.keys(aliases)]);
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
        return words.every((w) => set.includes(' ' + w));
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
            const priorities = new Float32Array(D.layouts.length);
            // Explicit theme names and primary colors should outweigh a coincidental accent.
            const primary = D.themes.map(([label, , , , description]) => {
                if (words.includes(label.toLowerCase())) return 18;
                const tones = tokens(description);
                return words.includes(tones[0]) ? 9 : 0;
            });
            const rankMap = (labels, order) => new Map(order.map((v, i) => [labels[v], 1 / (1 + i)]));
            const awardRank = rankMap(awardLabels, awards),
                topicRank = rankMap(semanticLabels, topics),
                themeRank = rankMap(
                    D.themes.map((_, i) => i),
                    colors,
                );
            for (const [i, entry] of D.layouts.entries()) {
                const meta = D.library[i - 32];
                const wordScore = words.reduce(
                    (n, w) => n + (searchDocs[i].includes(' ' + w + ' ') ? 10 : 0),
                    0,
                );
                priorities[i] =
                    wordScore +
                    primary[entry[4]] +
                    6 * (awardRank.get(entry[1]) || 0) +
                    8 * (topicRank.get(meta?.topic) || 0) +
                    3 * (themeRank.get(entry[4]) || 0);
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
    let recentMatches;
    function relatives(i) {
        const neural = galleryState.Templates.neural;
        if (recentMatches?.i === i && recentMatches.neural === neural) return recentMatches.ids;
        const row = D.library[i - 32],
            words = new Set(tokens(searchDocs[i])),
            scores = [];
        const sim = row && neural?.graph[semanticLabels.indexOf(row.topic)];
        const boost = new Map(sim?.map((t, r) => [semanticLabels[t], 6 / (r + 1)]) || []);
        const weighted = [...words].filter((w) => !ignored.has(w));
        for (let j = 0; j < searchDocs.length; j++) {
            if (i === j) continue;
            const other = D.library[j - 32];
            let score = D.layouts[i][4] === D.layouts[j][4] ? 4 : 0;
            if (row && other) {
                score += boost.get(other.topic) || 0;
                if (row.a === other.a) score += 3;
                if (row.topic === other.topic) score += 5;
                if (row.size === other.size) score += 3;
            }
            if (scores.length === 4 && score + weighted.length <= scores[3][0]) continue;
            for (const w of weighted) if (searchDocs[j].includes(' ' + w + ' ')) score++;
            if (scores.length < 4 || score > scores[3][0]) {
                scores.push([score, j]);
                scores.sort((a, b) => b[0] - a[0]);
                if (scores.length > 4) scores.pop();
            }
        }
        recentMatches = { i, neural, ids: scores.map((a) => a[1]) };
        return recentMatches.ids;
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
                : [
                      'All collections',
                      'Favorites',
                      'Basics',
                      ...D.scienceTypes,
                      'Social & logos',
                      ...D.seriesNames,
                      ...D.sets,
                  ];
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
        if (!isTemplate) {
            const shortcuts = node('details', '', 'searchTools');
            shortcuts.append(node('summary', 'Geometry, science & signs'));
            const picks = pair();
            for (const [label, kind] of [
                ['Line', 'Line'],
                ['Rectangle', 'Rectangle'],
                ['Triangle', 'Triangle'],
                ['Hexagon', 'Hexagon'],
                ['Circle', 'Oval'],
                ['Pentagon', 'Pentagon · Plain'],
            ])
                picks.append(btn(label, () => add(shapeFor(kind))));
            shortcuts.append(
                picks,
                p(
                    'Choose a collection or paste a symbol such as π. Select a symbol on the page to change its border.',
                ),
            );
            const sets = pair();
            for (const name of D.scienceTypes)
                sets.append(
                    btn(name, () => {
                        Object.assign(state, { q: '', page: 0, filter: name });
                        open('Elements');
                    }),
                );
            shortcuts.append(sets);
            append(shortcuts);
        }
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
            const literal = !isTemplate && /[^a-z0-9\s.-]/i.test(state.q) ? state.q.trim() : null;
            const words = query(state.q.normalize('NFKC'));
            const wordsNote = state.neural ? 'AI · ' + state.q : words.join(' ');
            counter.title = wordsNote;
            searchNote.textContent = wordsNote ? 'Matching ' + wordsNote : '';
            searchNote.hidden = !wordsNote;
            const ids = [];
            entries.forEach((entry, i) => {
                const meta =
                    state.filter === group[0]
                        ? null
                        : isTemplate
                          ? D.library[i - 32]
                          : D.ornaments.get(entry);
                const cat = isTemplate ? meta?.size || 'Originals' : meta?.k || 'Basics';
                const key = state.filter === 'Favorites' ? (isTemplate ? 'T' : 'E') + i : '';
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
                if (literal && (!words.length || /^[^a-z0-9]/i.test(literal))) {
                    if (D.ornaments.get(entry)?.science?.token === literal) ids.push(i);
                } else if (state.neural || !words.length || matches(words, i, isTemplate)) ids.push(i);
            });
            if (state.neural) ids.sort((a, b) => state.neural.priorities[b] - state.neural.priorities[a]);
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
                    const b = btn(
                        kind,
                        () => {
                            add(shapeFor(kind));
                            if (D.ornaments.get(kind)?.symbol)
                                msg(
                                    'Brand marks belong to their owners. Use only with permission or where permitted.',
                                );
                        },
                        'shape',
                    );
                    b.insertAdjacentHTML(
                        'afterbegin',
                        '<svg viewBox="-55 -55 110 110">' +
                            certArt(
                                kind,
                                96,
                                kind === 'Line'
                                    ? 5
                                    : kind.endsWith('logo') ||
                                        D.ornaments.get(kind)?.band ||
                                        kind === 'Divider'
                                      ? 25
                                      : 96,
                            )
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
        const spec = D.ornaments.get(kind);
        if (spec?.science) return D.shape(kind, 600, H() / 2, 156, 156, D.themes[doc.theme][2]);
        if (spec?.frame)
            return D.shape(kind, 600, H() / 2, 1140, H() * 0.93, D.themes[doc.theme][2], {
                secondary: D.themes[doc.theme][3],
            });
        if (spec?.band) return D.shape(kind, 600, H() / 2, 720, 36, D.themes[doc.theme][2]);
        if (spec?.symbol)
            return D.shape(
                kind,
                600,
                H() / 2,
                180,
                kind.endsWith('logo') ? 48.7 : 180,
                D.themes[doc.theme][2],
            );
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
        if (tab === 'Pages') pageList(append);
        else if (tab === 'Templates' || tab === 'Elements') {
            if (tab === 'Templates') append(btn('Browse designs', browse, 'main'));
            else {
                function jump(filter, q = '') {
                    Object.assign(galleryState.Elements, { filter, q, page: 0 });
                    options();
                    left.scrollTop = 0;
                }
                append(
                    line(
                        btn('Borders', () => jump('All collections', 'border'), 'libraryJump'),
                        btn('Social & logos', () => jump('Social & logos'), 'libraryJump'),
                        btn('Dividers', () => jump('All collections', 'divider'), 'libraryJump'),
                    ),
                );
            }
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
        } else if (tab === 'Signatures') signatureTools(append);
        else if (tab === 'Uploads') {
            append(
                btn('Upload image', () => $('upload').click(), 'main'),
                btn('Draw or clean signature', () => open('Signatures')),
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
            const matchMode = btn(
                containOnly ? 'Box selection · fully inside' : 'Box selection · touching',
                () => {
                    containOnly = !containOnly;
                    options();
                },
            );
            matchMode.setAttribute('aria-pressed', containOnly);
            append(
                matchMode,
                p(
                    'Drag across layers in Select mode. Shift-click adds or removes a layer. Alt-click cycles through overlaps. Drag a row to reorder.',
                ),
            );
            const pick = (label, key) => btn(label, () => applyCommands('Select ' + key, false, false));
            append(
                pair(pick('All text', 'all text'), pick('Heading', 'heading')),
                pair(pick('Borders', 'borders'), pick('Lines', 'lines')),
                pair(pick('Images', 'images'), pick('Shapes', 'shapes')),
                pair(
                    btn('All layers', selectAll),
                    btn('Deselect', () => choose(-1)),
                ),
            );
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
                b.onclick = (ev) => {
                    if ((ev.shiftKey || ev.ctrlKey || ev.metaKey) && !e.locked && !e.hidden) toggleMember(e);
                    else choose(i);
                };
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
                const active = i === selected || extras.has(e);
                b.setAttribute('aria-pressed', active);
                const toggle = btn(active ? '−' : '+', () => toggleMember(e));
                toggle.setAttribute(
                    'aria-label',
                    (active ? 'Deselect ' : 'Select ') + (e.txt || e.kind || e.type) + ' · ' + (i + 1),
                );
                toggle.disabled = !!(e.locked || e.hidden);
                const layerRow = line(b, toggle);
                layerRow.style.display = 'grid';
                layerRow.style.gridTemplateColumns = 'minmax(0,1fr) auto';
                append(layerRow);
            }
            if (el() && !extras.size)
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
        for (const n of all('.top,.work,.modeTools')) n.inert = true;
        try {
            await fn(j);
        } catch (e) {
            if (!j.cancelled) fail(e);
        } finally {
            j.worker?.terminate();
            if (job === j) {
                job = null;
                $('busy').hidden = true;
                for (const n of all('.top,.work,.modeTools')) n.inert = false;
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
        if (!prefs.active) throw Error('Enable AI tools in View first.');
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
    const numbered = new Map(D.elements.slice(64).map((k) => [k.toLowerCase(), k]));
    const names = D.elements
        .slice(0, 64)
        .sort((a, b) => (a === 'Corner' ? 1 : b === 'Corner' ? -1 : b.length - a.length));
    const withoutQuotes = (t) => t.trim().replace(/^["“]|["”]$/g, '');

    const commandWords = dictionary([
        ...tokens(
            'italic underline strike strikethrough highlight bold unbold letterpress trail stencil offset love like want desire use called golden navy primary coral cyan rectangle display logo word create new first last below above pin place right align grid transparent picture artwork double dark light text royal across horizontally vertically row column across down evenly spaced stars hearts circles boxes rectangles squares triangles diamonds copies margin move nudge horizontal vertical inches duotone relief misprint halo medium tiny add draw insert place put make set change edit update replace rename create move rotate turn shrink duplicate copy delete remove send bring size width height degrees angle opacity apply background page paper color colour name recipient student date course program text heading title issue organization issuer selected layer shape element top left right bottom center upper lower corner middle round circle square box QR font larger smaller bigger small large tiny front back with from where this that here now please can you could would need like want give the into side by and then outline shadow echo extrude engraved inline keyline horizontal vertical logo object image positioned position fade scale percent of for back behind above below use border larger transparent current new resize',
        ),
        ...Object.keys(inks),
        ...[...names, ...D.symbols, ...D.seriesNames, ...D.sets].flatMap(tokens),
        ...tokens(
            'shrink enlarge scaling group selection ungroup them convert transform swap instead object percent twice half increase reduce decrease expand selected shape another inches opacity transparency vertically horizontally replace switch into smaller top bottom image make set move long or social icon',
        ),
    ]);
    function kindFrom(s) {
        const words = s.trim().replace(/\s+/g, ' '),
            is = (k) => (' ' + words + ' ').includes(' ' + k + ' ');
        if (is('circle') || is('round') || is('disc')) return 'Oval';
        if (is('box') || is('square')) return 'Rectangle';
        const series = D.seriesNames.find((k) => is(k.toLowerCase()));
        if (series && !/\d{4}/.test(words)) return series + ' 0001';
        if (is('border') && !/\d{4}/.test(words)) return 'Frame';
        if (/\d/.test(words)) {
            const parts = words.split(' ');
            for (let j = 0; j < parts.length; j++)
                if (/^\d+$/.test(parts[j]))
                    for (let l = Math.max(0, j - 5); l < j; l++) {
                        const found = numbered.get(parts.slice(l, j + 1).join(' '));
                        if (found) return found;
                    }
        }
        for (const k of D.symbols)
            if (is(k.toLowerCase()) || (!k.startsWith('PhotoZone') && is(k.split(' ')[0].toLowerCase())))
                return k;
        if (is('photozone') || is('photo zone')) return 'PhotoZone Graphy logo';
        return names.find((k) => is(k.toLowerCase()));
    }
    function resizeIntent(s) {
        const amount = s.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)/);
        if (/\bopacity|transparen/.test(s)) return;
        if (/\b(double|twice)\b/.test(s)) return 2;
        if (/\bhalf\b/.test(s)) return 0.5;
        if (
            !/\b(?:larger|smaller|bigger|grow|shrink|scale|size|increase|reduce|resize|enlarge|decrease|expand)\b/.test(
                s,
            )
        )
            return;
        const shrink = /\b(?:smaller|reduce|decrease|shrink)\b/.test(s);
        if (!amount) return shrink ? 0.8 : 1.25;
        const a = +amount[1] / 100;
        return /\bto\b/.test(s) || (!/\bby\b/.test(s) && /^(?:scale|resize)\b/.test(s))
            ? a
            : 1 + (shrink ? -a : a);
    }
    function multiEdit(text, work, state) {
        const group = state.group,
            box = bounds(group),
            has = (w) => (' ' + text + ' ').includes(' ' + w + ' ');
        const ink = text.match(/#[0-9a-f]{6}/)?.[0] || inks[Object.keys(inks).find(has)];
        const movement = text.match(/(\d+(?:\.\d+)?)\s*(mm|cm|px|inches)\b/);
        const h = (work.mh * 1200) / work.mw;
        if (/^(?:group|ungroup)\b/.test(text)) {
            const id = text.startsWith('ungroup') ? undefined : crypto.randomUUID();
            group.forEach((x) => (x.group = id));
            return 'Updated grouping';
        }
        if (/^duplicate\b/.test(text)) {
            const id = crypto.randomUUID(),
                copies = group.map((x) => ({ ...x, x: x.x + 18, y: x.y + 18, group: id }));
            work.items.push(...copies);
            state.group = copies;
            state.i = work.items.length - 1;
            return 'Duplicated selection';
        }
        if (/^(?:delete|remove) (?:group|selection|them|selected layers)$/.test(text)) {
            work.items = work.items.filter((e) => !group.includes(e));
            state.group = [];
            state.i = -1;
            return 'Removed selected layers';
        }
        let changed = false;
        const scale = resizeIntent(text),
            turn = text.match(/(?:turn|rotate).*?(-?\d+(?:\.\d+)?)/);
        if (scale !== undefined || turn || (movement && /width|height|scale|size/.test(text))) {
            const target = movement
                ? (+movement[1] * { mm: 1, cm: 10, px: work.mw / 1200, inches: 25.4 }[movement[2]] * 1200) /
                  work.mw
                : null;
            const z = target !== null ? target / (has('height') ? box.h : box.w) : (scale ?? 1);
            transformLayers(
                scaledSources(group),
                box,
                limitScale(group, box, z, h),
                box.x,
                box.y,
                turn ? Number(turn[1]) % 360 : 0,
            );
            changed = true;
        }
        const opacity = text.match(/opacity\D*(\d+)/);
        if (ink || opacity) {
            for (const e of group) {
                if (ink && e.type !== 'image') e.ink = ink;
                if (opacity) e.opacity = clamp(+opacity[1], 0, 100);
            }
            changed = true;
        }
        if (/\b(?:left|right|top|bottom|center|middle|up|down)\b/.test(text)) {
            const after = bounds(group),
                n =
                    movement && /move|nudge/.test(text)
                        ? (+movement[1] *
                              { mm: 1, cm: 10, px: work.mw / 1200, inches: 25.4 }[movement[2]] *
                              1200) /
                          work.mw
                        : 0;
            const dx = n
                ? n * (has('left') ? -1 : has('right') ? 1 : 0)
                : has('left')
                  ? 24 + after.w / 2 - after.x
                  : has('right')
                    ? 1176 - after.w / 2 - after.x
                    : has('center') || has('middle')
                      ? 600 - after.x
                      : 0;
            const dy = n
                ? n * (has('up') ? -1 : has('down') ? 1 : 0)
                : has('top')
                  ? 24 + after.h / 2 - after.y
                  : has('bottom')
                    ? h - 24 - after.h / 2 - after.y
                    : has('middle') || has('center')
                      ? h / 2 - after.y
                      : 0;
            for (const e of group) {
                e.x += dx;
                e.y += dy;
            }
            changed = true;
        }
        if (!changed)
            throw Error('Try “scale group to 75%”, “rotate selection 10 degrees” or “move group left 3 mm”.');
        return 'Edited ' + group.length + ' layers';
    }
    function cleanPhrase(input) {
        input = input
            .replace(/^please[ ,]+/i, '')
            .replace(/^(?:can|could|would) you (?:please )?/i, '')
            .replace(
                /^make (?:it|this|the selection|the selected (?:object|shape|item)) (?:a|an) /i,
                'replace it with a ',
            )
            .replace(/\b(top|bottom)[- ](right|left)\b/i, '$1 $2')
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
                if (
                    draft.deleted &&
                    !/\b(delete|remove|erase|clear|discard|get rid of|take out)\b/i.test(original)
                )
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
        if (!prefs.active) throw Error('Enable AI tools in View first.');
        if (!prompt.trim()) throw Error('Describe your changes first.');
        saveCommand(prompt);
        return task('Starting Qwen on this device…', async (j) => {
            const draft = await planWorker(j, prompt);
            if (!j.cancelled) reviewPlan(prompt, draft);
        });
    }
    async function compose(prompt) {
        if (!prefs.active) throw Error('Enable AI tools in View first.');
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
        if (
            /^(?:bold|italic|underline|strike|strikethrough|highlight|unbold|remove underline|remove italic|remove highlight)\b/i.test(
                lower,
            )
        ) {
            const t = has('name') ? layers.find((e) => e.txt === '{{name}}') : target();
            if (!t || t.locked || t.type !== 'text') throw Error('Select an unlocked text layer.');
            const key = has('highlight')
                ? 'highlight'
                : has('underline')
                  ? 'underline'
                  : has('italic')
                    ? 'italic'
                    : has('strike') || has('strikethrough')
                      ? 'strike'
                      : 'bold';
            t[key] =
                key === 'highlight'
                    ? has('remove')
                        ? undefined
                        : color || '#fff18a'
                    : !has('remove') && !has('unbold');
            return 'Changed ' + key;
        }
        const insert = /^(?:add|insert|draw|put|place|create|make me)\b/i.test(lower);
        let e;
        if (!insert && state.group?.length > 1) return multiEdit(lower, work, state);
        const swap = lower.match(
            /^(?:replace|swap|convert|transform|change|switch|turn)\s+(.+?)\s+(?:with|into|to|for)\s+(.+)$/,
        );
        if (swap) {
            const next = kindFrom(swap[2]);
            if (next) {
                const prev = kindFrom(swap[1]);
                if (prev && layers[state.i]?.kind !== prev)
                    state.i = layers.findLastIndex((t) => t.kind === prev && !t.hidden);
                const old = target();
                if (old.type !== 'shape') throw Error('Select an unlocked shape to replace.');
                old.kind = next;
                delete old.stroke;
                delete old.secondary;
                if (color) old.ink = color;
                if ((next === 'Oval' && /circle/.test(swap[2])) || /square/.test(swap[2]))
                    old.h = old.w = Math.min(old.w, old.h);
                return 'Replaced shape with ' + next;
            }
        }
        if (insert) {
            state.group = [];
            const text = cmd.match(/["“]([^"”]+)["”]/)?.[1];
            if (text && (has('text') || has('heading') || has('title') || has('caption')))
                e = D.text(text, 600, h / 2, 570, has('heading') ? 70 : 45, 'inter', D.themes[work.theme][2]);
            else if (has('qr')) e = D.qr(600, h / 2, 145);
            else {
                const kind = kindFrom(lower);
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
            } else if (!has('selected') && !has('it') && !has('this')) {
                const kind = kindFrom(lower);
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
        const textSize = lower.match(
            /(?:font size|type size|text size|height)\s*(?:to |at |of )?(\d+(?:\.\d+)?)\s*(pt|points?)?\b/,
        );
        if (e.type === 'text' && textSize && !/\b(?:px|mm|cm|inches)\b/.test(lower)) {
            e.h = clamp((((+textSize[1] * 25.4) / 72) * 1200) / work.mw, 0.5, h);
            return 'Updated text height';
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
        const factor = resizeIntent(lower);
        const size = lower.match(/(\d+(?:\.\d+)?)\s*(mm|px|cm|inches)\b/);
        if (size) {
            const w =
                (+size[1] * { mm: 1, cm: 10, inches: 25.4, px: work.mw / 1200 }[size[2]] * 1200) / work.mw;
            const k = w / (has('height') ? e.h : e.w);
            if (w <= 0 || e.w * k > 1200 || e.h * k > h) throw Error('Choose a size that fits this page.');
            transformLayers(scaledSources([e]), e, k);
            changed = true;
        } else if (factor !== undefined) {
            transformLayers(scaledSources([e]), e, limitScale([e], e, factor, h));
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
        if (has('font') && !has('font size') && e.type === 'text') {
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
    let intents;
    function applyCommands(prompt, dry = false, history = true) {
        const work = snapshot(),
            state = { i: selected, group: members().map((o) => work.items[doc.items.indexOf(o)]) },
            parts = prompt.match(/(?:["“][^"”]*["”]|[^;"“\n])+/g) || [];
        if (!parts.length || !prompt.trim() || prompt.length > 600) throw Error('Type a command first.');
        if ((prompt.match(/["“”]/g) || []).length % 2) throw Error('Close the quotation marks.');
        if (interaction === 'View only') throw Error('Switch to Edit to make changes.');

        const logs = [],
            commands = [];
        for (const part of parts) {
            const pieces = part.split(
                /\s+(?:and then|then|and)\s+(?=(?:add|insert|change|set|move|rotate|make|draw|place|delete|remove|erase|clear|select|group|ungroup|lock|unlock|show|hide|style|resize|scale|nudge|shrink|enlarge|replace|rewrite|write|color|paint|underline|bold|duplicate|center|align|distribute|bring|send|unlock|pick)\b)(?=(?:[^"“”]*["“”][^"“”]*["“”])*[^"“”]*$)/i,
            );
            for (const s of pieces)
                if (s.trim()) {
                    const direct = intents.run(s.trim(), work, state);
                    if (direct) {
                        commands.push(s.trim());
                        logs.push(direct);
                        continue;
                    }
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
            return {
                work,
                values,
                deleted: !!state.destructive || work.items.length < doc.items.length,
                commands,
                logs,
            };
        }
        if (history) saveCommand(prompt);
        if (state.selectedOnly && commands.length === 1) {
            const layers = state.group.map((e) => doc.items[work.items.indexOf(e)]);
            setSelection(layers);
            msg(layers.length + ' layers selected. Shift-click to adjust.');
            return;
        }
        edit(
            () => {
                doc = work;
                selected = state.i;
                extras = new Set((state.group?.length > 1 ? state.group : []).filter((e) => e !== el()));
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
                        const alternate = family?.symbol
                            ? D.symbols.map((k) => artPool.indexOf(k))
                            : family?.style !== undefined
                              ? Array.from(
                                    { length: 6 },
                                    (_, n) => i - (family.v % 10000) + ((family.v + n + 1) % 10000),
                                )
                              : family
                                ? Array.from({ length: 24 }, (_, n) =>
                                      artPool.indexOf(
                                          family.k +
                                              ' ' +
                                              String(((family.v + n + 1) % 25) + 1).padStart(2, '0'),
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
            // Rank a compact set including named matches and examples from every ornament style.
            const keywords = query(prompt);
            const pool = artPool
                .slice(0, representativeCount)
                .map((k, i) => [
                    i,
                    i < 84
                        ? 1000
                        : tokens(k).filter((v) => keywords.includes(v)).length * 100 +
                          (i % 20 === 0 ? 20 : 0),
                ])
                .sort((a, b) => b[1] - a[1])
                .slice(0, 180)
                .map(([i]) => i);
            for (const item of [...D.symbols, ...D.seriesNames.map((k) => k + ' 0001')]) {
                const id = artPool.indexOf(item);
                if (id >= 0) pool.push(id);
            }
            const response = await run(j, certificateAssistant, {
                root,
                engine: memory.engine,
                prompt,
                neighbors: true,
                groups: [pool.map((i) => descriptions[i] || artPool[i].replace(/\d+$/, ''))],
            });
            if (j.cancelled) return;
            const ids = response.ranks[0].map((i) => pool[i]),
                graph = {};
            response.graph.forEach((r, i) => (graph[pool[i]] = r.map((k) => pool[k])));
            pruneChoices();
            const picks = memory.art.filter((r) => r.pick != null).slice(0, 6);
            const scores = ids.map((id, n) => ({
                id,
                score:
                    n -
                    picks.reduce((s, r) => {
                        const family = D.ornaments.get(artPool[r.pick]);
                        const pos =
                            graph[
                                family?.symbol
                                    ? r.pick
                                    : family?.style !== undefined
                                      ? r.pick - family.v
                                      : family
                                        ? 64 + D.sets.indexOf(family.k)
                                        : r.pick
                            ]?.indexOf(id) ?? -1;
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
        '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 10v4M9 5v14M14 8v8M19 6v12"/></svg>';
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
    function commandLibrary() {
        const panel = node('details', '', 'catalogActions'),
            out = node('div');
        panel.append(node('summary', 'Command library · 6,085,760 recipes'));
        const category = node('select');
        category.setAttribute('aria-label', 'Recipe category');
        for (const c of ['All', 'Science', 'Typography', 'Artwork', 'Placement'])
            category.append(new Option(c, c));
        category.onchange = () => {
            pageNum = 0;
            list();
        };
        panel.append(category);
        const positions = [
            'top left',
            'top center',
            'top right',
            'middle left',
            'center',
            'middle right',
            'bottom left',
            'bottom center',
            'bottom right',
        ];
        const colors = ['red', 'blue', 'navy', 'gold', 'green', 'purple', 'orange', 'black', 'pink', 'teal'];
        let pageNum = 0,
            q = '';
        function list() {
            const raw = tokens(q);
            const query = raw.map((w) => commandWords(w));
            const { results: matches, total: extra } = intents.recipes(category.value, raw, pageNum * 6, 6);
            let total = extra;
            const record = (cmd) => {
                if (query.every((w) => cmd.toLowerCase().includes(w))) {
                    if (total >= pageNum * 6 && total < pageNum * 6 + 6) matches.push(cmd);
                    total++;
                }
            };
            if (category.value === 'Placement' || category.value === 'All') {
                for (const shape of D.elements.slice(0, 64))
                    for (const color of colors)
                        for (const location of positions)
                            record('Add ' + color + ' ' + shape + ' ' + location);
                for (const shape of D.elements.slice(0, 50))
                    for (const color of Object.keys(inks))
                        for (const location of positions.filter((l) => l !== 'center'))
                            for (let mm = 5; mm <= 50; mm += 5)
                                record('Add ' + color + ' ' + shape + ' ' + mm + ' mm ' + location);
            }
            pageNum = clamp(pageNum, 0, Math.max(0, Math.ceil(total / 6) - 1));
            out.replaceChildren(p(total.toLocaleString() + ' recipes. Choose one to customize it.'));
            for (const cmd of matches)
                out.append(
                    btn(cmd, () => {
                        memory.prompt = quickInput.value = cmd;
                        saveBrief();
                        $('brief').value = cmd;
                        $('brief').focus();
                        left.scrollTop = 0;
                        $('planReview').hidden = true;
                    }),
                );
            const prev = btn('Earlier', () => {
                    pageNum--;
                    list();
                }),
                next = btn('More', () => {
                    pageNum++;
                    list();
                });
            prev.disabled = !pageNum;
            next.disabled = (pageNum + 1) * 6 >= total;
            out.append(pair(prev, next));
            if (total > 6) {
                const jump = node('input');
                jump.type = 'number';
                jump.min = 1;
                jump.max = Math.ceil(total / 6);
                jump.value = pageNum + 1;
                jump.setAttribute('aria-label', 'Recipe page');
                jump.onchange = () => {
                    pageNum = clamp(Math.floor(+jump.value || 1) - 1, 0, +jump.max - 1);
                    list();
                };
                out.append(pair(jump, p('of ' + jump.max + ' pages')));
            }
        }
        panel.append(
            field(
                'Search recipes',
                '',
                (v) => {
                    q = v;
                    pageNum = 0;
                    list();
                },
                { id: 'recipes' },
            ),
            out,
        );
        panel.ontoggle = () => {
            if (panel.open) list();
        };
        return panel;
    }
    function automation() {
        const tools = node('details', '', 'catalogActions');
        tools.append(
            node('summary', 'Automate multiple pages'),
            p(
                'Repeat the current command on every page. Each page uses its current recipient. Save a project copy before applying.',
            ),
        );
        tools.append(
            btn('Check all pages', () => batchCommand(false)),
            btn('Apply to all pages', () => batchCommand(true)),
        );
        return tools;
    }
    function batchCommand(commit) {
        const prompt = memory.prompt,
            old = doc,
            prior = selected,
            others = extras;
        let result;
        try {
            extras = new Set();
            selected = -1;
            result = pages().map((sheet, i) => {
                doc = sheet;
                try {
                    return applyCommands(prompt, true).work;
                } catch (e) {
                    throw Error('Page ' + (i + 1) + ' · ' + e.message);
                }
            });
        } finally {
            doc = old;
            selected = prior;
            extras = others;
        }
        if (!commit) return msg('Valid for ' + result.length + ' pages. Nothing changed.');
        if (!confirm('Apply this command on ' + result.length + ' pages? This resets undo history.')) return;
        saveCommand(prompt);
        visit(result, sheetIndex);
        msg('Updated ' + result.length + ' pages.');
    }
    function inferFields() {
        const items = doc.items
            .filter((e) => e.type === 'text' && !e.locked && !e.txt.includes('{{') && e.txt.trim())
            .slice(0, 75);
        if (!items.length) throw Error('Import a design with readable text first.');
        task('Matching editable fields…', async (j) => {
            const labels = [
                'recipient full name person awarded certificate',
                'course program completed subject details',
                'issue date calendar date awarded',
                'certificate reference number registration ID',
                'other heading description organization',
            ];
            const { ranks } = await run(j, certificateAssistant, {
                root,
                engine: memory.engine,
                prompt: labels[0],
                groups: [items.map((e) => e.txt)],
            });
            if (j.cancelled) return;
            const order = ranks[0].map((i) => items[i]);
            const panel = node('div', '', 'mergeReview');
            panel.append(
                title('Review imported fields'),
                p('Likely recipient names appear first. Choose which fields should change for each person.'),
            );
            const plans = new Map();
            for (const e of order) {
                const opts = [
                    ['', 'Keep text'],
                    ['name', 'Recipient'],
                    ['date', 'Issue date'],
                    ['course', 'Course'],
                    ['code', 'ID'],
                ];
                panel.append(
                    choice(
                        e.txt.slice(0, 55),
                        '',
                        (v) => {
                            if (v) plans.set(e, v);
                            else plans.delete(e);
                        },
                        opts,
                    ),
                );
            }
            panel.append(
                btn('Convert to merge fields', () => {
                    if (!plans.size) return;
                    edit(
                        () => {
                            for (const [e, k] of plans) e.txt = '{{' + k + '}}';
                        },
                        null,
                        true,
                    );
                }),
            );
            left.append(panel);
            panel.scrollIntoView({ block: 'nearest' });
        });
    }
    function assistantPanel(append) {
        if (!prefs.active) {
            append(
                p('AI tools are off. Enable them under View.'),
                btn('Enable AI', () => {
                    prefs.active = true;
                    storePrefs();
                    syncHelper();
                    options();
                }),
            );
            return;
        }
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
            p(
                'Edit the current page instantly. Combine edits with “then” or a semicolon. Try “select heading and borders”, “make all text navy” or “remove the QR”.',
            ),
            commandLibrary(),
            automation(),
            choice(
                'Try a command',
                '',
                (v) => {
                    if (v) {
                        memory.prompt = quickInput.value = v;
                        $('brief').value = v;
                        saveBrief();
                    }
                },
                [
                    ['', 'Choose an example…'],
                    'Add a round shape in the top right corner',
                    'Change the name to Alymo Laiba',
                    'Select heading and main text and borders then group selection',
                    'Make all text except name navy',
                    'Move heading down 3 mm',
                    'Style heading in navy with Cinzel at 32 pt bold',
                    'Insert gold Gilded border 0007',
                    'Remove the QR',
                    'Make the certificate read Certificate of Participation, issued by North Hall',
                    'Make the certificate a certificate of appreciation by North Hall',
                    'Place navy Mass energy equivalence as round 20 mm at open space',
                    'Add a blue hexagon top right',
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
            let exact = has('template')
                ? D.layouts.findIndex((t) => lower.includes(t[0].toLowerCase() + ' template'))
                : -1;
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
            const smart = [],
                picks = [];
            if (relevant.length)
                for (let i = 0; i < D.layouts.length && smart.length < 4; i++)
                    if (matches(relevant, i)) smart.push(i);
            for (const b of topics) {
                if (picks.length >= 8) break;
                for (let i = 0; i < D.library.length && picks.length < 8; i++) {
                    const r = D.library[i];
                    if (r.b === b && (family < 0 || family === r.a) && (!format || r.size === format))
                        picks.push(i + 32);
                }
            }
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

    const designFile = node('input');
    designFile.type = 'file';
    designFile.accept = '.pdf,.svg';
    const allowedImages = 'image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp,image/svg+xml,.svg';
    $('upload').accept = allowedImages;
    function sanitizeSvg(text) {
        if (/<!DOCTYPE|<!ENTITY|@import/i.test(text))
            throw Error('Use a self-contained SVG without document declarations or imports.');
        const xml = new DOMParser().parseFromString(text, 'image/svg+xml'),
            svg = xml.documentElement;
        if (
            svg.localName !== 'svg' ||
            xml.querySelector(
                'parsererror,script,foreignObject,iframe,object,embed,animate,animateTransform,set',
            )
        )
            throw Error('Choose a static SVG without scripts or embedded HTML.');
        for (const n of [svg, ...svg.querySelectorAll('*')])
            for (const a of [...n.attributes]) {
                if (
                    /^on/i.test(a.name) ||
                    (a.localName === 'href' && !/^(?:#|data:image\/(?:png|jpeg|webp);base64,)/i.test(a.value))
                )
                    n.removeAttributeNode(a);
            }
        const vb = svg.viewBox.baseVal,
            w = vb.width || parseFloat(svg.getAttribute('width')) || 800,
            h = vb.height || parseFloat(svg.getAttribute('height')) || 600;
        if (!vb.width) svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
        const scale = 2500 / Math.max(w, h);
        svg.setAttribute('width', Math.max(1, Math.round(w * scale)));
        svg.setAttribute('height', Math.max(1, Math.round(h * scale)));
        return svg;
    }
    async function svgImage(svg) {
        const url = URL.createObjectURL(
            new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }),
        );
        try {
            const img = new Image();
            img.src = url;
            await img.decode();
            return await createImageBitmap(img);
        } finally {
            URL.revokeObjectURL(url);
        }
    }
    function imported(w, h, label) {
        if (Math.max(w / h, h / w) > 4 || !(w > 0 && h > 0))
            throw Error('Choose a design between 1:4 and 4:1.');
        const z = clamp(1, 25 / Math.min(w, h), 650 / Math.max(w, h));
        return {
            ...A.fresh(),
            rows: structuredClone(doc.rows),
            link: doc.link,
            indexRow: doc.indexRow,
            pageName: label,
            mw: w * z,
            mh: h * z,
            items: [],
        };
    }
    function backing(v, c) {
        const id = crypto.randomUUID();
        v.assets[id] = c.toDataURL();
        v.items.unshift({
            type: 'image',
            asset: id,
            original: id,
            x: 600,
            y: (600 * v.mh) / v.mw,
            w: 1200,
            h: (1200 * v.mh) / v.mw,
            mask: 'Rectangle',
            angle: 0,
            ink: '#000000',
            opacity: 100,
            cover: false,
            zoom: 100,
            panX: 0,
            panY: 0,
            brightness: 100,
            gray: 0,
            contrast: 100,
            locked: true,
        });
    }
    async function importSvg(f, flatten) {
        const svg = sanitizeSvg(await f.text()),
            box = svg.viewBox.baseVal,
            s = 1200 / box.width;
        const v = imported((box.width * 25.4) / 96, (box.height * 25.4) / 96, f.name);
        const point = (n, key) =>
            ((Number(n.getAttribute(key)) || 0) - (['x', 'cx'].includes(key) ? box.x : box.y)) * s;
        if (!flatten)
            for (const n of [...svg.children]) {
                if (
                    v.items.length >= 170 ||
                    n.hasAttribute('transform') ||
                    n.hasAttribute('filter') ||
                    n.hasAttribute('clip-path')
                )
                    continue;
                const attr = (k) => parseFloat(n.getAttribute(k)) * s;
                const ink = n.getAttribute('fill') || '#101820';
                if (!/^#[a-f0-9]{6}$/i.test(ink)) continue;
                if (n.localName === 'text' && n.textContent.trim() && n.textContent.length < 3000) {
                    const h = (attr('font-size') || s * 18) * 0.78;
                    const w = Math.min(1150, Math.max(h, h * n.textContent.length * 0.85));
                    const anchor = n.getAttribute('text-anchor');
                    v.items.push(
                        D.text(
                            n.textContent.trim(),
                            point(n, 'x') + (anchor === 'middle' ? 0 : anchor === 'end' ? -w / 2 : w / 2),
                            point(n, 'y') - h * 0.5,
                            w,
                            h,
                            'inter',
                            ink,
                            0,
                            anchor === 'middle' ? 'Center' : anchor === 'end' ? 'Right' : 'Left',
                        ),
                    );
                    n.remove();
                } else if (
                    ['rect', 'circle', 'ellipse'].includes(n.localName) &&
                    !n.hasAttribute('stroke') &&
                    (!n.hasAttribute('rx') || n.localName === 'ellipse') &&
                    n.hasAttribute('fill')
                ) {
                    const rect = n.localName === 'rect',
                        w = rect ? attr('width') : 2 * (attr('r') || attr('rx')),
                        h = rect ? attr('height') : 2 * (attr('r') || attr('ry'));
                    if (!(w > 0 && h > 0) || (w >= 1199 && h >= (1199 * v.mh) / v.mw)) continue;
                    v.items.push(
                        D.shape(
                            rect ? 'Rectangle' : 'Oval',
                            point(n, rect ? 'x' : 'cx') + (rect ? w / 2 : 0),
                            point(n, rect ? 'y' : 'cy') + (rect ? h / 2 : 0),
                            w,
                            h,
                            ink,
                        ),
                    );
                    n.remove();
                }
            }
        const img = await svgImage(svg),
            c = R.canvas(img.width, img.height);
        c.getContext('2d').drawImage(img, 0, 0);
        img.close();
        backing(v, c);
        return v;
    }
    async function importPDF(f, flatten, j) {
        const mod = await import(root + 'vendor/pdf.min.mjs');
        mod.GlobalWorkerOptions.workerSrc = root + 'vendor/pdf.worker.min.mjs';
        const file = await mod.getDocument({
            data: new Uint8Array(await f.arrayBuffer()),
            isEvalSupported: false,
        }).promise;
        const out = [];
        try {
            if (file.numPages + sheets.length > 24)
                throw Error('This project has space for ' + (24 - sheets.length) + ' more pages.');
            for (let k = 1; k <= file.numPages && !j.cancelled; k++) {
                info('Reading page ' + k + ' / ' + file.numPages, k / file.numPages);
                const pg = await file.getPage(k),
                    base = pg.getViewport({ scale: 1 }),
                    unit = 1200 / base.width;
                const v = imported((base.width * 25.4) / 72, (base.height * 25.4) / 72, f.name + ' · ' + k);
                const content = flatten ? [] : (await pg.getTextContent()).items.filter((r) => r.str?.trim());
                let editable = content.length && content.length <= 170;
                if (editable)
                    for (const r of content) {
                        const t = mod.Util.transform(base.transform, r.transform);
                        const w = Math.max(0.5, r.width * unit),
                            h = Math.max(0.5, Math.hypot(t[2], t[3]) * unit * 0.78);
                        if (Math.abs(t[1]) > 0.01 || t[0] < 0 || r.str.length > 3000) {
                            editable = false;
                            v.items = [];
                            break;
                        }
                        v.items.push(
                            D.text(
                                r.str,
                                t[4] * unit + w / 2,
                                t[5] * unit - h * 0.5,
                                w,
                                h,
                                'inter',
                                '#152637',
                            ),
                        );
                    }
                const viewport = pg.getViewport({
                    scale: Math.min(4, 2600 / Math.max(base.width, base.height)),
                });
                const c = R.canvas(viewport.width, viewport.height),
                    ops = editable ? await pg.getOperatorList() : null;
                const textOps = new Set(
                    ['showText', 'showSpacedText', 'nextLineShowText', 'nextLineSetSpacingShowText'].map(
                        (k) => mod.OPS[k],
                    ),
                );
                await pg.render({
                    canvasContext: c.getContext('2d'),
                    viewport,
                    operationsFilter: editable ? (i) => !textOps.has(ops.fnArray[i]) : null,
                }).promise;
                backing(v, c);
                out.push(v);
                pg.cleanup();
            }
        } finally {
            await file.destroy();
        }
        return out;
    }
    designFile.onchange = () => {
        const f = designFile.files[0];
        designFile.value = '';
        if (!f || interaction === 'View only') return;
        task('Reading the design…', async (j) => {
            if (f.size > 40e6 || sheets.length >= 24)
                throw Error('Choose a file below 40 MB with room for new pages.');
            const flatten = $('flatImport')?.checked || false;
            const designs = /\.pdf$/i.test(f.name)
                ? await importPDF(f, flatten, j)
                : [await importSvg(f, flatten)];
            if (j.cancelled) return;
            for (const v of designs) A.validate(v, fonts);
            visit([...pages(), ...designs], sheets.length);
            msg(
                'Imported ' +
                    designs.length +
                    ' page(s). Review text, colors and alignment. Complex artwork remains on a locked background.',
            );
        });
    };

    function storeImage(c) {
        const id = crypto.randomUUID();
        doc.assets[id] = c.toDataURL();
        return id;
    }
    const pen = {
        color: '#122749',
        width: 5,
        cutoff: 205,
        strength: 155,
        recolor: true,
        trim: true,
        reverse: false,
        strokes: [],
    };
    function signatureTools(append) {
        const canvas = R.canvas(1000, 380),
            ctx = canvas.getContext('2d');
        canvas.className = 'signaturePad';
        canvas.setAttribute('aria-label', 'Draw signature with a pointer');
        function draw() {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            for (const stroke of pen.strokes) {
                ctx.lineCap = ctx.lineJoin = 'round';
                ctx.strokeStyle = stroke.color;
                ctx.lineWidth = stroke.width;
                ctx.beginPath();
                ctx.moveTo(...stroke.points[0]);
                for (const pt of stroke.points) ctx.lineTo(...pt);
                ctx.stroke();
            }
        }
        let active;
        function point(e) {
            const box = canvas.getBoundingClientRect();
            return [
                ((e.clientX - box.left) * canvas.width) / box.width,
                ((e.clientY - box.top) * canvas.height) / box.height,
            ];
        }
        canvas.onpointerdown = (e) => {
            if (e.button || active || pen.strokes.length >= 250) return;
            canvas.setPointerCapture(e.pointerId);
            active = { id: e.pointerId, color: pen.color, width: pen.width, points: [point(e)] };
            pen.strokes.push(active);
            draw();
        };
        canvas.onpointermove = (e) => {
            if (active?.id !== e.pointerId) return;
            const pts = active.points;
            if (pts.length >= 8192) return;
            ctx.lineCap = 'round';
            ctx.strokeStyle = active.color;
            ctx.lineWidth = active.width;
            ctx.beginPath();
            ctx.moveTo(...pts.at(-1));
            pts.push(point(e));
            ctx.lineTo(...pts.at(-1));
            ctx.stroke();
        };
        canvas.onlostpointercapture = () => (active = null);
        draw();
        append(
            p(
                'Sign inside the box, import a scan, or add a typed signature. Use signatures you are authorized to place.',
            ),
            canvas,
            pair(
                btn('Undo stroke', () => {
                    pen.strokes.pop();
                    draw();
                }),
                btn('Clear pad', () => {
                    pen.strokes = [];
                    draw();
                }),
            ),
            field('Ink color', pen.color, (v) => (pen.color = v), { type: 'color' }),
            range('Pen width', pen.width, (v) => (pen.width = v), 2, 24),
            btn(
                'Place signature',
                () => {
                    const c = trimInk(canvas);
                    pen.strokes = [];
                    insertImage(c, true);
                },
                'main',
            ),
            btn('Type a signature', () => newText('Signature', 'great-vibes', 65)),
            btn('Upload signature', () => {
                const input = node('input');
                input.type = 'file';
                input.accept = allowedImages;
                input.onchange = () => {
                    if (input.files[0]) upload(input.files[0], null, true);
                };
                input.click();
            }),
            title('Clean up a scan'),
        );
        const e = el();
        if (!e || e.type !== 'image' || e.locked || extras.size) {
            append(
                p('Select one unlocked image or upload a signature to remove paper and strengthen the ink.'),
            );
            return;
        }
        append(
            range('Paper threshold', pen.cutoff, (v) => (pen.cutoff = v), 35, 255),
            range('Ink strength (%)', pen.strength, (v) => (pen.strength = v), 25, 400),
            field('Use pen color', pen.recolor, (v) => (pen.recolor = v), { type: 'checkbox' }),
            field('Light ink on dark paper', pen.reverse, (v) => (pen.reverse = v), { type: 'checkbox' }),
            field('Trim transparent edges', pen.trim, (v) => (pen.trim = v), { type: 'checkbox' }),
            btn('Remove paper & enhance', () => cleanInk(e), 'main'),
            glow(btn('AI isolate ink · 4.6 MB', () => mask(false, true))),
            p(
                'For fine handwriting try Remove paper first. AI isolation may miss delicate strokes. The shared AI runtime adds about 12 MB.',
            ),
            btn('Restore signature', () =>
                edit(
                    () => {
                        e.asset = e.original;
                        if (e.sourceWidth) {
                            e.w = e.sourceWidth;
                            e.h = e.sourceHeight;
                        }
                    },
                    null,
                    true,
                ),
            ),
        );
    }
    function trimInk(c) {
        const { width: w, height: h } = c,
            data = c.getContext('2d').getImageData(0, 0, w, h).data;
        let l = w,
            r = -1,
            t = h,
            b = -1;
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++)
                if (data[(y * w + x) * 4 + 3] > 12) {
                    l = Math.min(l, x);
                    r = Math.max(r, x);
                    t = Math.min(t, y);
                    b = Math.max(b, y);
                }
        if (r < l) throw Error('No visible ink. Draw a signature or adjust the paper threshold.');
        const out = R.canvas(r - l + 9, b - t + 9);
        out.getContext('2d').drawImage(c, 4 - l, 4 - t);
        return out;
    }
    function enhanceInk(e, c) {
        const ctx = c.getContext('2d'),
            im = ctx.getImageData(0, 0, c.width, c.height),
            d = im.data,
            color = [1, 3, 5].map((k) => parseInt(pen.color.slice(k, k + 2), 16));
        let count = 0;
        for (let i = 0; i < d.length; i += 4) {
            const light = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2],
                v = pen.reverse ? 255 - light : light;
            const alpha = Math.min(1, Math.max(0, (((pen.cutoff - v) / pen.cutoff) * pen.strength) / 100));
            d[i + 3] *= alpha;
            if (d[i + 3] > 12) count++;
            if (pen.recolor) for (let j = 0; j < 3; j++) d[i + j] = color[j];
        }
        if (!count) throw Error('No ink isolated. Adjust the threshold or try without AI.');
        ctx.putImageData(im, 0, 0);
        const out = pen.trim ? trimInk(c) : c;
        edit(
            () => {
                e.sourceWidth ??= e.w;
                e.sourceHeight ??= e.h;
                const scale = Math.min(e.sourceWidth / out.width, e.sourceHeight / out.height);
                e.w = out.width * scale;
                e.h = out.height * scale;
                e.asset = storeImage(out);
                e.cover = false;
                e.mask = 'Rectangle';
                e.zoom = 100;
                e.panX = e.panY = 0;
            },
            null,
            true,
        );
    }
    function cleanInk(e) {
        task('Separating ink…', async (j) => {
            const img = await R.image(doc.assets[e.original]),
                c = R.canvas(img.width, img.height);
            c.getContext('2d').drawImage(img, 0, 0);
            if (!j.cancelled) enhanceInk(e, c);
        });
    }
    function insertImage(c, signature, logoLayer = false) {
        const id = storeImage(c),
            size = Math.min((signature ? 260 : 375) / c.width, (H() * 0.35) / c.height);
        add({
            type: 'image',
            asset: id,
            original: id,
            signature: !!signature,
            logoLayer,
            x: signature ? 865 : 600,
            y: H() * (signature ? 0.75 : 0.5),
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
    }
    function upload(f, qrTarget, signature = false, logo = false) {
        task('Reading image…', async (j) => {
            if (f.size > 25e6) throw Error('Choose an image up to 25 MB.');
            const b =
                f.type === 'image/svg+xml' || /\.svg$/i.test(f.name)
                    ? await svgImage(sanitizeSvg(await f.text()))
                    : await createImageBitmap(f);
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
                insertImage(c, signature, logo || (!signature && /logo|logotype|brandmark/i.test(f.name)));
            } finally {
                b.close();
            }
        });
    }
    function mask(portrait, signature = false) {
        if (!prefs.active) throw Error('Enable AI tools in View first.');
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
            if (signature) return enhanceInk(e, output);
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
            if (e.type === 'qr' && qrWarning(e))
                problems.add('QR contrast may be low. Use darker ink and a light background.');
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
        if (pdf) {
            if (sheets.length > 1)
                left.append(
                    field('Include every page', false, () => {}, { type: 'checkbox', id: 'allSheets' }),
                );
            left.append(
                field('PDF open password (optional)', '', () => {}, {
                    type: 'password',
                    id: 'pdfSecret',
                    maxLength: 100,
                }),
                p(
                    'Blank leaves it unlocked. Passwords are not included in projects or drafts. Enter again after changing export settings.',
                ),
            );
            $('pdfSecret').autocomplete = 'new-password';
        }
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
                bundle = isPDF && $('allSheets')?.checked ? pages() : [doc],
                jobs = bundle.flatMap((v) =>
                    (batch ? v.rows : [v.rows[v.indexRow]]).map((r, i) => [
                        v,
                        {
                            course: v.course,
                            date: v.date,
                            ...r,
                            number: String(1 + (batch ? i : v.indexRow)),
                        },
                    ]),
                ),
                count = jobs.length,
                password = $('pdfSecret')?.value || '';
            if (password && new TextEncoder().encode(password).length > 127)
                throw Error('Use a password up to 127 UTF-8 bytes.');
            if (count > 500)
                throw Error('Export up to 500 pages per PDF. Reduce your page or recipient count.');
            const pixels = doc.mw * doc.mh * (dpi / 25.4) ** 2;
            if (!isPDF && format !== 'SVG' && pixels > 42000000)
                throw Error('Choose a lower resolution for this paper size (42 MP per image).');
            if (isPDF) await script('../csv-to-pdf/vendor/pdfkit.standalone.js');
            else if (batch) await script('../qr-generator/vendor/jszip/jszip.min.js');
            const pdf = isPDF ? R.pdf(format === 'CMYK PDF', password) : null,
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
                const [v, r] = jobs[i],
                    scene = await R.build(v, r, (scale * v.mw) / doc.mw, cache);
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
    // Use the painted text extents so unused space in a wide text box
    // doesn't steal a click from the shapes beneath it.
    let textBounds = new WeakMap();
    function pickBox(e, i) {
        if (e.type !== 'text') return e;
        let b = textBounds.get(e);
        if (!b) {
            const g = $('drawing').querySelector('g[data-item="' + i + '"]');
            b = g?.getBBox();
            if (!b?.width || !b?.height) return e;
            textBounds.set(e, b);
        }
        const [x, y] = local({ angle: -e.angle }, b.x + b.width / 2, b.y + b.height / 2);
        return { ...e, x: e.x + x, y: e.y + y, w: b.width, h: b.height };
    }
    const isFrame = (e) => e.kind === 'Frame' || !!D.ornaments.get(e.kind)?.frame;
    const isRule = (e) =>
        /^(Line|Divider|Rule|Tiled divider \d+|Straight line · Plain|Vertical line · Plain)$/i.test(e.kind) ||
        (e.type === 'shape' && !isFrame(e) && Math.min(e.w, e.h) <= 5);
    function edgeWidth(e) {
        return D.ornaments.get(e.kind)?.frame ? Math.min(e.w, e.h) * 0.058 : Math.max(2, (e.stroke || 3) / 2);
    }
    function hits(x, y, includeLocked = false) {
        const matches = [],
            pad = (5 * 1200) / Math.max(page.clientWidth, 1);
        for (let i = doc.items.length - 1; i >= 0; i--) {
            const e = doc.items[i];
            if (e.hidden || (!includeLocked && e.locked)) continue;
            const box = pickBox(e, i);
            const [u, v] = local(box, x - box.x, y - box.y),
                dx = box.w / 2 - Math.abs(u),
                dy = box.h / 2 - Math.abs(v),
                d = Math.min(dx, dy);
            const gap = isFrame(e) ? Math.max(-d, d - edgeWidth(e), 0) : Math.max(0, -d);
            if (gap <= (isFrame(e) || isRule(e) ? pad : Math.min(3, pad))) matches.push({ i, gap });
        }
        return matches.sort((a, b) => a.gap - b.gap).map((m) => m.i);
    }
    function hit(x, y, includeLocked = false) {
        return hits(x, y, includeLocked)[0] ?? -1;
    }
    // Separating axes for the page-aligned marquee and the rotated layer.
    // An empty frame interior must not intercept a drag over the copy inside it.
    function boxMatches(item, l, t, r, b, enclose) {
        const a = (item.angle * Math.PI) / 180,
            c = Math.abs(Math.cos(a)),
            s = Math.abs(Math.sin(a)),
            w = item.w / 2,
            h = item.h / 2,
            x = (l + r) / 2 - item.x,
            y = (t + b) / 2 - item.y,
            [u, v] = local(item, x, y),
            rw = (r - l) / 2 + 1,
            rh = (b - t) / 2 + 1;
        if (enclose) return Math.abs(x) + w * c + h * s <= rw && Math.abs(y) + w * s + h * c <= rh;
        const du = rw * c + rh * s,
            dv = rw * s + rh * c;
        if (
            Math.abs(x) > rw + w * c + h * s ||
            Math.abs(y) > rh + w * s + h * c ||
            Math.abs(u) > w + du ||
            Math.abs(v) > h + dv
        )
            return false;
        return (
            !isFrame(item) ||
            Math.abs(u) + du >= w - edgeWidth(item) ||
            Math.abs(v) + dv >= h - edgeWidth(item)
        );
    }
    function groupAction(mode) {
        const layers = members();
        if (!layers.length) return;
        if (mode === 'copy' && doc.items.length + layers.length > 180) throw Error('Maximum 180 layers.');
        edit(
            () => {
                if (mode === 'copy') {
                    const group = crypto.randomUUID();
                    const list = doc.items
                        .filter((e) => layers.includes(e))
                        .map((e) => ({ ...e, x: e.x + 18, y: e.y + 18, group: e.group ? group : undefined }));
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
    let interaction = 'Edit',
        clip = null,
        cropping = false;
    const modes = choice(
        'Interaction',
        interaction,
        (v) => setMode(v),
        ['Edit', 'Select', 'Pan', 'View only'],
        'interaction',
    );
    let containOnly = false;
    const controls = node('div', '', 'modeTools');
    controls.append(
        modes,
        btn('Pages', () => open('Pages')),
        btn('Import design', () => designFile.click()),
    );
    ui.querySelector('.top').after(controls);
    function setMode(v) {
        if (job || drag) return;
        interaction = v;
        $('interaction').value = v;
        placement = false;
        cropping = false;
        const readonly = v === 'View only';
        hand = v === 'Pan';
        syncHelper();
        if (readonly) stopRecord(true);
        if ($('pan')) $('pan').setAttribute('aria-pressed', hand);
        if (readonly) {
            choose(-1);
            open('Export');
        }
        ui.classList.toggle('readOnly', readonly);
        for (const n of [
            right,
            quick,
            ...all('[data-tool]'),
            $('clear'),
            $('undo'),
            $('redo'),
            $('project'),
            controls.children[1],
            controls.children[2],
        ])
            n.inert = readonly;
        cursor();
        hideMenu();
    }
    function setGroup(on) {
        const list = members();
        if (!list.length) return;
        const id = crypto.randomUUID();
        edit(
            () => {
                for (const t of list) {
                    if (on) t.group = id;
                    else delete t.group;
                }
            },
            null,
            true,
        );
    }
    function selectionLock() {
        const list = el()?.locked
            ? doc.items.filter((t) => t === el() || (el().group && t.group === el().group))
            : members();
        const locked = !el()?.locked;
        edit(
            () => {
                list.forEach((t) => (t.locked = locked));
                extras.clear();
            },
            null,
            true,
        );
    }
    function copySelection() {
        const layers = members();
        clip = { items: doc.items.filter((t) => layers.includes(t)).map((t) => ({ ...t })), assets: {} };
        for (const t of layers)
            for (const id of [t.asset, t.original, t.logo]) if (id) clip.assets[id] = doc.assets[id];
        msg('Copied ' + layers.length + ' layers in the editor.');
    }
    function pasteSelection() {
        if (!clip?.items.length || doc.items.length + clip.items.length > 180)
            return msg('Check the clipboard and layer count.', true);
        edit(
            () => {
                Object.assign(doc.assets, clip.assets);
                const group = crypto.randomUUID();
                const list = clip.items.map((e) => ({
                    ...e,
                    x: clamp(e.x + 18, 0, 1200),
                    y: clamp(e.y + 18, 0, H()),
                    group: e.group ? group : undefined,
                }));
                doc.items.push(...list);
                selected = doc.items.length - 1;
                extras = new Set(list.slice(0, -1));
            },
            null,
            true,
        );
    }
    function setSelection(layers) {
        const [first, ...rest] = layers;
        selected = doc.items.indexOf(first);
        extras = new Set(rest);
        editing = null;
        cropping = false;
        outline();
        properties();
        if (tab === 'Layers' || tab === 'Signatures') options();
        showAdvice();
    }
    function selectAll() {
        const list = doc.items.filter((t) => !t.locked && !t.hidden);
        setSelection(list.reverse());
    }
    const menu = node('div', '', 'editMenu');
    menu.hidden = true;
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Canvas actions');
    ui.querySelector('.studio').append(menu);
    function hideMenu() {
        menu.hidden = true;
    }
    document.addEventListener(
        'pointerdown',
        (e) => {
            if (!menu.contains(e.target)) hideMenu();
        },
        true,
    );
    window.addEventListener('resize', hideMenu);
    window.addEventListener(
        'scroll',
        (e) => {
            if (!menu.contains(e.target)) hideMenu();
        },
        true,
    );
    menu.onkeydown = (e) => {
        if (e.key === 'Escape') {
            e.stopPropagation();
            hideMenu();
            page.focus();
        }
        const entries = [...menu.querySelectorAll('button')];
        if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
            e.preventDefault();
            e.stopPropagation();
            entries[
                (entries.indexOf(document.activeElement) +
                    (e.key === 'ArrowDown' ? 1 : -1) +
                    entries.length) %
                    entries.length
            ].focus();
        }
    };
    function context(x, y, outside = false, field = null) {
        menu.setAttribute('aria-label', outside ? 'Workspace actions' : 'Canvas actions');
        menu.replaceChildren();
        function action(label, fn) {
            const b = btn(label, () => {
                hideMenu();
                return fn();
            });
            b.setAttribute('role', 'menuitem');
            menu.append(b);
        }
        const obj = outside ? null : el(),
            count = members().length;
        menu.append(
            node(
                'strong',
                interaction === 'View only'
                    ? 'View only'
                    : outside
                      ? 'Workspace'
                      : count > 1
                        ? count + ' layers'
                        : obj?.kind || obj?.type || 'Page',
            ),
        );
        if (interaction === 'View only') action('Return to editing', () => setMode('Edit'));
        else {
            if (outside) {
                if (field) {
                    action('Select field text', () => {
                        field.focus();
                        field.select();
                    });
                    action('Copy text', () =>
                        navigator.clipboard.writeText(
                            field.value.slice(field.selectionStart, field.selectionEnd) || field.value,
                        ),
                    );
                    action('Paste text', async () => {
                        if (!field.readOnly && !field.disabled) {
                            const text = await navigator.clipboard.readText();
                            field.focus();
                            field.setRangeText(text, field.selectionStart, field.selectionEnd, 'end');
                            field.dispatchEvent(new Event('input', { bubbles: true }));
                        }
                    });
                }
                action('Browse designs', browse);
                action('Select multiple', () => setMode('Select'));
                action('Edit mode', () => setMode('Edit'));
                action('View only', () => setMode('View only'));
                action('Pan mode', () => setMode('Pan'));
                action('New page', () => sheetNew(false));
                action('Duplicate page', () => sheetNew(true));
                action('Signatures', () => open('Signatures'));
                action('Import design', () => designFile.click());
                action('Zoom in', () => zoomBy(1.25));
                action('Zoom out', () => zoomBy(0.8));
                action('Toggle grid', () => $('grid').click());
            } else if (obj?.locked) action('Unlock', selectionLock);
            else if (obj) {
                if (count > 1) {
                    action('Group selection', () => setGroup(true));
                    action('Ungroup', () => setGroup(false));
                    action('Align left', () => groupAction('minX'));
                    action('Align centers', () => groupAction('centerX'));
                    action('Distribute across', () => groupAction('spaceX'));
                    action('Distribute down', () => groupAction('spaceY'));
                    action('Align top', () => groupAction('minY'));
                    action('Align bottom', () => groupAction('maxY'));
                } else {
                    if (obj.type === 'text') action('Edit text', () => $('copy')?.select());
                    if (obj.type === 'image') action('Enhance signature', () => open('Signatures'));
                    if (obj.type === 'image') action('Crop image', () => startCrop(obj));
                    if (obj.type === 'shape')
                        action('Crop element', () => {
                            right.querySelector('.cropTools').open = true;
                            right.querySelector('.cropTools').scrollIntoView({ block: 'nearest' });
                        });
                    if (obj.type === 'qr') action('QR settings', () => open('QR codes'));
                    action('Bring forward', () => move(1));
                    action('Send backward', () => move(-1));
                    action('Bring to front', () => move(180));
                    action('Send to back', () => move(-180));
                    action('Center on page', () =>
                        edit(
                            () => {
                                obj.x = 600;
                                obj.y = H() / 2;
                            },
                            null,
                            true,
                        ),
                    );
                    action('Rotate 90°', () => props(obj, 'angle', (obj.angle + 90) % 360, true));
                }
                action('Increase size 10%', () => scaleSelection(1.1));
                action('Decrease size 10%', () => scaleSelection(0.9));
                action('Copy', copySelection);
                action('Duplicate', duplicate);
                action('Lock', selectionLock);
                action('Delete', remove);
            } else {
                action('Page size & color', () => open('Page'));
                action('New page', () => sheetNew(false));
                action('Duplicate page', () => sheetNew(true));
                action('Add text', () => newText('Edit this text'));
                action('Add image', () => $('upload').click());
                action('Place QR', () => open('QR codes'));
                action('Templates', () => open('Templates'));
                action('Select all', selectAll);
            }
            if (clip) action('Paste', pasteSelection);
            action('Layers', () => open('Layers'));
            action('PhotoZone AI', () => open('Assistant'));
            action('Undo', () => restore(undo, redo));
            action('Redo', () => restore(redo, undo));
        }
        action('Fit page', resetCamera);
        action('Export', () => open('Export'));
        menu.hidden = false;
        menu.style.left = clamp(x, 4, innerWidth - menu.offsetWidth - 5) + 'px';
        menu.style.top = clamp(y, 5, innerHeight - menu.offsetHeight - 5) + 'px';
        menu.querySelector('button').focus({ preventScroll: true });
    }
    document.addEventListener(
        'contextmenu',
        (e) => {
            e.preventDefault();
            if (job || drag || !doc || menu.contains(e.target)) return;
            if (page.contains(e.target)) {
                if (interaction !== 'View only') {
                    const i = hit(...point(e), true);
                    if (i < 0 || !members().includes(doc.items[i])) choose(i);
                }
                context(e.clientX, e.clientY);
                return;
            }
            const field = e.target.closest('textarea,input[type="text"],input[type="search"]');
            context(e.clientX, e.clientY, true, field);
        },
        true,
    );
    function startCrop(e) {
        setMode('Edit');
        cropping = true;
        edit(
            () => {
                e.cover = true;
            },
            null,
            true,
        );
        msg(
            'Drag the picture inside its frame. Use Zoom and the frame handles to crop. Press Escape to finish.',
        );
    }
    const marquee = node('div', '', 'marquee');
    marquee.hidden = true;
    page.append(marquee);
    function selectBox(x, y) {
        const l = Math.min(x, drag.x),
            r = Math.max(x, drag.x),
            t = Math.min(y, drag.y),
            b = Math.max(y, drag.y);
        marquee.hidden = false;
        Object.assign(
            marquee.style,
            boxStyle({ x: (l + r) / 2, y: (b + t) / 2, w: r - l, h: b - t, angle: 0 }),
        );
        const chosen = new Set(drag.keep),
            groups = new Set();
        for (const [index, item] of doc.items.entries()) {
            if (item.locked || item.hidden) continue;
            if (boxMatches(pickBox(item, index), l, t, r, b, drag.enclose)) {
                chosen.add(item);
                if (item.group) groups.add(item.group);
            }
        }
        for (const item of doc.items)
            if (!item.locked && !item.hidden && groups.has(item.group)) chosen.add(item);
        const [first, ...rest] = chosen;
        selected = doc.items.indexOf(first);
        extras = new Set(rest);
        outline();
    }
    function toggleMember(item) {
        const group = item.group
                ? doc.items.filter((o) => o.group === item.group && !o.locked && !o.hidden)
                : [item],
            next = new Set(members()),
            remove = next.has(item);
        for (const v of group)
            if (remove) next.delete(v);
            else next.add(v);
        setSelection([...next]);
    }
    page.onpointerdown = (e) => {
        if (interaction === 'View only' || interaction === 'Pan') return;
        if (e.button !== 0 || drag || job || !doc) return;
        page.focus({ preventScroll: true });
        const [x, y] = point(e);
        if (placement) {
            placement = false;
            cursor();
            const size = Math.min(1200, H()) * 0.16;
            add(D.qr(clamp(x, size / 2, 1200 - size / 2), clamp(y, size / 2, H() - size / 2), size));
            msg('QR added for every recipient. Keep the surrounding area light and clear.');
            return;
        }
        const handle = e.shiftKey && interaction === 'Select' ? null : e.target.dataset.handle;
        if (!handle) {
            const stack = hits(x, y);
            const i = (e.altKey ? stack[(stack.indexOf(selected) + 1) % stack.length] : stack[0]) ?? -1,
                item = doc.items[i];
            if (e.altKey && item) {
                if (e.shiftKey) toggleMember(item);
                else choose(i);
                return;
            }
            if (!item || interaction === 'Select') {
                drag = {
                    id: e.pointerId,
                    x,
                    y,
                    box: true,
                    enclose: containOnly !== e.altKey,
                    index: i,
                    add: e.shiftKey,
                    keep: e.shiftKey ? members() : [],
                };
                page.setPointerCapture(e.pointerId);
                return;
            }
            if (e.shiftKey) {
                toggleMember(item);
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
            initial: extras.size ? bounds(members()) : { ...el() },
            handle,
            sx: +e.target.dataset.x,
            sy: +e.target.dataset.y,
            sources: scaledSources(members()),
        };
        page.setPointerCapture(e.pointerId);
    };
    page.onpointermove = (e) => {
        if (!doc) return;
        const [x, y] = point(e);
        if (!drag) {
            if (!placement && !hand && !space)
                page.style.cursor =
                    interaction === 'View only'
                        ? 'default'
                        : interaction === 'Select'
                          ? 'crosshair'
                          : hit(x, y) >= 0
                            ? 'move'
                            : 'crosshair';
            return;
        }
        if (e.pointerId !== drag.id) return;
        if (drag.box) {
            if (drag.moved || (Math.hypot(x - drag.x, y - drag.y) * page.clientWidth) / 1200 > 3) {
                drag.moved = true;
                selectBox(x, y);
            }
            return;
        }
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
        if (cropping && item.type === 'image' && !drag.handle) {
            const [u, v] = local(item, dx, dy);
            item.panX = clamp(d.panX + (u / item.w) * 100, -100, 100);
            item.panY = clamp(d.panY + (v / item.h) * 100, -100, 100);
            changed();
            return;
        }
        if (drag.handle === 'rotate') {
            const ang =
                ((Math.atan2(y - d.y, x - d.x) - Math.atan2(drag.y - d.y, drag.x - d.x)) * 180) / Math.PI;
            const step = e.shiftKey ? 15 : 0.1,
                rotation = Math.round((ang + d.angle) / step) * step - d.angle;
            transformLayers(drag.sources, d, 1, d.x, d.y, rotation);
            msg('Rotation · ' + (d.angle + rotation).toFixed(1) + '°');
        } else if (drag.handle) {
            const [a, b] = local(d, dx, dy),
                { sx, sy } = drag,
                mult = e.altKey ? 2 : 1;
            let w = d.w,
                h = d.h;
            if (drag.sources.length > 1 || d.type === 'qr' || (sx && sy ? !e.shiftKey : e.shiftKey)) {
                // Project the pointer onto the handle's diagonal in object coordinates.
                const vx = sx * d.w,
                    vy = sy * d.h;
                const z = limitScale(
                    drag.sources,
                    d,
                    1 + (mult * (vx * a + vy * b)) / (vx * vx + vy * vy),
                    H(),
                );
                const [u, v] = local({ angle: -d.angle }, vx / 2, vy / 2);
                transformLayers(drag.sources, d, z, d.x - (e.altKey ? 0 : u), d.y - (e.altKey ? 0 : v));
                w *= z;
                h *= z;
            } else {
                w = sx ? clamp(d.w + sx * a * mult, Math.min(d.w, 1), 2400) : d.w;
                h = sy ? clamp(d.h + sy * b * mult, Math.min(d.h, 0.2), H() * 2) : d.h;
                const [u, v] = local({ angle: -d.angle }, (sx * (w - d.w)) / 2, (sy * (h - d.h)) / 2);
                Object.assign(item, { w, h, x: d.x + (e.altKey ? 0 : u), y: d.y + (e.altKey ? 0 : v) });
            }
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
            for (const g of $('drawing').querySelectorAll('[data-item="' + doc.items.indexOf(item) + '"]'))
                g.setAttribute(
                    'transform',
                    'translate(' + item.x + ' ' + item.y + ') rotate(' + item.angle + ')',
                );
        }
        if (drag.handle && drag.handle !== 'rotate') render();
    };
    function finish(e) {
        if (!drag || drag.id !== e.pointerId) return;
        if (drag.box) {
            const d = drag;
            drag = null;
            marquee.hidden = true;
            if (e.type === 'pointercancel') {
                choose(-1);
                return;
            }
            if (!d.moved) {
                if (d.add && d.index >= 0) toggleMember(doc.items[d.index]);
                else choose(d.index);
            } else {
                cropping = false;
                properties();
                if (tab === 'Layers') options();
                msg(members().length + ' layers selected · Ctrl/Cmd+G to group');
            }
            return;
        }
        if (e.type === 'pointercancel' && drag.moved) {
            drag = null;
            restore(undo, redo);
            guides.forEach((g) => (g.hidden = true));
            return;
        }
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
        if (k === 'escape' && mic) {
            stopRecord(true);
            msg('Recording discarded.');
            return;
        }
        if (k === 'escape' && !view.hidden) {
            view.hidden = true;
            access.setAttribute('aria-expanded', 'false');
            access.focus();
            return;
        }
        if (k === 'escape') {
            cropping = false;
            hideMenu();
            placement = false;
            page.style.cursor = '';
            choose(-1);
            msg();
        }
        if (interaction === 'View only') return;
        if (k === 'contextmenu' || (k === 'f10' && e.shiftKey)) {
            e.preventDefault();
            const b = page.getBoundingClientRect();
            context(b.left + b.width / 2, b.top + b.height / 2);
            return;
        }
        if (e.ctrlKey || e.metaKey) {
            if (['a', 'c', 'v', 'g'].includes(k)) {
                e.preventDefault();
                if (k === 'a') selectAll();
                if (k === 'c') copySelection();
                if (k === 'v') pasteSelection();
                if (k === 'g') setGroup(!e.shiftKey);
                return;
            }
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
            new Blob([JSON.stringify({ version: 'PZCert1', doc: book() })], { type: 'application/json' }),
            'certificate-project.json',
        );
    };
    function replace(value, swapping = false) {
        if (!swapping) {
            sheets = value.sheets || [null];
            sheetIndex = value.sheetIndex || 0;
            delete value.sheets;
            delete value.sheetIndex;
        }
        cropping = false;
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
                if (interaction === 'View only') return;
                if (k === 'upload') return upload(file);
                if (file.size > (k === 'csv' ? 1e6 : 80e6)) throw Error('Choose a smaller file.');
                const text = await file.text();
                if (k === 'csv') applyRows(text);
                else {
                    const data = JSON.parse(text);
                    if (data.version !== 'PZCert1') throw Error('Choose a Certificate Maker JSON project.');
                    validateBook(data.doc);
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
        if (f && doc && !job && interaction !== 'View only') upload(f);
    };
    async function clear() {
        pen.strokes = [];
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
    const voiceKey = 'pz-studio-help-v1';
    const prefs = {
        visible: true,
        active: true,
        tips: 'All',
        voice: 'tiny',
        auto: true,
        pause: 3.4,
        gate: 'Normal',
    };
    try {
        Object.assign(prefs, JSON.parse(localStorage.getItem(voiceKey)));
    } catch {}

    let mic = null,
        speechWorker = null;
    function storePrefs() {
        try {
            localStorage.setItem(voiceKey, JSON.stringify(prefs));
        } catch {}
    }
    const helper = node('aside', '', 'floatingAI'),
        pop = node('div', '', 'helpPanel');
    const chip = glow(
        btn('PhotoZone AI', () => {
            if (pop.hidden) openReview();
            else hideAssistant();
        }),
    );
    chip.setAttribute('aria-expanded', 'false');
    pop.hidden = true;
    helper.append(chip, pop);
    viewport.append(helper);
    helper.onpointerdown = (e) => e.stopPropagation();
    helper.oncontextmenu = (e) => e.stopPropagation();
    helper.ondblclick = (e) => e.stopPropagation();
    helper.onwheel = (e) => e.stopPropagation();
    function hideAssistant() {
        automatic = false;
        pop.hidden = true;
        chip.setAttribute('aria-expanded', 'false');
    }
    function syncHelper() {
        helper.hidden = !prefs.active || !prefs.visible || interaction === 'View only';
        if (helper.hidden) hideAssistant();
        else scheduleReview();
    }
    function endSpeech() {
        speechWorker?.terminate();
        speechWorker = null;
    }
    async function updateDevices() {
        const select = $('voiceInput');
        if (!select || !navigator.mediaDevices?.enumerateDevices) return;
        try {
            const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
                (d) => d.kind === 'audioinput' && d.deviceId,
            );
            select.replaceChildren(
                new Option('Default microphone', ''),
                ...devices.map((d, i) => new Option(d.label || 'Input ' + (i + 1), d.deviceId)),
            );
            select.value = devices.some((d) => d.deviceId === prefs.device) ? prefs.device : '';
        } catch {}
    }
    function settings() {
        setTimeout(updateDevices);
        const panel = node('details', '', 'aiPreferences');
        panel.append(
            node('summary', 'PhotoZone AI settings'),
            field(
                'Enable AI tools',
                prefs.active,
                (v) => {
                    prefs.active = v;
                    if (!v) {
                        stopRecord(true);
                        stopPlanner();
                        endSpeech();
                    }
                    storePrefs();
                    syncHelper();
                    if (tab === 'Assistant') options();
                },
                { type: 'checkbox' },
            ),
            field(
                'Show floating assistant',
                prefs.visible,
                (v) => {
                    prefs.visible = v;
                    storePrefs();
                    syncHelper();
                    fit();
                },
                { type: 'checkbox' },
            ),
            field(
                'Review layout after 6 seconds idle',
                prefs.review !== false,
                (v) => {
                    prefs.review = v;
                    storePrefs();
                    hideAssistant();
                    scheduleReview();
                },
                { type: 'checkbox' },
            ),
            choice(
                'Suggestion focus',
                prefs.tips,
                (v) => {
                    prefs.tips = v;
                    storePrefs();
                    if (!pop.hidden) showAdvice();
                },
                ['All', 'Layout', 'Print', 'Automation'],
            ),
            choice(
                'English voice model',
                prefs.voice,
                (v) => {
                    stopRecord(true);
                    endSpeech();
                    prefs.voice = v;
                    storePrefs();
                },
                [
                    ['tiny', 'Whisper Tiny · ~42 MB'],
                    ['base', 'Whisper Base · ~78 MB'],
                ],
            ),
            p(
                'English recognition runs locally after the model and a shared ~23 MB runtime download. Only the transcript can enter command history.',
            ),
            choice(
                'Microphone',
                prefs.device || '',
                (v) => {
                    stopRecord();
                    prefs.device = v;
                    storePrefs();
                },
                [['', 'Default microphone']],
                'voiceInput',
            ),
            field(
                'Use unprocessed input',
                !!prefs.rawSound,
                (v) => {
                    stopRecord();
                    prefs.rawSound = v;
                    storePrefs();
                },
                { type: 'checkbox' },
            ),
            p(
                'If speech sounds clipped, try unprocessed input. After changing the device or audio processing, click Speak again.',
            ),
            field(
                'Use Qwen for unrecognized requests (~542 MB)',
                !!prefs.planVoice,
                (v) => {
                    prefs.planVoice = v;
                    storePrefs();
                },
                { type: 'checkbox' },
            ),
            field(
                'Apply validated voice edits immediately',
                prefs.auto,
                (v) => {
                    prefs.auto = v;
                    storePrefs();
                },
                { type: 'checkbox' },
            ),
            range(
                'Silence between commands (seconds)',
                prefs.pause,
                (v) => {
                    prefs.pause = v;
                    tuning();
                    storePrefs();
                },
                3,
                4,
                0.1,
            ),
            choice(
                'Microphone sensitivity',
                prefs.gate,
                (v) => {
                    prefs.gate = v;
                    tuning();
                    storePrefs();
                },
                ['Sensitive', 'Normal', 'Noisy'],
            ),
            p(
                'Speak continuously with a short pause between edits. Stop listening or press Escape to release the microphone. Deletions require review.',
            ),
            btn('Unload voice and text models', () => {
                stopRecord();
                endSpeech();
                stopPlanner();
                msg('Model workers released.');
            }),
            btn('Clear local AI caches', async () => {
                endSpeech();
                stopPlanner();
                await Promise.all(
                    ['pz-speech-v1', 'pz-writer-v1', 'pz-cert-weights-v1'].map((k) => caches.delete(k)),
                );
                msg('Cleared editor model caches.');
            }),
        );
        return panel;
    }
    view.append(settings());
    let reviewTimer,
        automatic = false,
        previousFinding = '',
        reviewPage;
    const ignoredFindings = new Set();
    function reviewKey(r) {
        const e = doc.items[r.i];
        return JSON.stringify([r.key, r.message, e?.x, e?.y, e?.angle, e?.w, e?.h]);
    }
    function findings() {
        if (reviewPage !== doc) {
            ignoredFindings.clear();
            reviewPage = doc;
            previousFinding = '';
        }
        return certificateReview(doc, { box: pickBox, isFrame, isRule, selected }).filter(
            (r) => prefs.tips === 'All' || prefs.tips === r.category,
        );
    }
    function scheduleReview(ev) {
        if (ev && helper.contains(ev.target)) return;
        clearTimeout(reviewTimer);
        if (automatic && !pop.hidden && ev?.type !== 'pointermove') hideAssistant();
        if (!doc || helper.hidden || prefs.review === false || document.hidden) return;
        reviewTimer = setTimeout(() => {
            if (!doc || helper.hidden || document.hidden || !pop.hidden || interaction === 'View only')
                return;
            if (drag || job || mic?.busy || (meter.textContent === 'Hearing speech' && mic) || panning) {
                scheduleReview();
                return;
            }
            const finding = findings().find((v) => !ignoredFindings.has(reviewKey(v)));
            if (!finding || reviewKey(finding) === previousFinding) return;
            previousFinding = reviewKey(finding);
            automatic = true;
            pop.hidden = false;
            chip.setAttribute('aria-expanded', 'true');
            showAdvice([finding]);
        }, 6000);
    }
    function openReview() {
        if (helper.hidden) return;
        automatic = false;
        pop.hidden = false;
        chip.setAttribute('aria-expanded', 'true');
        showAdvice();
    }
    function showAdvice(list) {
        if (pop.hidden || !doc) return;
        const reports = list || findings(),
            compact = automatic && !!list;
        pop.classList.toggle('idleReview', compact);
        pop.replaceChildren();
        const top = line(title(compact ? 'Layout check' : 'PhotoZone AI'), btn('Close', hideAssistant));
        pop.append(top);
        if (!reports.length) pop.append(p('No issues found in the current checks.'));
        for (const finding of reports.slice(0, compact ? 1 : 8)) {
            const { i, label, key, message, action, patch } = finding,
                card = node('div', '', 'layoutFinding');
            const stamp = reviewKey(finding);
            card.append(node('strong', label), p(message));
            if (patch)
                card.append(
                    btn(
                        action,
                        () => {
                            const current = findings().find((r) => r.key === key && reviewKey(r) === stamp);
                            if (
                                !current?.patch ||
                                doc.items[i].locked ||
                                doc.items[i].group ||
                                job ||
                                drag ||
                                interaction === 'View only'
                            ) {
                                msg('The layout changed. Check again before applying.');
                                return openReview();
                            }
                            hideAssistant();
                            choose(i);
                            edit(() => Object.assign(doc.items[i], current.patch), null, true);
                            msg(label + ' updated. Undo to restore the previous position.');
                        },
                        'main',
                    ),
                );
            const row = line();
            if (i >= 0)
                row.append(
                    btn('Select', () => {
                        hideAssistant();
                        choose(i);
                    }),
                );
            else
                row.append(
                    btn('Recipients', () => {
                        hideAssistant();
                        open('Recipients');
                    }),
                );
            row.append(
                btn('Dismiss', () => {
                    ignoredFindings.add(stamp);
                    hideAssistant();
                    scheduleReview();
                }),
            );
            card.append(row);
            pop.append(card);
        }
        if (!compact) {
            pop.append(
                btn('Open AI workspace', () => {
                    hideAssistant();
                    open('Assistant');
                }),
                btn(mic ? 'Stop listening' : 'Voice command', () => {
                    hideAssistant();
                    voiceToggle();
                }),
                btn('Hide assistant', () => {
                    prefs.visible = false;
                    storePrefs();
                    syncHelper();
                    msg('Restore PhotoZone AI under View.');
                }),
            );
        }
    }
    pop.setAttribute('aria-live', 'polite');
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'keydown', 'input', 'wheel', 'scroll'])
        ui.addEventListener(type, scheduleReview, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => scheduleReview());
    syncHelper();
    // Segment on the audio thread so rendering a page cannot clip the next utterance.
    function stopRecord() {
        const r = mic;
        mic = null;
        if (r) {
            r.stream?.getTracks().forEach((t) => t.stop());
            r.node?.disconnect();
            r.ctx?.close().catch(() => {});
            r.queue.length = 0;
            endSpeech();
        }
        voiceButton.textContent = 'Speak';
        voiceButton.setAttribute('aria-pressed', 'false');
        voiceButton.classList.remove('listening');
        meter.hidden = true;
        level.hidden = true;
        level.value = 0;
    }
    function tuning() {
        mic?.node?.port.postMessage({
            pause: Math.round((+prefs.pause || 3.4) * 50),
            level: { Sensitive: 0.00038, Normal: 0.0012, Noisy: 0.009 }[prefs.gate] || 0.0012,
        });
    }
    function dispatchVoice(r) {
        if (r !== mic || !r.ready || !r.queue.length || r.busy) return;
        const samples = r.queue.shift();
        r.busy = true;
        meter.textContent = 'Listening · processing speech';
        speechWorker.postMessage({ root, model: prefs.voice, samples }, [samples.buffer]);
    }
    async function voiceToggle() {
        if (mic) {
            stopRecord();
            return;
        }
        if (!prefs.active || job || interaction === 'View only' || document.hidden)
            return msg('Enable AI tools in View and return to editing.', true);
        if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode)
            throw Error('Use a secure HTTPS browser with audio worklet support.');
        const r = (mic = { queue: [] });
        const failure = (error) => {
            if (r !== mic) return;
            stopRecord();
            fail(error);
        };
        try {
            voiceButton.textContent = 'Stop listening';
            voiceButton.setAttribute('aria-pressed', 'true');
            voiceButton.classList.add('listening');
            meter.hidden = false;
            meter.textContent = 'Requesting microphone';
            level.hidden = false;
            r.ctx = new AudioContext();
            await r.ctx.resume();
            if (mic !== r) return;
            r.stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: !prefs.rawSound,
                    noiseSuppression: !prefs.rawSound,
                    autoGainControl: !prefs.rawSound,
                    channelCount: 1,
                    ...(prefs.device ? { deviceId: { ideal: prefs.device } } : {}),
                },
            });
            if (mic !== r) {
                r.stream.getTracks().forEach((t) => t.stop());
                return;
            }
            const track = r.stream.getAudioTracks()[0];
            track.onended = () => failure(Error('Microphone disconnected.'));
            track.onmute = () => {
                if (r === mic) meter.textContent = 'Microphone muted';
            };
            track.onunmute = () => {
                if (r === mic) meter.textContent = 'Listening';
            };
            if (prefs.device && track.getSettings().deviceId !== prefs.device)
                msg('Selected input unavailable. Using ' + (track.label || 'the system default') + '.', true);
            const module = URL.createObjectURL(
                new Blob(['(' + voiceGate.toString() + ')()'], { type: 'text/javascript' }),
            );
            try {
                await r.ctx.audioWorklet.addModule(module);
            } finally {
                URL.revokeObjectURL(module);
            }
            if (r !== mic) return;
            r.node = new AudioWorkletNode(r.ctx, 'pz-gate');
            tuning();
            r.node.onprocessorerror = () => failure(Error('Audio capture interrupted.'));
            r.node.port.onmessage = ({ data }) => {
                if (r !== mic) return;
                if (data.level !== undefined) {
                    level.value = Math.min(1, Math.sqrt(data.level * 14));
                    r.silent = data.level < 0.00012 ? (r.silent || 0) + 1 : 0;
                    if (r.silent === 32)
                        msg(
                            'No microphone level. Select a different input in View → PhotoZone AI settings.',
                            true,
                        );
                    return;
                }
                if (data.quiet) {
                    meter.textContent = 'Listening';
                    return;
                }
                if (data.noisy) {
                    msg('Long or noisy signal. Try Noisy sensitivity and pause between commands.', true);
                    meter.textContent = 'Listening';
                    return;
                }
                if (data.talk) {
                    scheduleReview();
                    meter.textContent = 'Hearing speech';
                    return;
                }
                meter.textContent = r.ready ? 'Listening' : 'Preparing voice model';
                if (r.queue.length >= 5) {
                    msg('Voice queue full. Wait for current commands before speaking.', true);
                    return;
                }
                const samples = prepareSpeech(data.audio, data.rate);
                if (!samples) return;
                r.queue.push(samples);
                dispatchVoice(r);
            };
            r.source = r.ctx.createMediaStreamSource(r.stream);
            r.source.connect(r.node);
            updateDevices();
            r.node.connect(r.ctx.destination);
            meter.textContent = 'Preparing voice model';
            const url = URL.createObjectURL(
                new Blob(['(' + certificateSpeech.toString() + ')()'], { type: 'text/javascript' }),
            );
            try {
                speechWorker = new Worker(url, { type: 'module' });
            } finally {
                URL.revokeObjectURL(url);
            }
            speechWorker.onerror = (e) => failure(Error(e.message || 'Voice worker unavailable.'));
            speechWorker.onmessage = async ({ data }) => {
                if (mic !== r) return;
                if (data.error) return failure(Error(data.error));
                if (data.status) {
                    meter.textContent = data.status;
                    return;
                }
                if (data.ready) {
                    r.ready = true;
                    meter.textContent = 'Listening';
                    dispatchVoice(r);
                    return;
                }
                try {
                    const spoken = speechCommand(data.text);
                    if (!spoken) {
                        meter.textContent = 'Listening · noise ignored';
                        return;
                    }
                    while (mic === r && (job || drag)) await new Promise((res) => setTimeout(res, 100));
                    if (
                        mic === r &&
                        !document.hidden &&
                        data.text &&
                        prefs.active &&
                        interaction !== 'View only'
                    )
                        await voiceResult(spoken);
                } catch (e) {
                    fail(e);
                } finally {
                    r.busy = false;
                    if (mic === r && meter.textContent === 'Listening · processing speech')
                        meter.textContent = 'Listening';
                    dispatchVoice(r);
                }
            };
            speechWorker.postMessage({ root, model: prefs.voice });
        } catch (e) {
            failure(e);
        }
    }
    const voiceButton = btn('Speak', voiceToggle, 'voiceControl'),
        meter = node('span', '', 'voiceMeter');
    voiceButton.setAttribute('aria-pressed', 'false');
    meter.hidden = true;
    meter.setAttribute('role', 'status');
    voiceButton.title = 'Hands-free English commands · pause between edits · press Escape to stop';
    const level = node('meter', '', 'micLevel');
    level.setAttribute('aria-label', 'Microphone level');
    level.min = 0;
    level.max = 1;
    level.hidden = true;
    controls.append(voiceButton, level, meter);
    window.addEventListener('pagehide', () => {
        stopRecord();
        stopPlanner();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopRecord();
    });
    window.addEventListener(
        'keydown',
        (e) => {
            if (e.key === 'Escape' && mic) {
                e.preventDefault();
                e.stopImmediatePropagation();
                stopRecord();
                msg('Microphone off.');
            }
        },
        true,
    );
    function voiceResult(text) {
        const cmd = text;
        scheduleReview();
        const simple = {
            undo: () => $('undo').click(),
            redo: () => $('redo').click(),
            deselect: () => choose(-1),
            'group selection': () => {
                if (members().length > 1) setGroup(true);
            },
            ungroup: () => setGroup(false),
            'stop listening': stopRecord,
            'stop recording': stopRecord,
            group: () => setGroup(true),
            'duplicate selection': duplicate,
            'lock selection': selectionLock,
            'new page': () => sheetNew(false),
            'duplicate page': () => sheetNew(true),
            'show signatures': () => open('Signatures'),
            'show qr codes': () => open('QR codes'),
            'show assistant': () => open('Assistant'),
            'show uploads': () => open('Uploads'),
            'show recipients': () => open('Recipients'),
            'show text': () => open('Text'),
            'show pages': () => open('Pages'),
            'show export': () => open('Export'),
            'show grid': () => $('grid').click(),
            'pan mode': () => setMode('Pan'),
            'edit mode': () => setMode('Edit'),
            'select mode': () => setMode('Select'),
            'view only': () => setMode('View only'),
            'zoom in': () => zoomBy(1.25),
            'zoom out': () => zoomBy(0.8),
            'fit page': resetCamera,
            'zoom to fit': resetCamera,
            'show layers': () => open('Layers'),
            'next recipient': () => $('next').click(),
            'previous recipient': () => $('prev').click(),
            'show templates': () => open('Templates'),
            'show elements': () => open('Elements'),
            'review layout': () => openReview(),
            'check layout': () => openReview(),
            'straighten line': () => applyCommands('straighten line'),
            'check design': () => openReview(),
            'select all': selectAll,
        };
        const phrase = cmd
            .toLowerCase()
            .replace(/^please\s+/, '')
            .replace(/\s+/g, ' ')
            .trim();
        if (Object.hasOwn(simple, phrase)) return simple[phrase]();
        const pageNumber = phrase.match(/^(?:show|go to|switch to) page (\d+)$/);
        if (pageNumber && pages()[+pageNumber[1] - 1]) return visit(pages(), +pageNumber[1] - 1);
        const zoomLevel = phrase.match(/^zoom (?:to )?(\d+)(?:%| percent)$/);
        if (zoomLevel) return zoomBy(+zoomLevel[1] / 100 / zoom);
        if (phrase.startsWith('select ')) {
            try {
                return applyCommands(cmd);
            } catch {
                /* Fall through to the same review flow as typed commands. */
            }
        }
        const align = phrase.match(
            /^(?:align|distribute) (?:selection )?(left|right|top|bottom|across|down|horizontally|vertically)$/,
        );
        if (align && members().length >= 2)
            return groupAction(
                {
                    left: 'minX',
                    right: 'maxX',
                    top: 'minY',
                    bottom: 'maxY',
                    across: 'spaceX',
                    down: 'spaceY',
                    horizontally: 'spaceX',
                    vertically: 'spaceY',
                }[align[1]],
            );

        memory.prompt = cmd;
        quickInput.value = cmd;
        saveBrief();
        try {
            const plan = applyCommands(cmd, true);
            if (prefs.auto && !plan.deleted && !/remove|delete|clear|replace/i.test(cmd)) {
                applyCommands(cmd);
                msg('Voice · ' + plan.commands.join('; '));
                return;
            }
            open('Assistant');
            memory.prompt = plan.commands.join('; ');
            $('brief').value = memory.prompt;
            const b = $('planReview');
            b.hidden = false;
            b.replaceChildren(title('Heard'), p(text), ...plan.logs.map((t) => p(t)));
            msg('Review the voice command and choose Apply edits.');
        } catch {
            open('Assistant');
            if (prefs.planVoice) return writePlan(cmd);
            msg('Check the transcript in Assistant or choose Plan with Qwen for a free-form request.');
        }
    }

    async function start() {
        ui.querySelector('.work').inert = true;
        controls.inert = true;
        ui.querySelector('.top').inert = true;
        fonts = await (await fetch(root + 'fonts/catalog.json?v=13470')).json();
        intents = certificateIntents({ D, fonts, inks, isRule, isFrame, dictionary, multiEdit });
        let current;
        try {
            current = await A.store('load');
            if (current) validateBook(current.value);
            status(
                current
                    ? 'Draft restored · expires ' + new Date(current.expires).toLocaleString()
                    : 'Local autosave · 24 hours',
            );
        } catch {
            current = null;
            status('Draft unavailable · save a project', true);
        }
        expires = current?.expires || 0;
        replace(current?.value || A.fresh());
        const params = new URL(location.href),
            pick = params.searchParams.get('design');
        if (pick !== null && /^\d+$/.test(pick) && D.layouts[+pick]) {
            const i = Number(pick);
            if (current && sheets.length >= 24)
                status('Project full. Remove a page before adding this design.', true);
            else {
                if (current) sheetNew(true);
                template(i);
                doc.pageName = D.layouts[i][0].slice(0, 70);
                if (!current && D.library[i - 32]?.topic)
                    doc.course =
                        'In recognition of outstanding work in ' + D.library[i - 32].topic.toLowerCase();
                open('Templates');
                saveLater();
                render();
                params.searchParams.delete('design');
                history.replaceState(null, '', params);
            }
        }

        ui.querySelector('.work').inert = false;
        controls.inert = false;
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
