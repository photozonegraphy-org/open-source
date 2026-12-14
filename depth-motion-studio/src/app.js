'use strict';
(() => {
    const root = new URL('../', document.currentScript.src).href,
        ui = document.querySelector('.pzdm'),
        $ = (id) => ui.querySelector('#' + id),
        all = (s) => [...ui.querySelectorAll(s)],
        out = $('out'),
        panel = $('panel'),
        host = ui.classList.contains('live');
    const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
        ctx = (c) => c.getContext('2d', { willReadFrequently: true }),
        copy = (img, w = img.width, h = img.height) => {
            const c = canvas(w, h),
                p = ctx(c);
            p.fillStyle = '#000';
            p.fillRect(0, 0, w, h);
            p.imageSmoothingQuality = 'high';
            p.drawImage(img, 0, 0, w, h);
            return c;
        };
    const defaults = {
        path: 'Orbit',
        seconds: 6,
        travel: 4,
        lift: 2,
        push: 5,
        phase: 0,
        roll: 0,
        reverse: false,
        intensity: 100,
        pivot: 40,
        crop: 1,
        panX: 0,
        panY: 0,
        safe: true,
        ratio: 'Original',
        pointer: true,
        response: 3,
        tilt: false,
        layers: 14,
        model: 'depth',
        blend: 'Replace',
        level: 55,
        brush: 'Paint',
        size: 7,
        opacity: 95,
        hardness: 65,
        value: 85,
        mix: 50,
        exposure: 100,
        contrast: 100,
        saturation: 100,
        mono: 0,
        sepia: 0,
        shade: 0,
        bars: 0,
        format: 'MP4',
        resolution: 1280,
        fps: 24,
        rate: 23,
        colors: 256,
    };
    let s = { ...defaults },
        photo,
        map,
        base,
        scene,
        tab = 'Camera',
        view = 'Motion',
        playing = !matchMedia('(prefers-reduced-motion: reduce)').matches,
        t = 0,
        x = 0,
        y = 0,
        tx = 0,
        ty = 0,
        last = 0,
        dirty = true,
        stroke,
        job,
        worker,
        undo = [],
        redo = [],
        name = '',
        active = false;
    const put = (id, v) => ($(id).textContent = v),
        notice = (v = '', error = false) => {
            put('notice', v);
            $('notice').classList.toggle('error', error);
        },
        fail = (e) => notice(e.message || 'Unable to complete the operation.', true);
    const download = (blob, file) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    };
    function dims(max) {
        const ratio =
            s.ratio === 'Original'
                ? photo.width / photo.height
                : s.ratio
                      .split(':')
                      .map(Number)
                      .reduce((a, b) => a / b);
        const even = (v) => Math.max(2, Math.round(v / 2) * 2);
        return [even(Math.min(max, max * ratio)), even(Math.min(max, max / ratio))];
    }
    function invalidate() {
        scene?.dispose();
        scene = null;
        dirty = true;
    }
    function rebuild() {
        if (!scene) {
            const scale = Math.min(1, 1280 / Math.max(photo.width, photo.height)),
                w = Math.round(photo.width * scale),
                h = Math.round(photo.height * scale);
            scene = depthScene(out, copy(photo, w, h), copy(map, w, h), s.layers);
        }
    }
    function show(v) {
        if (!photo) return;
        if (view !== v) recenter();
        view = v;
        for (const b of all('[data-view]')) b.setAttribute('aria-pressed', b.dataset.view === v);
        const [w, h] = v === 'Motion' ? dims(1080) : [photo.width, photo.height];
        out.width = w;
        out.height = h;
        out.classList.toggle('paint', tab === 'Paint' && ['Overlay', 'Depth'].includes(v));
        $('ring').hidden = true;
        dirty = true;
        draw();
    }
    function draw() {
        if (!photo) return;
        if (view === 'Motion') {
            rebuild();
            scene.render(t, s, x, y);
        } else {
            const p = ctx(out);
            p.drawImage(view === 'Depth' ? map : photo, 0, 0);
            if (view === 'Overlay') {
                p.globalAlpha = s.mix / 100;
                p.drawImage(map, 0, 0);
                p.globalAlpha = 1;
            }
        }
        put('play', playing && view === 'Motion' ? 'Pause' : 'Play');
        put(
            'stats',
            view === 'Motion'
                ? scene.count + ' active planes · ' + s.ratio
                : photo.width + ' × ' + photo.height + ' · ' + view,
        );
        put(
            'hint',
            out.classList.contains('paint')
                ? 'Drag to paint · white is near'
                : view === 'Motion'
                  ? active
                      ? 'Tilt to move'
                      : s.pointer
                        ? 'Move pointer to explore'
                        : 'Loop preview'
                  : 'Uncropped source',
        );
        dirty = false;
    }
    function frame(now) {
        const dt = Math.min(100, now - last);
        last = now;
        if (photo && !job && !document.hidden) {
            if (view === 'Motion' && (playing || Math.abs(tx - x) + Math.abs(ty - y) > 0.0002)) {
                if (playing) t = (t + dt / 1000 / s.seconds) % 1;
                x += (tx - x) * 0.14;
                y += (ty - y) * 0.14;
                dirty = true;
            }
            if (dirty) {
                draw();
                $('time').value = t * 1000;
                put('clock', (s.seconds * t).toFixed(2) + ' / ' + s.seconds + 's');
            }
        }
        requestAnimationFrame(frame);
    }
    const listen = depthInput(out, (a, b, mode) => {
        if (view === 'Motion' && (mode === 'pointer' ? s.pointer && !active : active)) {
            tx = a;
            ty = b;
        }
    });
    function recenter() {
        tx = ty = x = y = 0;
        dirty = true;
    }
    function stopTilt() {
        active = false;
        listen(false);
        recenter();
    }
    function progress(label, amount) {
        put('progress', label);
        if (amount === undefined) $('meter').removeAttribute('value');
        else $('meter').value = amount;
    }
    function disable(b) {
        $('busy').hidden = !b;
        ui.querySelector('.tools').inert = b;
        ui.querySelector('.inspector').inert = b;
        ui.querySelector('.monitor').inert = b;
    }
    async function task(label, fn) {
        if (job) return;
        const j = (job = {});
        notice();
        disable(true);
        progress(label);
        try {
            await fn(j);
        } catch (e) {
            if (!j.cancelled) fail(e);
        } finally {
            if (job === j) {
                job = null;
                disable(false);
                dirty = true;
            }
        }
    }
    $('stop').onclick = () => {
        if (job) {
            job.cancelled = true;
            job.reject?.(Error('Cancelled'));
            worker?.terminate();
            worker = null;
            job = null;
            disable(false);
            notice('Cancelled.');
            dirty = true;
        }
    };
    const paths = [
        'Orbit',
        'Slider',
        'Crane',
        'Diagonal',
        'Figure eight',
        'Drift',
        'Dolly in',
        'Dolly out',
        'Still',
    ];
    const choices = {
        path: paths,
        ratio: ['Original', '16:9', '9:16', '1:1', '4:5', '3:2', '21:9'],
        layers: [2, 6, 10, 14, 20],
        model: ['depth', 'u2netp', 'modnet'],
        blend: ['Replace', 'Lift subject', 'Push back'],
        brush: ['Paint', 'Bring closer', 'Send farther', 'Restore', 'Smooth', 'Sample'],
        format: ['MP4', 'WebM', 'GIF', 'Interactive HTML', 'PNG frame', 'Depth PNG'],
        resolution: [480, 720, 1080, 1280, 1920],
        fps: [10, 12, 15, 20, 24, 25, 30],
        colors: [64, 128, 256],
    };
    const ranges = {
        seconds: [1, 15],
        travel: [0, 15],
        lift: [0, 15],
        push: [0, 45],
        phase: [0, 360],
        roll: [0, 8],
        intensity: [0, 150],
        pivot: [0, 100],
        crop: [0, 50],
        panX: [-100, 100],
        panY: [-100, 100],
        response: [0, 12],
        level: [1, 99],
        size: [1, 45],
        opacity: [1, 100],
        value: [0, 100],
        hardness: [0, 99],
        mix: [0, 100],
        exposure: [30, 170],
        contrast: [30, 180],
        saturation: [0, 200],
        mono: [0, 100],
        sepia: [0, 100],
        shade: [0, 100],
        bars: [0, 20],
        rate: [8, 50],
    };
    const node = (tag, text = '') => {
        const e = document.createElement(tag);
        e.textContent = text;
        return e;
    };
    function add(tag, text) {
        const e = node(tag, text);
        panel.append(e);
        return e;
    }
    const title = (v) => add('h3', v),
        help = (v) => add('p', v);
    function button(text, f, primary = false) {
        let b = node('button', text);
        b.onclick = f;
        if (primary) b.className = 'primary';
        return b;
    }
    function row(...a) {
        let v = add('div');
        v.className = 'row';
        v.append(...a);
    }
    function control(id, label, names) {
        const l = add('label', label),
            opt = choices[id],
            i = node(opt ? 'select' : 'input');
        i.id = id;
        if (opt) {
            opt.forEach((val, j) => i.add(new Option(names?.[j] ?? val, val)));
            i.value = s[id];
            l.append(i);
        } else if (ranges[id]) {
            const o = node('output', s[id]);
            [i.min, i.max] = ranges[id];
            i.type = 'range';
            i.min = ranges[id][0];
            i.max = ranges[id][1];
            i.value = s[id];
            l.append(o, i);
        } else {
            i.type = 'checkbox';
            i.checked = s[id];
            l.prepend(i);
        }
        i.oninput = () => {
            s[id] =
                i.type === 'checkbox'
                    ? i.checked
                    : typeof defaults[id] === 'number'
                      ? Number(i.value)
                      : i.value;
            if (ranges[id]) l.querySelector('output').value = s[id];
            if (id === 'pointer') recenter();
            if (id === 'tilt' && !s.tilt && active) {
                stopTilt();
                settings();
            }
            if (id === 'layers') invalidate();
            if (id === 'ratio') show('Motion');
            if (['model', 'format', 'ratio', 'resolution', 'brush', 'path'].includes(id)) settings();
            dirty = true;
        };
    }
    function settings() {
        panel.replaceChildren();
        if (!photo) {
            help('Open a photo or load the example to begin.');
            return;
        }
        const c = control;
        if (tab === 'Camera') {
            title('Camera movement');
            c('path', 'Loop path');
            c('seconds', 'Duration (seconds)');
            c('intensity', 'Depth intensity (%)');
            c('travel', 'Horizontal travel (%)');
            c('lift', 'Vertical travel (%)');
            c('push', 'Zoom excursion (%)');
            c('pivot', 'Stationary depth (%)');
            c('roll', 'Roll (degrees)');
            c('phase', 'Starting phase (degrees)');
            c('reverse', 'Reverse playback');
            title('Interaction');
            c('pointer', 'Follow pointer');
            c('response', 'Response (%)');
            c('tilt', 'Include tilt control in HTML');
            row(
                button(active ? 'Disable tilt' : 'Enable device tilt', async () => {
                    try {
                        if (active) stopTilt();
                        else {
                            await listen(true);
                            active = true;
                            s.tilt = true;
                            recenter();
                        }
                        settings();
                    } catch (e) {
                        fail(e);
                    }
                }),
                button('Recenter', async () => {
                    recenter();
                    if (active)
                        try {
                            await listen(true);
                        } catch (e) {
                            stopTilt();
                            fail(e);
                        }
                }),
            );
            help(
                'For interaction alone, use Still and enable pointer or tilt. Sensor permission requires a compatible device and HTTPS.',
            );
            title('Framing');
            c('ratio', 'Aspect ratio');
            c('crop', 'Extra crop (%)');
            c('panX', 'Horizontal framing');
            c('panY', 'Vertical framing');
            c('safe', 'Auto-crop to cover moving edges');
            row(
                button('Reset camera', () => {
                    for (const id of Object.keys(defaults).slice(0, Object.keys(defaults).indexOf('layers')))
                        s[id] = defaults[id];
                    stopTilt();
                    t = 0;
                    select('Camera');
                }),
            );
        } else if (tab === 'Depth') {
            title('Estimate depth');
            c('model', 'On-device AI', [
                'Depth Anything V2 Small · 27.3 MB',
                'U²-Net Portable · 4.6 MB',
                'MODNet portrait · 6.6 MB',
            ]);
            help(
                (s.model === 'depth'
                    ? 'Relative scene distance.'
                    : 'Subject mask for ' + (s.model === 'modnet' ? 'portraits.' : 'general objects.')) +
                    ' Shared runtime adds about 12 MB on first use. Only Run AI requests model files.',
            );
            if (s.model !== 'depth') c('blend', 'Combine with current map');
            row(button('Run AI', infer, true));
            c('layers', 'Motion planes', [
                '2 · Cutout',
                '6 · Fast',
                '10 · Balanced',
                '14 · Fine',
                '20 · Extra fine',
            ]);
            title('Depth adjustments');
            c('level', 'Cutout threshold (%)');
            row(...['Invert', 'Cutout', 'Smooth'].map((k) => button(k, () => edit(k))));
            row(...['Vertical', 'Radial', 'Flat'].map((k) => button(k, () => edit(k))));
            row(
                button('Import map', () => $('depthFile').click()),
                button('Save map', saveMap),
            );
            historyTools();
            help(
                'White is near. Black is far. Imported maps should match the original framing. Set 2 planes for a subject cutout or more for gradual depth.',
            );
        } else if (tab === 'Paint') {
            title('Correct depth');
            c('brush', 'Brush');
            c('size', 'Diameter (% of short edge)');
            c('value', 'Target depth (%)');
            c('opacity', 'Strength (%)');
            c('hardness', 'Hardness (%)');
            c('mix', 'Overlay opacity (%)');
            historyTools();
            row(
                button('Preview motion', () => show('Motion'), true),
                button('Paint overlay', () => show('Overlay')),
            );
            help(
                'Paint in Depth or Overlay view. Sample picks a depth from the image. Restore uses the last generated or imported map. Undo and redo store up to 12 changes.',
            );
        } else if (tab === 'Look') {
            title('Color treatment');
            const looks = {
                Natural: [100, 100, 100, 0, 0, 0, 0],
                Cinema: [98, 115, 80, 0, 13, 40, 6],
                Silver: [108, 127, 100, 100, 0, 33, 0],
                Archive: [110, 94, 78, 0, 45, 32, 0],
                Vivid: [103, 112, 133, 0, 0, 18, 0],
            };
            const fields = {
                exposure: 'Brightness',
                contrast: 'Contrast',
                saturation: 'Saturation',
                mono: 'Monochrome',
                sepia: 'Sepia',
                shade: 'Vignette',
                bars: 'Letterbox',
            };
            row(
                ...Object.entries(looks).map(([k, v]) =>
                    button(k, () => {
                        Object.keys(fields).forEach((f, i) => (s[f] = v[i]));
                        settings();
                        dirty = true;
                    }),
                ),
            );
            for (const [key, l] of Object.entries(fields)) c(key, l + ' (%)');
            if (!('filter' in ctx(out)))
                help('This browser lacks Canvas filters. Use Chrome for color adjustments.');
        } else {
            title('Render scene');
            c('format', 'Format');
            const gif = s.format === 'GIF',
                video = ['WebM', 'MP4', 'GIF'].includes(s.format),
                mapOnly = s.format === 'Depth PNG';
            if (!mapOnly) c('resolution', 'Long edge (px)');
            if (video) {
                c('fps', 'Frames per second');
                c('seconds', 'Duration (seconds)');
                if (gif) c('colors', 'Palette size');
                else c('rate', 'Encoding quality');
            }
            if (s.format === 'Interactive HTML') {
                c('pointer', 'Pointer interaction');
                c('tilt', 'Include tilt button');
                help(
                    'Self-contained full-bleed player with pause control. Includes your photo and depth map.',
                );
            }
            if (video)
                help(
                    'Exports one complete loop without pointer or tilt. ' +
                        (gif
                            ? 'GIF is capped at 720 px and 20 fps.'
                            : 'Video encoding depends on WebCodecs support.'),
                );
            if (gif && s.resolution > 720) help('The selected size will be reduced for GIF.');
            help(
                (mapOnly
                    ? [map.width, map.height]
                    : dims(gif ? Math.min(720, s.resolution) : s.resolution)
                ).join(' × ') + ' px',
            );
            row(button('Download ' + s.format, () => renderFile(false), true));
            if (host && ['Depth PNG', 'PNG frame', 'GIF'].includes(s.format))
                row(button('Save to Cloud', () => renderFile(true)));
            help(
                'Working photos are limited to 1920 px on the long edge. Higher output sizes may upscale smaller photos.',
            );
        }
    }
    function select(v) {
        tab = v;
        for (const b of all('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === v);
        settings();
        show(v === 'Paint' ? 'Overlay' : v === 'Depth' ? 'Depth' : 'Motion');
    }
    for (const b of all('[data-tab]')) b.onclick = () => select(b.dataset.tab);
    for (const b of all('[data-view]')) b.onclick = () => show(b.dataset.view);
    function gray(c) {
        const p = ctx(c),
            im = p.getImageData(0, 0, c.width, c.height),
            a = im.data;
        for (let i = 0; i < a.length; i += 4)
            a[i] = a[i + 1] = a[i + 2] = Math.round(a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114);
        p.putImageData(im, 0, 0);
        return c;
    }
    function snapshot() {
        const a = ctx(map).getImageData(0, 0, map.width, map.height).data,
            r = new Uint8Array(a.length / 4);
        for (let i = 0; i < r.length; i++) r[i] = a[i * 4];
        return r;
    }
    function putMap(a) {
        let p = ctx(map),
            im = p.createImageData(map.width, map.height);
        for (let i = 0; i < a.length; i++) {
            im.data.fill(a[i], i * 4, i * 4 + 3);
            im.data[i * 4 + 3] = 255;
        }
        p.putImageData(im, 0, 0);
        invalidate();
    }
    function remember() {
        undo.push(snapshot());
        if (undo.length > 12) undo.shift();
        redo = [];
        invalidate();
    }
    function historyTools() {
        row(
            button('Undo', () => back(undo, redo)),
            button('Redo', () => back(redo, undo)),
            button('Restore map', () => {
                remember();
                map = copy(base);
                dirty = true;
            }),
        );
    }
    function back(from, to) {
        if (!from.length) return notice('No more map changes in that direction.');
        to.push(snapshot());
        putMap(from.pop());
    }
    function gradient(c, style) {
        const p = ctx(c),
            w = c.width,
            h = c.height,
            g =
                style === 'Radial'
                    ? p.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.55)
                    : p.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, style === 'Radial' ? '#fff' : '#000');
        g.addColorStop(1, style === 'Radial' ? '#000' : '#fff');
        p.fillStyle = style === 'Flat' ? '#808080' : g;
        p.fillRect(0, 0, w, h);
    }
    function smooth(c) {
        const small = copy(c, Math.max(1, c.width >> 3), Math.max(1, c.height >> 3));
        return copy(small, c.width, c.height);
    }
    function edit(k) {
        remember();
        if (k === 'Invert' || k === 'Cutout')
            putMap(undo.at(-1).map((v) => (k === 'Invert' ? 255 - v : v >= s.level * 2.55 ? 255 : 0)));
        else if (k === 'Smooth') map = smooth(map);
        else gradient(map, k);
        show('Depth');
    }
    function applyMap(c) {
        remember();
        map = c;
        base = copy(c);
        show('Depth');
    }
    function brushPoint(e) {
        let b = out.getBoundingClientRect(),
            a = $('stage').getBoundingClientRect(),
            r = $('ring'),
            size = (Math.min(b.width, b.height) * s.size) / 100;
        Object.assign(r.style, {
            width: size + 'px',
            height: size + 'px',
            left: e.clientX - a.left + 'px',
            top: e.clientY - a.top + 'px',
        });
        r.hidden = false;
        return [((e.clientX - b.left) * map.width) / b.width, ((e.clientY - b.top) * map.height) / b.height];
    }
    function stamp(x, y) {
        const p = ctx(map),
            rad = Math.max(1, (Math.min(map.width, map.height) * s.size) / 200),
            g = p.createRadialGradient(x, y, 0, x, y, rad),
            v = Math.round(s.value * 2.55);
        g.addColorStop(s.hardness / 100, '#fff');
        g.addColorStop(1, '#fff0');
        const b = stroke.buf,
            k = ctx(b),
            l = Math.round(x - b.width / 2),
            top = Math.round(y - b.height / 2);
        k.setTransform(1, 0, 0, 1, -l, -top);
        k.clearRect(l, top, b.width, b.height);
        k.globalCompositeOperation = 'source-over';
        if (stroke.src) k.drawImage(stroke.src, 0, 0);
        else {
            k.fillStyle =
                s.brush === 'Bring closer'
                    ? 'white'
                    : s.brush === 'Send farther'
                      ? 'black'
                      : 'rgb(' + v + ',' + v + ',' + v + ')';
            k.fillRect(l, top, b.width, b.height);
        }
        k.globalCompositeOperation = 'destination-in';
        k.fillStyle = g;
        k.fillRect(l, top, b.width, b.height);
        p.globalAlpha = s.opacity / 100;
        p.drawImage(b, l, top);
        p.globalAlpha = 1;
        dirty = true;
    }
    out.onpointerdown = (e) => {
        if (!out.classList.contains('paint') || stroke || job || !photo) return;
        const [x, y] = brushPoint(e);
        if (s.brush === 'Sample') {
            s.value = Math.round(ctx(map).getImageData(Math.floor(x), Math.floor(y), 1, 1).data[0] / 2.55);
            s.brush = 'Paint';
            settings();
            return;
        }
        remember();
        out.setPointerCapture(e.pointerId);
        let size = Math.ceil((Math.min(map.width, map.height) * s.size) / 100) + 4;
        stroke = {
            x,
            y,
            id: e.pointerId,
            buf: canvas(size, size),
            src: s.brush === 'Restore' ? base : s.brush === 'Smooth' ? smooth(map) : null,
        };
        stamp(x, y);
    };
    out.onpointermove = (e) => {
        if (!out.classList.contains('paint') || !photo) return;
        let [x, y] = brushPoint(e);
        if (stroke?.id !== e.pointerId) return;
        let n = Math.ceil(
            Math.hypot(x - stroke.x, y - stroke.y) /
                Math.max(1, (Math.min(map.width, map.height) * s.size) / 500),
        );
        for (let i = 1; i <= n; i++)
            stamp(stroke.x + ((x - stroke.x) * i) / n, stroke.y + ((y - stroke.y) * i) / n);
        stroke.x = x;
        stroke.y = y;
    };
    out.onpointerleave = () => ($('ring').hidden = true);
    out.onpointerup =
        out.onpointercancel =
        out.onlostpointercapture =
            (e) => {
                if (stroke?.id === e.pointerId) stroke = null;
            };
    function infer() {
        task('Preparing model…', async (j) => {
            const model = s.model,
                depth = model === 'depth',
                portrait = model === 'modnet',
                a = photo.width,
                b = photo.height,
                unit = depth ? 14 : 32;
            const scale = Math.min(
                (depth ? 518 : 512) / Math.min(a, b),
                (depth ? 770 : 768) / Math.max(a, b),
            );
            const dim = (v) =>
                depth || portrait ? Math.max(unit, Math.round((v * scale) / unit) * unit) : 320;
            const w = dim(a),
                h = dim(b),
                pixels = ctx(copy(photo, w, h)).getImageData(0, 0, w, h).data;
            const url = URL.createObjectURL(
                new Blob(['(' + window.depthWorker.toString() + ')()'], { type: 'text/javascript' }),
            );
            const wr = (worker = new Worker(url));
            URL.revokeObjectURL(url);
            let result;
            try {
                result = await new Promise((resolve, reject) => {
                    j.reject = reject;
                    wr.onmessage = ({ data: d }) =>
                        d.status ? progress(d.status) : d.error ? reject(Error(d.error)) : resolve(d);
                    wr.onerror = (e) => reject(Error(e.message || 'AI worker unavailable.'));
                    wr.postMessage(
                        {
                            model,
                            w,
                            h,
                            pixels,
                            root,
                            base: new URL('../content-aware-fill/vendor/', root).href,
                        },
                        [pixels.buffer],
                    );
                });
            } finally {
                wr.terminate();
                if (worker === wr) worker = null;
            }
            if (j.cancelled) return;
            let c = canvas(result.w, result.h),
                p = ctx(c),
                im = p.createImageData(c.width, c.height);
            for (let i = 0; i < result.mask.length; i++) {
                let k = i * 4;
                im.data[k] = im.data[k + 1] = im.data[k + 2] = result.mask[i];
                im.data[k + 3] = 255;
            }
            p.putImageData(im, 0, 0);
            c = copy(c, a, b);
            if (!depth && s.blend !== 'Replace') {
                const k = ctx(c),
                    m = k.getImageData(0, 0, a, b),
                    before = snapshot();
                for (let i = 0; i < before.length; i++) {
                    let z = m.data[i * 4] / 255,
                        v = Math.round(before[i] * (1 - z) + (s.blend === 'Lift subject' ? 255 : 0) * z);
                    m.data.fill(v, i * 4, i * 4 + 3);
                }
                k.putImageData(m, 0, 0);
            }
            applyMap(c);
            notice('Map ready. Check the edges in Overlay, then select Motion to preview.');
        });
    }
    async function decode(file, max = 1920) {
        if (file.size > 50000000) throw Error('Use a JPEG, PNG or WebP up to 50 MB.');
        const data = new Uint8Array(await file.slice(0, 12).arrayBuffer());
        if (!(
            (data[0] === 255 && data[1] === 216) ||
            (data[0] === 137 && data[1] === 80) ||
            String.fromCharCode(...data.slice(8)) === 'WEBP'
        ))
            throw Error('Choose a JPEG, PNG or WebP.');
        const i = await createImageBitmap(file);
        try {
            const z = Math.min(1, max / Math.max(i.width, i.height));
            if (i.width * i.height > 64000000 || Math.min(i.width, i.height) * z < 32)
                throw Error('Choose a photo up to 64 MP with a less extreme aspect ratio.');
            return copy(i, Math.round(i.width * z), Math.round(i.height * z));
        } finally {
            i.close();
        }
    }
    function init(a, b, file, values = { ...defaults }) {
        stopTilt();
        invalidate();
        s = values;
        photo = a;
        map = b;
        base = copy(b);
        name = file;
        stroke = null;
        undo = [];
        redo = [];
        t = 0;
        playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        put('name', file + ' · ' + a.width + ' × ' + a.height);
        $('pick').hidden = true;
        out.hidden = false;
        for (const id of ['save', 'clear', 'export', 'time', 'play']) $(id).disabled = false;
        select('Camera');
    }
    function example() {
        task('Loading landscape…', async (j) => {
            const [a, m] = await Promise.all(
                ['lake.jpg', 'lake-depth.png'].map(async (f) =>
                    decode(await (await fetch(root + 'assets/' + f)).blob()),
                ),
            );
            if (!j.cancelled) {
                init(a, copy(m, a.width, a.height), 'Moraine Lake');
                notice(
                    'Example · Precomputed scene depth. Open your own photo, then select Depth to run AI or paint a map.',
                );
            }
        });
    }
    function openFile(f, kind) {
        if (!f) return;
        task('Opening ' + f.name, async (j) => {
            if (kind === 'project') {
                if (f.size > 55000000) throw Error('Project exceeds 55 MB.');
                const data = JSON.parse(await f.text()),
                    opts = { ...defaults };
                if (
                    data.version !== 'PZDM1' ||
                    ![data.photo, data.map].every(
                        (src) =>
                            typeof src === 'string' && /^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(src),
                    )
                )
                    throw Error('Invalid project images.');
                for (const k of Object.keys(opts)) {
                    const v = data.settings?.[k];
                    if (
                        typeof v !== typeof opts[k] ||
                        (choices[k] && !choices[k].includes(v)) ||
                        (ranges[k] && (!Number.isInteger(v) || v < ranges[k][0] || v > ranges[k][1]))
                    )
                        throw Error('Invalid project setting ' + k);
                    opts[k] = v;
                }
                const [a, b] = await Promise.all(
                    [data.photo, data.map].map(async (src) => decode(await (await fetch(src)).blob())),
                );
                if (a.width !== b.width || a.height !== b.height)
                    throw Error('Mismatched project dimensions.');
                if (!j.cancelled) init(a, gray(b), f.name, opts);
            } else {
                const a = await decode(f);
                if (j.cancelled) return;
                if (kind === 'depthFile' && photo) {
                    if (Math.abs(a.width / a.height / (photo.width / photo.height) - 1) > 0.025)
                        throw Error('Match the map aspect ratio to your source photo.');
                    applyMap(gray(copy(a, photo.width, photo.height)));
                } else {
                    const m = canvas(a.width, a.height);
                    gradient(m, 'Vertical');
                    init(a, m, f.name);
                    notice(
                        'Starter depth · The bottom moves closer. Choose Depth to estimate the real scene or import a map. Transparent pixels are flattened on black.',
                    );
                    select('Depth');
                }
            }
        });
    }
    const png = (c) =>
        new Promise((resolve, reject) =>
            c.toBlob((b) => (b ? resolve(b) : reject(Error('PNG encoding failed.')))),
        );
    function saveMap() {
        if (map)
            png(map)
                .then((b) => download(b, 'depth.png'))
                .catch(fail);
    }
    function renderFile(cloud) {
        task('Preparing export…', async (j) => {
            const config = { ...s },
                f = s.format,
                [w, h] = dims(f === 'GIF' ? Math.min(720, s.resolution) : s.resolution);
            if (
                ['GIF', 'WebM', 'MP4'].includes(f) &&
                (s.path === 'Still' ||
                    (!s.push &&
                        !s.roll &&
                        (!s.intensity ||
                            s.path.startsWith('Dolly') ||
                            (!(s.path === 'Crane' ? 0 : s.travel) && !(s.path === 'Slider' ? 0 : s.lift)))))
            )
                throw Error(
                    'Choose a moving camera path for video or GIF. Use HTML for pointer-only interaction.',
                );
            let blob, ext;
            if (f === 'Interactive HTML') {
                blob = depthHTML(config, w, h, photo, map);
                ext = 'html';
            } else if (f === 'Depth PNG') {
                blob = await png(map);
                ext = 'png';
            } else {
                const c = canvas(w, h);
                invalidate();
                const size = Math.min(1, Math.max(w / photo.width, h / photo.height) * 1.25),
                    a = Math.round(photo.width * size),
                    b = Math.round(photo.height * size);
                const exp = depthScene(c, copy(photo, a, b), copy(map, a, b), s.layers);
                try {
                    if (f === 'PNG frame') {
                        exp.render(t, config, x, y);
                        blob = await png(c);
                        ext = 'png';
                    } else {
                        ext = f.toLowerCase();
                        blob = await depthEncode(root, c, exp.render, config, j, (i, n) =>
                            progress('Frame ' + i + ' / ' + n, i / n),
                        );
                    }
                } finally {
                    exp.dispose();
                }
            }
            if (j.cancelled) return;
            const file = (f === 'Depth PNG' ? 'depth-map' : 'depth-motion') + '.' + ext;
            if (cloud) {
                if (!window.PZCCloudSave) throw Error('Cloud unavailable. Use Download to save locally.');
                $('stop').disabled = true;
                try {
                    await window.PZCCloudSave.save([{ name: file, blob }], {
                        folder: 'Tools/Depth Motion Studio',
                    });
                } finally {
                    $('stop').disabled = false;
                }
            } else download(blob, file);
            notice(
                file +
                    ' · ' +
                    (blob.size / 1e6).toFixed(2) +
                    ' MB · ' +
                    (cloud ? 'Sent to Cloud' : 'Download prepared'),
            );
        });
    }
    $('open').onclick = $('pick').onclick = () => $('photo').click();
    $('demo').onclick = example;
    $('load').onclick = () => $('project').click();
    $('save').onclick = () => {
        if (photo)
            download(
                new Blob(
                    [
                        JSON.stringify({
                            version: 'PZDM1',
                            photo: photo.toDataURL(),
                            map: map.toDataURL(),
                            settings: s,
                        }),
                    ],
                    { type: 'application/json' },
                ),
                'depth-motion.json',
            );
    };
    $('export').onclick = () => {
        if (photo) {
            select('Export');
            panel.scrollIntoView({ block: 'nearest' });
        }
    };
    $('clear').onclick = () => {
        invalidate();
        stopTilt();
        photo = map = base = stroke = null;
        undo = [];
        redo = [];
        out.width = 1;
        out.hidden = true;
        $('pick').hidden = false;
        put('name', 'Drop a photograph');
        notice();
        for (const id of ['stats', 'hint', 'clock']) put(id, '');
        for (const id of ['save', 'clear', 'export', 'play', 'time']) $(id).disabled = true;
        $('time').value = 0;
        put('play', 'Play');
        settings();
    };
    for (const id of ['photo', 'project', 'depthFile'])
        $(id).onchange = (e) => {
            openFile(e.target.files[0], id);
            e.target.value = '';
        };
    ui.ondragover = (e) => e.preventDefault();
    ui.ondrop = (e) => {
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        openFile(f, f?.name.endsWith('.json') ? 'project' : 'photo');
    };
    $('time').oninput = () => {
        playing = false;
        t = Number($('time').value) / 1000;
        if (view !== 'Motion') show('Motion');
        dirty = true;
    };
    $('play').onclick = () => {
        playing = view !== 'Motion' || !playing;
        show('Motion');
    };
    $('full').onclick = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await ui.querySelector('.monitor').requestFullscreen();
        } catch {
            notice('Fullscreen is unavailable in this browser.', true);
        }
    };
    document.addEventListener('fullscreenchange', () =>
        put('full', document.fullscreenElement ? 'Exit' : 'Expand'),
    );
    $('clear').click();
    // One-use, same-origin transfer from Depth Studio. No project bytes in the URL or storage.
    if (/^#depth-[a-f0-9-]{36}$/.test(location.hash) && window.BroadcastChannel) {
        const channel = new BroadcastChannel(location.hash.slice(1));
        window.history.replaceState(null, '', location.pathname + location.search);
        notice('Waiting for Depth Studio…');
        const expiry = setTimeout(() => {
            channel.close();
            if (!photo) notice('Transfer expired. Use Open project to load a saved scene.');
        }, 30000);
        channel.onmessage = ({ data }) => {
            if (!(data instanceof File) || photo || job) return;
            clearTimeout(expiry);
            channel.postMessage('received');
            channel.close();
            openFile(data, 'project');
        };
        channel.postMessage('ready');
    } else example();
    requestAnimationFrame(frame);
})();
