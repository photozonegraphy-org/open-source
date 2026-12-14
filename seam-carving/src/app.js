(() => {
    'use strict';
    const root = document.querySelector('.pzseam'),
        $ = (id) => root.querySelector('#' + id),
        all = (q) => [...root.querySelectorAll(q)],
        v = (id) => $(id).value,
        n = (id) => +v(id);
    const base = new URL('../', document.currentScript.src),
        aiBase = new URL('../bg-remover/', base).href;
    const warn = (s) => ($('warning').textContent = s),
        status = (s) => ($('state').textContent = s);
    const canvas = (w, h) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    };
    const ctx = (c) => c.getContext('2d', { willReadFrequently: true });
    function resize(img, w, h) {
        const c = canvas(w, h),
            p = ctx(c);
        p.imageSmoothingQuality = 'high';
        p.drawImage(img, 0, 0, w, h);
        return c;
    }
    function pixels(c) {
        return ctx(c).getImageData(0, 0, c.width, c.height).data;
    }
    function put(c, d) {
        ctx(c).putImageData(new ImageData(d, c.width, c.height), 0, 0);
    }
    function download(blob, name) {
        const a = document.createElement('a');
        a.download = name;
        a.href = URL.createObjectURL(blob);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    function textFile(name, body, mime) {
        download(new Blob([body], { type: mime }), name);
    }
    const editor = seamEngine(),
        colors = seamColor(),
        preview = $('preview');
    let source,
        proxy,
        mask,
        solution,
        result,
        regular,
        stats,
        job,
        timer,
        animation,
        ai,
        aiMask,
        scriptPromise,
        drag,
        paintFrame;
    let view = 'Result',
        brush = 'Protect',
        history = [],
        future = [],
        loading = 0,
        exporting = false,
        bypass = false,
        solving = false,
        revision = 0;
    const tones = [
        'bright',
        'contrast',
        'saturation',
        'warmth',
        'tint',
        'shadows',
        'highlights',
        'fade',
        'vignette',
        'grain',
    ];
    const looks = [
        [100, 100, 100, 0, 0, 0, 0, 0, 0, 0],
        [104, 112, 145, 4, 0, 6, -4, 0, 9, 0],
        [100, 128, 0, 0, 0, 0, 0, 0, 25, 8],
        [108, 113, 0, -4, 0, 8, 0, 8, 0, 10],
        [102, 108, 88, 18, 1, 6, -8, 9, 20, 18],
        [100, 110, 92, -14, -2, 9, 0, 0, 18, 0],
        [105, 85, 80, 5, 0, 7, -14, 20, 0, 0],
        [100, 150, 110, 0, 0, -4, 0, 0, 10, 0],
        [102, 110, 118, 24, -5, 6, -10, 4, 20, 6],
    ];
    function toneValues() {
        return Object.fromEntries(tones.map((id) => [id, n(id)]));
    }
    function outputs() {
        for (const el of all('input[type=range]')) el.previousElementSibling.value = el.value;
    }
    function active(attr, name) {
        for (const b of all('[data-' + attr + ']')) b.setAttribute('aria-pressed', b.dataset[attr] === name);
    }
    function panel(name) {
        active('tab', name);
        for (const p of all('[data-pane]')) p.hidden = p.dataset.pane !== name;
        if (name === 'Mask') mode('Mask');
        else if (view === 'Mask' || name === 'Effects' || name === 'Export' || name === 'Analyze')
            mode('Result');
    }
    function controls() {
        const ok = !!solution && !solving && !exporting && !!source && !ai;
        for (const id of [
            'save',
            'save2',
            'cloud',
            'exportPalette',
            'exportHist',
            'exportCss',
            'saveEnergy',
            'saveSeams',
        ])
            if ($(id)) $(id).disabled = !ok;
        for (const id of ['grow', 'shrink', 'detect', 'saveMask', 'maskFile', 'wipe', 'reset', 'clear'])
            $(id).disabled = !source || exporting;
        $('applyAI').disabled = !aiMask || !!ai;
        for (const id of ['wipe', 'maskFile', 'grow', 'shrink', 'saveMask'])
            $(id).disabled = !!ai || !source || exporting;
        $('undo').disabled = !!ai || !history.length;
        $('redo').disabled = !!ai || !future.length;
        $('replay').disabled = $('play').disabled = !ok || !solution.total;
        $('cancel').hidden = !(solving || exporting || ai);
        $('model').disabled = !!ai;
        activity();
        $('progress').hidden = $('cancel').hidden;
        $('save').textContent = 'Download ' + v('format');
        $('quality').disabled = v('format') === 'PNG';
        $('matte').disabled = v('format') !== 'JPG';
        $('before').setAttribute('aria-pressed', bypass);
    }
    function makeWorker(fn) {
        const url = URL.createObjectURL(new Blob(['(' + fn.toString() + ')()'], { type: 'text/javascript' }));
        try {
            return new Worker(url);
        } finally {
            URL.revokeObjectURL(url);
        }
    }
    function work(message, transfer, onDone) {
        const url = URL.createObjectURL(
            new Blob(
                [
                    seamEngine.toString(),
                    '\n',
                    seamColor.toString(),
                    '\n(' +
                        function () {
                            const E = seamEngine(),
                                C = seamColor();
                            onmessage = ({ data: d }) => {
                                try {
                                    if (d.map) {
                                        const out = E.sample(d.pixels, d.w, d.h, d.map, d.W, d.H);
                                        postMessage({ out: C.apply(out, d.W, d.H, d.tones) }, [out.buffer]);
                                    } else {
                                        const map = E.solve(d, (i, t) =>
                                            postMessage({ progress: Math.round((100 * i) / t) }),
                                        );
                                        postMessage({ map }, [
                                            map.x.buffer,
                                            map.y.buffer,
                                            map.energy.buffer,
                                            map.paths.buffer,
                                        ]);
                                    }
                                } catch (e) {
                                    postMessage({ error: e.message });
                                }
                            };
                        }.toString() +
                        ')()',
                ],
                { type: 'text/javascript' },
            ),
        );
        let runner;
        try {
            job = runner = new Worker(url);
        } finally {
            URL.revokeObjectURL(url);
        }
        runner.onerror = (e) => {
            if (job === runner) failure(e.message || 'Worker unavailable. Reload the editor.');
        };
        runner.onmessage = ({ data }) => {
            if (job !== runner) return;
            if (data.error) {
                failure(data.error);
                return;
            }
            if (data.progress !== undefined) {
                $('workDetail').textContent = data.progress + '% of seam paths';
                $('progress').value = data.progress;
                return;
            }
            runner.terminate();
            job = null;
            const current = revision;
            Promise.resolve()
                .then(() => onDone(data))
                .catch((e) => {
                    if (current === revision) failure(e.message);
                });
        };
        runner.postMessage(message, transfer);
    }
    function lockExport(on) {
        exporting = on;
        for (const el of all('#toolbar,.editor,#stage')) el.inert = on;
        controls();
    }
    function halt() {
        revision++;
        clearTimeout(timer);
        job?.terminate();
        job = null;
        solving = false;
        stopMovie();
        lockExport(false);
    }
    function failure(msg) {
        halt();
        warn(msg);
        status('Operation stopped.');
    }
    function grid() {
        const max = [480, 280, 720, 960][$('detail').selectedIndex],
            s = Math.min(1, max / Math.max(source.width, source.height));
        return [Math.max(2, Math.round(source.width * s)), Math.max(2, Math.round(source.height * s))];
    }
    function maskData(w, h) {
        const rgba = pixels(resize(mask, w, h)),
            d = new Int8Array(w * h);
        for (let i = 0; i < d.length; i++)
            if (rgba[i * 4 + 3] > 12) d[i] = rgba[i * 4 + 1] > rgba[i * 4] ? 1 : -1;
        return d;
    }
    function schedule(delay = 160) {
        if (ai) {
            outputs();
            status('AI running · latest size will be applied');
            return;
        }
        if (!source || exporting) return;
        halt();
        solution = null;
        warn('');
        outputs();
        controls();
        const W = n('width'),
            H = n('height');
        if (!looksValid(W, H)) {
            status('Check dimensions.');
            $('target').textContent = 'Invalid target';
            return;
        }
        const [w, h] = grid(),
            amount = n('amount') / 100;
        const tw = w;
        const th = h;
        $('target').textContent = W + ' × ' + H + ' px · ' + ((W * H) / 1e6).toFixed(2) + ' MP';
        $('saveInfo').textContent =
            'Full export · ' + W + ' × ' + H + ' px. Analysis grid ' + w + ' × ' + h + '.';
        $('progress').value = 0;
        solving = true;
        controls();
        stageMessage('Planning background seams', 'Checking protected areas');
        status('Finding seams…');
        timer = setTimeout(() => {
            try {
                const data = pixels(resize(proxy, w, h)),
                    m = maskData(w, h);
                work(
                    {
                        pixels: data,
                        mask: m,
                        w,
                        h,
                        tw,
                        th,
                        options: {
                            locked: true,
                            ratio: W / H / (source.width / source.height),
                            sourceRatio: source.width / source.height,
                            amount,
                            padding: n('padding'),
                            energy: v('energy'),
                            edge: n('edge'),
                            order: v('order'),
                            protection: n('strength') ** 2 * 3,
                        },
                    },
                    [data.buffer, m.buffer],
                    ({ map }) => {
                        solution = map;
                        const [fw, fh] = editor.fit(map, W, H);
                        const fill = fw < W || fh < H;
                        const label = map.box ? 'Subject locked' : 'No selection · proportional fit';
                        $('protection').textContent = label + (fill ? ' · Soft edge fill' : '');
                        $('saveInfo').textContent +=
                            ' ' +
                            label +
                            '. ' +
                            (fill
                                ? 'Photo area ' +
                                  fw +
                                  ' × ' +
                                  fh +
                                  ' px. Soft edge fill preserves proportions.'
                                : '');
                        $('preview')
                            .getAnimations()
                            .forEach((a) => a.cancel());
                        if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
                            $('preview').animate([{ opacity: 0.76 }, { opacity: 1 }], { duration: 220 });
                        solving = false;
                        $('timeline').max = map.total || 1;
                        $('timeline').value = map.total;
                        renderResult();
                        controls();
                    },
                );
            } catch (e) {
                failure(e.message);
            }
        }, delay);
    }
    function looksValid(w, h) {
        if (
            !$('width').checkValidity() ||
            !$('height').checkValidity() ||
            w * h > 24000000 ||
            Math.max(w, h) > 8192
        ) {
            warn('Use 50–150% of each source dimension, up to 8192 px per side and 24 MP total.');
            return false;
        }
        return true;
    }
    function renderResult() {
        if (!solution) return;
        const s = Math.min(1, 1200 / Math.max(n('width'), n('height'))),
            w = Math.max(1, Math.round(n('width') * s)),
            h = Math.max(1, Math.round(n('height') * s));
        result = canvas(w, h);
        regular = resize(proxy, w, h);
        const adjustment = toneValues(),
            d = editor.sample(pixels(proxy), proxy.width, proxy.height, solution, w, h);
        if (!bypass) {
            colors.apply(d, w, h, adjustment);
            put(regular, colors.apply(pixels(regular), w, h, adjustment));
        }
        put(result, d);
        stats = colors.stats(d);
        histogram();
        palette();
        status(
            solution.total +
                ' grid seams · ' +
                solution.sw +
                ' × ' +
                solution.sh +
                ' analysis' +
                (solution.hits ? ' · Protected pixels crossed: ' + solution.hits : '') +
                (bypass ? ' · Effects hidden in preview' : ''),
        );
        outputs();
        draw();
    }
    function inspect(type, time = solution.total) {
        const m = solution,
            c = resize(proxy, m.sw, m.sh),
            d = pixels(c);
        for (let i = 0; i < m.paths.length; i++) {
            const k = i * 4,
                v = m.energy[i],
                path = m.paths[i];
            if (type === 'Energy') {
                d[k] = Math.min(255, v * 1.45);
                d[k + 1] = v;
                d[k + 2] = v * 0.58 + 27;
                d[k + 3] = 255;
            } else if (path && Math.abs(path) <= time) {
                d[k] = path > 0 ? 255 : 16;
                d[k + 1] = path > 0 ? 49 : 224;
                d[k + 2] = path > 0 ? 76 : 255;
                d[k + 3] = 255;
            }
        }
        put(c, d);
        return c;
    }
    function fit() {
        if (!preview.width) return;
        const box = $('stage'),
            scale =
                v('zoom') === 'Fit'
                    ? Math.min(
                          (box.clientWidth - 42) / preview.width,
                          (box.clientHeight - 42) / preview.height,
                      )
                    : parseInt(v('zoom')) / 100;
        preview.style.width = Math.max(1, scale * preview.width) + 'px';
    }
    new ResizeObserver(fit).observe($('stage'));
    function draw() {
        preview.hidden = !source;
        $('empty').hidden = !!source;
        if (!source) return;
        let img = proxy;
        if ((view === 'Result' || view === 'Split') && result) img = result;
        if ((view === 'Energy' || view === 'Seams') && solution) img = inspect(view, n('timeline'));
        preview.width = img.width;
        preview.height = img.height;
        const p = ctx(preview);
        p.drawImage(img, 0, 0);
        if (view === 'Mask') {
            p.globalAlpha = 0.54;
            p.drawImage(mask, 0, 0);
            p.globalAlpha = 1;
            if (solution?.box && !drag) {
                const b = solution.box,
                    x = preview.width / solution.sw,
                    y = preview.height / solution.sh;
                p.save();
                p.strokeStyle = '#fff';
                p.shadowColor = '#122';
                p.shadowBlur = 3;
                p.lineWidth = Math.max(2, preview.width / 370);
                p.setLineDash([p.lineWidth * 3, p.lineWidth * 2]);
                p.strokeRect(b.left * x, b.top * y, (b.right - b.left + 1) * x, (b.bottom - b.top + 1) * y);
                p.restore();
            }
        } else if (view === 'Split' && regular) {
            const x = (preview.width * n('split')) / 100;
            p.save();
            p.beginPath();
            p.rect(0, 0, x, preview.height);
            p.clip();
            p.clearRect(0, 0, x, preview.height);
            p.drawImage(regular, 0, 0);
            p.restore();
            p.fillStyle = 'white';
            p.fillRect(x - 1, 0, 2, preview.height);
        }
        preview.style.touchAction = ['Mask', 'Split'].includes(view) ? 'none' : 'auto';
        preview.style.cursor = view === 'Mask' ? 'crosshair' : view === 'Split' ? 'ew-resize' : 'auto';
        fit();
    }
    function mode(name) {
        stopMovie();
        view = name;
        active('view', name);
        $('movie').hidden = name !== 'Seams';
        $('splitBox').hidden = name !== 'Split';
        $('explain').textContent = {
            Mask: 'Draw green to protect, red to attract seams. Change brushes in Mask.',
            Energy: 'Bright areas have strong local contrast. This map excludes masks and edge penalties.',
            Seams: 'Paths are displayed on the original analysis grid. Overlapping paths show the later pass.',
            Source: 'Original photo before resizing and effects.',
            Result: 'Preview uses the export displacement map. Fine texture and grain vary with resolution.',
            Split: 'Drag across the preview to compare.',
        }[name];
        draw();
    }
    function stopMovie() {
        cancelAnimationFrame(animation);
        animation = 0;
        $('play').textContent = 'Replay';
    }
    function play() {
        if (animation) {
            stopMovie();
            return;
        }
        if (!solution?.total) return;
        mode('Seams');
        const start = performance.now(),
            duration = 3600 / parseFloat(v('speed'));
        let last = -1;
        $('play').textContent = 'Stop';
        const tick = (t) => {
            const i = Math.min(solution.total, Math.floor(((t - start) / duration) * solution.total));
            if (i !== last) {
                $('timeline').value = i;
                outputs();
                draw();
                last = i;
            }
            if (i < solution.total) animation = requestAnimationFrame(tick);
            else stopMovie();
        };
        animation = requestAnimationFrame(tick);
    }

    function histogram() {
        if (!stats) return;
        const p = ctx($('hist')),
            bins = stats.bins,
            channel = $('channel').selectedIndex;
        p.globalCompositeOperation = 'source-over';
        p.fillStyle = '#132436';
        p.fillRect(0, 0, 600, 236);
        p.fillStyle = '#385064';
        for (let i = 1; i < 4; i++) p.fillRect(150 * i, 0, 1, 236);
        const max = Math.max(1, ...bins.map((b) => Math.max(...b)));
        p.globalCompositeOperation = 'screen';
        bins.forEach((b, k) => {
            if (channel && k !== channel - 1) return;
            p.fillStyle = ['#9098a1', '#dd3e48', '#23b767', '#326cff'][k];
            for (let i = 0; i < 256; i++) {
                const h = 230 * Math.sqrt(b[i] / max);
                p.fillRect((i * 600) / 256, 236 - h, 600 / 256, h);
            }
        });
        $('stats').textContent =
            'Mean ' + stats.mean + ' / 255 · Black ' + bins[0][0] + ' px · White ' + bins[0][255] + ' px';
    }
    function palette() {
        $('colors').replaceChildren();
        for (const { hex, percent } of stats.colors) {
            const btn = document.createElement('button'),
                square = document.createElement('i'),
                note = document.createElement('small');
            square.style.background = hex;
            note.textContent = percent + '%';
            btn.append(square, hex, note);
            btn.onclick = async () => {
                try {
                    await navigator.clipboard.writeText(hex);
                    note.textContent = 'Copied';
                } catch {
                    note.textContent = hex;
                }
            };
            $('colors').append(btn);
        }
    }
    function saveHistory() {
        if (ai) stopAI('Detection stopped for manual editing.');
        history.push(ctx(mask).getImageData(0, 0, mask.width, mask.height));
        if (history.length > 8) history.shift();
        future = [];
        controls();
    }
    function move(from, to) {
        if (ai) stopAI('Detection stopped for manual editing.');
        if (!from.length || !mask) return;
        to.push(ctx(mask).getImageData(0, 0, mask.width, mask.height));
        ctx(mask).putImageData(from.pop(), 0, 0);
        mode('Mask');
        schedule();
    }
    function coordinates(e) {
        const r = preview.getBoundingClientRect();
        return [
            ((e.clientX - r.left) * preview.width) / r.width,
            ((e.clientY - r.top) * preview.height) / r.height,
        ];
    }
    function paint(e) {
        if (!drag || drag.pointer !== e.pointerId) return;
        const [x, y] = coordinates(e);
        if (view === 'Split') {
            $('split').value = (100 * x) / preview.width;
            outputs();
            draw();
            return;
        }
        const p = ctx(mask);
        p.globalCompositeOperation = brush === 'Erase' ? 'destination-out' : 'source-over';
        p.fillStyle = p.strokeStyle = brush === 'Prefer' ? '#ff244f' : '#00df87';
        if (v('shape') === 'Brush') {
            p.lineCap = 'round';
            p.lineWidth = Math.max(1, (n('brush') * Math.min(mask.width, mask.height)) / 100);
            p.beginPath();
            p.moveTo(drag.x, drag.y);
            p.lineTo(x + 0.001, y);
            p.stroke();
            drag.x = x;
            drag.y = y;
        } else {
            p.putImageData(history.at(-1), 0, 0);
            if (v('shape') === 'Rectangle') p.fillRect(drag.x, drag.y, x - drag.x, y - drag.y);
            else {
                p.beginPath();
                p.ellipse(
                    (x + drag.x) / 2,
                    (y + drag.y) / 2,
                    Math.abs(x - drag.x) / 2,
                    Math.abs(y - drag.y) / 2,
                    0,
                    0,
                    Math.PI * 2,
                );
                p.fill();
            }
        }
        p.globalCompositeOperation = 'source-over';
        draw();
    }
    preview.onpointerdown = (e) => {
        if (ai || !source || !['Mask', 'Split'].includes(view) || e.button !== 0 || drag || exporting) return;
        const [x, y] = coordinates(e);
        drag = { x, y, pointer: e.pointerId };
        preview.setPointerCapture(e.pointerId);
        if (view === 'Mask') {
            halt();
            solution = null;
            saveHistory();
        }
        paint(e);
    };
    preview.onpointermove = paint;
    preview.onlostpointercapture = (e) => {
        if (!drag || e.pointerId !== drag.pointer) return;
        drag = null;
        if (view === 'Mask') schedule(60);
    };
    function changeBorder(grow) {
        if (!mask) return;
        saveHistory();
        const w = mask.width,
            h = mask.height,
            d = pixels(mask),
            stride = w + 1;
        const sums = new Uint32Array(stride * (h + 1));
        // Summed area table keeps dilation and erosion linear in the mask size.
        for (let y = 0; y < h; y++) {
            let count = 0;
            for (let x = 0; x < w; x++) {
                const i = (y * w + x) * 4;
                if (d[i + 3] > 72 && d[i + 1] > d[i]) count++;
                sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + count;
            }
        }
        const radius = Math.max(1, Math.round(Math.min(w, h) * 0.008));
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const i = 4 * (y * w + x);
                if (d[i + 3] > 72 && d[i] > d[i + 1]) continue;
                const left = Math.max(0, x - radius),
                    right = Math.min(w, x + radius + 1),
                    top = Math.max(0, y - radius),
                    bottom = Math.min(h, y + radius + 1);
                const count =
                    sums[bottom * stride + right] -
                    sums[top * stride + right] -
                    sums[bottom * stride + left] +
                    sums[top * stride + left];
                d[i] = 0;
                d[i + 1] = 223;
                d[i + 2] = 135;
                d[i + 3] = (grow ? count > 0 : count === (right - left) * (bottom - top)) ? 255 : 0;
            }
        put(mask, d);
        mode('Mask');
        schedule();
    }
    $('grow').onclick = () => changeBorder(true);
    $('shrink').onclick = () => changeBorder(false);
    let detection = 0,
        aiSummary = '',
        timeoutAI;
    function stageMessage(name, detail = '') {
        $('workTitle').textContent = name;
        $('workDetail').textContent = detail;
    }
    function activity() {
        const phase = ai ? 'detect' : exporting ? 'export' : solving ? 'solve' : '';
        $('processing').hidden = !phase;
        root.dataset.processing = phase;
        $('stage').setAttribute('aria-busy', String(!!phase));
    }
    function stopAI(text) {
        detection++;
        clearTimeout(timeoutAI);
        if (ai?.terminate) ai.terminate();
        ai = null;
        $('detect').classList.remove('busy');
        $('detect').textContent = 'Analyze again';
        $('aiInfo').textContent = text;
        controls();
    }
    function applyMask(automatic = false) {
        if (!aiMask || !mask || ai || exporting) return;
        saveHistory();
        const d = pixels(aiMask),
            p = ctx(mask),
            out = p.createImageData(mask.width, mask.height);
        let count = 0;
        for (let i = 0; i < d.length; i += 4)
            if (d[i] >= n('threshold') * 2.55) {
                out.data[i + 1] = 223;
                out.data[i + 2] = 135;
                out.data[i + 3] = 255;
                count++;
            }
        p.putImageData(out, 0, 0);
        $('aiInfo').textContent = count
            ? aiSummary + ' Review the selection and the dashed safety boundary.'
            : 'No subject above the threshold. Lower it or paint the subject.';
        if (!automatic) mode('Mask');
        else if (view !== 'Mask') mode('Result');
        schedule(0);
    }
    function modelInput(model) {
        let w = 320,
            h = 320;
        if (model === 'modnet') {
            const s = Math.min(
                512 / Math.min(proxy.width, proxy.height),
                768 / Math.max(proxy.width, proxy.height),
            );
            w = Math.max(32, Math.round((proxy.width * s) / 32) * 32);
            h = Math.max(32, Math.round((proxy.height * s) / 32) * 32);
        }
        const c = resize(proxy, w, h),
            p = ctx(c);
        p.globalCompositeOperation = 'destination-over';
        p.fillStyle = 'white';
        p.fillRect(0, 0, w, h);
        return { w, h, pixels: pixels(c), base: aiBase + 'vendor/', model };
    }
    async function detect() {
        if (!source || exporting) return;
        if (ai) {
            cancelDetection();
            return;
        }
        halt();
        solution = null;
        aiMask = null;
        aiSummary = '';
        result = regular = null;
        const id = ++detection,
            subject = source;
        ai = {};
        warn('');
        draw();
        $('progress').removeAttribute('value');
        const names = { modnet: 'Portrait', u2netp: 'Object' };
        const models = [['modnet', 'u2netp'], ['u2netp'], ['modnet']][$('model').selectedIndex];
        let pass = 0,
            merged = null,
            used = [];
        $('detect').classList.add('busy');
        $('detect').textContent = 'Cancel detection';
        stageMessage('Starting on-device AI', 'Preparing the source photo');
        status('Analyzing subject before resizing…');
        $('aiInfo').textContent = 'Processing locally. First use may download both models and the runtime.';
        $('protection').textContent = 'Locating the subject…';
        controls();
        function done(error) {
            if (id !== detection || source !== subject) return;
            stopAI(error || 'Detection complete.');
            if (merged) {
                aiSummary =
                    used.join(' + ') +
                    ' detection.' +
                    (used.length < models.length ? ' Single-model selection.' : '');
                const tile = canvas(mask.width, mask.height);
                put(tile, merged);
                aiMask = tile;
                applyMask(true);
            } else {
                $('aiInfo').textContent = error || 'No reliable subject detected. Paint a protection mask.';
                schedule(0);
            }
        }
        function deadline() {
            clearTimeout(timeoutAI);
            timeoutAI = setTimeout(() => done('AI timed out. Check the connection or draw a mask.'), 90000);
        }
        deadline();
        try {
            if (!window.photoZoneInference) {
                scriptPromise ??= new Promise((resolve, reject) => {
                    const script = document.createElement('script');
                    script.src = aiBase + 'src/ai.js';
                    script.onload = resolve;
                    script.onerror = () => reject(Error('AI could not load. Draw a manual mask.'));
                    document.head.append(script);
                });
                await scriptPromise;
            }
            if (id !== detection || subject !== source) return;
            const runner = (ai = makeWorker(window.photoZoneInference));
            function next() {
                if (pass === models.length) {
                    done();
                    return;
                }
                deadline();
                const input = modelInput(models[pass]);
                stageMessage(
                    names[input.model] + ' detection · ' + (pass + 1) + ' of ' + models.length,
                    'Running on this device',
                );
                runner.postMessage(input, [input.pixels.buffer]);
            }
            runner.onerror = () => done('AI worker unavailable. Check model files or paint a mask.');
            runner.onmessage = ({ data }) => {
                if (id !== detection || subject !== source) return;
                if (data.status) {
                    $('workDetail').textContent = data.status;
                    $('aiInfo').textContent = data.status;
                    return;
                }
                try {
                    if (data.mask) {
                        const tile = canvas(data.w, data.h),
                            rgba = new Uint8ClampedArray(data.mask.length * 4);
                        for (let i = 0; i < data.mask.length; i++) {
                            rgba[4 * i] = data.mask[i];
                            rgba[4 * i + 3] = 255;
                        }
                        put(tile, rgba);
                        const values = pixels(resize(tile, mask.width, mask.height));
                        let confident = 0;
                        for (let i = 0; i < values.length; i += 4) if (values[i] >= 128) confident++;
                        // Reject empty or almost flat predictions. Combining the two masks protects
                        // subjects that either model missed, including clothing near the lower edge.
                        if (confident >= Math.max(1, values.length * 0.00025)) {
                            if (!merged) merged = values;
                            else
                                for (let i = 0; i < values.length; i += 4)
                                    merged[i] = Math.max(merged[i], values[i]);
                            used.push(names[models[pass]]);
                        }
                    }
                    pass++;
                    next();
                } catch (e) {
                    done(e.message);
                }
            };
            next();
        } catch (e) {
            if (id === detection) {
                scriptPromise = null;
                done(e.message);
            }
        }
    }
    function cancelDetection() {
        stopAI('Detection cancelled. Review the mask before exporting.');
        schedule(0);
    }
    function dimensions(axis, value) {
        if (!source) return;
        const original = axis === 'width' ? source.width : source.height;
        const ratio = value / original;
        if ($('lock').checked) {
            const other = axis === 'width' ? 'height' : 'width';
            $(other).value = Math.round(source[other] * ratio);
        }
        $(axis).value = value;
        $('scaleX').value = (100 * n('width')) / source.width;
        $('scaleY').value = (100 * n('height')) / source.height;
        if (!['Result', 'Split', 'Seams'].includes(view)) mode('Result');
        schedule();
    }
    function preset(r) {
        if (!source) return;
        let w = source.width,
            h = source.height;
        if (r !== 'Original') {
            const ratio = r.split(':').reduce((a, b) => +a / +b);
            if (ratio < w / h) {
                w = Math.round(h * ratio);
                if (w < source.width / 2) {
                    w = Math.ceil(source.width / 2);
                    h = Math.round(w / ratio);
                }
            } else {
                h = Math.round(w / ratio);
                if (h < source.height / 2) {
                    h = Math.ceil(source.height / 2);
                    w = Math.round(h * ratio);
                }
            }
        }
        if (w > source.width * 1.5 || h > source.height * 1.5 || w * h > 24000000 || Math.max(w, h) > 8192) {
            warn('This aspect ratio exceeds the size range. Crop first or choose a closer ratio.');
            return;
        }
        $('lock').checked = false;
        $('height').value = h;
        dimensions('width', w);
    }
    function reset() {
        if (!source) return;
        stopAI('Preparing AI detection.');
        for (const el of all('.editor select,.editor input:not([type=file])')) {
            if (el.tagName === 'SELECT') el.selectedIndex = 0;
            else if (el.type === 'checkbox') el.checked = el.defaultChecked;
            else el.value = el.defaultValue;
        }
        $('filename').value = source.label.replace(/\.[^.]+$/, '') + '-resized';
        $('zoom').selectedIndex = 0;
        $('width').value = Math.round(source.width * 0.8);
        $('height').value = source.height;
        history = [];
        future = [];
        aiMask = null;
        mask = canvas(proxy.width, proxy.height);
        bypass = false;
        result = null;
        regular = null;
        stats = null;
        $('colors').replaceChildren();
        $('stats').textContent = '';
        $('hist').width = 600;
        $('detail').selectedIndex = 2;
        panel('Resize');
        mode('Result');
        detect();
    }
    async function loadFile(file, ticket = ++loading) {
        if (!file || exporting) return;
        let img;
        try {
            if (file.size > 40000000 || !/^image\/(jpeg|png|webp|avif|gif|bmp)$/.test(file.type))
                throw Error('Choose a supported photo up to 40 MB.');
            img = await createImageBitmap(file, { imageOrientation: 'from-image' });
            if (ticket !== loading || exporting) return;
            const { width: w, height: h } = img;
            if (
                Math.min(w, h) < 8 ||
                Math.max(w, h) > 8192 ||
                w * h > 24000000 ||
                Math.max(w, h) / Math.min(w, h) > 16
            )
                throw Error('Use 8–8192 pixels per side, up to 24 MP and at most a 16:1 aspect ratio.');
            const scale = Math.min(1, 1200 / Math.max(w, h));
            const next = resize(img, Math.round(w * scale), Math.round(h * scale));
            halt();
            source?.img.close();
            source = { width: w, height: h, img, label: file.name || 'Earthrise.jpg' };
            img = null;
            proxy = next;
            $('fileName').textContent = source.label;
            $('dimensions').textContent = w + ' × ' + h + ' px · ' + (file.size / 1e6).toFixed(2) + ' MB';
            for (const axis of ['width', 'height']) {
                $(axis).min = Math.ceil(source[axis] * 0.5);
                $(axis).max = Math.min(8192, Math.floor(source[axis] * 1.5));
            }
            $('bounds').textContent =
                'Width ' +
                $('width').min +
                '–' +
                $('width').max +
                ' px · Height ' +
                $('height').min +
                '–' +
                $('height').max +
                ' px · 24 MP maximum';
            reset();
        } catch (e) {
            if (ticket === loading) warn(e.message);
        } finally {
            img?.close();
        }
    }
    async function demo() {
        const ticket = ++loading;
        try {
            const r = await fetch(new URL('assets/earthrise.jpg', base));
            if (!r.ok) throw Error();
            await loadFile(await r.blob(), ticket);
        } catch {
            if (ticket === loading) warn('Example unavailable. Open a photo to begin.');
        }
    }

    async function encode(c, type, quality) {
        const blob = await new Promise((resolve) => c.toBlob(resolve, type, quality));
        if (!blob || blob.type !== type)
            throw Error('This format could not be encoded. Try PNG or smaller dimensions.');
        return blob;
    }
    function save(cloud) {
        if (exporting || ai || !source || !solution || solving || !looksValid(n('width'), n('height')))
            return;
        const ticket = ++revision,
            W = n('width'),
            H = n('height'),
            format = v('format'),
            type = 'image/' + (format === 'JPG' ? 'jpeg' : format.toLowerCase());
        const name =
            (v('filename')
                .trim()
                .replace(/[\\/:*?"<>|]/g, '-') || 'resized') +
            '.' +
            format.toLowerCase();
        stopMovie();
        lockExport(true);
        warn('');
        stageMessage('Rendering full resolution', W + ' × ' + H + ' pixels');
        status('Rendering full resolution…');
        $('progress').removeAttribute('value');
        try {
            const buffer = resize(source.img, source.width, source.height),
                src = pixels(buffer);
            buffer.width = 1;
            work(
                { map: solution, pixels: src, w: source.width, h: source.height, W, H, tones: toneValues() },
                [src.buffer],
                async ({ out }) => {
                    if (ticket !== revision) return;
                    const c = canvas(W, H);
                    put(c, out);
                    if (format === 'JPG') {
                        const p = ctx(c);
                        p.globalCompositeOperation = 'destination-over';
                        p.fillStyle = v('matte');
                        p.fillRect(0, 0, W, H);
                    }
                    stageMessage('Encoding ' + format, 'Preparing the image');
                    const blob = await encode(c, type, n('quality') / 100);
                    c.width = 1;
                    if (ticket !== revision) return;
                    stageMessage('Verifying dimensions', W + ' × ' + H + ' pixels');
                    const proof = await createImageBitmap(blob);
                    try {
                        if (proof.width !== W || proof.height !== H)
                            throw Error('Output dimensions did not match.');
                    } finally {
                        proof.close();
                    }
                    if (ticket !== revision) return;
                    if (cloud) {
                        if (!window.PZCCloudSave)
                            throw Error('Cloud unavailable. Download the file instead.');
                        $('cancel').hidden = true;
                        await window.PZCCloudSave.save([{ name, blob }], { folder: 'Tools/Seam Carving' });
                    } else download(blob, name);
                    if (ticket === revision) {
                        status(name + ' · ' + W + ' × ' + H + ' · ' + (blob.size / 1024).toFixed(1) + ' KB');
                        lockExport(false);
                    }
                },
            );
        } catch (e) {
            failure(e.message);
        }
    }
    async function mapDownload(mode) {
        try {
            let c;
            if (mode === 'Mask') {
                if (!mask) return;
                c = resize(mask, mask.width, mask.height);
            } else {
                if (!solution) return;
                c = inspect(mode);
            }
            download(await encode(c, 'image/png'), mode.toLowerCase() + '.png');
        } catch (e) {
            warn(e.message);
        }
    }
    $('open').onclick = () => $('file').click();
    $('file').onchange = () => {
        loadFile($('file').files[0]);
        $('file').value = '';
    };
    root.ondragover = (e) => e.preventDefault();
    root.ondrop = (e) => {
        e.preventDefault();
        if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
    };
    document.addEventListener('paste', (e) => {
        if (!e.target.closest('input,textarea,[contenteditable]') && e.clipboardData.files.length)
            loadFile(e.clipboardData.files[0]);
    });
    $('sample').onclick = demo;
    $('clear').onclick = () => {
        loading++;
        halt();
        source?.img.close();
        source = proxy = result = regular = mask = stats = solution = aiMask = drag = null;
        history = [];
        future = [];
        stopAI('AI selection cleared.');
        $('protection').textContent = 'Open a photo for automatic AI protection.';
        $('colors').replaceChildren();
        $('hist').width = 600;
        for (const id of [
            'dimensions',
            'stats',
            'target',
            'fileName',
            'state',
            'saveInfo',
            'bounds',
            'warning',
        ])
            $(id).textContent = '';
        $('width').value = $('height').value = '';
        $('filename').value = 'resized';
        preview.width = 1;
        mode('Result');
        controls();
    };
    $('reset').onclick = reset;
    $('cancel').onclick = () => {
        if (ai) {
            cancelDetection();
            return;
        }
        const saving = exporting;
        halt();
        status(saving ? 'Export cancelled.' : 'Calculation cancelled. Adjust a control to recalculate.');
        if (!saving) {
            result = null;
            regular = null;
            mode('Source');
        }
    };
    for (const b of all('[data-tab]')) b.onclick = () => panel(b.dataset.tab);
    for (const b of all('[data-view]')) b.onclick = () => mode(b.dataset.view);
    for (const b of all('[data-ratio]')) b.onclick = () => preset(b.dataset.ratio);
    for (const b of all('[data-brush]'))
        b.onclick = () => {
            brush = b.dataset.brush;
            active('brush', brush);
            mode('Mask');
        };
    for (const id of ['width', 'height'])
        $(id).oninput = () => {
            if (!$(id).value) {
                schedule();
                return;
            }
            dimensions(id, n(id));
        };
    $('scaleX').oninput = () => {
        if (source) dimensions('width', Math.round((source.width * n('scaleX')) / 100));
    };
    $('scaleY').oninput = () => {
        if (source) dimensions('height', Math.round((source.height * n('scaleY')) / 100));
    };
    $('lock').onchange = () => {
        if ($('lock').checked && source) dimensions('width', n('width'));
    };
    for (const id of ['energy', 'amount', 'edge', 'strength', 'detail', 'order'])
        $(id).oninput = () => schedule();
    $('swap').onclick = () => mode(view === 'Split' ? 'Result' : 'Split');
    $('split').oninput = () => {
        outputs();
        draw();
    };
    $('timeline').oninput = () => {
        stopMovie();
        outputs();
        draw();
    };
    $('play').onclick = $('replay').onclick = play;
    $('expand').onclick = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await root.querySelector('.viewer').requestFullscreen();
        } catch {
            warn('Full screen unavailable. Use the zoom menu.');
        }
    };
    document.addEventListener(
        'fullscreenchange',
        () => ($('expand').textContent = document.fullscreenElement ? 'Exit' : 'Expand'),
    );
    $('zoom').onchange = fit;
    $('jump').onclick = () => root.querySelector('.viewer').scrollIntoView();
    $('viewResult').onclick = () => {
        mode('Result');
        $('jump').click();
    };
    $('detect').onclick = () => detect();
    $('model').onchange = () => {
        if (source && !ai) detect();
    };
    $('review').onclick = () => {
        panel('Mask');
        root.querySelector('.editor').scrollIntoView({ block: 'nearest' });
    };
    $('padding').oninput = () => schedule();

    $('applyAI').onclick = () => applyMask(false);
    $('undo').onclick = () => move(history, future);
    $('redo').onclick = () => move(future, history);
    $('wipe').onclick = () => {
        saveHistory();
        ctx(mask).clearRect(0, 0, mask.width, mask.height);
        mode('Mask');
        schedule();
    };
    $('maskFile').onchange = async () => {
        const file = $('maskFile').files[0],
            original = source;
        $('maskFile').value = '';
        if (!file || !mask) return;
        let img;
        try {
            if (file.size > 20000000) throw Error('Use a mask under 20 MB.');
            img = await createImageBitmap(file);
            if (original !== source || ai || exporting) return;
            if (Math.abs(img.width / img.height / (source.width / source.height) - 1) > 0.03)
                throw Error('Use a mask matching the original photo aspect ratio.');
            saveHistory();
            const rgba = pixels(resize(img, mask.width, mask.height));
            for (let p = 0; p < rgba.length; p += 4) {
                const protect = rgba[p + 1] >= 128,
                    prefer = !protect && rgba[p] >= 128;
                rgba[p + 3] = rgba[p + 3] >= 128 && (protect || prefer) ? 255 : 0;
                rgba[p] = prefer ? 255 : 0;
                rgba[p + 1] = protect ? 223 : 36;
                rgba[p + 2] = protect ? 135 : 79;
            }
            put(mask, rgba);
            mode('Mask');
            schedule();
        } catch (e) {
            warn(e.message);
        } finally {
            img?.close();
        }
    };
    for (const key of ['Energy', 'Seams', 'Mask']) $('save' + key).onclick = () => mapDownload(key);
    function toneUpdate() {
        outputs();
        cancelAnimationFrame(paintFrame);
        paintFrame = requestAnimationFrame(() => {
            if (solution) renderResult();
        });
    }
    $('look').onchange = () => {
        const values = looks[$('look').selectedIndex];
        if (values) tones.forEach((id, i) => ($(id).value = values[i]));
        bypass = false;
        controls();
        toneUpdate();
    };
    for (const id of tones)
        $(id).oninput = () => {
            $('look').value = 'Custom';
            bypass = false;
            controls();
            toneUpdate();
        };
    $('resetTone').onclick = () => {
        $('look').selectedIndex = 0;
        $('look').onchange();
    };
    $('before').onclick = () => {
        bypass = !bypass;
        controls();
        toneUpdate();
    };
    $('channel').onchange = histogram;
    $('exportHist').onclick = () =>
        textFile(
            'histogram.csv',
            'Value,Luminance,Red,Green,Blue\r\n' +
                Array.from({ length: 256 }, (_, i) => [i, ...stats.bins.map((b) => b[i])].join(',')).join(
                    '\r\n',
                ),
            'text/csv',
        );
    $('exportPalette').onclick = () =>
        textFile('palette.json', JSON.stringify(stats.colors, null, 2), 'application/json');
    $('exportCss').onclick = () =>
        textFile(
            'palette.css',
            ':root {\n' +
                stats.colors.map(({ hex }, i) => '  --photo-' + (i + 1) + ': ' + hex + ';').join('\n') +
                '\n}',
            'text/css',
        );
    $('format').onchange = controls;
    $('quality').oninput = $('brush').oninput = $('threshold').oninput = outputs;
    $('save').onclick = $('save2').onclick = () => save(false);
    if ($('cloud')) $('cloud').onclick = () => save(true);
    active('brush', brush);
    panel('Resize');
    mode('Result');
    controls();
    demo();
})();
