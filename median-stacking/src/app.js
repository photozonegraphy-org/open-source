'use strict';
(() => {
    const root = document.querySelector('.msx'),
        $ = (id) => root.querySelector('#' + id),
        all = (q) => [...root.querySelectorAll(q)],
        n = (id) => Number($(id).value),
        on = (id) => $(id).checked,
        v = (id) => $(id).value,
        base = new URL('../', document.currentScript.src),
        aiBase = new URL('../bg-remover/', base),
        pic = $('picture'),
        over = $('overlay'),
        sheet = $('sheet'),
        stage = $('stage');
    const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
        ctx = (c) => c.getContext('2d'),
        clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
        pct = (a) => (a * 100).toFixed(1) + '%',
        id = () => crypto.randomUUID(),
        active = () => frames.filter((f) => f.enabled),
        selected = () => frames[index];
    const msg = (s = '', error = false) => {
            $('msg').textContent = s;
            $('msg').classList.toggle('error', error);
        },
        note = (s) => ($('note').textContent = s);
    const pressed = (attr, value) =>
        all('[data-' + attr + ']').forEach((b) => b.setAttribute('aria-pressed', b.dataset[attr] === value));
    let frames = [],
        W = 0,
        H = 0,
        w = 0,
        h = 0,
        index = 0,
        view = 'Compare',
        panel = 'Stack',
        tool = 'Pan',
        strokes = [],
        future = [],
        drag,
        hover,
        latest,
        timer,
        play,
        run,
        revision = 0,
        previewJob,
        raf,
        serial = 0;
    const defaults = () => ({ x: 0, y: 0, angle: 0, zoom: 100, light: 0 });
    function options() {
        return {
            mode: v('mode'),
            tolerance: n('tolerance'),
            threshold: n('threshold'),
            percent: n('percent'),
            holes: on('holes'),
            search: n('search'),
        };
    }
    const E = stackEngine();
    function maskFor(f) {
        if (!f.ai) return null;
        const key = n('margin') + ':' + n('threshold');
        if (f.maskKey !== key || !f.adjusted) {
            f.maskKey = key;
            f.adjusted = E.margin(f.ai, n('margin'), n('threshold'));
            f.tint = null;
        }
        return f.adjusted;
    }
    function packet(full = false, allFrames = false) {
        return {
            frames: (allFrames ? frames : active()).map((f) => ({
                id: f.id,
                x: f.x,
                y: f.y,
                angle: f.angle,
                zoom: f.zoom,
                light: on('match') ? f.light : 0,
                file: full ? f.file : f.small,
                ai: !allFrames && on('ai') ? maskFor(f) : null,
            })),
            w: full ? W : w,
            h: full ? H : h,
            o: options(),
            strokes: strokes.filter(
                (s) => s.type === 'Erase' || frames.some((f) => f.enabled && f.id === s.id),
            ),
        };
    }
    function worker(code) {
        const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
        try {
            return new Worker(url);
        } finally {
            URL.revokeObjectURL(url);
        }
    }
    function task(data, aiWorker) {
        const wr = aiWorker || worker(stackEngine.toString() + ';(' + stackWorker.toString() + ')()');
        let cancel;
        const promise = new Promise((resolve, reject) => {
            cancel = () => {
                wr.terminate();
                reject(new Error('Cancelled.'));
            };
            wr.onerror = (e) => reject(Error(e.message || 'Worker unavailable. Try a smaller stack.'));
            wr.onmessage = ({ data: d }) => {
                if (d.error) return reject(Error(d.error));
                if (d.status) {
                    $('phase').textContent = d.status;
                    return;
                }
                if (d.progress != null) {
                    if (run) $('progress').value = d.progress;
                    return;
                }
                resolve(d);
            };
            wr.postMessage(data);
        }).finally(() => {
            if (!aiWorker) wr.terminate();
        });
        return { promise, cancel };
    }
    function halt() {
        clearInterval(play);
        play = null;
        $('play').textContent = '▶ Play';
    }
    function abortPreview() {
        clearTimeout(timer);
        revision++;
        previewJob?.cancel();
        previewJob = null;
    }
    async function locked(label, fn) {
        if (run) return;
        halt();
        abortPreview();
        const token = { example: label === 'Preparing example' };
        run = token;
        for (const el of all('.bar,.layout')) el.inert = true;
        if (token.example) {
            root.querySelector('.bar').inert = false;
            for (const el of all('.bar button:not(#open)')) el.inert = true;
            token.controller = new AbortController();
        }
        $('process').hidden = false;
        $('phase').textContent = label;
        $('progress').value = 0;
        $('stop').disabled = false;
        msg();
        try {
            await fn(token);
        } catch (e) {
            msg(token.cancelled ? 'Cancelled.' : e.message || 'Processing failed. Try fewer images.', !token.cancelled);
        } finally {
            run = null;
            $('process').hidden = true;
            for (const el of all('.bar,.layout,.bar button')) el.inert = false;
            sync();
            if (token.pending) open(...token.pending);
            else if (!latest && frames.length) refresh();
        }
    }
    $('stop').onclick = () => {
        if (run) {
            run.cancelled = true;
            run.controller?.abort();
            run.job?.cancel();
            $('stop').disabled = true;
        }
    };
    function check(token) {
        if (token.cancelled) throw Error('Cancelled.');
    }
    function resetResult() {
        latest?.bitmap.close();
        latest = null;
    }
    function refresh(wait = 0) {
        abortPreview();
        resetResult();
        sync();
        if (!frames.length || !active().length || run) return;
        const key = revision;
        $('stats').textContent = 'Updating preview…';
        timer = setTimeout(async () => {
            try {
                const j = task({ ...packet(), job: 'preview' });
                previewJob = j;
                const d = await j.promise;
                if (key !== revision) {
                    d.bitmap.close();
                    return;
                }
                latest = d;
                metrics();
                sync();
            } catch (e) {
                if (key === revision) {
                    $('stats').textContent = 'Preview unavailable';
                    msg(e.message, true);
                }
            } finally {
                if (key === revision) previewJob = null;
            }
        }, wait);
    }
    function metrics() {
        const s = latest.summary,
            total = w * h;
        $('metrics').replaceChildren();
        for (const [name, key] of [
            ['Motion', 'changed'],
            ['Weak agreement', 'unstable'],
            ['Masked area', 'excluded'],
            ['Missing samples', 'empty'],
        ]) {
            const div = document.createElement('div'),
                b = document.createElement('b');
            b.textContent = pct(s[key] / total);
            div.append(b, name);
            $('metrics').append(div);
        }
        const c = $('chart'),
            p = ctx(c),
            step = c.width / s.histogram.length,
            max = Math.max(...s.histogram);
        p.clearRect(0, 0, c.width, c.height);
        p.font = '18px sans-serif';
        p.textAlign = 'center';
        s.histogram.forEach((a, i) => {
            const y = (a / max) * 120;
            p.fillStyle = i === 0 ? '#c7453c' : i === 1 ? '#bd7b13' : '#08795e';
            p.fillRect(i * step + 3, 126 - y, step - 6, y);
            p.fillStyle = '#21384d';
            p.fillText(i, (i + 0.5) * step, 149);
        });
        $('chartNote').textContent = 'Usable frames per preview pixel · ' + w + ' × ' + h;
    }
    function outputs() {
        for (const el of all('output')) {
            const k = el.getAttribute('for');
            el.value =
                k === 'angle'
                    ? (n(k) / 100).toFixed(2) + '°'
                    : k === 'scale'
                      ? (n(k) / 10).toFixed(1) + '%'
                      : v(k);
        }
    }
    function crop() {
        let l = 0,
            t = 0,
            r = W,
            b = H;
        if (on('crop'))
            for (const f of active()) {
                l = Math.max(l, Math.ceil(f.x * W - 1e-7));
                t = Math.max(t, Math.ceil(f.y * H - 1e-7));
                r = Math.min(r, Math.floor((1 + f.x) * W + 1e-7));
                b = Math.min(b, Math.floor((1 + f.y) * H + 1e-7));
            }
        return { l, t, width: r - l, height: b - t };
    }
    function sync() {
        const f = selected(),
            a = active(),
            m = a.length;
        over.style.cursor =
            view === 'Compare'
                ? 'ew-resize'
                : panel === 'Brush' && view === 'Frame' && tool !== 'Pan'
                  ? 'crosshair'
                  : 'grab';
        $('fileinfo').textContent = f
            ? m + ' of ' + frames.length + ' frames · ' + W + ' × ' + H
            : 'Drop a sequence here';
        const ready = !!latest && m > 0;
        for (const k of ['download', 'export', 'cloud', 'motion', 'coverage'])
            if ($(k)) $(k).disabled = !ready;
        for (const k of [
            'add',
            'clear',
            'report',
            'play',
            'single',
            'detect',
            'build',
            'remove',
            'reference',
            'include',
            'dropAI',
            'reset',
            'ghost',
            'align',
        ])
            $(k).disabled = !f;
        $('align').disabled = frames.length < 2;
        $('reference').disabled = !index;
        $('play').disabled = frames.length < 2;
        $('undo').disabled = !strokes.length;
        $('redo').disabled = !future.length;
        $('clearMask').disabled = !strokes.length;
        $('download').textContent = 'Download ' + v('format');
        $('quality').disabled = v('format') === 'PNG';
        $('crop').disabled = a.some((t) => t.angle || t.zoom !== 100);
        if ($('crop').disabled) $('crop').checked = false;
        const { width, height } = crop();
        $('dims').textContent = f
            ? width + ' × ' + height + ' px · ' + m + ' sources'
            : 'Choose images first.';
        $('empty').hidden = !!f;
        sheet.hidden = !f;
        $('percent').parentElement.hidden = v('mode') !== 'Percentile';
        $('method').textContent = {
            Median: 'Middle value per channel. Best for moving distractions in an odd-numbered sequence.',
            'Closest frame': 'Uses a real RGB sample closest to the median. Helps avoid mixed colors.',
            'Clean mean': 'Averages only samples near the median. Lower tolerance to reject more motion.',
            Average: 'Averages all usable samples for noise reduction or motion trails.',
            Percentile: 'Choose a rank per channel. Lower favors shadows and higher favors highlights.',
            Lighten: 'Keeps the brightest sample for light trails.',
            Darken: 'Keeps the darkest sample to suppress bright distractions.',
        }[v('mode')];
        $('aiCount').textContent =
            frames.filter((f) => f.ai).length + ' of ' + frames.length + ' frames analyzed with masks.';
        $('split').hidden = view !== 'Compare';
        $('stats').textContent = ready
            ? m +
              ' samples · ' +
              v('mode') +
              (m < 3 ? ' · Try 3+ frames' : '') +
              (latest.summary.empty ? ' · Review gaps' : '')
            : m
              ? 'Updating preview…'
              : 'No active frames';
        for (const el of all('.activeName')) el.textContent = f ? index + 1 + ' · ' + f.name : 'No frame';
        for (const k of ['dx', 'dy', 'scale', 'angle', 'light']) $(k).disabled = !index;
        if (f) {
            $('include').checked = f.enabled;
            for (const [key, value] of Object.entries({
                dx: f.x * W,
                dy: f.y * H,
                angle: f.angle * 100,
                scale: f.zoom * 10,
                light: f.light,
            }))
                if (document.activeElement !== $(key) || !['dx', 'dy'].includes(key))
                    $(key).value = +value.toFixed(2);
        }
        $('strip')
            .querySelectorAll('button')
            .forEach((b, i) => {
                b.setAttribute('aria-pressed', i === index);
                b.classList.toggle('off', !frames[i].enabled);
            });
        if (!ready) {
            $('metrics').replaceChildren();
            ctx($('chart')).clearRect(0, 0, 600, 160);
            $('chartNote').textContent = '';
        }
        outputs();
        pressed('view', view);
        pressed('tool', tool);
        redraw();
    }
    function fit() {
        if (!w) return;
        const z =
            Math.min((stage.clientWidth - 32) / w, (stage.clientHeight - 32) / h) *
            (v('zoom') === 'Fit' ? 1 : parseFloat(v('zoom')) / 100);
        stage.classList.toggle('fit', v('zoom') === 'Fit');
        sheet.style.width = Math.max(1, Math.floor(z * w)) + 'px';
        sheet.style.height = Math.max(1, Math.floor(z * h)) + 'px';
        redraw();
    }
    function source(p, f, mask = false) {
        p.save();
        p.translate(w * (0.5 + f.x), h * (0.5 + f.y));
        p.rotate((f.angle * Math.PI) / 180);
        p.scale(f.zoom / 100, f.zoom / 100);
        p.drawImage(mask ? f.tint : f.preview, -w / 2, -h / 2, w, h);
        p.restore();
    }
    function map(kind) {
        const d = latest.info,
            c = canvas(w, h),
            p = ctx(c),
            out = p.createImageData(w, h);
        for (let i = 0; i < d.length; i += 4) {
            const m = d[i + 1],
                q = d[i + 2];
            let r, g, b;
            if (kind === 'Motion') {
                r = m;
                g = m * 0.76;
                b = 32 + m * 0.18;
            } else if (d[i] === 255) {
                r = 244;
                g = 55;
                b = 42;
            } else if (d[i]) {
                r = 250;
                g = 172;
                b = 41;
            } else {
                r = 16;
                g = 55 + q * 0.65;
                b = 65 + q * 0.42;
            }
            out.data[i] = r;
            out.data[i + 1] = g;
            out.data[i + 2] = b;
            out.data[i + 3] = 255;
        }
        p.putImageData(out, 0, 0);
        return c;
    }
    function redraw() {
        if (!raf) raf = requestAnimationFrame(draw);
    }
    function draw() {
        raf = 0;
        const f = selected();
        if (!f) return;
        const p = ctx(pic);
        p.clearRect(0, 0, w, h);
        if (view === 'Frame' || view === 'AI mask' || view === 'Ghost' || !latest) {
            source(p, f);
            if (view === 'Ghost') {
                p.globalAlpha = 0.5;
                source(p, frames[0]);
                p.globalAlpha = 1;
            }
            if (view === 'AI mask' && f.ai) {
                const adjusted = maskFor(f);
                if (!f.tint || f.threshold !== n('threshold')) {
                    const { mask, w: mw, h: mh } = adjusted;
                    f.tint = canvas(mw, mh);
                    const q = ctx(f.tint),
                        d = q.createImageData(mw, mh);
                    for (let i = 0; i < mask.length; i++) {
                        d.data[i * 4] = 255;
                        d.data[i * 4 + 3] = mask[i] >= n('threshold') * 2.55 ? 155 : 0;
                    }
                    q.putImageData(d, 0, 0);
                    f.threshold = n('threshold');
                }
                source(p, f, true);
            }
        } else if (['Motion', 'Coverage'].includes(view)) {
            p.drawImage((latest[view] ??= map(view)), 0, 0);
        } else {
            p.drawImage(latest.bitmap, 0, 0);
            if (view === 'Compare') {
                const x = (n('wipe') * w) / 100;
                p.save();
                p.beginPath();
                p.rect(0, 0, x, h);
                p.clip();
                p.clearRect(0, 0, w, h);
                source(p, f);
                p.restore();
            }
        }
        const text = {
            Compare: 'Drag the divider to compare the selected frame and the stack.',
            Motion: 'Brighter pixels show larger differences between included samples.',
            Coverage: 'Green = agreement · Amber = weak evidence · Red = no usable samples.',
            Frame: 'Selected frame with alignment. Choose another thumbnail to inspect it.',
            Ghost: 'Reference over selected frame at 50%. Match static edges.',
            Result: 'Stack preview. Download renders from the original files.',
            'AI mask': f.ai
                ? 'Red shows likely foreground at the current threshold.'
                : 'No detection for this frame. Run detection in AI.',
        };
        note(!latest && active().length ? 'Rebuilding · showing selected source' : text[view]);
        $('coords').textContent = index + 1 + ' / ' + frames.length + ' · ' + f.name;
        overlay();
    }
    function path(p, s) {
        p.beginPath();
        for (const [x, y] of s.points) p.lineTo(x * w, y * h);
        if (s.points.length === 1) p.lineTo(s.points[0][0] * w + 0.01, s.points[0][1] * h);
        p.lineWidth = s.size * Math.min(w, h);
        p.lineJoin = p.lineCap = 'round';
        p.strokeStyle =
            s.type === 'Clear'
                ? 'white'
                : s.type === 'Use'
                  ? '#10e09f99'
                  : s.type === 'Exclude'
                    ? '#ff253399'
                    : '#ffffff99';
        p.stroke();
    }
    function overlay() {
        const p = ctx(over);
        p.clearRect(0, 0, w, h);
        if (!frames.length) return;
        const z = w / Math.max(1, over.clientWidth);
        if (view === 'Compare') {
            const x = (n('wipe') * w) / 100;
            p.fillStyle = 'white';
            p.fillRect(x - z, 0, 2 * z, h);
            p.beginPath();
            p.arc(x, h / 2, 13 * z, 0, 7);
            p.fill();
            p.fillStyle = '#153249';
            p.font = 'bold ' + 15 * z + 'px Arial';
            p.fillText('↔', x - 7 * z, h / 2 + 5 * z);
        }
        if (panel === 'Brush' && view === 'Frame') {
            for (const s of strokes) {
                if (s.type !== 'Erase' && !frames.some((f) => f.id === s.id && f.enabled)) continue;
                if (s.id === selected().id && s.type !== 'Erase') path(p, s);
                else if (s.type === 'Erase' || s.type === 'Use') {
                    p.save();
                    p.globalCompositeOperation = 'destination-out';
                    path(p, { ...s, type: 'Clear' });
                    p.restore();
                }
            }
            if (drag?.stroke) path(p, drag.stroke);
            if (hover && tool !== 'Pan') {
                p.beginPath();
                p.arc(hover[0] * w, hover[1] * h, (n('size') * Math.min(w, h)) / 200, 0, 7);
                p.lineWidth = z * 1.6;
                p.strokeStyle = 'white';
                p.stroke();
            }
        }
        if (view === 'Result' && on('crop')) {
            const a = crop();
            p.strokeStyle = '#69ffda';
            p.lineWidth = z * 2;
            p.strokeRect((a.l / W) * w, (a.t / H) * h, (a.width / W) * w, (a.height / H) * h);
        }
    }

    function setView(t) {
        view = t;
        over.style.cursor =
            t === 'Compare'
                ? 'ew-resize'
                : panel === 'Brush' && t === 'Frame' && tool !== 'Pan'
                  ? 'crosshair'
                  : 'grab';
        sync();
    }
    function tab(t) {
        panel = t;
        pressed('tab', t);
        all('[data-pane]').forEach((el) => (el.hidden = el.dataset.pane !== t));
        if (t === 'Brush' || t === 'Align') setView('Frame');
        if (t === 'AI') setView('AI mask');
        if (t === 'Export' || t === 'Stack') setView('Result');
    }
    function select(i) {
        index = i;
        sync();
        const b = $('strip').children[i];
        if (b) {
            const s = $('strip');
            if (b.offsetLeft < s.scrollLeft || b.offsetLeft + b.clientWidth > s.scrollLeft + s.clientWidth)
                s.scrollLeft = b.offsetLeft - s.clientWidth / 2;
        }
    }
    function strip() {
        const s = $('strip');
        s.replaceChildren();
        frames.forEach((f, i) => {
            const el = document.createElement('button'),
                t = canvas(144, 86),
                label = document.createElement('span');
            ctx(t).drawImage(f.preview, 0, 0, 144, 86);
            label.textContent = i ? i + 1 + ' · ' + f.name : '1 · Reference';
            el.title = f.name;
            el.append(t, label);
            el.onclick = () => {
                halt();
                select(i);
                if (view === 'Result') setView('Compare');
            };
            s.append(el);
        });
    }
    function resize() {
        for (const c of [pic, over]) {
            c.width = w;
            c.height = h;
        }
        $('zoom').selectedIndex = 0;
        $('wipe').value = 50;
        fit();
    }
    function clear() {
        abortPreview();
        halt();
        resetResult();
        frames = [];
        W = H = w = h = index = 0;
        strokes = [];
        future = [];
        strip();
        resize();
        sync();
        note('Open a group of photographs taken from one position.');
        $('coords').textContent = '';
        msg();
    }
    function png(c) {
        return new Promise((resolve, reject) =>
            c.toBlob((b) => (b ? resolve(b) : reject(Error('Could not create image.'))), 'image/png'),
        );
    }
    async function ingest(files, append, token, demo = false) {
        const old = append ? frames : [],
            incoming = [];
        let width = old.length ? W : 0,
            height = old.length ? H : 0,
            pw = w,
            ph = h;
        if (!files.length || files.length + old.length > 24) throw Error('Choose up to 24 images in total.');
        for (const file of files) {
            check(token);
            if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type) || file.size > 50000000)
                throw Error(file.name + ' · use JPEG, PNG, WebP or AVIF up to 50 MB.');
            const image = await createImageBitmap(file);
            try {
                if (!width) {
                    width = image.width;
                    height = image.height;
                    const z = Math.min(
                        1,
                        1280 / Math.max(width, height),
                        Math.sqrt(1050000 / (width * height)),
                    );
                    pw = Math.max(1, Math.round(width * z));
                    ph = Math.max(1, Math.round(height * z));
                }
                if (image.width !== width || image.height !== height)
                    throw Error(
                        file.name +
                            ' · expected ' +
                            width +
                            ' × ' +
                            height +
                            ' px. Resize to the same dimensions first.',
                    );
                if (
                    width * height > 24e6 ||
                    Math.max(width, height) > 8192 ||
                    Math.min(width, height) < 16 ||
                    width * height * (files.length + old.length) > 144e6
                )
                    throw Error('Use 16–8192 px per side, up to 24 MP per image and 144 MP per stack.');
                const preview = canvas(pw, ph);
                ctx(preview).imageSmoothingQuality = 'high';
                ctx(preview).drawImage(image, 0, 0, pw, ph);
                incoming.push({
                    id: id(),
                    file,
                    small: await png(preview),
                    preview,
                    name: file.name,
                    enabled: true,
                    ...defaults(),
                });
                $('progress').value = incoming.length / files.length;
            } finally {
                image.close();
            }
        }
        check(token);
        frames = [...old, ...incoming];
        W = width;
        H = height;
        w = pw;
        h = ph;
        index = 0;
        if (!old.length) {
            strokes = [];
            future = [];
        }
        resetResult();
        resize();
        strip();
        tab('Stack');
        view = 'Compare';
        sync();
        if (!demo && on('auto') && frames.length > 1) await align(token, old.length || 1);
        if (demo)
            msg(
                'Example · Five simulated positions from Istiak’s dog photograph. Drag the divider or play the frames.',
            );
        else if (frames.length < 3) msg('Add more photos. Five or more usually give a cleaner result.');
    }
    function open(files, append = false) {
        if (!files.length) return;
        if (run) {
            if (!run.example) return msg('Wait for the current task to finish before importing.', true);
            run.pending = [files, append];
            $('stop').click();
            return;
        }
        locked('Reading photos', (token) => ingest(files, append, token));
    }
    async function demo() {
        await locked('Preparing example', async (token) => {
            const imgs = await Promise.all(
                ['', '-removed'].map(async (suffix) => {
                    const r = await fetch(
                        new URL('../content-aware-fill/photography-by-istiak' + suffix + '.png', base),
                        { signal: token.controller.signal },
                    );
                    if (!r.ok) throw Error('Example unavailable. Open a group of your photos.');
                    return createImageBitmap(await r.blob());
                }),
            );
            const [photo, clean] = imgs,
                files = [],
                w = 1080,
                h = Math.round((photo.height * w) / photo.width),
                c = canvas(w, h),
                p = ctx(c);
            try {
                // Use only differing pixels for the moving patch. All frames pass through the same stack engine as imports.
                p.drawImage(photo, 0, 0, w, h);
                const patch = p.getImageData(0, 0, w, h);
                p.drawImage(clean, 0, 0, w, h);
                const background = p.getImageData(0, 0, w, h),
                    a = new Uint32Array(patch.data.buffer),
                    b = new Uint32Array(background.data.buffer);
                for (let i = 0; i < a.length; i++) if (a[i] === b[i]) a[i] = 0;
                const layer = canvas(w, h);
                ctx(layer).putImageData(patch, 0, 0);
                for (const offset of [0, -350, -177, 177, 350]) {
                    check(token);
                    p.putImageData(background, 0, 0);
                    p.drawImage(layer, offset, 0);
                    files.push(
                        new File([await png(c)], 'Example ' + (files.length + 1) + '.png', {
                            type: 'image/png',
                        }),
                    );
                }
            } finally {
                imgs.forEach((i) => i.close());
            }
            await ingest(files, false, token, true);
        });
    }
    async function align(token, start = 1) {
        $('phase').textContent = 'Matching static details';
        $('progress').value = 0;
        token.job = task({ ...packet(false, true), job: 'align' });
        const { shifts } = await token.job.promise;
        check(token);
        let review = 0;
        shifts.forEach((s, i) => {
            if (i + 1 >= start) {
                Object.assign(frames[i + 1], defaults(), { x: s.dx / w, y: s.dy / h, light: s.light });
                if (
                    s.score > 21 ||
                    Math.abs(s.dx) >= Math.floor((w * n('search')) / 100) ||
                    Math.abs(s.dy) >= Math.floor((h * n('search')) / 100)
                )
                    review++;
            }
        });
        resetResult();
        msg(
            review
                ? review + ' uncertain alignments. Check the reference overlay and adjust shifts.'
                : 'Translation estimates applied. Inspect the overlay for double edges.',
        );
        view = 'Compare';
    }
    async function detect(list) {
        if (!list.length) return;
        await locked('Preparing local detection', async (token) => {
            if (!window.photoZoneInference)
                await new Promise((resolve, reject) => {
                    const script = document.createElement('script');
                    script.src = new URL('src/ai.js', aiBase);
                    script.onload = resolve;
                    script.onerror = () =>
                        reject(Error('Could not load AI. The statistical tools remain available.'));
                    document.head.append(script);
                });
            check(token);
            const portrait = !$('model').selectedIndex,
                model = portrait ? 'modnet' : 'u2netp',
                workerAI = worker('(' + window.photoZoneInference.toString() + ')()'),
                detected = [];
            try {
                for (const f of list) {
                    check(token);
                    $('phase').textContent = 'Detecting · ' + (detected.length + 1) + ' / ' + list.length;
                    const edge = portrait ? 512 : 320,
                        W = portrait
                            ? Math.max(32, Math.round(((w / Math.max(w, h)) * edge) / 32) * 32)
                            : edge,
                        H = portrait
                            ? Math.max(32, Math.round(((h / Math.max(w, h)) * edge) / 32) * 32)
                            : edge;
                    const c = canvas(W, H);
                    ctx(c).drawImage(f.preview, 0, 0, W, H);
                    token.job = task(
                        {
                            base: new URL('vendor/', aiBase).href,
                            model,
                            pixels: ctx(c).getImageData(0, 0, W, H).data,
                            w: W,
                            h: H,
                        },
                        workerAI,
                    );
                    try {
                        const data = await token.job.promise;
                        detected.push(data);
                    } catch (e) {
                        if (!e.message.includes('No distinct subject')) throw e;
                        detected.push(null);
                    }
                    $('progress').value = detected.length / list.length;
                }
                check(token);
                list.forEach((f, i) => {
                    f.ai = detected[i];
                    f.tint = null;
                    f.adjusted = null;
                });
                $('ai').checked = true;
                view = 'AI mask';
                resetResult();
                msg(
                    'Masks found in ' +
                        detected.filter(Boolean).length +
                        ' of ' +
                        list.length +
                        ' frames. Check edges and coverage.',
                );
            } finally {
                workerAI.terminate();
            }
        });
    }
    function download(blob, name) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    function save(cloud) {
        if (!latest) return;
        locked('Stacking original pixels', async (token) => {
            const box = crop();
            if (box.width < 1 || box.height < 1)
                throw Error('Frames have no shared area. Disable cropping or adjust shifts.');
            token.job = task({ ...packet(true), job: 'export' });
            const { bitmap, summary } = await token.job.promise;
            const ext = v('format').toLowerCase(),
                type = ext === 'jpg' ? 'image/jpeg' : 'image/' + ext;
            const c = canvas(box.width, box.height),
                p = ctx(c);
            if (ext === 'jpg') {
                p.fillStyle = v('paper');
                p.fillRect(0, 0, c.width, c.height);
            }
            p.drawImage(bitmap, -box.l, -box.t);
            bitmap.close();
            $('phase').textContent = 'Encoding ' + v('format');
            const blob = await new Promise((r) => c.toBlob(r, type, n('quality') / 100));
            check(token);
            if (!blob || blob.type !== type) throw Error('Encoding unavailable. Try PNG.');
            const name = 'stack-' + v('mode').toLowerCase().replace(' ', '-') + '.' + ext;
            if (cloud) {
                if (!window.PZCCloudSave) throw Error('Cloud unavailable. Download the image instead.');
                $('stop').disabled = true;
                await window.PZCCloudSave.save([{ name, blob }], { folder: 'Tools/Median Stacking' });
            } else download(blob, name);
            msg(
                name +
                    ' · ' +
                    box.width +
                    ' × ' +
                    box.height +
                    ' · ' +
                    (blob.size / 1e6).toFixed(2) +
                    ' MB' +
                    (summary.empty ? ' · Some positions lacked samples in the full stack.' : ''),
            );
        });
    }

    function brush(t) {
        tool = t;
        $('brushHelp').textContent = {
            Use: 'Paint the pixels you want to keep from this source, even inside an AI mask.',
            Exclude: 'Paint over a distraction in this frame. Other frames will supply the background.',
            Erase: 'Remove hand-painted corrections in this area. AI masks still apply.',
            Pan: 'Zoom in and drag the image to inspect details.',
        }[t];
        setView('Frame');
    }
    function point(e) {
        const r = over.getBoundingClientRect();
        return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
    }
    function split(a) {
        $('wipe').value = a[0] * 100;
        redraw();
    }
    over.onpointerdown = (e) => {
        if (run || drag || !frames.length || e.button === 2) return;
        halt();
        const a = point(e);
        drag = { id: e.pointerId, left: stage.scrollLeft, top: stage.scrollTop, x: e.clientX, y: e.clientY };
        over.setPointerCapture(e.pointerId);
        if (view === 'Compare') {
            drag.split = true;
            split(a);
        } else if (view === 'Frame' && panel === 'Brush' && tool !== 'Pan') {
            if (!selected().enabled && tool !== 'Erase') {
                drag = null;
                return msg('Include the frame before painting.', true);
            }
            drag.stroke = { id: selected().id, type: tool, size: n('size') / 100, points: [a] };
            overlay();
        }
    };
    over.onpointermove = (e) => {
        if (!frames.length) return;
        hover = point(e);
        if (!drag) {
            if (panel === 'Brush') overlay();
            return;
        }
        if (drag.id !== e.pointerId) return;
        if (drag.split) split(hover);
        else if (drag.stroke) {
            drag.stroke.points.push(hover);
            overlay();
        } else {
            stage.scrollLeft = drag.left + drag.x - e.clientX;
            stage.scrollTop = drag.top + drag.y - e.clientY;
        }
    };
    over.onpointerleave = () => {
        hover = null;
        overlay();
    };
    over.onpointerup =
        over.onpointercancel =
        over.onlostpointercapture =
            (e) => {
                if (!drag || drag.id !== e.pointerId) return;
                const s = drag.stroke;
                drag = null;
                if (s) {
                    strokes.push(s);
                    future = [];
                    refresh();
                }
            };
    for (const b of all('[data-tab]'))
        b.onclick = () => {
            halt();
            tab(b.dataset.tab);
        };
    for (const b of all('[data-view]'))
        b.onclick = () => {
            halt();
            setView(b.dataset.view);
        };
    for (const b of all('[data-tool]')) b.onclick = () => brush(b.dataset.tool);
    let append = false;
    $('open').onclick = $('empty').onclick = () => {
        append = false;
        $('files').click();
    };
    $('add').onclick = () => {
        append = true;
        $('files').click();
    };
    $('files').onchange = (e) => {
        open([...e.target.files], append);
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
        open([...e.dataTransfer.files], e.shiftKey);
    };
    $('clear').onclick = clear;
    $('demo').onclick = demo;
    $('play').onclick = () => {
        if (play) return halt();
        setView('Frame');
        $('play').textContent = '■ Stop';
        play = setInterval(() => select((index + 1) % frames.length), n('delay'));
    };
    $('zoom').onchange = () => {
        fit();
        stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
        stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
    };
    new ResizeObserver(fit).observe(stage);
    $('expand').onclick = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await root.querySelector('.viewer').requestFullscreen();
        } catch {
            msg('Fullscreen unavailable in this browser.', true);
        }
    };
    $('build').onclick = () => {
        setView('Result');
        refresh();
    };
    $('align').onclick = () => locked('Aligning', (token) => align(token));
    $('reference').onclick = () => {
        frames.unshift(...frames.splice(index, 1));
        index = 0;
        frames[0].enabled = true;
        for (const f of frames) Object.assign(f, defaults());
        strip();
        refresh();
        msg('Reference changed. Run alignment to update the other frames.');
    };
    $('remove').onclick = () => {
        const [f] = frames.splice(index, 1);
        if (!frames.length) return clear();
        if (!index) for (const t of frames) Object.assign(t, defaults());
        strokes = strokes.filter((s) => s.id !== f.id);
        future = [];
        index = Math.min(index, frames.length - 1);
        if (!active().length) frames[0].enabled = true;
        strip();
        refresh();
    };
    $('include').onchange = () => {
        if (!on('include') && active().length === 1) {
            $('include').checked = true;
            return msg('Keep at least one active frame.', true);
        }
        selected().enabled = on('include');
        refresh();
    };
    $('ghost').onclick = () => setView(view === 'Ghost' ? 'Frame' : 'Ghost');
    $('reset').onclick = () => {
        Object.assign(selected(), defaults());
        refresh();
    };
    $('detect').onclick = () => detect(frames);
    $('single').onclick = () => detect([selected()]);
    $('dropAI').onclick = () => {
        for (const f of frames) {
            f.ai = null;
            f.tint = null;
            f.adjusted = null;
        }
        setView('Result');
        refresh();
    };
    $('undo').onclick = () => {
        if (strokes.length) future.push(strokes.pop());
        refresh();
    };
    $('redo').onclick = () => {
        if (future.length) strokes.push(future.pop());
        refresh();
    };
    $('clearMask').onclick = () => {
        strokes = [];
        future = [];
        refresh();
    };
    $('inspect').onclick = () => setView(view === 'Result' ? 'Frame' : 'Result');
    $('download').onclick = $('export').onclick = () => save(false);
    if ($('cloud')) $('cloud').onclick = () => save(true);
    for (const t of ['motion', 'coverage'])
        $(t).onclick = async () =>
            download(await png(map(t === 'motion' ? 'Motion' : 'Coverage')), t + '.png');
    $('report').onclick = () => {
        const rows = [
            [
                'Frame',
                'Name',
                'Included',
                'X pixels',
                'Y pixels',
                'Angle',
                'Scale percent',
                'Brightness',
                'AI mask',
                'Strokes',
            ],
        ];
        frames.forEach((f, i) =>
            rows.push([
                i + 1,
                "'" + f.name,
                f.enabled,
                (f.x * W).toFixed(3),
                (f.y * H).toFixed(3),
                f.angle,
                f.zoom,
                on('match') ? f.light : 0,
                !!f.ai,
                strokes.filter((s) => s.id === f.id).length,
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
            'stack-frames.csv',
        );
    };
    for (const el of all(
        'input[type=range],input[type=number],input[type=checkbox]:not(#include),select:not(#zoom)',
    ))
        el.oninput = () => {
            outputs();
            const k = el.id;
            if (k === 'wipe') return redraw();
            if (['dx', 'dy', 'scale', 'angle', 'light'].includes(k) && index) {
                Object.assign(selected(), {
                    x: clamp(n('dx'), -W, W) / W,
                    y: clamp(n('dy'), -H, H) / H,
                    angle: n('angle') / 100,
                    zoom: n('scale') / 10,
                    light: n('light'),
                });
                if (k === 'light') $('match').checked = true;
                if (view !== 'Ghost') view = 'Frame';
                return refresh(180);
            }
            if (['margin', 'mode', 'threshold', 'match', 'ai', 'percent', 'tolerance', 'holes'].includes(k))
                refresh(140);
            else sync();
        };
    for (const k of ['dx', 'dy']) {
        $(k).step = 0.1;
        $(k).onblur = sync;
    }
    window.addEventListener('keydown', (e) => {
        if (run || !frames.length || !root.contains(e.target) || /INPUT|SELECT/.test(e.target.tagName))
            return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            halt();
            select((index + (e.key === 'ArrowLeft' ? -1 : 1) + frames.length) % frames.length);
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            e.preventDefault();
            $(e.shiftKey ? 'redo' : 'undo').click();
        }
    });
    brush('Use');
    tab('Stack');
    demo();
})();
