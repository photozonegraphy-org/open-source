'use strict';
(() => {
    const root = document.querySelector('.pztrail'),
        $ = (id) => root.querySelector('#' + id),
        all = (q) => [...root.querySelectorAll(q)],
        n = (id) => Number($(id).value),
        v = (id) => $(id).value;
    const base = new URL('../', document.currentScript.src),
        runtime = new URL('../bg-remover/vendor/', base),
        E = trailEngine(),
        pic = $('picture'),
        over = $('overlay'),
        stage = $('stage'),
        sheet = $('sheet'),
        C = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
        ctx = (c) => c.getContext('2d');
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
        pressed = (k, t) =>
            all('[data-' + k + ']').forEach((b) => b.setAttribute('aria-pressed', b.dataset[k] === t)),
        msg = (t = '', error = false) => {
            $('msg').textContent = t;
            $('msg').classList.toggle('error', error);
        };
    const modes = {
        Lighten: 'Keep the highest value of each color channel. A good starting point for continuous trails.',
        'Brightest RGB': 'Choose the brightest whole pixel to keep recorded star colors together.',
        Comet: 'Later frames form bright heads with fading tails.',
        'Reverse comet': 'Earlier frames are brightest.',
        'Both ends': 'Fade both ends of the trail toward the average.',
        Screen: 'Blend luminous samples. Lower intensity for long sequences.',
        Add: 'Accumulate light. Watch the histogram for clipping.',
        Average: 'Reduce random noise in the fixed scene. Moving stars grow fainter.',
        Darken: 'Choose channel minima to suppress bright transients.',
    };
    let files = [],
        darks = [],
        W = 0,
        H = 0,
        w = 0,
        h = 0,
        index = 0,
        ref = 0,
        job,
        previewWorker,
        aiWorker,
        frameWorker,
        play,
        previewTimer,
        renderId,
        source,
        output,
        before,
        mask,
        ai,
        drag,
        hover,
        strokes = [],
        redo = [],
        valid = false,
        hasBase = false,
        tool = 'Protect',
        panel = 'Stack',
        view = 'Stack',
        fileMode = 'open',
        sourceNumber = -1,
        progressive = false;
    const selected = () =>
        files.filter(
            (f, i) =>
                f.enabled && i >= n('start') - 1 && i < n('end') && (i + 1 - n('start')) % n('stride') === 0,
        );
    const crop = () => E.crop(W, H, Object.fromEntries(['x', 'y', 'width', 'height'].map((k) => [k, n(k)])));
    const options = () => ({
        ...Object.fromEntries(all('input[type=range]').map((e) => [e.id, +e.value])),
        mode: v('mode'),
        region: v('region'),
        ground: v('ground'),
    });
    function createWorker() {
        const url = URL.createObjectURL(
            new Blob([trailEngine.toString() + ';(' + trailWorker.toString() + ')()'], {
                type: 'text/javascript',
            }),
        );
        try {
            return new Worker(url);
        } finally {
            URL.revokeObjectURL(url);
        }
    }
    function layer(d) {
        const c = C(w, h);
        ctx(c).putImageData(new ImageData(d, w, h), 0, 0);
        return c;
    }
    function refreshHistogram(d) {
        const c = $('chart'),
            p = ctx(c),
            a = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
        let clip = 0;
        for (let j = 0; j < d.length; j += 4) {
            for (let k = 0; k < 3; k++) a[k][d[j + k]]++;
            if (d[j] === 255 || d[j + 1] === 255 || d[j + 2] === 255) clip++;
        }
        p.clearRect(0, 0, c.width, c.height);
        p.globalCompositeOperation = 'lighter';
        const peak = Math.log1p(Math.max(...a[0], ...a[1], ...a[2]));
        a.forEach((vals, k) => {
            p.fillStyle = ['#e64a5080', '#2bd78880', '#568bee90'][k];
            for (let j = 0; j < 256; j++) {
                const t = (Math.log1p(vals[j]) / peak) * 168;
                p.fillRect((j * 600) / 256, 180 - t, 600 / 256, t);
            }
        });
        $('levels').textContent =
            'Preview · ' +
            ((100 * clip) / (w * h)).toFixed(2) +
            '% of pixels reach 255 in at least one channel.';
    }
    function sync() {
        const f = files[index],
            list = selected(),
            count = list.length;
        $('fileinfo').textContent = f
            ? count + ' / ' + files.length + ' frames · ' + W + ' × ' + H + ' px'
            : 'Choose a sequence';
        $('stats').textContent = f
            ? v('mode') +
              ' · ' +
              (valid ? 'Preview ' + w + ' × ' + h : job ? 'Processing…' : 'Preview pending')
            : 'No sequence';
        $('coords').textContent = f ? f.name : '';
        $('counter').textContent = f ? index + 1 + ' / ' + files.length : '0 / 0';
        $('split').hidden = view !== 'Compare';
        $('empty').hidden = !!f;
        sheet.hidden = !f;
        $('include').checked = !!f?.enabled;
        $('hold').textContent = index === ref ? 'Reference ✓' : 'Set reference';
        for (const k of [
            'include',
            'hold',
            'seek',
            'prev',
            'next',
            'play',
            'reset',
            'clear',
            'replay',
            'darks',
            'detect',
            'apply',
            'report',
            'add',
        ])
            $(k).disabled = !f;
        for (const k of ['download', 'cloud', 'export', 'preview', 'maskSave'])
            if ($(k)) $(k).disabled = !valid || !!job;
        $('undo').disabled = !strokes.length;
        $('redo').disabled = !redo.length;
        $('seek').max = Math.max(1, files.length);
        $('seek').value = index + 1;
        $('method').textContent = modes[v('mode')];
        $('darkCount').textContent = darks.length + ' dark frames · match ISO, exposure and dimensions.';
        $('dropDark').disabled = !darks.length;
        $('download').textContent = 'Download ' + v('format');
        $('quality').disabled = v('format') === 'PNG';
        for (const k of ['fade', 'curve'])
            $(k).parentElement.hidden = !['Comet', 'Reverse comet', 'Both ends'].includes(v('mode'));
        $('mix').parentElement.hidden = !['Screen', 'Add'].includes(v('mode'));
        for (const k of ['cutoff', 'fill']) $(k).parentElement.hidden = !n('gap');
        for (const k of ['confidence', 'soft']) $(k).parentElement.hidden = v('region') !== 'AI sky';
        for (const k of ['line', 'feather']) $(k).parentElement.hidden = v('region') !== 'Horizon';
        for (const o of all('output')) {
            const id = o.getAttribute('for');
            o.value = id === 'ev' ? (n(id) / 100).toFixed(2) : v(id);
        }
        const b = crop();
        $('dims').textContent = f
            ? b.width + ' × ' + b.height + ' px · ' + count + ' light frames · ' + darks.length + ' darks'
            : 'Open photos first.';
        pressed('view', view);
        pressed('tool', tool);
        pressed('tab', panel);
        $('note').textContent = f
            ? {
                  Compare: 'Reference on the left · Stack on the right. Drag to compare.',
                  Mask: 'Teal marks the sky. Paint to include or protect details.',
                  Frame:
                      'Source ' +
                      (index + 1) +
                      (f.enabled ? '' : ' · Excluded') +
                      ' · Reference ' +
                      (ref + 1),
                  Crop: 'Drag to crop. Grid lines are guides only.',
                  Stack:
                      count < 2
                          ? 'Include at least two frames for a trail.'
                          : 'Preview uses the current crop. Export renders from the original images.',
              }[view]
            : 'Drop matching JPEG, PNG, WebP or AVIF files here.';
        over.style.cursor =
            view === 'Compare'
                ? 'ew-resize'
                : view === 'Crop' || (view === 'Mask' && tool !== 'Pan')
                  ? 'crosshair'
                  : 'grab';
    }
    function area() {
        const b = crop();
        return view === 'Stack' && W
            ? { x: (b.x * w) / W, y: (b.y * h) / H, width: (b.width * w) / W, height: (b.height * h) / H }
            : { x: 0, y: 0, width: w, height: h };
    }
    function fit() {
        if (!W) return;
        const a = area(),
            fit = v('zoom') === 'Fit',
            z =
                Math.max(
                    0.01,
                    Math.min((stage.clientWidth - 30) / a.width, (stage.clientHeight - 30) / a.height),
                ) * (fit ? 1 : parseFloat(v('zoom')) / 100);
        stage.classList.toggle('fit', fit);
        sheet.style.width = Math.max(1, Math.round(a.width * z)) + 'px';
        sheet.style.height = Math.max(1, Math.round(a.height * z)) + 'px';
        for (const c of [pic, over]) {
            const x = Math.max(1, Math.round(a.width)),
                y = Math.max(1, Math.round(a.height));
            if (c.width !== x) c.width = x;
            if (c.height !== y) c.height = y;
        }
        draw();
    }
    function draw() {
        if (!W) return;
        const p = ctx(pic),
            a = area(),
            image = view === 'Frame' ? source : output || source;
        p.clearRect(0, 0, pic.width, pic.height);
        if (image) p.drawImage(image, a.x, a.y, a.width, a.height, 0, 0, pic.width, pic.height);
        if (view === 'Compare' && before) {
            const x = (w * n('wipe')) / 100;
            if (x > 0) p.drawImage(before, 0, 0, x, h, 0, 0, x, h);
        }
        if (view === 'Mask' && mask) p.drawImage(mask, 0, 0);
        guides();
    }
    function guides() {
        const p = ctx(over);
        p.clearRect(0, 0, over.width, over.height);
        const z = w / Math.max(1, over.clientWidth);
        if (view === 'Compare') {
            const x = (w * n('wipe')) / 100;
            p.fillStyle = 'white';
            p.fillRect(x - z, 0, z * 2, h);
            p.beginPath();
            p.arc(x, h / 2, 13 * z, 0, 7);
            p.fill();
            p.fillStyle = '#102036';
            p.font = 'bold ' + 15 * z + 'px Arial';
            p.fillText('↔', x - 7 * z, h / 2 + 5 * z);
        }
        if (view === 'Crop') {
            const b = crop(),
                x = (b.x * w) / W,
                y = (b.y * h) / H,
                u = (b.width * w) / W,
                v = (b.height * h) / H;
            p.fillStyle = '#080e19aa';
            p.fillRect(0, 0, w, h);
            p.clearRect(x, y, u, v);
            p.strokeStyle = 'white';
            p.lineWidth = z;
            p.strokeRect(x, y, u, v);
            p.strokeStyle = '#ffffff88';
            p.beginPath();
            for (const i of [1, 2]) {
                p.moveTo(x + (i * u) / 3, y);
                p.lineTo(x + (i * u) / 3, y + v);
                p.moveTo(x, y + (i * v) / 3);
                p.lineTo(x + u, y + (i * v) / 3);
            }
            p.stroke();
        }
        if (view === 'Mask') {
            if (drag?.stroke) {
                const s = drag.stroke;
                p.lineWidth = s.size * Math.min(w, h);
                p.lineJoin = p.lineCap = 'round';
                p.strokeStyle = s.sky ? '#42e4d585' : '#fc7a5785';
                p.beginPath();
                for (const [x, y] of s.points) p.lineTo(x * w, y * h);
                p.stroke();
            }
            if (hover && tool !== 'Pan') {
                p.beginPath();
                p.arc(hover[0] * w, hover[1] * h, (n('size') * Math.min(w, h)) / 200, 0, 7);
                p.lineWidth = z * 1.5;
                p.strokeStyle = 'white';
                p.stroke();
            }
        }
    }
    function halt() {
        clearInterval(play);
        play = null;
        $('play').textContent = '▶ Play';
    }
    function frame(i, after) {
        if (!files.length) return;
        index = (i + files.length) % files.length;
        sync();
        if (sourceNumber === index && source) {
            draw();
            after?.();
            return;
        }
        if (frameWorker) frameWorker.terminate();
        const f = (frameWorker = createWorker()),
            k = index;
        f.onmessage = ({ data }) => {
            f.terminate();
            if (f !== frameWorker) return;
            frameWorker = null;
            if (data.error) {
                halt();
                if (job?.worker === aiWorker && aiWorker) return fail(job, data.error);
                return msg(data.error, true);
            }
            source?.close();
            source = data.frame;
            sourceNumber = k;
            draw();
            after?.();
        };
        f.onerror = (e) => {
            halt();
            if (job?.worker === aiWorker && aiWorker) fail(job, e);
            else msg(e.message, true);
            frameWorker = null;
            f.terminate();
        };
        f.postMessage({ job: 'frame', file: files[k], w, h });
    }
    function setView(t) {
        halt();
        view = t;
        sync();
        fit();
        if (t === 'Frame') frame(index);
    }
    function tab(t) {
        panel = t;
        all('[data-pane]').forEach((el) => (el.hidden = el.dataset.pane !== t));
        setView(t === 'Sky' ? 'Mask' : t === 'Crop' ? 'Crop' : 'Stack');
    }
    function interrupt() {
        clearTimeout(previewTimer);
        if (job) {
            job.worker?.terminate();
            if (job.worker === aiWorker) aiWorker = null;
            if (job.worker === previewWorker) {
                previewWorker = null;
                hasBase = false;
            }
            job = null;
        }
        $('process').hidden = true;
        for (const el of all('.layout,.bar')) el.inert = false;
    }
    function start(label, worker, lock) {
        interrupt();
        job = { worker };
        $('phase').textContent = label;
        $('process').hidden = false;
        $('progress').value = 0;
        $('stop').disabled = false;
        for (const el of all('.layout,.bar')) el.inert = lock;
        sync();
        return job;
    }
    function end(token) {
        if (token !== job) return;
        job = null;
        $('process').hidden = true;
        for (const el of all('.layout,.bar')) el.inert = false;
        sync();
    }
    function fail(token, e) {
        if (job !== token) return;
        interrupt();
        sync();
        msg(e.message || String(e), true);
    }
    function download(blob, name) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    function render(full = false, cloud = false, animate = false) {
        if (!W) return;
        const list = selected();
        if (!list.length) {
            msg('Include at least one frame in the selected range.', true);
            return;
        }
        halt();
        interrupt();
        const wr = full ? createWorker() : (previewWorker ??= createWorker());
        if (full && previewWorker) {
            previewWorker.terminate();
            previewWorker = null;
            hasBase = false;
        }
        const token = start(full ? 'Rendering original frames' : 'Building preview', wr, full);
        const stack = full || !hasBase || animate;
        if (!full) {
            valid = false;
            token.preview = true;
            if (!stack) $('process').hidden = true;
        }
        const ext = v('format').toLowerCase(),
            type = 'image/' + (ext === 'jpg' ? 'jpeg' : ext);
        wr.onerror = (e) => fail(token, e);
        wr.onmessage = async ({ data: d }) => {
            if (job !== token) return;
            if (d.error) return fail(token, d.error);
            if (d.phase) {
                $('phase').textContent = d.phase;
                $('progress').value = d.progress;
                return;
            }
            if (d.part) {
                output = layer(d.part);
                draw();
                return;
            }
            try {
                if (full) {
                    wr.terminate();
                    const name = 'star-trails.' + ext;
                    if (cloud) {
                        if (!window.PZCCloudSave) throw Error('Cloud unavailable. Download a copy instead.');
                        $('stop').disabled = true;
                        await window.PZCCloudSave.save([{ name, blob: d.blob }], {
                            folder: 'Tools/Star Trail Stacking',
                        });
                    } else download(d.blob, name);
                    msg(
                        name +
                            ' · ' +
                            crop().width +
                            ' × ' +
                            crop().height +
                            ' px · ' +
                            (d.blob.size / 1e6).toFixed(2) +
                            ' MB',
                    );
                } else {
                    output = layer(d.result);
                    before = layer(d.before);
                    refreshHistogram(d.result);
                    mask = C(w, h);
                    const p = ctx(mask),
                        m = p.createImageData(w, h);
                    for (let i = 0; i < w * h; i++) {
                        m.data[4 * i + 1] = 223;
                        m.data[4 * i + 2] = 192;
                        m.data[4 * i + 3] = d.mask ? Math.round(d.mask[i] * 0.42) : 107;
                    }
                    mask.weights = d.mask;
                    p.putImageData(m, 0, 0);
                    hasBase = valid = true;
                    fit();
                    if (token.dirty) {
                        end(token);
                        schedule(false, 0);
                        return;
                    }
                }
                end(token);
            } catch (e) {
                fail(token, e);
            }
        };
        const send = list.map((f) => ({ ...f, hold: f === files[ref] }));
        if (!list.includes(files[ref])) {
            ref = files.indexOf(list[0]);
            send[0].hold = true;
            msg('Reference updated to the first included frame.');
        }
        wr.postMessage({
            job: stack ? 'stack' : 'effects',
            files: stack ? send : [],
            darks: stack ? darks : [],
            w: full ? W : w,
            h: full ? H : h,
            W,
            H,
            o: options(),
            strokes,
            ai,
            crop: crop(),
            type,
            full,
            animate,
        });
    }
    function schedule(rebuild = false, delay = 90) {
        if (!W) return;
        if (!rebuild && job?.preview) {
            job.dirty = true;
            sync();
            return;
        }
        interrupt();
        valid = false;
        if (rebuild) hasBase = false;
        sync();
        if (!selected().length) {
            output = null;
            before = null;
            mask = null;
            draw();
            msg('No included frames. Change the frame range or choose Include all.', true);
            return;
        }
        if ($('msg').classList.contains('error')) msg();
        previewTimer = setTimeout(() => render(), delay);
    }
    function setCrop(x, y, width, height) {
        const c = E.crop(W, H, { x, y, width, height });
        for (const k of ['x', 'y', 'width', 'height']) $(k).value = c[k];
        sync();
        fit();
    }
    function reset() {
        for (const el of all('aside input[type=range]')) el.value = el.defaultValue;
        for (const el of all('aside select')) el.selectedIndex = 0;
        strokes = [];
        redo = [];
        ai = null;
        ref = index = 0;
        files.forEach((f) => (f.enabled = true));
        $('start').value = 1;
        $('end').value = files.length;
        $('wipe').value = 50;
        $('zoom').selectedIndex = 0;
        setCrop(0, 0, W, H);
        tab('Stack');
    }
    function dispose() {
        interrupt();
        halt();
        source?.close();
        source = null;
        sourceNumber = -1;
        frameWorker?.terminate();
        frameWorker = null;
        previewWorker?.terminate();
        previewWorker = null;
        output = before = mask = ai = null;
        valid = hasBase = false;
        strokes = [];
        redo = [];
    }
    function install(list, width, height) {
        dispose();
        files = list;
        W = width;
        H = height;
        darks = [];
        const z = Math.min(
            1,
            1280 / Math.max(W, H),
            Math.sqrt(Math.min(960000, Math.max(260000, 90000000 / files.length)) / (W * H)),
        );
        w = Math.max(1, Math.round(W * z));
        h = Math.max(1, Math.round(H * z));
        for (const k of ['start', 'end']) $(k).max = files.length;
        reset();
        render(false, false, true);
    }
    function demo() {
        msg(
            'Simulated night · 48 exposures over a mountain skyline. Compare the first frame with the finished trails.',
        );
        install(
            Array.from({ length: 48 }, (_, i) => ({
                demo: i,
                name: 'Example ' + String(i + 1).padStart(2, '0'),
                enabled: true,
            })),
            1200,
            800,
        );
    }
    const sort = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    async function load(input, mode) {
        if (!input.length) return;
        if (files[0]?.demo !== undefined || !W) {
            if (mode === 'darks') return msg('Open a real sequence before adding dark frames.', true);
            mode = 'open';
        }
        const max = mode === 'darks' ? 32 : 600;
        if (input.length + (mode === 'open' ? 0 : mode === 'add' ? files.length : darks.length) > max)
            return msg('Choose up to ' + max + ' files for this set.', true);
        halt();
        const t = start('Checking photos', null, true);
        try {
            const list = [...input].sort(sort);
            let width = mode === 'open' ? 0 : W,
                height = mode === 'open' ? 0 : H;
            const incoming = [];
            for (let i = 0; i < list.length; i++) {
                const file = list[i];
                if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type) || file.size > 60000000)
                    throw Error(file.name + ' · choose JPEG, PNG, WebP or AVIF up to 60 MB.');
                $('progress').value = i / list.length;
                $('phase').textContent = 'Checking ' + (i + 1) + ' / ' + list.length;
                const img = await createImageBitmap(file);
                try {
                    if (t !== job) return;
                    if (!width) {
                        width = img.width;
                        height = img.height;
                    }
                    if (img.width !== width || img.height !== height)
                        throw Error(
                            file.name +
                                ' · expected ' +
                                width +
                                ' × ' +
                                height +
                                ' px. Previous sequence retained.',
                        );
                    if (
                        width * height > 16e6 ||
                        Math.max(width, height) > 8192 ||
                        Math.min(width, height) < 16
                    )
                        throw Error('Use up to 16 MP with each side from 16 to 8192 px.');
                    incoming.push({ name: file.name, blob: file, enabled: true });
                } finally {
                    img.close();
                }
            }
            if (t !== job) return;
            end(t);
            msg('Loaded ' + incoming.length + ' photos in natural filename order.');
            if (mode === 'open') install(incoming, width, height);
            else {
                if (mode === 'darks') darks.push(...incoming);
                else {
                    files.push(...incoming);
                    $('start').max = $('end').max = $('end').value = files.length;
                }
                setView('Stack');
                schedule(true, 0);
            }
        } catch (e) {
            fail(t, e);
            if (!valid && W) render();
        }
    }
    function detect() {
        if (!W) return;
        if (!valid) {
            msg('Wait for the preview to finish before detecting the sky.', true);
            return;
        }
        halt();
        const wr = (aiWorker ??= createWorker()),
            t = start('Preparing selected photo', wr, true);
        frame(index, () => {
            if (t !== job) return;
            const c = C(320, 320),
                p = ctx(c);
            p.drawImage(source, 0, 0, 320, 320);
            wr.onerror = (e) => fail(t, e);
            wr.onmessage = ({ data }) => {
                if (job !== t) return;
                if (data.error) return fail(t, data.error);
                if (data.phase) {
                    $('phase').textContent = data.phase;
                    return;
                }
                let area = 0;
                for (const a of data.mask) if (a >= 128) area++;
                if (area < 1024 || area > 101376) {
                    end(t);
                    return msg(
                        'The detector found no reliable boundary. Try a different AI profile or set the horizon manually.',
                        true,
                    );
                }
                ai = data.mask;
                $('region').value = 'AI sky';
                end(t);
                setView('Mask');
                msg(
                    t.profile +
                        ' AI mask from ' +
                        files[index].name +
                        ' · Check the teal area. Adjust the threshold or paint corrections.',
                );
                schedule(false, 0);
            };
            const image = p.getImageData(0, 0, 320, 320).data;
            let profile = v('profile');
            if (profile === 'Automatic') {
                let sky = 0,
                    light = 0;
                for (let i = 0; i < 320 * 100; i++) {
                    sky += image[4 * i + 2] - image[4 * i];
                    light += image[4 * i + 1];
                }
                profile = sky / 32000 > 12 ? 'Blue sky' : light / 32000 < 90 ? 'Dark sky' : 'Natural';
            }
            if (profile !== 'Natural')
                for (let i = 0; i < image.length; i += 4) {
                    const value =
                        profile === 'Blue sky'
                            ? (image[i + 2] - image[i]) * 5
                            : (0.3 * image[i] + 0.55 * image[i + 1] + 0.15 * image[i + 2] - 24) * 7;
                    image[i] = value * 0.73;
                    image[i + 1] = value;
                    image[i + 2] = value * 1.45;
                }
            t.profile = profile;
            wr.postMessage({
                job: 'sky',
                runtime: runtime.href,
                base: base.href,
                exposure: n('exposure'),
                image,
            });
        });
    }
    function point(e) {
        const r = over.getBoundingClientRect();
        return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
    }
    over.onpointerdown = (e) => {
        if (!W || drag || e.button === 2) return;
        halt();
        const a = point(e);
        drag = {
            id: e.pointerId,
            a,
            left: stage.scrollLeft,
            top: stage.scrollTop,
            x: e.clientX,
            y: e.clientY,
        };
        over.setPointerCapture(e.pointerId);
        if (view === 'Compare') {
            $('wipe').value = a[0] * 100;
            draw();
        }
        if (view === 'Mask' && tool !== 'Pan') {
            drag.stroke = { size: n('size') / 100, sky: tool === 'Sky', points: [a] };
            guides();
        }
    };
    over.onpointermove = (e) => {
        if (!W) return;
        const b = (hover = point(e));
        if (!drag) {
            if (view === 'Mask') guides();
            return;
        }
        if (e.pointerId !== drag.id) return;
        const a = drag.a;
        if (view === 'Compare') {
            $('wipe').value = b[0] * 100;
            draw();
        } else if (view === 'Crop')
            setCrop(
                Math.min(a[0], b[0]) * W,
                Math.min(a[1], b[1]) * H,
                Math.abs(a[0] - b[0]) * W,
                Math.abs(a[1] - b[1]) * H,
            );
        else if (drag.stroke) {
            drag.stroke.points.push(b);
            guides();
        } else {
            stage.scrollLeft = drag.left + drag.x - e.clientX;
            stage.scrollTop = drag.top + drag.y - e.clientY;
        }
    };
    over.onpointerup =
        over.onlostpointercapture =
        over.onpointercancel =
            (e) => {
                if (!drag || drag.id !== e.pointerId) return;
                if (drag.stroke) {
                    strokes.push(drag.stroke);
                    redo = [];
                    schedule(false, 0);
                }
                drag = null;
            };
    over.onpointerleave = () => {
        hover = null;
        if (W) guides();
    };
    $('undo').onclick = () => {
        if (strokes.length) redo.push(strokes.pop());
        schedule();
    };
    $('redo').onclick = () => {
        if (redo.length) strokes.push(redo.pop());
        schedule();
    };
    $('clearMask').onclick = () => {
        strokes = [];
        redo = [];
        schedule();
    };
    $('detect').onclick = detect;
    for (const el of all('[data-view]'))
        el.onclick = () => {
            const t = el.dataset.view;
            if (t === 'Mask') tab('Sky');
            else if (t === 'Crop') tab('Crop');
            else setView(t);
        };
    for (const el of all('[data-tab]')) el.onclick = () => tab(el.dataset.tab);
    for (const el of all('[data-tool]'))
        el.onclick = () => {
            tool = el.dataset.tool;
            setView('Mask');
        };
    for (const el of all('[data-ratio]'))
        el.onclick = () => {
            if (!W) return;
            const [x, y] = el.dataset.ratio.split(':').map(Number);
            if (!y) return setCrop(0, 0, W, H);
            const k = Math.floor(Math.min(W / x, H / y));
            setCrop((W - k * x) / 2, (H - k * y) / 2, k * x, k * y);
        };
    $('center').onclick = () => {
        if (W) setCrop((W - crop().width) / 2, (H - crop().height) / 2, crop().width, crop().height);
    };
    $('apply').onclick = () => setView('Stack');
    const looks = {
        Natural: [0, 0, 0, 0, 100, 0, 0, 0],
        Midnight: [22, 9, 6, 3, 115, -9, 18, 24],
        Amber: [18, 8, 10, 2, 122, 14, 10, 20],
        Crisp: [24, 9, 8, 3, 115, 0, 55, 10],
        Mono: [40, 14, 14, 3, 0, 0, 20, 18],
        Soft: [15, -8, 2, 0, 85, 3, 0, 12],
    };
    for (const el of all('[data-look]'))
        el.onclick = () => {
            looks[el.dataset.look].forEach((x, i) => (all('[data-pane="Adjust"] input')[i].value = x));
            setView('Stack');
            schedule();
        };
    for (const [k, mode] of [
        ['open', 'open'],
        ['empty', 'open'],
        ['add', 'add'],
        ['darks', 'darks'],
    ])
        $(k).onclick = () => {
            fileMode = mode;
            $('files').click();
        };
    $('files').onchange = (e) => {
        load([...e.target.files], fileMode);
        e.target.value = '';
    };
    root.ondragover = (e) => {
        e.preventDefault();
        root.classList.add('dragging');
    };
    root.ondragleave = () => root.classList.remove('dragging');
    root.ondrop = (e) => {
        e.preventDefault();
        root.classList.remove('dragging');
        if (!root.querySelector('.bar').inert) load([...e.dataTransfer.files], e.shiftKey ? 'add' : 'open');
    };
    $('dropDark').onclick = () => {
        darks = [];
        schedule(true);
    };
    $('clear').onclick = () => {
        dispose();
        files = [];
        darks = [];
        W = H = w = h = index = ref = 0;
        sync();
        msg();
        ctx($('chart')).clearRect(0, 0, 600, 180);
        $('levels').textContent = '';
    };
    $('demo').onclick = demo;
    $('reset').onclick = () => {
        reset();
        schedule(true);
    };
    $('stop').onclick = () => {
        interrupt();
        halt();
        sync();
        msg(valid ? 'Cancelled.' : 'Cancelled. Replay the stack to rebuild the preview.');
    };
    $('replay').onclick = () => {
        setView('Stack');
        render(false, false, true);
    };
    function go(i) {
        if (!W) return;
        halt();
        view = 'Frame';
        fit();
        frame(i);
    }
    $('next').onclick = () => go(index + 1);
    $('prev').onclick = () => go(index - 1);
    $('seek').oninput = () => go(n('seek') - 1);
    $('play').onclick = () => {
        if (play) return halt();
        if (!W) return;
        view = 'Frame';
        fit();
        $('play').textContent = '■ Stop';
        frame(index);
        play = setInterval(() => {
            if (!frameWorker) frame(index + 1);
        }, n('delay'));
    };
    $('hold').onclick = () => {
        if (!selected().includes(files[index]))
            return msg('Include this frame in the active range first.', true);
        ref = index;
        setView('Compare');
        schedule(true);
    };
    $('include').onchange = () => {
        files[index].enabled = $('include').checked;
        schedule(true);
    };
    $('all').onclick = () => {
        for (const f of files) f.enabled = true;
        $('start').value = 1;
        $('end').value = files.length;
        $('stride').value = 1;
        schedule(true);
    };
    function reorder(reverse) {
        if (!W) return;
        halt();
        const f = files[index],
            r = files[ref];
        if (reverse) files.reverse();
        else files.sort(sort);
        index = files.indexOf(f);
        ref = files.indexOf(r);
        sourceNumber = -1;
        if (view === 'Frame') frame(index);
        schedule(true);
    }
    $('reverse').onclick = () => reorder(true);
    $('sort').onclick = () => reorder(false);
    $('expand').onclick = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await root.querySelector('.viewer').requestFullscreen();
        } catch {
            msg('Fullscreen unavailable in this browser.', true);
        }
    };
    new ResizeObserver(fit).observe(stage);
    $('zoom').onchange = () => {
        fit();
        stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
        stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
    };
    $('wipe').oninput = draw;
    for (const el of all('aside input,aside select')) {
        const k = el.id;
        const update = () => {
            if (!W) return;
            if (['x', 'y', 'width', 'height'].includes(k)) {
                const b = crop();
                setView('Crop');
                return setCrop(b.x, b.y, b.width, b.height);
            }
            if (k === 'start' || k === 'end') {
                el.value = clamp(Math.round(n(k)), 1, files.length);
                if (n('end') < n('start')) $(k === 'end' ? 'start' : 'end').value = el.value;
            }
            if (k === 'region' && v('region') === 'AI sky' && !ai) {
                $('region').value = 'All pixels';
                msg('Run Detect sky with AI first.', true);
            }
            if (['profile', 'format', 'quality', 'size', 'exposure', 'delay'].includes(k)) {
                sync();
                return;
            }
            if (['region', 'soft', 'confidence', 'line', 'feather'].includes(k)) setView('Mask');
            else if (view === 'Frame' || view === 'Crop') setView('Stack');
            const heavy = ['mode', 'fade', 'curve', 'mix', 'stride', 'start', 'end', 'dark'].includes(k);
            schedule(heavy, heavy ? 260 : 80);
        };
        if (el.type === 'number') el.onchange = update;
        else el.oninput = update;
    }
    $('download').onclick = $('export').onclick = () => render(true);
    if ($('cloud')) $('cloud').onclick = () => render(true, true);
    $('preview').onclick = () => {
        const b = crop(),
            c = C(Math.max(1, Math.round((b.width * w) / W)), Math.max(1, Math.round((b.height * h) / H)));
        ctx(c).drawImage(
            output,
            (b.x * w) / W,
            (b.y * h) / H,
            (b.width * w) / W,
            (b.height * h) / H,
            0,
            0,
            c.width,
            c.height,
        );
        c.toBlob((blob) => download(blob, 'trail-preview.png'));
    };
    $('maskSave').onclick = () => {
        const c = C(w, h),
            p = ctx(c),
            d = p.createImageData(w, h);
        for (let i = 0; i < w * h; i++) {
            const m = mask.weights?.[i] ?? 255;
            d.data.fill(m, i * 4, i * 4 + 3);
            d.data[i * 4 + 3] = 255;
        }
        p.putImageData(d, 0, 0);
        c.toBlob((b) => download(b, 'sky-mask-preview.png'));
    };
    $('report').onclick = () => {
        const set = new Set(selected()),
            rows = [['Order', 'Name', 'Included', 'Reference', 'Type', 'Blend']];
        [...files, ...darks].forEach((f, i) =>
            rows.push([
                i + 1,
                "'" + f.name,
                set.has(f) || i >= files.length,
                i === ref,
                i >= files.length ? 'Dark' : 'Light',
                v('mode'),
            ]),
        );
        download(
            new Blob(
                [
                    rows
                        .map((r) => r.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(','))
                        .join('\r\n'),
                ],
                { type: 'text/csv' },
            ),
            'star-trails.csv',
        );
    };
    demo();
})();
