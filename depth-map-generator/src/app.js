'use strict';
(() => {
    const root = new URL('../', document.currentScript.src).href,
        ui = document.querySelector('.pzdepth'),
        $ = (id) => ui.querySelector('#' + id),
        all = (s) => [...ui.querySelectorAll(s)],
        out = $('out'),
        panel = $('panel'),
        host = ui.classList.contains('live'),
        F = depthFiles(),
        R = depthRender();
    const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
        ctx = (c) => c.getContext('2d', { willReadFrequently: true }),
        copy = (img, w = img.width, h = img.height) => {
            const c = canvas(w, h),
                p = ctx(c);
            p.fillStyle = 'black';
            p.fillRect(0, 0, w, h);
            p.imageSmoothingQuality = 'high';
            p.drawImage(img, 0, 0, w, h);
            return c;
        };
    const defaults = {
        model: 'fast',
        detail: 392,
        mirror: false,
        combine: 'Bring forward',
        palette: 'Grayscale',
        mix: 55,
        brush: 'Paint',
        size: 9,
        strength: 65,
        hardness: 50,
        value: 85,
        protect: 20,
        focus: 70,
        band: 10,
        blur: 14,
        side: 'Behind',
        aperture: 'Round',
        spark: 10,
        light: 22,
        direction: 235,
        fog: 14,
        falloff: 150,
        tint: '#e4ecfa',
        far: 0,
        near: 100,
        feather: 4,
        sat: 100,
        ev: 0,
        warm: 0,
        yaw: -18,
        pitch: 25,
        height: 35,
        zoom: 81,
        surface: 'Texture',
        bump: 12,
        format: '16-bit PNG',
        width: 120,
        base: 3,
        relief: 14,
        grid: 160,
    };
    let s = { ...defaults },
        photo,
        w,
        h,
        preview,
        a,
        pw,
        ph,
        d,
        initial,
        small,
        tab = 'Depth',
        view = '3D',
        job,
        drag,
        scheduled = false,
        undo = [],
        redo = [],
        timer;
    const clamp = (v) => Math.max(0, Math.min(1, v)),
        put = (id, v) => ($(id).textContent = v),
        notice = (v = '', error = false) => {
            put('notice', v);
            $('notice').classList.toggle('error', error);
        },
        fail = (e) => notice(e.message || 'Unable to complete this operation.', true);
    const download = (blob, file) => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = file;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    };
    function histogram() {
        let c = $('hist'),
            p = ctx(c),
            bins = new Uint32Array(128);
        for (const z of d) bins[Math.min(127, (z * 128) | 0)]++;
        p.clearRect(0, 0, 512, 52);
        const m = Math.log1p(Math.max(...bins));
        for (let i = 0; i < 128; i++) {
            p.fillStyle =
                i / 127 >= s.far / 100 && i / 127 <= s.near / 100
                    ? host
                        ? '#008065'
                        : '#325aae'
                    : '#b6c6d7';
            p.fillRect(i * 4, 52, 3, (-51 * Math.log1p(bins[i])) / m);
        }
    }
    function draw() {
        scheduled = false;
        if (!photo) return;
        small ??= F.resize(d, w, h, pw, ph);
        if (view === 'Photo') ctx(out).drawImage(preview, 0, 0);
        else {
            const data =
                view === '3D' ? R.mesh(a, small, pw, ph, s) : R.image(a, small, pw, ph, s, view, false);
            ctx(out).putImageData(new ImageData(data, pw, ph), 0, 0);
        }
    }
    function request() {
        if (!scheduled) {
            scheduled = true;
            requestAnimationFrame(draw);
        }
    }
    function update() {
        small = null;
        request();
        if (!drag) histogram();
    }
    function show(v) {
        if (!photo) return;
        view = v;
        for (const b of all('[data-view]')) b.setAttribute('aria-pressed', b.dataset.view === v);
        out.className =
            v === '3D'
                ? 'orbit'
                : tab === 'Paint' && ['Map', 'Overlay'].includes(v)
                  ? 'paint'
                  : v === 'Effects'
                    ? 'pick'
                    : '';
        $('ring').hidden = true;
        put(
            'hint',
            v === '3D'
                ? tab === '3D'
                    ? 'Drag to orbit · scroll to zoom'
                    : 'Drag to orbit · 3D tab for settings'
                : out.className === 'paint'
                  ? 'Drag to paint'
                  : v === 'Effects'
                    ? 'Click to set focus'
                    : 'Move over the map to sample',
        );
        request();
    }
    function stop() {
        clearInterval(timer);
        timer = null;
    }
    function select(v) {
        stop();
        tab = v;
        for (const b of all('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === v);
        settings();
        if (v !== 'Export') show({ Depth: 'Map', Paint: 'Overlay', Effects: 'Effects', '3D': '3D' }[v]);
    }
    for (const b of all('[data-tab]')) b.onclick = () => select(b.dataset.tab);
    for (const b of all('[data-view]'))
        b.onclick = () => {
            stop();
            show(b.dataset.view);
        };
    function progress(v) {
        put('progress', v);
    }
    function disabled(v) {
        $('busy').hidden = !v;
        for (const cls of ['.tools', '.monitor', '.inspector']) ui.querySelector(cls).inert = v;
    }
    async function task(label, fn) {
        if (job) return;
        stop();
        const j = (job = {});
        notice();
        disabled(true);
        progress(label);
        try {
            await fn(j);
        } catch (e) {
            if (!j.cancelled) fail(e);
        } finally {
            j.worker?.terminate();
            if (job === j) {
                job = null;
                disabled(false);
            }
        }
    }
    $('stop').onclick = () => {
        if (job) {
            job.cancelled = true;
            job.worker?.terminate();
            job.reject?.(Error('Cancelled'));
            job = null;
            disabled(false);
            notice('Cancelled.');
        }
    };
    function run(j, fn, data) {
        const code = fn === depthInference ? '' : depthRender.toString() + ';';
        const u = URL.createObjectURL(
            new Blob([code + '(' + fn.toString() + ')()'], { type: 'text/javascript' }),
        );
        const wr = (j.worker = new Worker(u));
        URL.revokeObjectURL(u);
        return new Promise((resolve, reject) => {
            j.reject = reject;
            wr.onerror = (e) => reject(Error(e.message || 'Worker unavailable.'));
            wr.onmessage = ({ data: r }) =>
                r.status ? progress(r.status) : r.error ? reject(Error(r.error)) : resolve(r);
            wr.postMessage(data);
        });
    }
    const choices = {
        model: ['fast', 'full', 'base', 'subject', 'portrait'],
        detail: [294, 392, 518],
        combine: ['Bring forward', 'Send back', 'Replace'],
        palette: ['Grayscale', 'Terrain', 'Heat', 'Contours'],
        brush: ['Paint', 'Raise', 'Lower', 'Smooth', 'Restore', 'Sample'],
        aperture: ['Round', '6', '8'],
        side: ['Behind', 'Both', 'In front'],
        surface: ['Texture', 'Clay', 'Wire'],
        format: [
            '16-bit PNG',
            'Map PNG',
            'Effects PNG',
            'Cutout PNG',
            'Mask PNG',
            'Normals PNG',
            '3D PNG',
            'Relief STL',
            'Motion project',
        ],
        grid: [80, 160, 256, 400],
    };
    const ranges = {
        mix: [0, 100],
        size: [1, 50],
        strength: [1, 100],
        hardness: [0, 98],
        value: [0, 100],
        protect: [0, 100],
        focus: [0, 100],
        band: [0, 50],
        blur: [0, 50],
        spark: [0, 100],
        light: [0, 100],
        direction: [0, 360],
        fog: [0, 100],
        falloff: [30, 400],
        far: [0, 100],
        near: [0, 100],
        feather: [0, 40],
        sat: [0, 200],
        ev: [-75, 75],
        warm: [-70, 70],
        yaw: [-85, 85],
        pitch: [-80, 80],
        height: [0, 100],
        zoom: [30, 220],
        bump: [1, 100],
        width: [25, 300],
        base: [1, 20],
        relief: [1, 80],
    };
    const node = (tag, text = '') => {
        let e = document.createElement(tag);
        e.textContent = text;
        return e;
    };
    function add(tag, text) {
        let e = node(tag, text);
        panel.append(e);
        return e;
    }
    const title = (v) => add('h3', v),
        help = (v) => add('p', v);
    function btn(text, f, primary = false) {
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
    function sync(k, v) {
        s[k] = v;
        const i = $(k);
        if (i) {
            i.value = v;
            if (i.previousElementSibling?.tagName === 'OUTPUT') i.previousElementSibling.value = v;
        }
    }
    function c(id, label, names) {
        const l = add('label', label),
            opt = choices[id],
            i = node(opt ? 'select' : 'input');
        i.id = id;
        if (opt) {
            opt.forEach((v, j) => i.add(new Option(names?.[j] ?? v, v)));
            i.value = s[id];
            l.append(i);
        } else if (ranges[id]) {
            const o = node('output', s[id]);
            i.type = 'range';
            [i.min, i.max] = ranges[id];
            i.value = s[id];
            l.append(o, i);
        } else if (id === 'tint') {
            i.type = 'color';
            i.value = s[id];
            l.append(i);
        } else {
            i.type = 'checkbox';
            i.checked = s[id];
            l.prepend(i);
        }
        i.oninput = () => {
            const value =
                i.type === 'checkbox'
                    ? i.checked
                    : typeof defaults[id] === 'number'
                      ? Number(i.value)
                      : i.value;
            s[id] = value;
            if (ranges[id]) sync(id, value);
            if (id === 'focus') stop();
            if (id === 'near' || id === 'far') {
                if (s.far > s.near) sync(id === 'near' ? 'far' : 'near', value);
                histogram();
            }
            if (id === 'model' || id === 'format') {
                settings();
                $(id)?.focus({ preventScroll: true });
            }
            if (id === 'palette') show('Map');
            if (tab === '3D' && id !== 'bump') show('3D');
            if (tab === 'Effects' && (!['near', 'far', 'feather'].includes(id) || view !== 'Mask'))
                show('Effects');
            request();
        };
    }
    function histories() {
        row(
            btn('Undo', () => history(undo, redo)),
            btn('Redo', () => history(redo, undo)),
            btn('Restore', () => {
                remember();
                d = initial.slice();
                update();
            }),
        );
    }
    function settings() {
        panel.replaceChildren();
        if (!photo) {
            help('Open a photograph or try the example.');
            return;
        }
        if (tab === 'Depth') {
            title('Depth estimation');
            c('model', 'AI model', [
                'V2 Quick · 27.3 MB',
                'V2 Float · 99.1 MB',
                'V3 Base · 412.7 MB',
                'Object mask · 4.6 MB',
                'Portrait mask · 6.6 MB',
            ]);
            const mask = ['portrait', 'subject'].includes(s.model);
            if (mask) {
                c('combine', 'Use mask to');
                help('Separates the subject. Bring forward or send back adjusts the current depth map.');
            } else {
                c('detail', 'Target short edge (770 px long-edge cap)', [
                    '294 px · Fast',
                    '392 px · Standard',
                    '518 px · Detailed',
                ]);
                c('mirror', 'Average original and mirrored passes');
                help(
                    s.model === 'base'
                        ? 'Depth Anything V3 Base downloads from Hugging Face. Use a desktop with ample memory.'
                        : 'Depth Anything V2 Small · ' +
                              (s.model === 'full'
                                  ? 'Full precision weights.'
                                  : 'Quantized for smaller downloads.'),
                );
            }
            row(btn(mask ? 'Apply AI mask' : 'Generate depth', infer, true));
            help(
                'Only the selected model loads on request. First use also loads a shared 12 MB runtime. Inference runs on this device.',
            );
            title('Map adjustments');
            c('palette', 'Display palette');
            row(...['Invert', 'Stretch', 'Smooth'].map((k) => btn(k, () => edit(k))));
            row(...['Nearer', 'Farther', 'Vertical'].map((k) => btn(k, () => edit(k))));
            row(
                btn('Refine along photo edges', () =>
                    task('Refining boundaries…', async (j) => {
                        const { pixels } = await run(j, depthFilterWorker, {
                            a: ctx(photo).getImageData(0, 0, w, h).data,
                            d,
                            w,
                            h,
                            mode: 'Refine',
                        });
                        if (!j.cancelled) {
                            remember();
                            d = pixels;
                            update();
                            show('Map');
                            notice(
                                'Map smoothed using photo colors. Check fine details in Overlay or undo the pass.',
                            );
                        }
                    }),
                ),
            );
            histories();
            help(
                'Use Stretch to spread the middle 98% of values across the full range. Palettes affect the display and Map PNG only.',
            );
        } else if (tab === 'Paint') {
            title('Correct the depth map');
            c('brush', 'Tool');
            c('size', 'Diameter (%)');
            c('value', 'Target depth (%)');
            c('strength', 'Strength (%)');
            c('hardness', 'Hardness (%)');
            c('protect', 'Protect color edges (%)');
            c('mix', 'Overlay opacity (%)');
            histories();
            help(
                'Paint on Overlay or Map. Sample picks a depth. Edge protection limits changes to colors close to the first pixel in your stroke. Restore uses the last imported or generated map.',
            );
        } else if (tab === 'Effects') {
            title('Lens blur');
            c('focus', 'Focal depth (%)');
            c('band', 'In-focus band (%)');
            c('blur', 'Blur radius at 800 px');
            c('side', 'Defocus');
            c('aperture', 'Aperture', ['Circular', 'Hexagonal', 'Octagonal']);
            c('spark', 'Highlight boost');
            row(
                btn('Shift focus', () => {
                    if (timer) {
                        stop();
                        return;
                    }
                    show('Effects');
                    let start = performance.now();
                    timer = setInterval(() => {
                        if (document.hidden) return;
                        sync('focus', Math.round(50 - 48 * Math.cos((performance.now() - start) / 1500)));
                        request();
                    }, 80);
                }),
                btn('Freeze', stop),
            );
            title('Atmosphere and light');
            c('fog', 'Fog density (%)');
            c('falloff', 'Distance falloff (%)');
            c('tint', 'Fog color');
            c('light', 'Surface lighting (%)');
            c('direction', 'Light angle (°)');
            title('Selective grading');
            c('far', 'Far limit (%)');
            c('near', 'Near limit (%)');
            c('feather', 'Mask feather (%)');
            c('sat', 'Saturation (%)');
            c('ev', 'Brightness (%)');
            c('warm', 'Warmth');
            row(
                btn('View mask', () => show('Mask')),
                btn('Reset effects', () => {
                    stop();
                    for (let k of 'focus band blur side aperture spark light direction fog falloff tint far near feather sat ev warm'.split(
                        ' ',
                    ))
                        s[k] = defaults[k];
                    settings();
                    histogram();
                    show('Effects');
                }),
            );
        } else if (tab === '3D') {
            title('Relief viewer');
            c('surface', 'Surface');
            c('yaw', 'Orbit (°)');
            c('pitch', 'Tilt (°)');
            c('height', 'Displacement (%)');
            c('zoom', 'Zoom (%)');
            row(
                btn('Reset view', () => {
                    for (let k of ['yaw', 'pitch', 'height', 'zoom']) s[k] = defaults[k];
                    select('3D');
                }),
            );
            title('Surface normals');
            c('bump', 'Normal strength');
            row(
                btn('Preview normals', () => show('Normals')),
                btn('Print settings', () => {
                    s.format = 'Relief STL';
                    select('Export');
                }),
            );
            help(
                'Drag the relief to orbit. This is a height field viewed from the front. Print dimensions are set separately in Export.',
            );
        } else {
            title('Export');
            c('format', 'File type');
            if (s.format === 'Relief STL') {
                c('width', 'Width (mm)');
                c('base', 'Flat base (mm)');
                c('relief', 'Raised height (mm)');
                c('grid', 'Mesh resolution');
                help('Closed binary STL with dimensions in millimeters. Check the model in your slicer.');
            } else if (s.format === 'Motion project') {
                help(
                    'Download a project with the photo and an 8-bit depth map. Open it using Open project in Depth Motion Studio.',
                );
                row(btn('Animate in Depth Motion Studio ↗', transfer));
            } else
                help(
                    s.format === '16-bit PNG'
                        ? 'Single-channel grayscale depth. White is near. The preview palette is ignored.'
                        : s.format === 'Map PNG'
                          ? '8-bit display with the current palette.'
                          : s.format === '3D PNG'
                            ? 'Rendered relief with transparent background.'
                            : 'Uses the current Effects and depth settings.',
                );
            help(w + ' × ' + h + ' working pixels');
            row(btn('Download ' + s.format, () => save(false), true));
            if (host && s.format.endsWith('PNG') && s.format !== '16-bit PNG')
                row(btn('Save to Cloud', () => save(true)));
            help(
                'Keep the 16-bit PNG for precise editing.' +
                    (host ? ' Cloud saving is available for rendered 8-bit PNG files.' : ''),
            );
        }
    }
    function remember() {
        undo.push(d.slice());
        if (undo.length > Math.min(10, Math.max(2, Math.floor(18000000 / d.length)))) undo.shift();
        redo = [];
    }
    function history(src, dst) {
        if (!src.length) return notice('No more map changes in that direction.');
        dst.push(d);
        d = src.pop();
        update();
    }
    function apply(z) {
        remember();
        d = z;
        initial = z.slice();
        show('Map');
        update();
    }
    function edit(k) {
        remember();
        if (k === 'Smooth') d = F.resize(F.resize(d, w, h, w >> 2, h >> 2), w >> 2, h >> 2, w, h);
        else if (k === 'Stretch') {
            const sorted = d.slice().sort(),
                l = sorted[Math.floor(d.length * 0.01)],
                r = sorted[Math.floor(d.length * 0.99)];
            if (r - l > 0.00001) for (let i = 0; i < d.length; i++) d[i] = clamp((d[i] - l) / (r - l));
        } else
            for (let i = 0; i < d.length; i++)
                d[i] =
                    k === 'Vertical'
                        ? Math.floor(i / w) / (h - 1)
                        : k === 'Invert'
                          ? 1 - d[i]
                          : k === 'Nearer'
                            ? Math.sqrt(d[i])
                            : d[i] ** 2;
        show('Map');
        update();
    }
    function point(e) {
        const b = out.getBoundingClientRect(),
            x = Math.min(w - 1, Math.floor(w * clamp((e.clientX - b.left) / b.width))),
            y = Math.min(h - 1, Math.floor(h * clamp((e.clientY - b.top) / b.height)));
        if (out.className === 'paint') {
            const r = $('ring'),
                a = $('stage').getBoundingClientRect(),
                size = (Math.min(b.width, b.height) * s.size) / 100;
            r.hidden = false;
            Object.assign(r.style, {
                left: e.clientX - a.left + 'px',
                top: e.clientY - a.top + 'px',
                width: size + 'px',
                height: size + 'px',
            });
        }
        return { x, y, i: y * w + x };
    }
    function stamp(x, y) {
        const r = Math.max(1, (s.size * Math.min(w, h)) / 200),
            src = undo.at(-1);
        for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(h - 1, y + r); j++)
            for (let u = Math.max(0, Math.floor(x - r)); u <= Math.min(w - 1, x + r); u++) {
                const dist = ((u - x) ** 2 + (j - y) ** 2) / (r * r);
                if (dist > 1) continue;
                const i = j * w + u;
                let weight = (s.strength / 100) * clamp((1 - Math.sqrt(dist)) / (1 - s.hardness / 100));
                if (s.protect) {
                    const b =
                            4 * (Math.min(ph - 1, Math.floor((j * ph) / h)) * pw + Math.floor((u * pw) / w)),
                        v = drag.rgb;
                    weight *= clamp(
                        1 -
                            ((Math.abs(v[0] - a[b]) + Math.abs(v[1] - a[b + 1]) + Math.abs(v[2] - a[b + 2])) *
                                s.protect) /
                                28000,
                    );
                }
                let target = s.value / 100;
                if (s.brush === 'Raise') target = 1;
                if (s.brush === 'Lower') target = 0;
                if (s.brush === 'Restore') target = initial[i];
                if (s.brush === 'Smooth') {
                    let z = 0;
                    for (let dy = -3; dy <= 3; dy += 3)
                        for (let dx = -3; dx <= 3; dx += 3)
                            z +=
                                src[
                                    Math.min(h - 1, Math.max(0, j + dy)) * w +
                                        Math.min(w - 1, Math.max(0, u + dx))
                                ];
                    target = z / 9;
                }
                d[i] += (target - d[i]) * weight;
            }
        small = null;
        request();
    }
    out.onpointerdown = (e) => {
        if (!photo || drag || job) return;
        const { x, y, i } = point(e);
        if (view === 'Effects') {
            stop();
            sync('focus', Math.round(d[i] * 100));
            request();
            return;
        }
        if (out.className === 'paint' && s.brush === 'Sample') {
            s.value = Math.round(d[i] * 100);
            s.brush = 'Paint';
            settings();
            return;
        }
        if (view !== '3D' && out.className !== 'paint') return;
        drag = { id: e.pointerId, x, y, yaw: s.yaw, pitch: s.pitch };
        out.setPointerCapture(e.pointerId);
        if (view !== '3D') {
            remember();
            drag.rgb = ctx(preview).getImageData(
                Math.floor((x * pw) / w),
                Math.floor((y * ph) / h),
                1,
                1,
            ).data;
            stamp(x, y);
        }
    };
    out.onpointermove = (e) => {
        if (!photo || job) return;
        const { x, y, i } = point(e);
        if (view !== '3D')
            put('hint', x + ', ' + y + ' · ' + d[i].toFixed(5) + ' · ' + Math.round(d[i] * 65535));
        if (e.pointerId !== drag?.id) return;
        if (view === '3D') {
            sync('yaw', Math.min(85, Math.max(-85, Math.round(drag.yaw + ((x - drag.x) * 180) / w))));
            sync('pitch', Math.min(80, Math.max(-80, Math.round(drag.pitch + ((y - drag.y) * 180) / h))));
            request();
        } else {
            const count = Math.ceil(
                Math.hypot(x - drag.x, y - drag.y) / Math.max(1, (s.size * Math.min(w, h)) / 450),
            );
            for (let i = 1; i <= count; i++)
                stamp(
                    Math.round(drag.x + ((x - drag.x) * i) / count),
                    Math.round(drag.y + ((y - drag.y) * i) / count),
                );
            drag.x = x;
            drag.y = y;
        }
    };
    out.onpointerup =
        out.onlostpointercapture =
        out.onpointercancel =
            (e) => {
                if (drag?.id === e.pointerId) {
                    drag = null;
                    histogram();
                }
            };
    out.onpointerleave = () => ($('ring').hidden = true);
    out.addEventListener(
        'wheel',
        (e) => {
            if (view === '3D' && photo && tab === '3D') {
                e.preventDefault();
                sync('zoom', Math.min(220, Math.max(30, s.zoom - 5 * Math.sign(e.deltaY))));
                request();
            }
        },
        { passive: false },
    );
    function infer() {
        task('Preparing model…', async (j) => {
            const model = s.model,
                portrait = model === 'portrait',
                mask = portrait || model === 'subject',
                unit = portrait ? 32 : 14;
            const scale = Math.min(
                    (portrait ? 512 : s.detail) / Math.min(w, h),
                    (portrait ? 768 : 770) / Math.max(w, h),
                ),
                dim = (v) =>
                    model === 'subject' ? 320 : Math.max(unit, Math.round((v * scale) / unit) * unit);
            const W = dim(w),
                H = dim(h),
                pixels = ctx(copy(photo, W, H)).getImageData(0, 0, W, H).data;
            const result = await run(j, depthInference, {
                root,
                model,
                w: W,
                h: H,
                pixels,
                mirror: s.mirror,
            });
            if (j.cancelled) return;
            const z = F.resize(result.d, W, H, w, h);
            if (mask && s.combine !== 'Replace')
                for (let i = 0; i < d.length; i++)
                    z[i] = d[i] * (1 - z[i]) + (s.combine === 'Bring forward' ? z[i] : 0);
            apply(z);
            notice(
                (mask ? 'Subject mask' : 'Relative depth') +
                    ' · ' +
                    W +
                    ' × ' +
                    H +
                    ' inference · ' +
                    w +
                    ' × ' +
                    h +
                    ' working map. Check boundaries in Overlay.',
            );
        });
    }
    async function decode(f) {
        if (!f || f.size > 50000000) throw Error('Use a JPEG, PNG or WebP up to 50 MB.');
        const data = new Uint8Array(await f.slice(0, 12).arrayBuffer());
        if (!(
            (data[0] === 255 && data[1] === 216) ||
            (data[0] === 137 && data[1] === 80) ||
            String.fromCharCode(...data.slice(8)) === 'WEBP'
        ))
            throw Error('Choose a JPEG, PNG or WebP.');
        const i = await createImageBitmap(f);
        try {
            const scale = Math.min(1, 1920 / Math.max(i.width, i.height));
            if (i.width * i.height > 64000000 || Math.min(i.width, i.height) * scale < 32)
                throw Error('Use up to 64 MP with a shorter edge of at least 32 working pixels.');
            return copy(i, Math.round(i.width * scale), Math.round(i.height * scale));
        } finally {
            i.close();
        }
    }
    function init(img, z, name) {
        s = { ...defaults };
        photo = img;
        w = img.width;
        h = img.height;
        drag = null;
        undo = [];
        redo = [];
        const scale = Math.min(1, 900 / Math.max(w, h));
        pw = out.width = Math.round(w * scale);
        ph = out.height = Math.round(h * scale);
        preview = copy(img, pw, ph);
        a = ctx(preview).getImageData(0, 0, pw, ph).data;
        d = z || Float32Array.from({ length: w * h }, (_, i) => Math.floor(i / w) / (h - 1));
        initial = d.slice();
        out.hidden = false;
        $('pick').hidden = true;
        for (const k of ['load', 'save', 'export', 'clear']) $(k).disabled = false;
        put('name', name);
        put('stats', w + ' × ' + h + ' · 32-bit float');
        update();
        select('Depth');
        show(z ? '3D' : 'Photo');
        notice(
            z
                ? 'Example · V2 Float depth. Drag to orbit, or choose Map to inspect the grayscale values.'
                : 'Starter map · Vertical gradient only. Choose Generate depth, paint or import a map. Alpha is flattened on black.',
        );
    }
    function openFile(f, asMap = false) {
        if (!f) return;
        task('Reading image…', async (j) => {
            if (asMap && photo) {
                if (f.size > 50000000) throw Error('Map exceeds 50 MB.');
                let z = await F.read(f),
                    exact = !!z;
                if (!z) {
                    let c = await decode(f),
                        pixels = ctx(c).getImageData(0, 0, c.width, c.height).data;
                    z = {
                        w: c.width,
                        h: c.height,
                        d: Float32Array.from(
                            { length: c.width * c.height },
                            (_, i) =>
                                (pixels[i * 4] * 0.299 +
                                    pixels[i * 4 + 1] * 0.587 +
                                    pixels[i * 4 + 2] * 0.114) /
                                255,
                        ),
                    };
                }
                if (Math.abs(z.w / z.h / (w / h) - 1) > 0.025)
                    throw Error('Choose a depth map with the same aspect ratio as the photograph.');
                if (!j.cancelled) {
                    apply(F.resize(z.d, z.w, z.h, w, h));
                    notice(
                        (exact ? '16-bit grayscale' : '8-bit image') +
                            ' imported' +
                            (w === z.w && h === z.h ? '.' : ' and resized to the photograph.'),
                    );
                }
            } else {
                const img = await decode(f);
                if (!j.cancelled) init(img, null, f.name);
            }
        });
    }
    function demo() {
        task('Preparing example…', async (j) => {
            const [img, z] = await Promise.all([
                fetch(root + '../depth-motion-studio/assets/lake.jpg')
                    .then((r) => r.blob())
                    .then(decode),
                fetch(root + 'assets/lake-depth.png')
                    .then((r) => r.blob())
                    .then(F.read),
            ]);
            if (!j.cancelled) init(img, F.resize(z.d, z.w, z.h, img.width, img.height), 'Moraine Lake');
        });
    }

    function project() {
        const m = canvas(w, h),
            p = ctx(m),
            im = p.createImageData(w, h);
        for (let i = 0; i < d.length; i++) {
            const v = Math.round(255 * d[i]);
            im.data.fill(v, 4 * i, 4 * i + 3);
            im.data[i * 4 + 3] = 255;
        }
        p.putImageData(im, 0, 0);
        return new File(
            [
                JSON.stringify({
                    version: 'PZDM1',
                    photo: photo.toDataURL(),
                    map: m.toDataURL(),
                    settings: {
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
                    },
                }),
            ],
            'depth-motion.json',
            { type: 'application/json' },
        );
    }
    function transfer() {
        if (!window.BroadcastChannel || !crypto.randomUUID)
            return notice('Download the Motion project and open it in Depth Motion Studio.', true);
        const channel = 'depth-' + crypto.randomUUID(),
            bc = new BroadcastChannel(channel),
            file = project();
        const timeout = setTimeout(() => {
            bc.close();
            notice('Transfer expired. Try Download Motion project instead.', true);
        }, 30000);
        bc.onmessage = (e) => {
            if (e.data === 'ready') bc.postMessage(file);
            if (e.data === 'received') {
                clearTimeout(timeout);
                bc.close();
                notice('Project sent to Depth Motion Studio.');
            }
        };
        window.open(
            (host ? '/tools/depth-motion-studio' : '../depth-motion-studio/index.html') + '#' + channel,
            '_blank',
            'noopener',
        );
        notice('Opening Depth Motion Studio…');
    }
    function save(cloud = false, f = s.format) {
        if (!photo) return;
        task('Rendering ' + f + '…', async (j) => {
            let blob,
                ext = 'png';
            if (f === '16-bit PNG') blob = await F.png(d, w, h);
            else if (f === 'Relief STL') {
                blob = F.stl(d, w, h, s.grid, s.width, s.base, s.relief);
                ext = 'stl';
            } else if (f === 'Motion project') {
                blob = project();
                ext = 'json';
            } else {
                const mode = f.split(' ')[0],
                    data = ctx(photo).getImageData(0, 0, w, h).data;
                const { pixels } = await run(j, depthFilterWorker, { a: data, w, h, d, s, mode });
                if (j.cancelled) return;
                const c = canvas(w, h);
                ctx(c).putImageData(new ImageData(pixels, w, h), 0, 0);
                blob = await new Promise((resolve) => c.toBlob(resolve));
            }
            if (j.cancelled) return;
            if (!blob) throw Error('Encoding failed.');
            const name = 'depth-' + f.toLowerCase().split(' ')[0] + '.' + ext;
            if (cloud) {
                if (!window.PZCCloudSave) throw Error('Cloud unavailable. Save locally instead.');
                $('stop').disabled = true;
                try {
                    await window.PZCCloudSave.save([{ name, blob }], { folder: 'Tools/Depth Studio' });
                } finally {
                    $('stop').disabled = false;
                }
            } else download(blob, name);
            notice(
                name +
                    ' · ' +
                    (blob.size / 1e6).toFixed(2) +
                    ' MB · ' +
                    (cloud ? 'Sent to Cloud' : 'Download prepared'),
            );
        });
    }
    $('save').onclick = () => save(false, '16-bit PNG');
    $('export').onclick = () => {
        select('Export');
        panel.scrollIntoView({ block: 'nearest' });
    };
    $('open').onclick = $('pick').onclick = () => $('photo').click();
    $('load').onclick = () => $('depthFile').click();
    for (const k of ['photo', 'depthFile'])
        $(k).onchange = (e) => {
            openFile(e.target.files[0], k === 'depthFile');
            e.target.value = '';
        };
    ui.ondragover = (e) => e.preventDefault();
    ui.ondrop = (e) => {
        e.preventDefault();
        openFile(e.dataTransfer.files[0], e.shiftKey);
    };
    $('demo').onclick = demo;
    $('clear').onclick = () => {
        stop();
        d = small = photo = preview = a = initial = drag = null;
        undo = [];
        redo = [];
        out.width = 1;
        out.hidden = true;
        $('pick').hidden = false;
        $('ring').hidden = true;
        put('name', 'Drop a photograph');
        put('stats', '');
        put('hint', '');
        $('hist').width = 512;
        for (const k of ['load', 'save', 'export', 'clear']) $(k).disabled = true;
        settings();
        notice();
    };
    $('full').onclick = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await ui.querySelector('.monitor').requestFullscreen();
        } catch {
            notice('Fullscreen unavailable.', true);
        }
    };
    document.addEventListener('fullscreenchange', () =>
        put('full', document.fullscreenElement ? 'Exit' : 'Expand'),
    );
    $('clear').click();
    demo();
})();
