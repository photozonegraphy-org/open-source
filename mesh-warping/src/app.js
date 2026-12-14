'use strict';
(() => {
    const root = document.querySelector('.mw'),
        $ = (id) => root.querySelector('#' + id),
        all = (q) => [...root.querySelectorAll(q)],
        v = (id) => $(id).value,
        n = (id) => Number(v(id)),
        on = (id) => $(id).checked,
        E = warpEngine(),
        base = new URL('../', document.currentScript.src),
        stage = $('stage'),
        sheet = $('sheet'),
        over = $('overlay'),
        pic = $('picture'),
        ctx = (c) => c.getContext('2d'),
        clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
        copy = structuredClone.bind(window);
    function canvas(w, h) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }
    function scaled(c, w, h) {
        const o = canvas(w, h);
        ctx(o).imageSmoothingQuality = 'high';
        ctx(o).drawImage(c, 0, 0, w, h);
        return o;
    }
    let W,
        H,
        source,
        bg,
        ref,
        name,
        layer = '',
        g,
        rest,
        history = [],
        future = [],
        sel = new Set(),
        tool = 'Move',
        view = 'Edit',
        drag,
        hover,
        space = false,
        mesh,
        frame,
        animation,
        fx,
        fxBase,
        cache,
        job = 0,
        busy = false,
        zoomW,
        zoomH,
        token = 0;
    const note = (s) => ($('note').textContent = s),
        check = (attr, value) =>
            all('[data-' + attr + ']').forEach((b) =>
                b.setAttribute('aria-pressed', b.dataset[attr] === value),
            ),
        smooth = () => !$('interp').selectedIndex,
        locked = (p) => p.pin || (on('edges') && (p.u === 0 || p.v === 0 || p.u === 1 || p.v === 1)),
        targets = () => g.p.filter((p, i) => (!sel.size || sel.has(i)) && !locked(p)),
        at = (u, v) => ({ x: rest.x + u * rest.w, y: rest.y + v * rest.h });
    const outputs = () => all('output').forEach((o) => (o.value = v(o.getAttribute('for'))));
    function state() {
        return {
            edges: on('edges'),
            source,
            bg,
            layer,
            g: copy(g),
            rest: { ...rest },
            opacity: v('opacity'),
            blend: v('blend'),
            interp: v('interp'),
        };
    }
    function push(s = state()) {
        history.push(s);
        future = [];
        let used = 0;
        const seen = new Set([source, bg]);
        for (let i = history.length - 1; i >= 0; i--) {
            for (const c of [history[i].source, history[i].bg])
                if (c && !seen.has(c)) {
                    used += c.width * c.height * 4;
                    seen.add(c);
                }
            if ((used > 120e6 || history.length - i > 60) && i < history.length - 1) {
                history.splice(0, i + 1);
                break;
            }
        }
    }
    function restore(from, to) {
        if (!from.length) return;
        stop();
        finish();
        to.push(state());
        const s = from.pop();
        $('edges').checked = s.edges;
        ({ source, bg, layer, g, rest } = s);
        for (const id of ['opacity', 'blend', 'interp']) $(id).value = s[id];
        sel.clear();
        edit();
        sync();
        note('History updated.');
    }
    function sync() {
        $('undo').disabled = !history.length;
        $('redo').disabled = !future.length;
        $('cols').value = g.x.length;
        $('rows').value = g.y.length;
        $('stats').textContent =
            g.x.length +
            ' × ' +
            g.y.length +
            ' mesh · ' +
            sel.size +
            ' selected · ' +
            g.p.filter(locked).length +
            ' fixed';
        $('layerName').textContent = layer ? 'Artwork · ' + layer : 'Editing the photo';
        $('center').disabled = $('flatten').disabled = !bg;
        $('dims').textContent = W + ' × ' + H + ' px · ' + ((W * H) / 1e6).toFixed(2) + ' MP';
        $('fileinfo').textContent = name + ' · ' + W + ' × ' + H;
        const p = g.p[sel.values().next().value];
        for (const [id, value] of [
            ['px', p?.x * W],
            ['py', p?.y * H],
        ]) {
            if (p) $(id).value = +value.toFixed(2);
            $(id).disabled = !p;
        }
        for (const id of ['row', 'col', 'alignX', 'alignY', 'pin', 'back', 'set']) $(id).disabled = !p;
        $('pin').textContent = p && [...sel].every((i) => g.p[i].pin) ? 'Unpin selection' : 'Pin selection';
        $('keep').disabled = $('cancel').disabled = !fx;
        outputs();
        queue();
    }
    function fit() {
        if (!g) return;
        const fit = v('zoom') === 'Fit';
        stage.classList.toggle('fit', fit);
        const z =
            Math.max(0.01, Math.min((stage.clientWidth - 32) / W, (stage.clientHeight - 32) / H)) *
            (fit ? 1 : parseFloat(v('zoom')) / 100);
        zoomW = Math.max(1, Math.round(W * z));
        zoomH = Math.max(1, Math.round(H * z));
        sheet.style.width = zoomW + 'px';
        sheet.style.height = zoomH + 'px';
        const d = Math.min(devicePixelRatio || 1, 4096 / Math.max(zoomW, zoomH));
        over.width = Math.max(1, Math.round(zoomW * d));
        over.height = Math.max(1, Math.round(zoomH * d));
        queue();
    }
    function setView(s) {
        view = s;
        check('view', s);
        $('split').hidden = s !== 'Compare';
        over.style.cursor = s === 'Compare' ? 'ew-resize' : tool === 'Pan' ? 'grab' : 'crosshair';
        queue();
    }
    function edit() {
        stop();
        setView('Edit');
    }
    function stop() {
        animation = null;
        $('play').textContent = '▶ Animate';
        queue();
    }
    function queue() {
        if (!frame && g) frame = requestAnimationFrame(draw);
    }
    function layerSettings() {
        return {
            alpha: n('opacity') / 100,
            mode: v('blend') === 'Normal' ? 'source-over' : v('blend').toLowerCase().replace(' ', '-'),
            solid: on('matte') || v('format') === 'JPG',
            color: v('paper'),
        };
    }
    function composite(c, warped, o, background) {
        const p = ctx(c);
        p.clearRect(0, 0, c.width, c.height);
        if (o.solid) {
            p.fillStyle = o.color;
            p.fillRect(0, 0, c.width, c.height);
        }
        if (background) p.drawImage(background, 0, 0, c.width, c.height);
        p.save();
        p.globalAlpha = o.alpha;
        p.globalCompositeOperation = o.mode;
        p.drawImage(warped, 0, 0);
        p.restore();
    }
    function draw(time) {
        frame = 0;
        if (!g) return;
        let k = 1;
        if (animation) {
            const t = (time - animation) / 1000 / n('seconds');
            k = (1 - Math.cos(t * 2 * Math.PI)) * 0.5;
            if (t >= 1 && !on('loop')) {
                stop();
                k = 1;
            } else queue();
        }
        const z = Math.min(
                1,
                Math.sqrt(
                    ((drag && !['Compare', 'Pan'].includes(drag.type)) || animation
                        ? 340000
                        : Math.min(5500000, Math.max(1550000, zoomW * zoomH))) /
                        (W * H),
                ),
            ),
            w = Math.max(1, Math.round(W * z)),
            h = Math.max(1, Math.round(H * z));
        if (pic.width !== w || pic.height !== h) {
            pic.width = w;
            pic.height = h;
        }
        mesh = E.mesh(g, smooth(), k);
        const p = ctx(pic);
        if (view === 'Original') {
            p.clearRect(0, 0, w, h);
            p.drawImage(ref, 0, 0, w, h);
        } else {
            if (!cache || cache.c !== source || cache.w !== w || cache.h !== h) {
                const sw = bg ? source.width : w,
                    sh = bg ? source.height : h,
                    tile = canvas(w, h);
                cache = {
                    c: source,
                    w,
                    h,
                    tile,
                    sw,
                    sh,
                    d: ctx(bg ? source : scaled(source, w, h)).getImageData(0, 0, sw, sh).data,
                };
            }
            const out = E.render(cache.d, w, h, mesh, $('sample').selectedIndex === 1, cache.sw, cache.sh);
            ctx(cache.tile).putImageData(new ImageData(out, w, h), 0, 0);
            composite(pic, cache.tile, layerSettings(), bg);
            if (view === 'Compare') {
                const x = (w * n('wipe')) / 100;
                p.save();
                p.beginPath();
                p.rect(0, 0, x, h);
                p.clip();
                p.clearRect(0, 0, w, h);
                p.drawImage(ref, 0, 0, w, h);
                p.restore();
            }
        }
        $('warning').textContent = mesh.folds.length ? 'Mesh fold · check red areas' : '';
        overlay();
    }
    function overlay(gridOnly = false, c = over) {
        if (!mesh || !g) return;
        const p = ctx(c),
            w = gridOnly ? c.width : zoomW,
            h = gridOnly ? c.height : zoomH;
        p.setTransform(c.width / w, 0, 0, c.height / h, 0, 0);
        p.clearRect(0, 0, w, h);
        function path(arr, color, width = 1, fill = false) {
            p.beginPath();
            for (const a of arr) p.lineTo(a.x * w, a.y * h);
            p.lineWidth = width;
            p.strokeStyle = p.fillStyle = color;
            if (fill) p.fill();
            else p.stroke();
        }
        if (view === 'Compare' && !gridOnly) {
            const x = n('wipe') / 100;
            path(
                [
                    { x, y: 0 },
                    { x, y: 1 },
                ],
                'white',
                2,
            );
            p.fillStyle = 'white';
            p.beginPath();
            p.arc(x * w, h / 2, 14, 0, 7);
            p.fill();
            p.fillStyle = '#123';
            p.font = 'bold 16px Arial';
            p.fillText('↔', x * w - 8, h / 2 + 5);
            return;
        }
        if (view !== 'Edit' && !gridOnly) return;
        if (!gridOnly && on('heat'))
            for (const [a, b, c, d] of mesh.tris) {
                const r = d / ((b.u - a.u) * (c.v - a.v) - (b.v - a.v) * (c.u - a.u));
                if (Math.abs(r - 1) > 0.02)
                    path(
                        [a, b, c],
                        (r < 1 ? 'rgba(54,154,255,' : 'rgba(255,147,23,') +
                            Math.min(0.72, Math.abs(r - 1)) +
                            ')',
                        1,
                        true,
                    );
            }
        if (!gridOnly) for (const tri of mesh.folds) path(tri, '#ff354acc', 1, true);
        if (!gridOnly)
            for (const count of [on('guides') ? 10 : 0, on('thirds') ? 3 : 0])
                for (let i = 1; i < count; i++) {
                    const a = i / count;
                    path(
                        [
                            { x: a, y: 0 },
                            { x: a, y: 1 },
                        ],
                        '#8eeaffbb',
                    );
                    path(
                        [
                            { x: 0, y: a },
                            { x: 1, y: a },
                        ],
                        '#8eeaffbb',
                    );
                }
        if (on('lines') || gridOnly) {
            for (const a of mesh.lines) {
                path(a, '#10243485', 2.4);
                path(a, v('ink'), 0.95);
            }
            if (gridOnly) return;
            const r = clamp(Math.min(w / g.x.length, h / g.y.length) * 0.19, 1.6, 4.5);
            g.p.forEach((a, i) => {
                p.beginPath();
                p.arc(clamp(a.x * w, 1, w - 1), clamp(a.y * h, 1, h - 1), sel.has(i) ? r + 2 : r, 0, 7);
                p.fillStyle = locked(a) ? '#ffb024' : sel.has(i) ? '#29ffbd' : v('ink');
                p.fill();
                p.strokeStyle = '#142637';
                p.lineWidth = 1.25;
                p.stroke();
            });
        }
        if (tool === 'Corners')
            for (const i of corners()) {
                const a = g.p[i];
                p.fillStyle = locked(a) ? '#ffb024' : '#44ffc9';
                p.strokeStyle = '#112942';
                p.lineWidth = 2;
                const x = clamp(a.x * w, 7, w - 7),
                    y = clamp(a.y * h, 7, h - 7);
                p.fillRect(x - 6, y - 6, 12, 12);
                p.strokeRect(x - 6, y - 6, 12, 12);
            }
        if (drag?.type === 'Box select') {
            p.strokeStyle = '#5fffd0';
            p.fillStyle = '#4afdc824';
            const a = [drag.x * w, drag.y * h, (drag.last.x - drag.x) * w, (drag.last.y - drag.y) * h];
            p.fillRect(...a);
            p.strokeRect(...a);
        }
        if (hover && ['Push', 'Twist', 'Inflate', 'Restore', 'Pin'].includes(tool)) {
            p.beginPath();
            p.arc(hover.x * w, hover.y * h, (Math.min(w, h) * n('radius')) / 100, 0, 7);
            p.strokeStyle = '#fff';
            p.lineWidth = 1.5;
            p.stroke();
        }
    }

    function position(e) {
        const r = over.getBoundingClientRect();
        return {
            x: clamp((e.clientX - r.left) / r.width, 0, 1),
            y: clamp((e.clientY - r.top) / r.height, 0, 1),
        };
    }
    function nearest(a) {
        let best = Infinity,
            id;
        g.p.forEach((b, i) => {
            const d = Math.hypot((a.x - clamp(b.x, 0, 1)) * zoomW, (a.y - clamp(b.y, 0, 1)) * zoomH);
            if (d < best) {
                best = d;
                id = i;
            }
        });
        return id;
    }
    const corners = () => [0, g.x.length - 1, g.p.length - 1, g.p.length - g.x.length];
    const distance = (a, b) => Math.hypot((a.x - b.x) * W, (a.y - b.y) * H),
        weight = (a, b) => {
            const t = Math.max(0, 1 - distance(a, b) / (n('radius') * 0.01 * Math.min(W, H)));
            return t * t * (3 - 2 * t);
        };
    function move(p, x, y) {
        if (locked(p) || !Number.isFinite(x) || !Number.isFinite(y)) return;
        p.x = clamp(x, -3, 4);
        p.y = clamp(y, -3, 4);
    }
    function insert(a) {
        const uv = mesh && E.locate(mesh, a.x, a.y);
        if (!uv) return note('Click inside the warped image.');
        const lists = [g.x, g.y].map((list, i) => {
            if (list.length >= 50 || list.some((t) => Math.abs(t - uv[i]) < 0.003)) return list;
            return [...list, uv[i]].sort((a, b) => a - b);
        });
        if (lists[0] === g.x && lists[1] === g.y)
            return note('Already near a point or at the 50 × 50 limit.');
        push();
        g = E.regrid(g, ...lists, smooth());
        sel = new Set([nearest(a)]);
        choose('Move');
        sync();
        note('Point added. Drag it or use the arrow keys.');
    }
    function choose(t) {
        tool = t;
        edit();
        check('tool', t);
        $('lines').checked = true;
        $('help').textContent = {
            Corners:
                'Drag a corner to fit a surface. This rebuilds the unlocked mesh from four corners. Pinned handles stay fixed.',
            Move: 'Drag a point. Shift-click to toggle several. Arrow keys nudge by one pixel.',
            Pin: 'Click to toggle one pin. Drag to protect an area. Hold Alt to unpin.',
            Push: 'Drag a region to move nearby points. Increase density for small details.',
            Twist: 'Drag right or left to rotate the area around the starting point.',
            Inflate: 'Drag right to expand or left to contract.',
            Restore: 'Brush over points to return them toward their initial positions.',
            Pan: 'Zoom in, then drag to move the view. Space also pans.',
            'Box select': 'Drag a rectangle. Hold Shift to extend your selection.',
            'Add point': 'Click inside a cell to insert intersecting control lines.',
        }[t];
    }
    over.onpointerdown = (e) => {
        if (!g || busy || drag || e.button === 2) return;
        e.preventDefault();
        over.focus({ preventScroll: true });
        stop();
        const a = position(e);
        const type =
            space || e.button === 1 || (tool === 'Pan' && view === 'Edit')
                ? 'Pan'
                : view === 'Compare'
                  ? 'Compare'
                  : view === 'Edit'
                    ? tool
                    : null;
        if (!type) return;
        if (type === 'Add point') {
            finish();
            insert(a);
            return;
        }
        const id =
            type === 'Corners'
                ? corners().sort((i, j) => distance(g.p[i], a) - distance(g.p[j], a))[0]
                : nearest(a);
        if (type === 'Corners' && locked(g.p[id]))
            return note('Unlock the edges and the corner you want to move.');
        over.setPointerCapture(e.pointerId);
        drag = {
            ...a,
            last: a,
            id,
            type,
            key: e.pointerId,
            sx: e.clientX,
            sy: e.clientY,
            left: stage.scrollLeft,
            top: stage.scrollTop,
        };
        if (type === 'Pan' || type === 'Compare') {
            if (type === 'Compare') wipe(a);
            return;
        }
        finish();
        drag.start = state();
        if (type === 'Move') {
            if (e.shiftKey) {
                if (sel.has(id)) {
                    sel.delete(id);
                    drag = null;
                    sync();
                    return;
                }
                sel.add(id);
            } else if (!sel.has(id)) sel = new Set([id]);
            if (locked(g.p[id])) {
                note('Point fixed. Unpin it or disable the outer lock.');
                drag = null;
                sync();
                return;
            }
            if (on('soft'))
                drag.weights = g.p.map((p, i) =>
                    sel.has(i) ? 1 : (weight(p, g.p[id]) * n('strength')) / 100,
                );
        }
        if (type === 'Corners') sel = new Set([id]);
        if (type === 'Box select' && !e.shiftKey) sel.clear();
        if (type === 'Pin') {
            drag.pin = !e.altKey && !g.p[id].pin;
            g.p[id].pin = drag.pin;
            drag.changed = true;
        }
        if (type === 'Restore') brush(a);
        sync();
    };
    function wipe(a) {
        $('wipe').value = a.x * 100;
        queue();
    }
    function brush(a) {
        const d = drag,
            dx = a.x - d.x,
            dy = a.y - d.y,
            s = n('strength') / 100;
        if (d.type === 'Corners') {
            const points = corners().map((i) => {
                const p = d.start.g.p[i];
                return i === d.id ? { x: p.x + dx, y: p.y + dy } : p;
            });
            if (E.project(g, points)) {
                d.changed = true;
                note('Perspective applied across unlocked points.');
            } else note('Keep corners in order. The last valid shape is retained.');
            return;
        }
        g.p.forEach((p, i) => {
            const b = d.start.g.p[i];
            if (d.type === 'Pin') {
                if (weight(a, p) > 0) p.pin = d.pin;
                return;
            }
            if (locked(p)) return;
            if (d.type === 'Move') {
                const f = d.weights ? d.weights[i] : Number(sel.has(i));
                if (!f) return;
                let x = b.x + ($('axis').selectedIndex === 2 ? 0 : dx * f),
                    y = b.y + ($('axis').selectedIndex === 1 ? 0 : dy * f);
                if (on('snap')) {
                    x = Math.round(x * W) / W;
                    y = Math.round(y * H) / H;
                }
                move(p, x, y);
                return;
            }
            const f = weight(b, d.type === 'Restore' ? a : d) * s;
            if (d.type === 'Restore') {
                const r = at(b.u, b.v);
                move(p, p.x + (r.x - p.x) * f, p.y + (r.y - p.y) * f);
            } else if (d.type === 'Push') move(p, b.x + dx * f, b.y + dy * f);
            else {
                const x = (b.x - d.x) * W,
                    y = (b.y - d.y) * H,
                    t = d.type === 'Twist' ? dx * f * 10 : 0,
                    k = d.type === 'Inflate' ? Math.exp(dx * f * 4) : 1;
                move(
                    p,
                    d.x + (k * (x * Math.cos(t) - y * Math.sin(t))) / W,
                    d.y + (k * (x * Math.sin(t) + y * Math.cos(t))) / H,
                );
            }
        });
        d.changed = true;
    }
    over.onpointermove = (e) => {
        if (!g) return;
        const a = position(e);
        hover = a;
        $('coords').textContent = Math.round(a.x * W) + ' , ' + Math.round(a.y * H) + ' px';
        if (!drag) {
            if (view === 'Edit' && !frame && ['Push', 'Twist', 'Inflate', 'Restore', 'Pin'].includes(tool))
                overlay();
            return;
        }
        if (e.pointerId !== drag.key) return;
        drag.last = a;
        if (drag.type === 'Pan') {
            stage.scrollLeft = drag.left + drag.sx - e.clientX;
            stage.scrollTop = drag.top + drag.sy - e.clientY;
            return;
        }
        if (drag.type === 'Compare') return wipe(a);
        if (drag.type !== 'Box select') brush(a);
        queue();
    };
    over.onpointerleave = () => {
        hover = null;
        overlay();
    };
    over.onlostpointercapture =
        over.onpointerup =
        over.onpointercancel =
            (e) => {
                if (!drag || drag.key !== e.pointerId) return;
                if (drag.changed) push(drag.start);
                if (drag.type === 'Box select')
                    g.p.forEach((p, i) => {
                        if (
                            (p.x - drag.x) * (p.x - drag.last.x) <= 0 &&
                            (p.y - drag.y) * (p.y - drag.last.y) <= 0
                        )
                            sel.add(i);
                    });
                drag = null;
                sync();
            };
    function finish() {
        fx = null;
        fxBase = null;
        check('fx', '');
        $('keep').disabled = $('cancel').disabled = true;
    }
    function effect() {
        if (!fx) return;
        const k = n('amount') / 100,
            f = n('freq'),
            swap = on('vertical');
        g = copy(fxBase);
        for (const p of g.p) {
            if (locked(p)) continue;
            const x = (swap ? p.v : p.u) * 2 - 1,
                y = (swap ? p.u : p.v) * 2 - 1,
                r = Math.hypot(x, y),
                fall = Math.max(0, 1 - r * r),
                a = k * fall * 2.6;
            let dx = 0,
                dy = 0;
            switch (fx) {
                case 'Arc':
                    dy = -0.32 * (1 - x * x);
                    break;
                case 'Flag':
                    dy = 0.22 * Math.sin(Math.PI * x);
                    break;
                case 'Wave':
                    dy = 0.16 * Math.sin(Math.PI * x * f);
                    break;
                case 'Cylinder':
                    dx = 0.21 * x * (1 - x * x);
                    dy = 0.12 * (1 - x * x);
                    break;
                case 'Bulge':
                case 'Pinch':
                case 'Fisheye': {
                    const m = fx === 'Fisheye' ? 0.98 * fall ** 2 : (fx === 'Pinch' ? -0.8 : 0.6) * fall;
                    dx = x * m;
                    dy = y * m;
                    break;
                }
                case 'Spiral':
                    dx = k ? (x * Math.cos(a) - y * Math.sin(a) - x) / k : 0;
                    dy = k ? (y * Math.cos(a) + x * Math.sin(a) - y) / k : 0;
                    break;
                case 'Keystone':
                    dx = 0.32 * x * (y - 1);
                    break;
                case 'Perspective':
                    dy = 0.32 * y * (x - 1);
                    break;
                case 'Skew':
                    dx = 0.36 * y;
                    break;
                case 'Ripple':
                    dx = x * 0.12 * fall * Math.sin(f * Math.PI * r);
                    dy = y * 0.12 * fall * Math.sin(f * Math.PI * r);
                    break;
                case 'Taper':
                    dx = (-0.4 * x * (1 - y) ** 2) / 2;
                    break;
                case 'Hourglass':
                    dx = -0.5 * x * (1 - y * y);
                    break;
                case 'Fan':
                    dx = 0.28 * x * y;
                    dy = -0.25 * x * x;
                    break;
            }
            move(p, p.x + (k * rest.w * (swap ? dy : dx)) / 2, p.y + (k * rest.h * (swap ? dx : dy)) / 2);
        }
        sync();
    }
    function change(fn) {
        if (!g || busy) return;
        finish();
        edit();
        push();
        fn();
        sync();
    }
    function selected(fn) {
        change(() =>
            g.p.forEach((p, i) => {
                if (sel.has(i) && !locked(p)) fn(p, i);
            }),
        );
    }
    function tab(t) {
        check('tab', t);
        for (const p of all('[data-pane]')) p.hidden = p.dataset.pane !== t;
    }
    for (const b of all('[data-tab]')) b.onclick = () => tab(b.dataset.tab);
    for (const b of all('[data-view]'))
        b.onclick = () => {
            stop();
            setView(b.dataset.view);
        };
    for (const b of all('[data-tool]')) b.onclick = () => choose(b.dataset.tool);
    for (const b of all('[data-fx]'))
        b.onclick = () => {
            if (!g) return;
            edit();
            if (!fx) {
                push();
                fxBase = copy(g);
            }
            fx = b.dataset.fx;
            check('fx', fx);
            effect();
        };
    $('keep').onclick = () => {
        finish();
        note('Effect kept. Choose another preset to stack it.');
    };
    $('cancel').onclick = () => {
        if (fx) {
            g = fxBase;
            history.pop();
            finish();
            sync();
        }
    };
    $('density').onclick = () =>
        change(() => {
            const count = (id) => clamp(Math.round(n(id)), 3, 50);
            g = E.regrid(g, E.axis(count('cols')), E.axis(count('rows')), smooth());
            for (const p of g.p) p.pin = false;
            sel.clear();
        });
    $('all').onclick = () => {
        if (g) {
            sel = new Set(g.p.keys());
            choose('Move');
            sync();
        }
    };
    $('none').onclick = () => {
        sel.clear();
        if (g) sync();
    };
    $('pin').onclick = () =>
        change(() => {
            const flag = ![...sel].every((i) => g.p[i].pin);
            sel.forEach((i) => (g.p[i].pin = flag));
        });
    $('free').onclick = () =>
        change(() => {
            g.p.forEach((p) => (p.pin = false));
            $('edges').checked = false;
        });
    $('reset').onclick = () =>
        change(() => {
            g.p.forEach((p) => Object.assign(p, at(p.u, p.v), { pin: false }));
            sel.clear();
            $('edges').checked = false;
            note('Mesh reset. Undo to recover the previous shape.');
        });
    $('back').onclick = () =>
        selected((p) => {
            const r = at(p.u, p.v);
            move(p, r.x, r.y);
        });
    const first = () => g.p[sel.values().next().value];
    for (const id of ['row', 'col'])
        $(id).onclick = () => {
            const p = first();
            g.p.forEach((b, i) => {
                if (id === 'row' ? p.v === b.v : p.u === b.u) sel.add(i);
            });
            sync();
        };
    $('set').onclick = () => {
        const x = n('px') / W - first().x,
            y = n('py') / H - first().y;
        selected((p) => move(p, p.x + x, p.y + y));
    };
    $('alignX').onclick = () => selected((p) => move(p, first().x, p.y));
    $('alignY').onclick = () => selected((p) => move(p, p.x, first().y));
    $('transform').onclick = () =>
        change(() => {
            const a = targets(),
                x = a.reduce((s, p) => s + p.x, 0) / a.length,
                y = a.reduce((s, p) => s + p.y, 0) / a.length,
                t = (n('angle') * Math.PI) / 180,
                k = clamp(n('scale'), 1, 500) / 100;
            for (const p of a) {
                const u = (p.x - x) * W,
                    v = (p.y - y) * H;
                move(
                    p,
                    x + (k * (u * Math.cos(t) - v * Math.sin(t))) / W,
                    y + (k * (v * Math.cos(t) + u * Math.sin(t))) / H,
                );
            }
        });
    $('center').onclick = () =>
        change(() => {
            const x = g.p.map((p) => p.x),
                y = g.p.map((p) => p.y),
                dx = (1 - Math.max(...x) - Math.min(...x)) / 2,
                dy = (1 - Math.max(...y) - Math.min(...y)) / 2;
            g.p.forEach((p) => move(p, p.x + dx, p.y + dy));
        });
    $('undo').onclick = () => restore(history, future);
    $('redo').onclick = () => restore(future, history);
    $('play').onclick = () => {
        if (!g) return;
        if (animation) return stop();
        if (g.p.every((p) => p.x === p.u && p.y === p.v)) {
            tab('Effects');
            return note('Choose a preset or move a point first. Animate plays your warp.');
        }
        setView('Result');
        animation = performance.now();
        $('play').textContent = '■ Stop';
        queue();
    };
    $('expand').onclick = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await root.querySelector('.viewer').requestFullscreen();
        } catch {
            note('Full screen is unavailable in this browser.');
        }
    };
    $('zoom').onchange = () => {
        fit();
        stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
        stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
    };
    new ResizeObserver(fit).observe(stage);
    for (const input of all('input[type=range],input[type=checkbox],select:not(#zoom),input[type=color]'))
        input.oninput = () => {
            outputs();
            if (!g) return;
            if (['amount', 'freq', 'vertical'].includes(input.id)) effect();
            if (input.id === 'format') format();
            if (input.id === 'edges') sync();
            queue();
        };
    function format() {
        $('download').textContent = 'Download ' + v('format');
        $('quality').disabled = v('format') === 'PNG';
        $('matte').disabled = v('format') === 'JPG';
    }
    window.addEventListener('keydown', (e) => {
        if (
            !g ||
            busy ||
            drag ||
            (!root.contains(e.target) && e.target !== document.body) ||
            /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) ||
            e.target.isContentEditable
        )
            return;
        if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
            space = true;
            e.preventDefault();
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            e.preventDefault();
            $(e.shiftKey ? 'redo' : 'undo').click();
        }
        if (e.key === 'Escape') stop();
        if (sel.size && e.key.startsWith('Arrow')) {
            e.preventDefault();
            const d = e.shiftKey ? 10 : 1;
            selected((p) =>
                move(
                    p,
                    p.x + ((Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')) * d) / W,
                    p.y + ((Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')) * d) / H,
                ),
            );
        }
    });
    window.addEventListener('keyup', (e) => {
        if (e.code === 'Space') space = false;
    });
    window.addEventListener('blur', () => (space = false));

    function download(blob, filename) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    async function full() {
        const w = W,
            h = H,
            photo = source,
            background = bg,
            o = layerSettings();
        const sw = photo.width,
            sh = photo.height,
            data = ctx(photo).getImageData(0, 0, sw, sh).data;
        const code =
            warpEngine.toString() +
            ';onmessage=({data:{data,w,h,sw,sh,g,smooth,nearest}})=>{const e=warpEngine(),out=e.render(data,w,h,e.mesh(g,smooth),nearest,sw,sh);postMessage(out,[out.buffer])}';
        const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
        let worker, out;
        try {
            worker = new Worker(url);
            out = await new Promise((resolve, reject) => {
                worker.onmessage = (e) => resolve(e.data);
                worker.onerror = () => reject(Error('Rendering failed. Try a smaller image.'));
                worker.postMessage(
                    { data, w, h, sw, sh, g, smooth: smooth(), nearest: !!$('sample').selectedIndex },
                    [data.buffer],
                );
            });
        } finally {
            worker?.terminate();
            URL.revokeObjectURL(url);
        }
        const c = canvas(w, h);
        ctx(c).putImageData(new ImageData(out, w, h), 0, 0);
        if (!background && !o.solid && o.alpha === 1) return c;
        const flat = canvas(w, h);
        composite(flat, c, o, background);
        return flat;
    }
    function lock(value) {
        busy = value;
        root.classList.toggle('saving', value);
        for (const el of all('.bar,aside,.viewer')) el.inert = value;
    }
    async function work(fn) {
        if (busy || !g) return;
        stop();
        lock(true);
        note('Rendering ' + W + ' × ' + H + ' pixels…');
        try {
            await new Promise((r) => setTimeout(r, 20));
            await fn();
        } catch (e) {
            note(e.message || 'Could not finish. Try a smaller image.');
        } finally {
            lock(false);
        }
    }
    function save(cloud = false, grid = false) {
        work(async () => {
            const c = grid ? canvas(W, H) : await full();
            if (grid) {
                mesh = E.mesh(g, smooth());
                overlay(true, c);
            }
            const ext = grid ? 'png' : v('format').toLowerCase(),
                type = ext === 'jpg' ? 'image/jpeg' : 'image/' + ext;
            const blob = await new Promise((r) => c.toBlob(r, type, n('quality') / 100));
            if (!blob || blob.type !== type) throw Error('This format is unavailable. Choose PNG.');
            const file = name.replace(/\.[^.]+$/, '') + (grid ? '-grid.' : '-warped.') + ext;
            if (cloud) {
                if (!window.PZCCloudSave) throw Error('Cloud unavailable. Download a copy instead.');
                await window.PZCCloudSave.save([{ name: file, blob }], { folder: 'Tools/Mesh Warping' });
            } else download(blob, file);
            note(file + ' · ' + (blob.size / 1e6).toFixed(2) + ' MB');
        });
    }
    $('download').onclick = $('export').onclick = () => save();
    $('meshPng').onclick = () => save(false, true);
    if ($('cloud')) $('cloud').onclick = () => save(true);
    function fresh() {
        root.querySelector('aside').inert = false;
        finish();
        stop();
        sel.clear();
        g = E.grid(E.axis(7));
        rest = { x: 0, y: 0, w: 1, h: 1 };
        $('opacity').value = 100;
        $('blend').selectedIndex = 0;
        $('edges').checked = false;
        cache = null;
        choose('Move');
    }
    async function load(file, add = false, id = ++token) {
        if (busy || !file) return;
        let img;
        try {
            if (file.size > 50000000 || !/^image\/(png|jpeg|webp|avif)$/.test(file.type))
                throw Error('Choose a PNG, JPEG, WebP or AVIF up to 50 MB.');
            img = await createImageBitmap(file);
            if (id !== token || busy) return;
            const { width: w, height: h } = img;
            if (w * h > 24e6 || Math.max(w, h) > 8192)
                throw Error('Choose up to 24 MP and 8192 pixels on either side.');
            const next = scaled(img, w, h);
            if (add && g) {
                await work(async () => {
                    const flat = await full();
                    push();
                    fresh();
                    bg = flat;
                    source = next;
                    layer = file.name;
                    const s = 0.62 * Math.min(W / w, H / h);
                    rest = {
                        x: (1 - (w * s) / W) / 2,
                        y: (1 - (h * s) / H) / 2,
                        w: (w * s) / W,
                        h: (h * s) / H,
                    };
                    g.p.forEach((p) => Object.assign(p, at(p.u, p.v)));
                    sync();
                    note('Artwork placed. Drag points or use Select all to move it.');
                });
            } else {
                W = w;
                H = h;
                source = ref = next;
                bg = null;
                layer = '';
                name = file.name;
                history = [];
                future = [];
                fresh();
                $('zoom').selectedIndex = 0;
                $('wipe').value = 50;
                $('interp').selectedIndex = 0;
                $('matte').checked = false;
                tab('Mesh');
                fit();
                sync();
                note('Drag any handle to reshape the photo. Shift-click to build a selection.');
            }
        } catch (e) {
            if (id === token) note(e.message);
        } finally {
            img?.close();
        }
    }
    $('flatten').onclick = () =>
        work(async () => {
            const flat = await full();
            push();
            fresh();
            source = flat;
            layer = '';
            bg = null;
            sync();
            note('Artwork merged. Undo to return to the layer.');
        });
    async function demo() {
        const id = ++token;
        try {
            const res = await fetch(new URL('assets/earthrise.jpg', base));
            if (!res.ok) throw Error();
            await load(new File([await res.blob()], 'Earthrise.jpg', { type: 'image/jpeg' }), false, id);
        } catch {
            if (id === token) note('Example unavailable. Open your own photo.');
        }
    }
    $('demo').onclick = demo;
    for (const [id, file] of [
        ['open', 'photo'],
        ['add', 'art'],
        ['loadMesh', 'json'],
    ])
        $(id).onclick = () => $(file).click();
    for (const id of ['photo', 'art'])
        $(id).onchange = (e) => {
            load(e.target.files[0], id === 'art');
            e.target.value = '';
        };
    root.ondragover = (e) => e.preventDefault();
    root.ondrop = (e) => {
        e.preventDefault();
        load(e.dataTransfer.files[0]);
    };
    root.addEventListener('paste', (e) => {
        if (e.clipboardData.files.length) load(e.clipboardData.files[0]);
    });
    $('saveMesh').onclick = () => {
        if (g)
            download(
                new Blob([JSON.stringify({ version: 1, g, smooth: smooth() })], { type: 'application/json' }),
                'photozone-mesh.json',
            );
    };
    $('json').onchange = async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file || !g) return;
        try {
            if (file.size > 1500000) throw Error();
            const data = JSON.parse(await file.text()),
                { x, y, p } = data.g;
            const axis = (a) =>
                Array.isArray(a) &&
                a.length >= 3 &&
                a.length <= 50 &&
                a[0] === 0 &&
                a.at(-1) === 1 &&
                a.every((v, i) => Number.isFinite(v) && (!i || v - a[i - 1] > 0.00001));
            if (
                data.version !== 1 ||
                !axis(x) ||
                !axis(y) ||
                !Array.isArray(p) ||
                p.length !== x.length * y.length
            )
                throw Error();
            const next = E.grid(x, y);
            next.p.forEach((a, i) => {
                const b = p[i];
                if (![b.x, b.y].every((v) => Number.isFinite(v) && v >= -3 && v <= 4)) throw Error();
                Object.assign(a, { x: b.x, y: b.y, pin: !!b.pin });
            });
            change(() => {
                g = next;
                sel.clear();
                $('interp').selectedIndex = data.smooth ? 0 : 1;
            });
            note('Saved mesh loaded.');
        } catch {
            note('Invalid mesh file. Use a JSON file saved by this editor.');
        }
    };
    root.querySelector('aside').inert = true;
    tab('Mesh');
    format();
    outputs();
    demo();
})();
