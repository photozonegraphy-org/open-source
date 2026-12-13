(() => {
    'use strict';
    const root = document.querySelector('.bg-app'),
        $ = (id) => root.querySelector('#' + id),
        all = (q) => root.querySelectorAll(q),
        v = (id) => $(id).value,
        num = (id) => Number(v(id));
    const R = PZRender,
        M = PZMask,
        base = new URL('../../bg-remover/vendor/', document.currentScript.src).href;
    const note = (text) => ($('status').textContent = text);
    let img,
        proxy,
        mask,
        sourcePixels,
        file,
        s,
        zoom = 1,
        pan = [0, 0],
        tool = 'brush',
        drag = null,
        path = [],
        box = null,
        frame = 0,
        worker = null,
        task = false,
        serial = 0,
        lastGroup = '',
        baseDirty = true;
    const history = [],
        future = [],
        recent = [],
        touches = new Map();
    const defaults = {};
    function sliders(parent, rows, style = true) {
        for (const [id, name, min, max, val] of rows) {
            const l = document.createElement('label');
            l.innerHTML =
                '<span>' +
                name +
                '<output for="' +
                id +
                '"></output></span><input type="range" id="' +
                id +
                '" min="' +
                min +
                '" max="' +
                max +
                '" value="' +
                val +
                '">';
            const input = l.lastElementChild;
            if (style) input.dataset.style = '';
            $(parent).append(l);
        }
    }
    sliders(
        'brushSliders',
        [
            ['radius', 'Brush diameter', 1, 250, 46],
            ['hard', 'Hardness', 0, 100, 85],
            ['flow', 'Brush opacity', 1, 100, 100],
        ],
        false,
    );
    sliders('colorSliders', [['tolerance', 'Color tolerance', 0, 150, 34]], false);
    sliders(
        'edgeSliders',
        [
            ['grow', 'Expand / contract', -16, 16, 0],
            ['soften', 'Feather', 0, 18, 2],
            ['balance', 'Edge contrast', 0, 100, 0],
        ],
        false,
    );

    sliders('quickAmount', [['radiusBlur', 'Blur radius', 0, 80, 16]]);
    sliders('blurSliders', [['strength', 'Effect mix (%)', 0, 100, 100]]);
    sliders('special', [
        ['direction', 'Direction (°)', -180, 180, 20],
        ['originX', 'Horizontal center (%)', 0, 100, 50],
        ['originY', 'Vertical center (%)', 0, 100, 50],
        ['threshold', 'Highlight threshold', 0, 255, 190],
        ['boost', 'Highlight boost', 0, 100, 38],
    ]);
    sliders(
        'zoneSliders',
        [
            ['zone', 'Sharp radius (%)', 0, 90, 22],
            ['transition', 'Soft transition (%)', 0, 80, 18],
            ['stretch', 'Width (%)', 20, 300, 120],
            ['axis', 'Angle (°)', -180, 180, 0],
            ['centerX', 'Horizontal center (%)', 0, 100, 50],
            ['centerY', 'Vertical center (%)', 0, 100, 50],
        ],
        false,
    );
    sliders('adjust', [
        ['exposure', 'Exposure (1/100 stop)', -200, 200, 0],
        ['brightness', 'Brightness', 0, 200, 100],
        ['contrast', 'Contrast', 0, 200, 100],
        ['saturation', 'Saturation', 0, 230, 100],
        ['highlights', 'Highlights', -100, 100, 0],
        ['shadows', 'Shadows', -100, 100, 0],
        ['hue', 'Hue (°)', -180, 180, 0],
        ['warmth', 'Warmth', -100, 100, 0],
        ['clarity', 'Clarity', -100, 100, 0],
        ['grain', 'Film grain', 0, 80, 0],
        ['vignette', 'Vignette', 0, 100, 0],
    ]);
    sliders('qualitySlider', [['quality', 'JPG / WebP quality', 1, 100, 95]], false);
    const zoneKeys = ['zone', 'transition', 'stretch', 'axis', 'centerX', 'centerY'];
    const initialZone = Object.fromEntries(zoneKeys.map((k) => [k, num(k)]));
    for (const e of all('[data-style]')) defaults[e.id] = e.type === 'range' ? Number(e.value) : e.value;
    function sync() {
        if (s) for (const el of all('[data-style]')) el.value = s[el.id];
        for (const out of all('output')) out.value = v(out.htmlFor[0]);
        for (const b of all('[data-tool]')) b.setAttribute('aria-pressed', tool === b.dataset.tool);
        $('hand').setAttribute('aria-pressed', tool === 'pan');
        $('brushSliders').hidden = tool !== 'brush';
        $('colors').hidden = !['color', 'wand'].includes(tool);
        $('polygonBar').hidden = tool !== 'polygon';
        $('finishPath').disabled = path.length < 3;
        $('action').parentNode.hidden = tool === 'pan';
        $('action').querySelector('option[value="keep"]').disabled = ['brush', 'fade'].includes(tool);
        if ($('action').selectedOptions[0].disabled) $('action').value = 'erase';
        $('split').hidden = v('view') !== 'compare';
        $('stage').dataset.mat = v('mat');
        $('stage').dataset.tool = tool;
        $('customRatio').hidden = v('ratio') !== 'custom';
        $('cropFields').hidden = !box;
        $('customSize').hidden = v('resize') !== 'custom';
        $('undo').disabled = !history.length || task;
        $('redo').disabled = !future.length || task;
        for (const k of [
            'new',
            'minus',
            'plus',
            'actual',
            'fit',
            'hand',
            'download',
            'cloud',
            'pure',
            'copy',
        ])
            $(k).disabled = !s || task || (!!box && ['download', 'cloud', 'pure', 'copy'].includes(k));
        $('open').disabled = task;
        $('ai').disabled = task || !!box;
        $('model').disabled = task;
        $('edit').inert = !s || task;
        $('toolbar').hidden = $('stage').hidden = !s;
        $('welcome').hidden = !!s;
        $('cloud').hidden = !root.hasAttribute('data-cloud');
        $('copy').hidden = !navigator.clipboard?.write || !window.ClipboardItem;
        $('download').textContent = 'Download ' + v('format');
        $('modelInfo').textContent =
            'AI runs on your device. First use loads about ' +
            (v('model') === 'modnet' ? 17 : 15) +
            ' MB. No photo upload.';
        $('recent').inert = task;

        $('applyColor').parentElement.hidden = tool !== 'color';
        $('restart').disabled = !s || task;
        $('quickAmount').inert = task;
        if (!s) return;
        for (const k of zoneKeys) {
            $(k).value = s[k];
            $(k).parentElement.querySelector('output').value = s[k];
        }
        $('zoneType').value = s.zoneType;
        $('removePin').disabled = s.pins.length < 2;
        $('pinInfo').textContent = s.pins.length + ' of 8 centers. Sliders edit the last center.';
        const spin = ['zoom', 'spin', 'twist'].includes(s.effect);
        $('pickOrigin').hidden = !spin;
        $('pickOrigin').setAttribute('aria-pressed', picking);
        for (const [keys, show] of [
            ['shape threshold boost', s.effect === 'bokeh'],
            ['direction', ['motion', 'cross'].includes(s.effect)],
            ['originX originY', spin],
            ['samples', spin || ['motion', 'cross', 'bokeh'].includes(s.effect)],
            ['stretch', ['iris', 'square'].includes(s.zoneType)],
        ]) {
            for (const k of keys.split(' ')) $(k).closest('label').hidden = !show;
        }
        $('dims').textContent = outputSize().join(' × ') + ' px';
    }
    function outputSize() {
        const [w, h] = R.size(s),
            side = v('resize') === 'custom' ? num('longest') : num('resize');
        const scale = side ? side / Math.max(w, h) : img.width / s.w;
        const original = [
            Math.max(1, Math.round((s.crop[2] * img.width) / s.w)),
            Math.max(1, Math.round((s.crop[3] * img.height) / s.h)),
        ];
        return side
            ? [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))]
            : s.angle % 180
              ? original.reverse()
              : original;
    }
    function alpha(c = mask) {
        const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const a = new Uint8ClampedArray(c.width * c.height);
        for (let i = 0; i < a.length; i++) a[i] = data[i * 4 + 3];
        return a;
    }
    function put(a, c = mask) {
        if (c === mask) revision++;
        const ctx = c.getContext('2d'),
            data = ctx.createImageData(c.width, c.height);
        data.data.fill(255);
        for (let i = 0; i < a.length; i++) data.data[4 * i + 3] = a[i];
        ctx.putImageData(data, 0, 0);
    }
    function snapshot(withMask) {
        return { state: { ...s, crop: s.crop.slice() }, mask: withMask ? alpha() : null };
    }
    function save(withMask = false, group = '') {
        if (!s || (group && group === lastGroup)) return;
        history.push(snapshot(withMask));
        if (withMask) s.fresh = false;
        lastGroup = group;
        if (history.length > 30) history.shift();
        future.length = 0;
        $('undo').disabled = false;
        $('redo').disabled = true;
    }
    function restore(from, to) {
        if (!from.length || task) return;
        const old = from.pop();
        to.push(snapshot(!!old.mask));
        lastGroup = '';
        const reset = s.angle !== old.state.angle || s.crop.join() !== old.state.crop.join();
        s = old.state;
        picking = false;
        if (old.mask) put(old.mask);
        box = null;
        path = [];
        drag = null;
        sync();
        if (reset) fit();
        schedule(true);
    }
    $('undo').onclick = () => restore(history, future);
    $('redo').onclick = () => restore(future, history);
    function place() {
        if (!s) return;
        const stage = $('stage'),
            [w, h] = R.size(s);
        const scale = Math.min(stage.clientWidth / w, stage.clientHeight / h) * zoom;
        const width = w * scale,
            height = h * scale;
        const limits = [(width + stage.clientWidth) / 2 - 28, (height + stage.clientHeight) / 2 - 28];
        pan = pan.map((n, i) => Math.max(-limits[i], Math.min(limits[i], n)));
        Object.assign($('surface').style, {
            width: width + 'px',
            height: height + 'px',
            transform: 'translate(' + pan[0] + 'px,' + pan[1] + 'px)',
        });
    }
    function fit() {
        zoom = 1;
        pan = [0, 0];
        place();
    }
    function magnify(factor, x, y) {
        if (!s) return;
        const rect = $('surface').getBoundingClientRect(),
            z = Math.min(16, Math.max(0.25, zoom * factor));
        if (x !== undefined) {
            pan[0] += (1 - z / zoom) * (x - rect.left - rect.width / 2);
            pan[1] += (1 - z / zoom) * (y - rect.top - rect.height / 2);
        }
        zoom = z;
        place();
    }
    $('fit').onclick = fit;
    $('plus').onclick = () => magnify(1.3);
    $('minus').onclick = () => magnify(1 / 1.3);
    $('actual').onclick = () => {
        const [w, h] = R.size(s);
        pan = [0, 0];
        zoom = 1 / Math.min($('stage').clientWidth / w, $('stage').clientHeight / h);
        place();
    };
    $('stage').onwheel = (e) => {
        if (!s || e.ctrlKey) return;
        e.preventDefault();
        magnify(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY);
    };
    new ResizeObserver(place).observe($('stage'));
    function schedule(full = false) {
        if (full) baseDirty = true;
        if (!frame) frame = requestAnimationFrame(draw);
    }

    // The worker only sees the working-resolution photo. Export reuses its blur layer,
    // compositing the sharp original in strips to avoid another full-size buffer.
    const source = () => new Blob(['(' + photoZoneBlur.toString() + ')()'], { type: 'text/javascript' });
    let renderer,
        cache,
        pending,
        delay,
        revision = 0,
        picking = false;
    const scratch = R.canvas(1, 1);
    function stopRender() {
        clearTimeout(delay);
        renderer?.terminate();
        renderer = null;
        if (pending) {
            pending.resolve(null);
            pending = null;
        }
        $('renderStatus').textContent = '';
    }
    function keyForRender() {
        return JSON.stringify([
            serial,
            s.crop,
            s.flipX,
            s.flipY,
            s.angle,
            ...Object.keys(defaults).map((k) => s[k]),
            s.protect === 'on' ? revision : 0,
        ]);
    }
    let mappedMask, mappedKey;
    function maskPixels(w, h) {
        const key = [serial, revision, s.crop, s.angle, s.flipX, s.flipY].join();
        if (mappedKey === key) return mappedMask;
        mappedKey = key;
        const g = R.clear(scratch, w, h);
        R.source(g, mask, s, w, h);
        return (mappedMask = alpha(scratch));
    }
    function requestRender(now = false) {
        const key = keyForRender();
        if (cache?.key === key) {
            if (pending) stopRender();
            return Promise.resolve(cache);
        }
        if (pending?.key === key) return pending.promise;
        stopRender();
        let resolve, reject;
        const promise = new Promise((yes, no) => {
            resolve = yes;
            reject = no;
        });
        const job = (pending = { key, promise, resolve, reject });
        $('renderStatus').textContent = 'Updating blur…';
        delay = setTimeout(
            () => {
                if (pending !== job) return;
                const [w, h] = R.size(s),
                    c = R.canvas(w, h),
                    ctx = c.getContext('2d');
                R.source(ctx, proxy, s, w, h);
                const data = ctx.getImageData(0, 0, w, h).data;
                const input = { w, h, s: { ...s }, data, mask: s.protect === 'on' ? maskPixels(w, h) : null };
                function finish(value) {
                    if (pending !== job) return;
                    renderer?.terminate();
                    renderer = null;
                    pending = null;
                    $('renderStatus').textContent = '';
                    if (value.error) {
                        reject(Error(value.error));
                        return;
                    }
                    cache = { ...value, key, w, h };
                    resolve(cache);
                    schedule();
                }
                function fallback() {
                    try {
                        finish(PZBlur.process(input));
                    } catch (e) {
                        finish({ error: e.message });
                    }
                }
                try {
                    const url = URL.createObjectURL(source());
                    try {
                        renderer = new Worker(url);
                    } finally {
                        URL.revokeObjectURL(url);
                    }
                    renderer.onmessage = (e) => finish(e.data);
                    renderer.onerror = (e) => {
                        e.preventDefault();
                        fallback();
                    };
                    renderer.postMessage(input);
                } catch {
                    fallback();
                }
            },
            now ? 0 : 85,
        );
        return promise;
    }
    function composite(g, w, h, mode) {
        const a = maskPixels(w, h),
            original = $('original').getContext('2d');
        const ready = cache && cache.w === w && cache.h === h;
        const output = g.createImageData(w, h),
            d = output.data;
        const raw = mode === 'overlay' || !ready ? original.getImageData(0, 0, w, h).data : null;
        for (let i = 0; i < a.length; i++) {
            const k = i * 4,
                t = a[i] / 255;
            if (mode === 'mask') {
                d[k] = d[k + 1] = d[k + 2] = a[i];
                d[k + 3] = 255;
            } else if (mode === 'overlay') {
                const v = (1 - t) * 0.62;
                d[k] = raw[k] * (1 - v) + 244 * v;
                d[k + 1] = raw[k + 1] * (1 - v) + 39 * v;
                d[k + 2] = raw[k + 2] * (1 - v) + 56 * v;
                d[k + 3] = 255;
            } else if (ready) {
                for (let c = 0; c < 3; c++) d[k + c] = cache.blur[k + c] * (1 - t) + cache.sharp[k + c] * t;
                d[k + 3] = cache.sharp[k + 3];
            }
        }
        if (!ready && !['overlay', 'mask'].includes(mode)) d.set(raw);
        g.putImageData(output, 0, 0);
    }
    function draw() {
        frame = 0;
        if (!s) return;
        const [w, h] = R.size(s),
            mode = v('view');
        if (baseDirty) {
            R.source(R.clear($('original'), w, h), proxy, s, w, h);
            baseDirty = false;
            place();
        }
        if (!drag && pending?.key !== keyForRender() && cache?.key !== keyForRender())
            requestRender().catch((e) => note(e.message));
        else if (pending && cache?.key === keyForRender()) stopRender();
        const g = R.clear($('subject'), w, h);
        composite(g, w, h, mode);
        $('original').hidden = !['before', 'compare'].includes(mode);
        $('original').style.clipPath =
            mode === 'compare' ? 'inset(0 ' + (100 - num('split')) + '% 0 0)' : 'none';
        guides();
    }
    async function exportCanvas(w, h, format, blurOnly) {
        if (!w || !h || Math.max(w, h) > 16384 || w * h > 32000000)
            throw Error('Choose an output up to 32 MP and 16,384 pixels per side.');
        const result = await requestRender(true);
        if (!result) throw Error('Image changed. Retry export.');
        const output = R.canvas(w, h),
            g = output.getContext('2d', { willReadFrequently: true });
        if (!blurOnly) R.source(g, img, s, w, h);
        const layer = R.canvas(result.w, result.h);
        layer.getContext('2d').putImageData(new ImageData(result.blur, result.w, result.h), 0, 0);
        const rows = Math.min(h, Math.max(32, Math.floor(720000 / w))),
            strip = R.canvas(w, rows + 2),
            work = strip.getContext('2d', { willReadFrequently: true });
        for (let top = 0; top < h; top += rows) {
            const count = Math.min(h - top, rows);
            work.clearRect(0, 0, w, rows + 2);
            work.imageSmoothingQuality = 'high';
            work.drawImage(layer, 0, -top, w, h);
            const mixed = work.getImageData(0, 0, w, count);
            if (!blurOnly) {
                work.clearRect(0, 0, w, rows + 2);
                work.save();
                work.setTransform(new DOMMatrix().translate(0, -top).multiply(R.matrix(s, w, h)));
                work.drawImage(mask, 0, 0, s.w, s.h);
                work.restore();
                const coverage = work.getImageData(0, 0, w, count).data;
                const start = Math.max(0, top - 1),
                    n = Math.min(h, top + count + 1) - start,
                    original = g.getImageData(0, start, w, n);
                if (!s.radiusBlur || !s.strength) {
                    const unblurred = PZBlur.adjust(original.data.slice(), w, n, s, 'blur', start, h);
                    mixed.data.set(unblurred.subarray((top - start) * w * 4, (top - start + count) * w * 4));
                }
                const sharp = PZBlur.adjust(original.data, w, n, s, 'sharp', start, h),
                    skip = (top - start) * 4 * w;
                for (let k = 0; k < mixed.data.length; k += 4) {
                    const t = coverage[k + 3] / 255;
                    for (let channel = 0; channel < 3; channel++)
                        mixed.data[k + channel] =
                            mixed.data[k + channel] * (1 - t) + sharp[skip + k + channel] * t;
                    mixed.data[k + 3] = sharp[skip + k + 3];
                }
            }
            g.putImageData(mixed, 0, top);
            if (h > rows) {
                note('Rendering ' + Math.round((100 * (top + count)) / h) + '%');
                await new Promise((r) => setTimeout(r, 0));
            }
        }
        if (format === 'JPG') {
            g.globalCompositeOperation = 'destination-over';
            g.fillStyle = 'white';
            g.fillRect(0, 0, w, h);
        }
        layer.width = strip.width = 0;
        return output;
    }
    function panel(tab) {
        picking = false;
        for (const b of all('[data-tab]')) {
            const on = b.dataset.tab === tab;
            b.setAttribute('aria-pressed', on);
            $(b.dataset.tab).hidden = !on;
        }
        if (tab !== 'crop') box = null;
        if (tab !== 'mask') path = [];
        if (tab === 'mask' && v('view') === 'before') $('view').value = 'result';
        sync();
        schedule();
    }
    all('[data-tab]').forEach((b) => (b.onclick = () => panel(b.dataset.tab)));
    function selectTool(k) {
        picking = false;
        tool = k;
        drag = null;
        box = null;
        path = [];
        $('cursor').hidden = true;
        if (['before', 'compare'].includes(v('view'))) $('view').value = 'result';
        $('toolHint').textContent = {
            brush: 'Paint to blur. Hold Alt to restore focus. Use [ and ] to resize.',
            wand: 'Click to select connected pixels of a similar color.',
            color: 'Click a color to select it across the image, or enter a sample below.',
            rect: 'Drag a rectangle to edit the mask.',
            oval: 'Drag an ellipse to edit the mask.',
            lasso: 'Draw around an area. Release to close the selection.',
            polygon: 'Click to place corners. Press Enter to apply or Escape to cancel.',
            fade: 'Drag from full effect to zero to fade across the mask.',
            pan: 'Drag to pan. Scroll or pinch to zoom.',
        }[k];
        sync();
        schedule();
    }
    all('[data-tool]').forEach((b) => (b.onclick = () => selectTool(b.dataset.tool)));
    $('hand').onclick = () => {
        panel('mask');
        selectTool(tool === 'pan' ? 'brush' : 'pan');
    };

    function showResult() {
        if (v('view') === 'before' || v('view') === 'mask' || v('view') === 'overlay')
            $('view').value = 'result';
    }
    for (const el of all('[data-style]')) {
        el.oninput = () => {
            if (!s || task) return;
            const firstBlur = (el.id === 'radiusBlur' || el.id === 'effect') && s.fresh;
            save(firstBlur, el.id);
            if (firstBlur) {
                put(new Uint8ClampedArray(s.w * s.h));
                s.fresh = false;
                note('Blur applied to the whole image. Choose Iris or restore focus with the brush.');
            }
            s[el.id] = el.type === 'range' ? Number(el.value) : el.value;
            if (el.id === 'effect') picking = false;
            showResult();
            sync();
            schedule();
        };
        el.onchange = () => (lastGroup = '');
    }
    for (const el of all(
        'input[type=range]:not([data-style]),#resize,#longest,#format,#model,#ratio,#view,#mat',
    ))
        el.oninput = () => {
            sync();
            schedule();
        };
    function resetPart(selector) {
        for (const el of all(selector)) s[el.id] = defaults[el.id];
    }
    $('resetFx').onclick = () => {
        save();
        resetPart('#tone [data-style]');
        sync();
        schedule();
    };
    $('resetBlur').onclick = () => {
        save();
        resetPart('#effects [data-style],#radiusBlur');
        sync();
        schedule();
    };
    $('restart').onclick = () => {
        save(true);
        Object.assign(s, defaults, initialZone, {
            fresh: true,
            pins: [],
            zoneType: 'iris',
            crop: [0, 0, s.w, s.h],
            angle: 0,
            flipX: false,
            flipY: false,
        });
        put(new Uint8ClampedArray(s.w * s.h).fill(255));
        box = null;
        path = [];
        fit();
        $('view').value = 'result';
        sync();
        schedule(true);
        note('All edits reset. Undo to recover them.');
    };
    $('allFx').onclick = () => {
        $('hide').click();
        showResult();
        sync();
    };
    for (const b of all('[data-look]'))
        b.onclick = () => {
            save();
            const target = s.target;
            resetPart('#adjust [data-style]');
            Object.assign(
                s,
                {
                    mono: { saturation: 0, contrast: 115 },
                    cinema: { warmth: -18, contrast: 120, saturation: 84, vignette: 30 },
                    cool: { warmth: -28, saturation: 110 },
                    warm: { warmth: 28, brightness: 105 },
                    fade: { contrast: 77, grain: 18, shadows: 14 },
                    vivid: { saturation: 149, contrast: 112 },
                }[b.dataset.look],
            );
            s.target = target;
            showResult();
            sync();
            schedule();
        };
    function applyZone(action, key) {
        if (!s || task) return;
        if (action === 'add' && s.pins.length >= 8) {
            sync();
            note('Up to eight focus centers. Remove a center first.');
            return;
        }
        save(true, key);
        s.zoneType = v('zoneType');
        for (const k of zoneKeys) s[k] = num(k);
        let pins = s.pins.slice(),
            center = [s.centerX, s.centerY];
        if (action === 'reset') {
            pins = [[50, 50]];
        } else if (action === 'remove') {
            if (pins.length > 1) pins.pop();
        } else if (action === 'add' && pins.length < 8) pins.push(center);
        else if (pins.length) pins[pins.length - 1] = center;
        else pins = [center];
        s.pins = pins;
        [s.centerX, s.centerY] = pins.at(-1);
        const [w, h] = R.size(s),
            zone = R.canvas(w, h);
        put(PZBlur.focus(w, h, s), zone);
        const g = mask.getContext('2d');
        g.clearRect(0, 0, s.w, s.h);
        g.save();
        g.setTransform(R.matrix(s, w, h).inverse());
        g.drawImage(zone, 0, 0);
        g.restore();
        revision++;
        s.protect = 'off';
        showResult();
        change('Focus mask applied. Paint blur or restore focus under Mask.');
    }
    for (const el of all('[data-zone],#zoneSliders input')) {
        el.oninput = () => applyZone('move', el.id);
        el.onchange = () => (lastGroup = '');
    }
    $('applyFocus').onclick = () => applyZone('move');
    $('removePin').onclick = () => applyZone('remove');
    $('onePin').onclick = () => applyZone('reset');
    $('pickOrigin').onclick = () => {
        picking = !picking;
        sync();
        note(picking ? 'Click a point on the photo.' : 'Center selection canceled.');
    };
    for (const b of all('[data-quick]'))
        b.onclick = () => {
            const k = b.dataset.quick;
            showResult();
            if (k === 'brush') {
                panel('mask');
                selectTool('brush');
                $('action').value = 'erase';
                note('Paint where you want blur. Hold Alt to restore focus.');
            } else if (k === 'all') {
                panel('effects');
                $('allFx').click();
            } else {
                panel('focus');
                $('zoneType').value = k;
                applyZone('reset');
            }
        };
    function point(e) {
        const [w, h] = R.size(s),
            rect = $('surface').getBoundingClientRect();
        return [
            Math.min(w, Math.max(0, ((e.clientX - rect.left) * w) / rect.width)),
            Math.min(h, Math.max(0, ((e.clientY - rect.top) * h) / rect.height)),
        ];
    }
    function local([x, y]) {
        const [w, h] = R.size(s);
        const p = R.matrix(s, w, h).inverse().transformPoint(new DOMPoint(x, y));
        return [p.x, p.y];
    }
    function guides() {
        if (!s) return;
        const [w, h] = R.size(s),
            ctx = R.clear($('guide'), w, h),
            scale = w / Math.max(1, $('surface').clientWidth);
        ctx.setLineDash([]);
        if (box) {
            const [x, y, cw, ch] = box;
            ctx.fillStyle = '#0a172695';
            ctx.beginPath();
            ctx.rect(0, 0, w, h);
            ctx.rect(x, y, cw, ch);
            ctx.fill('evenodd');
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = scale * 1.5;
            ctx.strokeRect(x, y, cw, ch);
            for (const n of [1 / 3, 2 / 3]) {
                ctx.beginPath();
                ctx.moveTo(x + cw * n, y);
                ctx.lineTo(x + cw * n, y + ch);
                ctx.moveTo(x, y + ch * n);
                ctx.lineTo(x + cw, y + ch * n);
                ctx.stroke();
            }
            return;
        }

        ctx.setLineDash([]);
        if (!$('focus').hidden && v('view') === 'result') {
            for (const [i, [cx, cy]] of s.pins.entries()) {
                ctx.beginPath();
                ctx.arc((cx * w) / 100, (cy * h) / 100, 6 * scale, 0, 2 * Math.PI);
                ctx.fillStyle = i === s.pins.length - 1 ? '#007d5c' : '#25394e';
                ctx.fill();
                ctx.lineWidth = scale * 2;
                ctx.strokeStyle = '#fff';
                ctx.stroke();
            }
        }
        if (!path.length) return;
        ctx.beginPath();
        shape(ctx);
        ctx.fillStyle = '#23bca63d';
        ctx.fill();
        ctx.lineWidth = scale * 3;
        ctx.strokeStyle = '#0d2835';
        ctx.stroke();
        ctx.lineWidth = scale * 1.5;
        ctx.strokeStyle = 'white';
        ctx.setLineDash([5 * scale, 4 * scale]);
        ctx.stroke();
    }
    function shape(ctx) {
        const [x, y] = path[0],
            [x2, y2] = path.at(-1);
        const w = x2 - x,
            h = y2 - y;
        if (tool === 'rect') ctx.rect(x, y, w, h);
        else if (tool === 'oval')
            ctx.ellipse(x + w / 2, y + h / 2, Math.abs(w) / 2, Math.abs(h) / 2, 0, 0, Math.PI * 2);
        else {
            ctx.moveTo(x, y);
            for (const pt of path.slice(1)) ctx.lineTo(...pt);
            if (tool !== 'fade') ctx.closePath();
        }
    }
    function action(ctx, mode) {
        ctx.globalCompositeOperation =
            mode === 'restore' ? 'source-over' : mode === 'keep' ? 'destination-in' : 'destination-out';
        ctx.fillStyle = '#fff';
    }
    function change(text) {
        path = [];
        sync();
        schedule();
        if (text) note(text);
    }
    function applyShape() {
        if (path.length < 2 || (tool === 'polygon' && path.length < 3)) return;
        const [w, h] = R.size(s),
            ctx = mask.getContext('2d');
        save(true);
        ctx.save();
        ctx.setTransform(R.matrix(s, w, h).inverse());
        action(ctx, v('action'));
        if (tool === 'fade') {
            const g = ctx.createLinearGradient(...path[0], ...path.at(-1));
            g.addColorStop(0, 'white');
            g.addColorStop(1, '#ffffff00');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
        } else {
            ctx.beginPath();
            shape(ctx);
            ctx.fill();
        }
        ctx.restore();
        revision++;
        change('Selection applied. Undo to return to the previous mask.');
    }
    $('finishPath').onclick = applyShape;
    $('cancelPath').onclick = () => change('Selection canceled.');
    function editColor(pt, custom) {
        let [x, y] = pt || [0, 0];
        x = Math.max(0, Math.min(s.w - 1, Math.floor(x)));
        y = Math.max(0, Math.min(s.h - 1, Math.floor(y)));
        if (!sourcePixels) sourcePixels = proxy.getContext('2d').getImageData(0, 0, s.w, s.h).data;
        const pos = (y * s.w + x) * 4;
        if (!custom)
            $('sample').value =
                '#' +
                Array.from(sourcePixels.slice(pos, pos + 3), (n) => n.toString(16).padStart(2, '0')).join('');
        const picked = M.colorMask(
            sourcePixels,
            s.w,
            s.h,
            x,
            y,
            num('tolerance'),
            tool === 'color' || !!custom,
            custom,
        );
        const a = alpha();
        let count = 0;
        for (let i = 0; i < a.length; i++) {
            if (picked[i]) {
                count++;
                if (v('action') !== 'keep') a[i] = v('action') === 'erase' ? 0 : 255;
            } else if (v('action') === 'keep') a[i] = 0;
        }
        if (!count) return note('No matching pixels. Increase tolerance.');
        save(true);
        put(a);
        change(((100 * count) / a.length).toFixed(1) + '% of the image matched ' + v('sample') + '.');
    }
    $('applyColor').onclick = () =>
        editColor(
            null,
            v('sample')
                .slice(1)
                .match(/../g)
                .map((h) => parseInt(h, 16)),
        );
    function paint(pt, last, restore) {
        revision++;
        const ctx = mask.getContext('2d'),
            r = num('radius') / 2;
        ctx.save();
        action(ctx, restore ? 'restore' : v('action'));
        ctx.globalAlpha = num('flow') / 100;
        const [x, y] = pt,
            [u, z] = last || pt;
        const n = Math.max(1, Math.ceil(Math.hypot(x - u, y - z) / Math.max(0.8, r * 0.24)));
        if (num('hard') === 100 && last) {
            ctx.lineCap = 'round';
            ctx.strokeStyle = 'white';
            ctx.lineWidth = 2 * r;
            ctx.beginPath();
            ctx.moveTo(u, z);
            ctx.lineTo(x, y);
            ctx.stroke();
        } else
            for (let i = 1; i <= n; i++) {
                const a = u + ((x - u) * i) / n,
                    b = z + ((y - z) * i) / n;
                if (num('hard') < 100) {
                    const gradient = ctx.createRadialGradient(a, b, 0, a, b, r);
                    gradient.addColorStop(0, 'white');
                    gradient.addColorStop(num('hard') / 100, 'white');
                    gradient.addColorStop(1, '#ffffff00');
                    ctx.fillStyle = gradient;
                }
                ctx.beginPath();
                ctx.arc(a, b, r, 0, Math.PI * 2);
                ctx.fill();
            }
        ctx.restore();
        schedule();
    }
    function maskOp(fn, text) {
        save(true);
        put(fn(alpha()));
        change(text);
    }
    $('invert').onclick = () => maskOp((a) => a.map((n) => 255 - n), 'Mask inverted.');
    $('hide').onclick = () =>
        maskOp((a) => {
            s.pins = [];
            return a.fill(0);
        }, 'Whole image blurred. Use Restore focus to paint sharp regions.');
    $('resetMask').onclick = () =>
        maskOp((a) => {
            s.pins = [];
            return a.fill(255);
        }, 'All areas in focus.');
    $('refine').onclick = () =>
        maskOp((a) => {
            const grow = num('grow'),
                soft = num('soften'),
                k = num('balance');
            if (grow) a = M.spread(a, s.w, s.h, Math.abs(grow), grow > 0);
            if (soft) a = M.smooth(a, s.w, s.h, soft);
            if (k) for (let i = 0; i < a.length; i++) a[i] = (a[i] - 127.5) * (1 + k * 0.12) + 127.5;
            return a;
        }, 'Refinement applied. Undo before testing a different amount.');
    function cropRatio() {
        if (v('ratio') === 'free') return 0;
        const [x, y] =
            v('ratio') === 'custom' ? [num('ratioX'), num('ratioY')] : v('ratio').split(':').map(Number);
        return x > 0 && y > 0 && isFinite(x / y) ? x / y : 0;
    }
    function cropUI(skip) {
        const [w, h] = R.size(s);
        box[2] = Math.min(w, Math.max(1, box[2]));
        box[3] = Math.min(h, Math.max(1, box[3]));
        box[0] = Math.max(0, Math.min(w - box[2], box[0]));
        box[1] = Math.max(0, Math.min(h - box[3], box[1]));
        const scale = img.width / s.w;
        box.forEach((n, i) => {
            if (i !== skip) $('box' + i).value = Math.round(n * scale);
        });
        guides();
    }
    function startCrop() {
        const [w, h] = R.size(s),
            ratio = cropRatio() || w / h;
        const a = Math.min(w, h * ratio) * 0.85,
            b = a / ratio;
        box = [(w - a) / 2, (h - b) / 2, a, b];
        path = [];
        $('view').value = 'result';
        sync();
        cropUI();
        schedule();
    }
    $('startCrop').onclick = startCrop;
    $('ratio').onchange = startCrop;
    for (const id of ['ratioX', 'ratioY']) $(id).onchange = startCrop;
    for (let i = 0; i < 4; i++) {
        $('box' + i).oninput = () => {
            box[i] = Math.max(0, ((num('box' + i) || 0) * s.w) / img.width);
            const ratio = cropRatio();
            if (ratio && i >= 2) {
                const [w, h] = R.size(s);
                box[2] = Math.min(w, h * ratio, i === 2 ? box[2] : box[3] * ratio);
                box[3] = box[2] / ratio;
            }
            cropUI(i);
        };
        $('box' + i).onchange = () => cropUI();
    }
    function transform(fn) {
        save();
        fn();
        s.pins = [];
        box = null;
        path = [];
        sync();
        fit();
        schedule(true);
    }
    $('applyCrop').onclick = () => {
        if (v('ratio') === 'custom' && !cropRatio()) return note('Enter a positive width and height ratio.');
        const [x, y, w, h] = box,
            [x1, y1] = local([x, y]),
            [x2, y2] = local([x + w, y + h]);
        const a = Math.max(0, Math.round(Math.min(x1, x2))),
            b = Math.max(0, Math.round(Math.min(y1, y2)));
        transform(
            () =>
                (s.crop = [
                    a,
                    b,
                    Math.max(1, Math.round(Math.max(x1, x2)) - a),
                    Math.max(1, Math.round(Math.max(y1, y2)) - b),
                ]),
        );
    };
    $('cancelCrop').onclick = () => {
        box = null;
        sync();
        schedule();
    };
    $('full').onclick = () => transform(() => (s.crop = [0, 0, s.w, s.h]));
    $('trim').onclick = () => {
        const a = alpha(),
            original = proxy.getContext('2d').getImageData(0, 0, s.w, s.h).data;
        for (let i = 0; i < a.length; i++) a[i] = Math.min(a[i], original[i * 4 + 3]);
        const bounds = M.bounds(a, s.w, s.h, Math.min(300, Math.max(0, Math.round(num('padding') || 0))));
        if (!bounds) return note('The subject is empty. Restore part of the mask first.');
        transform(() => (s.crop = bounds));
    };
    $('left').onclick = () => transform(() => (s.angle = (s.angle + 270) % 360));
    $('right').onclick = () => transform(() => (s.angle = (s.angle + 90) % 360));
    for (const k of ['flipX', 'flipY']) $(k).onclick = () => transform(() => (s[k] = !s[k]));
    const stage = $('stage');
    function gesture() {
        const [a, b] = touches.values();
        return [Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    }
    stage.onpointerdown = (e) => {
        if (!s || task || touches.size >= 2 || e.button > 1) return;
        e.preventDefault();
        stage.setPointerCapture(e.pointerId);
        touches.set(e.pointerId, [e.clientX, e.clientY]);
        if (touches.size === 2) {
            if (drag?.kind === 'brush') restore(history, future);
            drag = null;
            path = [];
            return;
        }
        if (
            (picking || !$('focus').hidden) &&
            e.button === 0 &&
            !e.shiftKey &&
            $('surface').contains(e.target)
        ) {
            const [x, y] = point(e),
                [w, h] = R.size(s),
                cx = Math.round((x / w) * 100),
                cy = Math.round((y / h) * 100);
            if (picking) {
                save();
                s.originX = cx;
                s.originY = cy;
                picking = false;
                showResult();
                sync();
                schedule();
                note('Blur center set.');
            } else {
                $('centerX').value = cx;
                $('centerY').value = cy;
                applyZone(v('multi'));
            }
            return;
        }
        if (e.button === 1 || e.shiftKey || (tool === 'pan' && !box) || (!box && $('mask').hidden)) {
            drag = { kind: 'pan', x: e.clientX - pan[0], y: e.clientY - pan[1] };
            return;
        }
        if (e.target !== $('surface') && !$('surface').contains(e.target)) return;
        const pt = point(e),
            [x, y] = pt;
        if (box) {
            drag = {
                kind: 'crop',
                pt,
                initial: box.slice(),
                inside: x >= box[0] && x <= box[0] + box[2] && y >= box[1] && y <= box[1] + box[3],
            };
            return;
        }
        if (v('view') === 'before' || v('view') === 'compare') {
            $('view').value = 'result';
            sync();
            schedule();
        }
        if (tool === 'polygon') {
            path.push(pt);
            sync();
            guides();
            return;
        }
        if (tool === 'wand' || tool === 'color') {
            editColor(local(pt));
            return;
        }
        drag = { kind: tool, pt: local(pt), restore: e.altKey };
        if (tool === 'brush') {
            save(true);
            paint(drag.pt, null, drag.restore);
        } else {
            path = [pt];
            guides();
        }
    };
    stage.onpointermove = (e) => {
        if (!s || task) return;
        const cursor = $('cursor');
        cursor.hidden = tool !== 'brush' || !!box || $('mask').hidden || e.pointerType === 'touch';
        if (!cursor.hidden) {
            const r = stage.getBoundingClientRect(),
                d = (num('radius') * $('surface').getBoundingClientRect().width) / R.size(s)[0];
            Object.assign(cursor.style, {
                width: d + 'px',
                height: d + 'px',
                left: e.clientX - r.left + 'px',
                top: e.clientY - r.top + 'px',
            });
        }
        if (!touches.has(e.pointerId)) return;
        const old = touches.size === 2 && gesture();
        touches.set(e.pointerId, [e.clientX, e.clientY]);
        if (old) {
            const [d, x, y] = gesture();
            pan[0] += x - old[1];
            pan[1] += y - old[2];
            magnify(d / old[0], old[1], old[2]);
            return;
        }
        if (!drag) return;
        const pt = point(e);
        if (drag.kind === 'pan') {
            pan = [e.clientX - drag.x, e.clientY - drag.y];
            place();
            return;
        }
        if (drag.kind === 'crop') {
            const [x, y] = drag.pt,
                dx = pt[0] - x,
                dy = pt[1] - y;
            if (drag.inside) {
                box[0] = drag.initial[0] + dx;
                box[1] = drag.initial[1] + dy;
            } else {
                let w = Math.abs(dx),
                    h = Math.abs(dy);
                const r = cropRatio();
                if (r) {
                    w = Math.min(w, h * r);
                    h = w / r;
                }
                box = [dx < 0 ? x - w : x, dy < 0 ? y - h : y, w, h];
            }
            cropUI();
            return;
        }
        if (drag.kind === 'brush') {
            const p = local(pt);
            paint(p, drag.pt, drag.restore);
            drag.pt = p;
            return;
        }
        if (tool === 'lasso') path.push(pt);
        else path[1] = pt;
        guides();
    };
    stage.onpointerleave = () => ($('cursor').hidden = true);
    stage.onlostpointercapture = (e) => {
        touches.delete(e.pointerId);
        const kind = drag?.kind;
        drag = null;
        if (['rect', 'oval', 'lasso', 'fade'].includes(kind)) applyShape();
        schedule();
    };
    async function decode(f) {
        if (!f || !/^image\/(jpeg|png|webp|avif|gif|bmp)$/.test(f.type) || f.size > 64 * 1024 * 1024)
            throw Error('Choose a supported image of up to 64 MiB.');
        const picture = await createImageBitmap(f);
        if (picture.width * picture.height > 32000000 || Math.max(picture.width, picture.height) > 16384) {
            picture.close();
            throw Error('Use an image up to 32 MP and 16,384 px per side.');
        }
        return picture;
    }
    function scaled(picture, limit) {
        const ratio = Math.min(1, limit / Math.max(picture.width, picture.height));
        const c = R.canvas(
            Math.max(1, Math.round(picture.width * ratio)),
            Math.max(1, Math.round(picture.height * ratio)),
        );
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(picture, 0, 0, c.width, c.height);
        return c;
    }
    function reset() {
        stopRender();
        cache = mappedKey = mappedMask = null;
        revision++;
        picking = false;
        serial++;
        img?.close();
        img = mask = proxy = file = sourcePixels = s = null;
        history.length = future.length = 0;
        box = drag = null;
        path = [];
        touches.clear();
        lastGroup = '';
        $('aiStatus').textContent = '';
        $('info').textContent = '';
        $('filename').value = 'blurred';
        $('cursor').hidden = true;
        for (const c of [...all('canvas:not(#recent canvas)'), scratch]) c.width = 1;
        sync();
        note('Open another photo to start editing.');
    }
    async function load(f, previous, auto = false) {
        if (task || !f) return;
        const key = ++serial;
        locked(true);
        note('Reading photo…');
        try {
            const photo = await decode(f);
            if (key !== serial) {
                photo.close();
                locked(false);
                return;
            }
            reset();
            locked(false);
            img = photo;
            file = f;
            proxy = scaled(img, 1440);
            const { width: w, height: h } = proxy;
            s = {
                ...defaults,
                ...initialZone,
                fresh: !previous,
                pins: [],
                zoneType: 'iris',
                w,
                h,
                crop: [0, 0, w, h],
                angle: 0,
                flipX: false,
                flipY: false,
            };
            mask = R.canvas(w, h);
            const ctx = mask.getContext('2d', { willReadFrequently: true });
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, w, h);
            if (previous) {
                put(previous);
                s.protect = 'on';
            }
            $('info').textContent =
                f.name +
                ' · ' +
                img.width +
                ' × ' +
                img.height +
                ' px · ' +
                (f.size / 1048576).toFixed(2) +
                ' MiB';
            $('filename').value = (f.name.replace(/\.[^.]+$/, '').slice(0, 68) || 'photo') + '-blurred';
            $('resize').value = '0';
            $('view').value = 'result';
            $('action').value = 'erase';
            panel('mask');
            selectTool('brush');
            fit();
            schedule(true);
            note('Paint to blur, click Iris for a focus zone or use AI for the background.');
            if (auto) startAI();
        } catch (e) {
            locked(false);
            note(e.message);
        }
    }
    let pendingAI = false;
    $('open').onclick = $('choose').onclick = () => {
        pendingAI = false;
        $('file').click();
    };
    $('file').onchange = (e) => {
        load(e.target.files[0], null, pendingAI);
        e.target.value = '';
        pendingAI = false;
    };
    $('new').onclick = () => {
        reset();
        recent.length = 0;
        recentUI();
        worker?.terminate();
        worker = null;
    };
    for (const event of ['dragover', 'dragleave', 'drop'])
        $('board').addEventListener(event, (e) => {
            e.preventDefault();
            $('board').classList.toggle('over', event === 'dragover');
            if (event === 'drop') load(e.dataTransfer.files[0]);
        });
    document.addEventListener('paste', (e) => {
        if (!e.target.closest('input,textarea') && e.clipboardData?.files.length)
            load(e.clipboardData.files[0]);
    });
    for (const k of ['maskFile'])
        $(k).onchange = async (e) => {
            const f = e.target.files[0];
            e.target.value = '';
            if (!f || !s || task) return;
            const key = serial;
            let image;
            try {
                image = await decode(f);
                if (key !== serial || task) return;
                {
                    const c = R.canvas(s.w, s.h),
                        ctx = c.getContext('2d');
                    ctx.drawImage(image, 0, 0, s.w, s.h);
                    const pixels = ctx.getImageData(0, 0, s.w, s.h).data,
                        a = new Uint8ClampedArray(s.w * s.h);
                    for (let i = 0; i < a.length; i++) {
                        const j = i * 4;
                        a[i] =
                            v('channel') === 'alpha'
                                ? pixels[j + 3]
                                : ((0.2126 * pixels[j] + 0.7152 * pixels[j + 1] + 0.0722 * pixels[j + 2]) *
                                      pixels[j + 3]) /
                                  255;
                    }
                    save(true);
                    put(a);
                    change('Mask imported.');
                }
            } catch (e) {
                note(e.message);
            } finally {
                image?.close();
            }
        };
    function recentUI() {
        $('recent').replaceChildren();
        $('historyBox').hidden = !recent.length;
        for (const item of recent) {
            const b = document.createElement('button');
            b.append(item.icon);
            b.title = item.file.name;
            b.setAttribute('aria-label', 'Restore AI mask for ' + item.file.name);
            b.onclick = () => load(item.file, item.a);
            $('recent').append(b);
        }
    }
    $('clearRecent').onclick = () => {
        recent.length = 0;
        recentUI();
    };
    function locked(value, ai = false) {
        task = value;
        $('cancel').hidden = !(value && ai);
        $('ai').classList.toggle('processing', value && ai);
        $('ai').querySelector('span').textContent =
            value && ai ? 'Processing on device…' : 'Blur background with AI';
        $('format').disabled = value;
        sync();
    }
    let timeout;
    function endAI(message, kill = false) {
        clearTimeout(timeout);
        if (kill) {
            worker?.terminate();
            worker = null;
        }
        locked(false);
        $('aiStatus').textContent = message;
        note(message);
    }
    function startAI() {
        if (task || drag || box) return;
        if (!s) {
            pendingAI = true;
            $('file').click();
            return;
        }
        if (location.protocol === 'file:') {
            note(
                'For AI, open the hosted version or run node bin/serve.mjs in the project folder. Manual tools work here.',
            );
            return;
        }
        locked(true, true);
        const model = v('model'),
            portrait = model === 'modnet';
        let w = 320,
            h = 320;
        if (portrait) {
            const scale = Math.min(512 / Math.min(s.w, s.h), 768 / Math.max(s.w, s.h));
            w = Math.max(32, Math.round((s.w * scale) / 32) * 32);
            h = Math.max(32, Math.round((s.h * scale) / 32) * 32);
        }
        try {
            const c = R.canvas(w, h),
                ctx = c.getContext('2d');
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(proxy, 0, 0, w, h);
            const pixels = ctx.getImageData(0, 0, w, h).data;
            if (!worker) {
                const url = URL.createObjectURL(
                    new Blob(['(' + photoZoneInference.toString() + ')()'], {
                        type: 'application/javascript',
                    }),
                );
                try {
                    worker = new Worker(url);
                } finally {
                    URL.revokeObjectURL(url);
                }
            }
            worker.onerror = () =>
                endAI('AI could not load. Check the model files and retry, or use manual tools.', true);
            worker.onmessage = ({ data }) => {
                if (data.status) {
                    $('aiStatus').textContent = data.status;
                    return;
                }
                if (data.error) {
                    endAI(data.error.slice(0, 200) + ' Try manual editing or the other model.', true);
                    return;
                }
                const out = R.canvas(data.w, data.h);
                put(data.mask, out);
                save(true);
                const target = mask.getContext('2d');
                target.clearRect(0, 0, s.w, s.h);
                target.imageSmoothingQuality = 'high';
                target.drawImage(out, 0, 0, s.w, s.h);
                revision++;
                s.protect = 'on';
                s.pins = [];
                if (s.radiusBlur === 0) s.radiusBlur = defaults.radiusBlur;
                if (s.strength === 0) s.strength = 100;
                const icon = scaled(proxy, 72);
                icon.getContext('2d').globalCompositeOperation = 'destination-in';
                icon.getContext('2d').drawImage(mask, 0, 0, icon.width, icon.height);
                recent.unshift({ file, icon, a: alpha() });
                if (recent.length > 6) recent.pop();
                recentUI();
                $('view').value = 'result';
                path = [];
                endAI('AI background blur applied. Refine the mask with Brush.');
                schedule();
                if ($('auto').checked) exportImage('file');
            };
            timeout = setTimeout(() => endAI('AI timed out. Retry or use the manual tools.', true), 120000);
            worker.postMessage({ base, model, w, h, pixels }, [pixels.buffer]);
        } catch (e) {
            endAI('This browser could not start local AI. Manual editing remains available.', true);
        }
    }
    $('ai').onclick = startAI;
    $('cancel').onclick = () => endAI('AI canceled. Your previous mask was kept.', true);
    function download(blob, name) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = name;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
    async function exportImage(mode) {
        if (!s || task || box || drag) return;
        if (
            v('resize') === 'custom' &&
            (!Number.isInteger(num('longest')) || num('longest') < 1 || num('longest') > 8192)
        )
            return note('Choose a longest side between 1 and 8,192 px.');
        const [w, h] = outputSize(),
            format = ['copy', 'pure', 'mask'].includes(mode) ? 'PNG' : v('format');
        const ext = format.toLowerCase(),
            mime = 'image/' + (format === 'JPG' ? 'jpeg' : ext);
        const name =
            (v('filename')
                .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
                .trim()
                .replace(/^\.+|\.+$/g, '') || 'blurred') +
            (mode === 'mask' ? '-mask' : '') +
            '.' +
            ext;
        locked(true);
        note('Preparing ' + format + '…');
        let output;
        try {
            await new Promise((resolve) => setTimeout(resolve, 20));
            if (mode === 'mask') {
                output = R.canvas(s.w, s.h);
                const ctx = output.getContext('2d');
                ctx.fillStyle = 'black';
                ctx.fillRect(0, 0, s.w, s.h);
                ctx.drawImage(mask, 0, 0);
            } else output = await exportCanvas(w, h, format, mode === 'pure');
            const blob = await new Promise((resolve) => output.toBlob(resolve, mime, num('quality') / 100));
            if (blob?.type !== mime) throw Error('Encoding failed. Try PNG or a smaller output.');
            if (mode === 'cloud') {
                if (!window.PZCCloudSave?.save)
                    throw Error('Cloud is unavailable. Download the image instead.');
                await window.PZCCloudSave.save([{ name, blob }], { folder: 'Tools/Background Blur' });
                note('Check the Cloud notification for the result.');
            } else if (mode === 'copy') {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                note('PNG copied.');
            } else {
                download(blob, name);
                note(
                    name +
                        ' · ' +
                        output.width +
                        ' × ' +
                        output.height +
                        ' px · ' +
                        Math.ceil(blob.size / 1024) +
                        ' KB',
                );
            }
        } catch (e) {
            note(e.message);
        } finally {
            if (output) output.width = 0;
            locked(false);
        }
    }
    for (const [k, mode] of Object.entries({
        download: 'file',
        cloud: 'cloud',
        copy: 'copy',
        saveMask: 'mask',
        pure: 'pure',
    }))
        $(k).onclick = () => exportImage(mode);
    document.addEventListener('keydown', (e) => {
        if (
            !s ||
            task ||
            drag ||
            e.target.closest('input,textarea,select,[contenteditable]') ||
            (!root.contains(e.target) && e.target !== document.body)
        )
            return;
        const k = e.key.toLowerCase();
        if (e.ctrlKey || e.metaKey) {
            if (!['z', 'y', 's'].includes(k)) return;
            e.preventDefault();
            if (k === 's') exportImage('file');
            else $(k === 'y' || e.shiftKey ? 'redo' : 'undo').click();
        } else if (k === 'escape') {
            picking = false;
            box = null;
            path = [];
            sync();
            schedule();
        } else if (k === 'enter' && tool === 'polygon' && path.length >= 3) applyShape();
        else if (k === 'c') {
            $('view').value = v('view') === 'before' ? 'result' : 'before';
            sync();
            schedule();
        } else if (k === '+' || k === '=') magnify(1.25);
        else if (k === '-') magnify(0.8);
        else if (['[', ']'].includes(k)) {
            $('radius').value = num('radius') + (k === '[' ? -5 : 5);
            sync();
        }
    });
    panel('mask');
    selectTool('brush');
})();
