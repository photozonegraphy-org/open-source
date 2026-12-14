(() => {
    'use strict';
    const base = new URL('../', document.currentScript.src).href,
        aiBase = new URL('../bg-remover/', base).href;
    const root = document.querySelector('.pzfill'),
        $ = (id) => root.querySelector('#' + id),
        all = (q) => [...root.querySelectorAll(q)],
        v = (id) => $(id).value,
        n = (id) => +v(id);
    const canvas = (w, h) => {
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            return c;
        },
        ctx = (c) => c.getContext('2d', { willReadFrequently: true });
    const E = fillEngine(),
        preview = $('preview'),
        stage = $('stage');
    const warn = (s) => ($('warning').textContent = s),
        status = (s) => ($('status').textContent = s);
    let w,
        h,
        original,
        src,
        mask,
        expanded,
        box,
        baseLayer,
        maskLayer,
        raw,
        dist,
        matchMap,
        result,
        anchor,
        stroke;
    let method = 'AI',
        view = 'Selection',
        action = 'Remove',
        shape = 'Brush',
        picking = false,
        space = false;
    let history = [],
        future = [],
        runner,
        detector,
        busy = false,
        timer,
        ticket = 0,
        upload = 0,
        renderId,
        blendId,
        reader,
        seed = 1;
    const messages = {
        AI: 'Rebuild the selection with LaMa on this device. About 74 MB downloads on first use. Use a separate pass for each distant object.',
        Smooth: 'Interpolate between opposite edges. Best for skies, gradients and even surfaces.',
        Texture:
            'Find a matching clean patch elsewhere in this photo. Best for repeating textures. Run again to try another search.',
        Clone: 'Copy from a precise source point. The crosshair aligns with the center of the expanded selection.',
    };
    function options() {
        return Object.fromEntries(all('input[type=range]').map((el) => [el.id, +el.value]));
    }
    function outputs() {
        for (const el of all('input[type=range]')) el.previousElementSibling.value = el.value;
    }
    function pressed(key, selected) {
        for (const b of all('[data-' + key + ']'))
            b.setAttribute('aria-pressed', String(b.dataset[key] === selected));
    }
    function panel(name) {
        pressed('tab', name);
        all('[data-pane]').forEach((el) => (el.hidden = el.dataset.pane !== name));
        if (name === 'Select' || name === 'Fill') setView('Selection');
        else if (result) setView('Result');
        else if (name === 'Blend') status('Fill a selection first to adjust blending.');
    }
    function update() {
        const ready = !!src && !busy,
            selected = ready && box?.count > 0;
        for (const id of ['save', 'save2', 'cloud'])
            if ($(id)) $(id).disabled = !ready || (!result && !!box?.count);
        for (const id of ['wipeMask', 'alpha', 'detect', 'maskFile', 'clear', 'original', 'pick', 'maskSave'])
            $(id).disabled = !ready;
        for (const id of ['generate', 'run', 'grow', 'shrink']) $(id).disabled = !selected;
        $('apply').disabled = $('discard').disabled = $('compare').disabled = !result || busy;
        $('undo').disabled = !ready || !history.length;
        $('redo').disabled = !ready || !future.length;
        $('quality').disabled = v('format') === 'PNG';
        $('matte').disabled = v('format') !== 'JPG';
        $('save').textContent = 'Download ' + v('format');
        $('area').textContent = src
            ? box.count
                ? box.count.toLocaleString() +
                  ' px · ' +
                  ((100 * box.count) / (w * h)).toFixed(2) +
                  '% of photo'
                : 'No repair selected'
            : 'Open a photo';
        $('matchColor').disabled = !matchMap;
        $('contextBox').hidden = method !== 'AI';
        $('cloneBox').hidden = method !== 'Clone';
        $('methodInfo').textContent = messages[method];
        $('sourceNote').textContent = anchor
            ? 'Source · ' + anchor.x + ', ' + anchor.y
            : 'Click the center of the area to copy.';
        $('generate').textContent =
            method === 'AI' ? 'Fill with AI' : method === 'Clone' ? 'Clone selection' : 'Fill selection';
        $('wipeBox').hidden = view !== 'Compare';
        for (const b of all('[data-view]'))
            b.disabled = busy || (!result && ['Result', 'Compare'].includes(b.dataset.view));
        pressed('method', method);
        pressed('view', view);
        pressed('shape', shape);
        pressed('action', action);
        $('hint').textContent = picking
            ? 'Click the point to copy from.'
            : result
              ? 'Apply repair to keep it before drawing another selection. Use Compare to check the edges.'
              : view === 'Original'
                ? 'Original photo before all edits.'
                : shape === 'Pan'
                  ? 'Drag to move the zoomed photo.'
                  : shape === 'Wand'
                    ? 'Click a color to select it. Adjust tolerance before clicking.'
                    : 'Paint over the object and its shadow. The lighter red margin is included. Hold Space to pan.';
    }
    function fromPixels(d) {
        const c = canvas(w, h);
        ctx(c).putImageData(new ImageData(d, w, h), 0, 0);
        return c;
    }
    function refreshMask() {
        expanded = E.expand(mask, w, h, n('expand'));
        box = E.bounds(expanded, w, h);
        const d = new Uint8ClampedArray(w * h * 4);
        for (let i = 0; i < mask.length; i++) {
            if (!expanded[i]) continue;
            const p = i * 4,
                green = expanded[i] === 2;
            d[p] = green ? 4 : 255;
            d[p + 1] = green ? 237 : 23;
            d[p + 2] = green ? 155 : 70;
            d[p + 3] = mask[i] ? 255 : 128;
        }
        maskLayer = fromPixels(d);
    }
    function fit() {
        if (!src) return;
        stage.classList.toggle("fit-photo", v("zoom") === "Fit");
        const z =
            v('zoom') === 'Fit'
                ? Math.min((stage.clientWidth - 34) / w, (stage.clientHeight - 34) / h)
                : parseInt(v('zoom')) / 100;
        preview.style.width = Math.max(1, w * z) + 'px';
        preview.style.height = Math.max(1, h * z) + 'px';
    }
    function draw() {
        if (!src) return;
        const p = ctx(preview);
        p.clearRect(0, 0, w, h);
        if (view === 'Original') p.drawImage(original, 0, 0);
        else if (view === 'Result' && result) p.drawImage(result, 0, 0);
        else {
            p.drawImage(baseLayer, 0, 0);
            if (view === 'Selection') {
                p.globalAlpha = n('overlay') / 100;
                p.drawImage(maskLayer, 0, 0);
                if (stroke?.layer) {
                    p.globalAlpha = 0.82;
                    p.drawImage(stroke.layer, 0, 0);
                }
                p.globalAlpha = 1;
                if (method === 'Clone' && anchor) {
                    p.save();
                    p.lineWidth = Math.max(1, (3 * w) / preview.clientWidth);
                    p.strokeStyle = '#fff';
                    p.shadowBlur = 3;
                    p.shadowColor = 'black';
                    const { x, y } = anchor,
                        r = p.lineWidth * 6;
                    p.beginPath();
                    p.moveTo(x - r, y);
                    p.lineTo(x + r, y);
                    p.moveTo(x, y - r);
                    p.lineTo(x, y + r);
                    p.stroke();
                    p.restore();
                }
            }
            if (view === 'Compare' && result) {
                const x = Math.round((w * n('wipe')) / 100);
                p.save();
                p.beginPath();
                p.rect(x, 0, w - x, h);
                p.clip();
                p.clearRect(x, 0, w - x, h);
                p.drawImage(result, 0, 0);
                p.restore();
                p.fillStyle = 'white';
                p.fillRect(x, 0, Math.max(1, (2 * w) / preview.clientWidth), h);
            }
        }
        preview.style.cursor =
            (shape === 'Pan' && view === 'Selection') || space
                ? 'grab'
                : view === 'Compare'
                  ? 'ew-resize'
                  : view === 'Selection'
                    ? 'crosshair'
                    : 'default';
    }
    function redraw() {
        cancelAnimationFrame(renderId);
        renderId = requestAnimationFrame(draw);
    }
    function setView(name) {
        $('brushCursor').hidden = true;
        view = name;
        picking = false;
        update();
        draw();
    }
    function invalidate() {
        cancelAnimationFrame(blendId);
        blendId = 0;
        raw = null;
        dist = null;
        matchMap = null;
        result = null;
        view = 'Selection';
        warn('');
        status('Ready to edit.');
        refreshMask();
        update();
        draw();
    }
    function remember() {
        history.push({ src, mask });
        future = [];
        let bytes = 0,
            prev = src;
        for (let i = history.length - 1; i >= 0; i--) {
            const a = history[i];
            bytes += a.mask.byteLength + (prev === a.src ? 0 : a.src.byteLength);
            prev = a.src;
            if (i < history.length - 1 && (bytes > 96000000 || history.length - i > 24)) {
                history = history.slice(i + 1);
                break;
            }
        }
    }
    function restore(a, b) {
        if (!a.length || busy || !src) return;
        b.push({ src, mask });
        const state = a.pop();
        mask = state.mask;
        if (src !== state.src) {
            src = state.src;
            baseLayer = fromPixels(src);
        }
        invalidate();
    }
    function select(next, operation = action) {
        if (!src) return;
        const m = mask.slice();
        for (let i = 0; i < next.length; i++)
            if (next[i]) {
                if (operation === 'Erase') m[i] = 0;
                else if (operation === 'Protect') m[i] = 2;
                else if (m[i] !== 2) m[i] = 1;
            }
        remember();
        mask = m;
        invalidate();
    }
    function replaceMask(m) {
        remember();
        mask = m;
        invalidate();
    }
    function beforeEdit() {
        if (!result) return true;
        if (
            !confirm('Discard the preview and change the selection? Choose Cancel to apply the repair first.')
        )
            return false;
        invalidate();
        return true;
    }
    function blend() {
        if (!raw) return;
        const d = E.blend(src, raw, expanded, w, h, options(), dist, matchMap);
        result = fromPixels(d);
        if (!['Compare', 'Result'].includes(view)) view = 'Result';
        update();
        draw();
    }
    function apply() {
        if (!result) return;
        if (blendId) {
            cancelAnimationFrame(blendId);
            blendId = 0;
            blend();
        }
        remember();
        baseLayer = result;
        src = ctx(result).getImageData(0, 0, w, h).data;
        mask = new Uint8Array(w * h);
        anchor = null;
        invalidate();
        panel('Select');
        status('Repair applied. Draw another selection or download.');
    }
    function point(e) {
        const r = preview.getBoundingClientRect();
        return {
            x: Math.max(0, Math.min(w - 1, Math.floor(((e.clientX - r.left) * w) / r.width))),
            y: Math.max(0, Math.min(h - 1, Math.floor(((e.clientY - r.top) * h) / r.height))),
        };
    }
    function trace(e) {
        if (!stroke || stroke.id !== e.pointerId) return;
        if (stroke.pan) {
            stage.scrollLeft = stroke.left + stroke.clientX - e.clientX;
            stage.scrollTop = stroke.top + stroke.clientY - e.clientY;
            return;
        }
        const { x, y } = point(e);
        if (stroke.split) {
            $('wipe').value = (x / w) * 100;
            outputs();
            redraw();
            return;
        }
        const { layer, start } = stroke,
            p = ctx(layer);
        p.fillStyle = p.strokeStyle =
            action === 'Protect' ? '#00e29d' : action === 'Erase' ? '#ffffff' : '#ff1845';
        if (shape === 'Brush') {
            p.lineWidth = n('size');
            p.lineJoin = p.lineCap = 'round';
            p.beginPath();
            p.moveTo(stroke.x + 0.5, stroke.y + 0.5);
            p.lineTo(x + 0.51, y + 0.51);
            p.stroke();
        } else if (shape === 'Lasso') {
            p.lineWidth = Math.max(1, (2 * w) / preview.clientWidth);
            p.lineTo(x, y);
            p.stroke();
        } else {
            p.clearRect(0, 0, w, h);
            if (shape === 'Rectangle')
                p.fillRect(
                    Math.min(x, start.x),
                    Math.min(y, start.y),
                    Math.abs(x - start.x) + 1,
                    Math.abs(y - start.y) + 1,
                );
            else {
                p.beginPath();
                p.ellipse(
                    (x + start.x) / 2,
                    (y + start.y) / 2,
                    (Math.abs(x - start.x) + 1) / 2,
                    (Math.abs(y - start.y) + 1) / 2,
                    0,
                    0,
                    2 * Math.PI,
                );
                p.fill();
            }
        }
        stroke.x = x;
        stroke.y = y;
        redraw();
    }
    preview.onpointerdown = (e) => {
        if (!src || busy || stroke || e.button !== 0) return;
        const pt = point(e);
        if (picking) {
            anchor = pt;
            picking = false;
            invalidate();
            return;
        }
        const pan = space || (shape === 'Pan' && view === 'Selection'),
            split = view === 'Compare' && !pan;
        if (!pan && !split && view !== 'Selection') return;
        if (!pan && !split && !beforeEdit()) return;
        if (!pan && !split && shape === 'Wand') {
            select(E.flood(src, w, h, pt.x, pt.y, n('tolerance'), $('connected').checked));
            return;
        }
        stroke = {
            id: e.pointerId,
            start: pt,
            ...pt,
            pan,
            split,
            left: stage.scrollLeft,
            top: stage.scrollTop,
            clientX: e.clientX,
            clientY: e.clientY,
        };
        preview.setPointerCapture(e.pointerId);
        if (!pan && !split) {
            stroke.layer = canvas(w, h);
            const p = ctx(stroke.layer);
            p.beginPath();
            p.moveTo(pt.x, pt.y);
        }
        trace(e);
    };
    preview.onpointermove = (e) => {
        const cursor = $('brushCursor');
        cursor.hidden = !(
            view === 'Selection' &&
            shape === 'Brush' &&
            !picking &&
            !space &&
            !busy &&
            e.pointerType !== 'touch'
        );
        if (!cursor.hidden) {
            cursor.style.width = cursor.style.height =
                (n('size') * preview.getBoundingClientRect().width) / w + 'px';
            cursor.style.left = e.clientX + 'px';
            cursor.style.top = e.clientY + 'px';
        }
        trace(e);
    };
    preview.onpointerleave = () => ($('brushCursor').hidden = true);
    preview.onpointercancel = () => {
        stroke = null;
        redraw();
    };
    preview.onlostpointercapture = (e) => {
        if (!stroke || e.pointerId !== stroke.id) return;
        const layer = stroke.layer;
        stroke = null;
        if (!layer) return;
        const p = ctx(layer);
        if (shape === 'Lasso') {
            p.closePath();
            p.fill();
        }
        const rgba = p.getImageData(0, 0, w, h).data,
            d = new Uint8Array(w * h);
        for (let i = 0; i < d.length; i++) if (rgba[i * 4 + 3] > 80) d[i] = 1;
        select(d);
    };

    function stopWorker() {
        runner?.terminate();
        runner = null;
        detector?.terminate();
        detector = null;
    }
    function lock(on, detail = '') {
        $('brushCursor').hidden = true;
        busy = on;
        clearInterval(timer);
        root.classList.toggle('working', on);
        for (const el of all('.editor,#toolbar,#stage,#modes')) el.inert = on;
        $('loading').hidden = !on;
        $('progress').hidden = !on;
        if (on) {
            warn('');
            $('brushCursor').hidden = true;
            $('activity').textContent = detail;
            $('progress').removeAttribute('value');
            const start = Date.now();
            const tick = () =>
                ($('seconds').textContent =
                    'On this device · ' + Math.floor((Date.now() - start) / 1000) + ' s');
            tick();
            timer = setInterval(tick, 500);
        }
        update();
    }
    function fail(msg) {
        ticket++;
        stopWorker();
        lock(false);
        warn(msg || 'Processing stopped.');
        status('Selection retained.');
    }
    function worker(code) {
        const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
        try {
            return new Worker(url);
        } finally {
            URL.revokeObjectURL(url);
        }
    }
    function generate() {
        if (!src || busy) return;
        if (blendId) {
            cancelAnimationFrame(blendId);
            blendId = 0;
            blend();
        }
        if (method === 'Clone' && !anchor) {
            panel('Fill');
            $('pick').click();
            return;
        }
        try {
            E.check(expanded, w, h);
            lock(true, 'Preparing the selection');
            if (!runner) runner = worker(fillEngine.toString() + ';\n(' + fillWorker.toString() + ')()');
            const id = ++ticket;
            runner.onerror = (e) => {
                if (ticket === id) fail(e.message || 'Repair worker unavailable. Reload and retry.');
            };
            runner.onmessage = ({ data }) => {
                if (id !== ticket) return;
                if (data.error) {
                    fail(data.error);
                    return;
                }
                if (data.status) {
                    $('activity').textContent = data.status;
                    if (data.progress) $('progress').value = data.progress;
                    else $('progress').removeAttribute('value');
                    return;
                }
                try {
                    raw = data.raw;
                    dist = data.dist;
                    matchMap = data.matchMap;
                    lock(false);
                    blend();
                    setView('Result');
                    status('Repair preview · inspect at 100% before applying.');
                    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
                        preview.animate([{ opacity: 0.65 }, { opacity: 1 }], { duration: 260 });
                } catch (e) {
                    fail(e.message);
                }
            };
            const dx = anchor ? anchor.x - Math.floor((box.left + box.right) / 2) : 0,
                dy = anchor ? anchor.y - Math.floor((box.top + box.bottom) / 2) : 0;
            runner.postMessage({
                base,
                src,
                w,
                h,
                m: expanded,
                o: { method, dx, dy, context: n('context'), seed: seed++ },
            });
        } catch (e) {
            fail(e.message);
        }
    }
    async function detect() {
        if (!src || busy || !beforeEdit()) return;
        const id = ++ticket;
        lock(true, 'Loading the subject detector');
        try {
            if (!window.photoZoneInference) {
                reader ??= new Promise((resolve, reject) => {
                    const script = document.createElement('script');
                    script.src = aiBase + 'src/ai.js';
                    script.onload = resolve;
                    script.onerror = () => reject(Error('Detection files unavailable. Use the brush.'));
                    document.head.append(script);
                });
                await reader;
            }
            if (id !== ticket) return;
            const portrait = $('model').selectedIndex === 1,
                s = Math.min(512 / Math.min(w, h), 768 / Math.max(w, h));
            const W = portrait ? Math.max(32, Math.round((w * s) / 32) * 32) : 320,
                H = portrait ? Math.max(32, Math.round((h * s) / 32) * 32) : 320;
            const tile = canvas(W, H),
                p = ctx(tile);
            p.fillStyle = 'white';
            p.fillRect(0, 0, W, H);
            p.drawImage(baseLayer, 0, 0, W, H);
            const pixels = p.getImageData(0, 0, W, H).data;
            detector = worker('(' + photoZoneInference.toString() + ')()');
            detector.onerror = () => {
                if (id === ticket) fail('Could not load detection. Use manual selection.');
            };
            detector.onmessage = ({ data }) => {
                if (id !== ticket) return;
                if (data.error) {
                    fail(data.error);
                    return;
                }
                if (data.status) {
                    $('activity').textContent = data.status;
                    return;
                }
                detector.terminate();
                detector = null;
                const tile = canvas(data.w, data.h),
                    rgba = new Uint8ClampedArray(data.mask.length * 4);
                for (let i = 0; i < data.mask.length; i++) {
                    rgba[i * 4] = data.mask[i];
                    rgba[i * 4 + 3] = 255;
                }
                ctx(tile).putImageData(new ImageData(rgba, data.w, data.h), 0, 0);
                const full = canvas(w, h);
                ctx(full).drawImage(tile, 0, 0, w, h);
                const d = ctx(full).getImageData(0, 0, w, h).data,
                    area = new Uint8Array(w * h);
                for (let i = 0; i < area.length; i++) area[i] = d[i * 4] > 100 ? 1 : 0;
                lock(false);
                select(area, 'Remove');
                status('Subject selected. Check the edges and shadows.');
            };
            detector.postMessage(
                { base: aiBase + 'vendor/', model: portrait ? 'modnet' : 'u2netp', pixels, w: W, h: H },
                [pixels.buffer],
            );
        } catch (e) {
            reader = null;
            if (id === ticket) fail(e.message);
        }
    }
    function download(blob, name) {
        const link = document.createElement('a');
        link.download = name;
        link.href = URL.createObjectURL(blob);
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }
    async function encode(c, mime) {
        const b = await new Promise((r) => c.toBlob(r, mime, n('quality') / 100));
        if (!b || b.type !== mime) throw Error('Output format unavailable. Try PNG.');
        const image = await createImageBitmap(b);
        try {
            if (image.width !== c.width || image.height !== c.height)
                throw Error('Unexpected output dimensions.');
        } finally {
            image.close();
        }
        return b;
    }
    async function save(cloud = false, selection = false) {
        if (!src || busy) return;
        if (!selection && !result && box.count) {
            warn('Fill or clear your selection before downloading.');
            return;
        }
        const id = ++ticket;
        lock(true, 'Checking full-resolution export');
        try {
            if (raw && blendId && !selection) {
                cancelAnimationFrame(blendId);
                blendId = 0;
                blend();
            }
            const format = selection ? 'PNG' : v('format'),
                mime = format === 'JPG' ? 'image/jpeg' : 'image/' + format.toLowerCase();
            let c = result || baseLayer;
            if (selection) {
                const rgba = new Uint8ClampedArray(w * h * 4);
                for (let i = 0; i < mask.length; i++) {
                    rgba[i * 4 + 3] = 255;
                    if (mask[i] === 1) rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = 255;
                    else if (mask[i] === 2) rgba[i * 4 + 1] = 255;
                }
                c = fromPixels(rgba);
            } else if (format === 'JPG') {
                const output = canvas(w, h),
                    p = ctx(output);
                p.fillStyle = v('matte');
                p.fillRect(0, 0, w, h);
                p.drawImage(c, 0, 0);
                c = output;
            }
            const name =
                (selection
                    ? 'selection'
                    : v('filename')
                          .trim()
                          .replace(/[\\/:*?"<>|]/g, '-') || 'repaired') +
                '.' +
                format.toLowerCase();
            const blob = await encode(c, mime);
            if (ticket !== id) return;
            if (cloud) {
                if (!window.PZCCloudSave) throw Error('Cloud unavailable. Download the result instead.');
                $('stop').hidden = true;
                await window.PZCCloudSave.save([{ name, blob }], { folder: 'Tools/Content-Aware Fill' });
            } else download(blob, name);
            status(name + ' · ' + (blob.size / 1024).toFixed(1) + ' KB');
        } catch (e) {
            if (id === ticket) warn(e.message);
        } finally {
            if (ticket === id) {
                lock(false);
                $('stop').hidden = false;
            }
        }
    }
    function resetPhoto() {
        cancelAnimationFrame(blendId);
        blendId = 0;
        $('wand').hidden = true;
        src = ctx(original).getImageData(0, 0, w, h).data;
        baseLayer = original;
        mask = new Uint8Array(w * h);
        anchor = null;
        stroke = null;
        history = [];
        future = [];
        picking = false;
        $('zoom').selectedIndex = 0;
        for (const el of all('.editor input[type=range]')) el.value = el.defaultValue;
        $('size').value = Math.min(300, Math.max(8, Math.round(Math.min(w, h) * 0.075)));
        $('expand').value = Math.min(12, Math.max(2, Math.round(Math.min(w, h) * 0.004)));
        method = 'AI';
        shape = 'Brush';
        action = 'Remove';
        preview.width = w;
        preview.height = h;
        preview.hidden = false;
        $('empty').hidden = true;
        fit();
        outputs();
        invalidate();
        panel('Select');
    }
    async function openPhoto(file, example = false, id = ++upload) {
        if (!file || busy) return;
        let img;
        try {
            if (file.size > 40000000 || !/^image\/(png|jpeg|webp|avif|bmp|gif)$/.test(file.type))
                throw Error('Choose a supported photo under 40 MB.');
            img = await createImageBitmap(file, { imageOrientation: 'from-image' });
            if (id !== upload || busy) return;
            if (
                img.width * img.height > 12000000 ||
                Math.max(img.width, img.height) > 8192 ||
                Math.min(img.width, img.height) < 8
            )
                throw Error('Choose a photo up to 12 MP with each side between 8 and 8192 px.');
            const next = canvas(img.width, img.height);
            ctx(next).drawImage(img, 0, 0);
            w = img.width;
            h = img.height;
            original = next;
            $('fileName').textContent = example ? 'Photography by Istiak · example' : file.name;
            $('filename').value = (example ? 'photography-by-istiak' : file.name.replace(/\.[^.]+$/, '')) + '-repaired';
            $('dimensions').textContent = w + ' × ' + h + ' px · ' + (file.size / 1e6).toFixed(2) + ' MB';
            $('exportInfo').textContent = w + ' × ' + h + ' pixels. Repair previews are included.';
            resetPhoto();
            if (example) {
                if (example.width !== w || example.height !== h) throw Error('Example sizes differ.');
                const repaired = canvas(w, h);
                ctx(repaired).drawImage(example, 0, 0);
                const pixels = ctx(repaired).getImageData(0, 0, w, h).data;
                // Both demo images share the same background. Recover the editable removal mask.
                const before = new Uint32Array(src.buffer);
                const after = new Uint32Array(pixels.buffer);
                for (let i = 0; i < mask.length; i++) mask[i] = before[i] !== after[i] ? 1 : 0;
                invalidate();
                raw = pixels;
                dist = E.distance(expanded, w, h, true);
                result = repaired;
                $('wipe').value = 50;
                outputs();
                setView('Compare');
                status('Original on the left · Dog removed on the right. Drag the divider to compare.');
            }
        } catch (e) {
            warn(e.message);
        } finally {
            img?.close();
        }
    }
    async function demo() {
        const id = ++upload;
        try {
            const [photo, repair] = await Promise.all(['', '-removed'].map(async suffix => {
                const response = await fetch(base + 'photography-by-istiak' + suffix + '.png');
                if (!response.ok) throw Error();
                return response.blob();
            }));
            if (id !== upload) return;
            const bitmap = await createImageBitmap(repair);
            try {
                await openPhoto(photo, bitmap, id);
            } finally {
                bitmap.close();
            }
        } catch {
            if (id === upload) warn('Example unavailable. Open a photo.');
        }
    }

    for (const b of all('[data-tab]')) b.onclick = () => panel(b.dataset.tab);
    for (const b of all('[data-view]')) b.onclick = () => setView(b.dataset.view);
    for (const b of all('[data-action]'))
        b.onclick = () => {
            action = b.dataset.action;
            if (shape === 'Pan') shape = 'Brush';
            setView('Selection');
        };
    for (const b of all('[data-shape]'))
        b.onclick = () => {
            shape = b.dataset.shape;
            $('wand').hidden = shape !== 'Wand';
            setView('Selection');
        };
    for (const b of all('[data-method]'))
        b.onclick = () => {
            method = b.dataset.method;
            setView('Selection');
        };
    $('pick').onclick = () => {
        setView('Selection');
        picking = true;
        update();
        $('jump').click();
    };
    $('open').onclick = () => $('file').click();
    $('file').onchange = () => {
        openPhoto($('file').files[0]);
        $('file').value = '';
    };
    $('sample').onclick = demo;
    $('original').onclick = () => {
        if (confirm('Discard all selections and repairs on this photo?')) resetPhoto();
    };
    $('clear').onclick = () => {
        upload++;
        ticket++;
        stopWorker();
        cancelAnimationFrame(blendId);
        cancelAnimationFrame(renderId);
        w = h = 0;
        src =
            mask =
            box =
            original =
            baseLayer =
            maskLayer =
            dist =
            result =
            raw =
            matchMap =
            expanded =
            stroke =
            anchor =
                null;
        history = [];
        future = [];
        preview.width = preview.height = 1;
        preview.hidden = true;
        $('empty').hidden = false;
        $('fileName').textContent = 'Choose a photo';
        $('filename').value = 'repaired';
        $('dimensions').textContent = $('exportInfo').textContent = '';
        status('');
        warn('');
        panel('Select');
    };
    root.ondragover = (e) => e.preventDefault();
    root.ondrop = (e) => {
        e.preventDefault();
        if (!busy) openPhoto(e.dataTransfer.files[0]);
    };
    document.addEventListener('paste', (e) => {
        if (!busy && e.clipboardData.files.length && !e.target.closest('input,textarea,[contenteditable]'))
            openPhoto(e.clipboardData.files[0]);
    });
    $('undo').onclick = () => restore(history, future);
    $('redo').onclick = () => restore(future, history);
    $('wipeMask').onclick = () => {
        if (beforeEdit()) replaceMask(new Uint8Array(w * h));
    };
    $('alpha').onclick = () => {
        if (!beforeEdit()) return;
        const a = new Uint8Array(w * h);
        let count = 0;
        for (let i = 0; i < a.length; i++)
            if (src[i * 4 + 3] < 250) {
                a[i] = 1;
                count++;
            }
        if (count) select(a, 'Remove');
        else status('This image has no transparent areas.');
    };
    for (const k of ['grow', 'shrink'])
        $(k).onclick = () => {
            if (beforeEdit()) replaceMask(E.expand(mask, w, h, k === 'grow' ? 2 : -2));
        };
    $('maskSave').onclick = () => save(false, true);
    $('maskFile').onchange = async () => {
        const file = $('maskFile').files[0],
            basePhoto = original;
        $('maskFile').value = '';
        if (!file || !src || !beforeEdit()) return;
        let img;
        try {
            if (file.size > 20000000) throw Error('Use a mask below 20 MB.');
            img = await createImageBitmap(file);
            if (original !== basePhoto || busy) return;
            if (Math.abs((img.width * h) / (img.height * w) - 1) > 0.025)
                throw Error('The mask should match the photo aspect ratio.');
            const c = canvas(w, h),
                p = ctx(c);
            p.drawImage(img, 0, 0, w, h);
            const rgba = p.getImageData(0, 0, w, h).data,
                m = new Uint8Array(w * h);
            for (let i = 0; i < m.length; i++)
                if (rgba[i * 4 + 3] >= 128) m[i] = rgba[i * 4] >= 128 ? 1 : rgba[i * 4 + 1] >= 128 ? 2 : 0;
            replaceMask(m);
        } catch (e) {
            warn(e.message);
        } finally {
            img?.close();
        }
    };
    $('run').onclick = $('generate').onclick = generate;
    $('apply').onclick = apply;
    $('discard').onclick = invalidate;
    $('compare').onclick = () => setView('Compare');
    $('stop').onclick = () => fail('Cancelled. You can adjust the selection and retry.');
    $('detect').onclick = detect;
    $('save').onclick = $('save2').onclick = () => save();
    if ($('cloud')) $('cloud').onclick = () => save(true);
    $('format').onchange = update;
    function queueBlend() {
        cancelAnimationFrame(blendId);
        blendId = requestAnimationFrame(() => {
            blendId = 0;
            blend();
        });
    }
    for (const el of all('input[type=range]'))
        el.oninput = () => {
            outputs();
            if (!src) return;
            if (el.id === 'expand') {
                invalidate();
                status('Repair margin updated. Fill again to preview.');
            } else if (el.id === 'overlay' || el.id === 'wipe') redraw();
            else if (el.id === 'context' && result)
                status('Context changed. Fill again to update the preview.');
            else if (el.id === 'feather' || el.closest('[data-pane="Blend"]')) queueBlend();
        };
    $('resetBlend').onclick = () => {
        for (const el of all('[data-pane="Blend"] input')) el.value = el.defaultValue;
        outputs();
        queueBlend();
    };
    $('zoom').onchange = () => {
        const x = (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth,
            y = (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight;
        fit();
        stage.scrollLeft = x * stage.scrollWidth - stage.clientWidth / 2;
        stage.scrollTop = y * stage.scrollHeight - stage.clientHeight / 2;
        redraw();
    };
    new ResizeObserver(fit).observe(stage);
    $('full').onclick = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await root.querySelector('.viewer').requestFullscreen();
        } catch {
            warn('Full screen unavailable. Use the zoom controls.');
        }
    };
    document.addEventListener(
        'fullscreenchange',
        () => ($('full').textContent = document.fullscreenElement ? 'Exit' : 'Expand'),
    );
    $('jump').onclick = () => root.querySelector('.viewer').scrollIntoView();
    document.addEventListener('keydown', (e) => {
        if (!src || busy || stroke || e.target.closest('input,select,textarea,[contenteditable]')) return;
        if (e.code === 'Space' && !e.target.closest('button') && root.matches(':hover')) {
            space = true;
            e.preventDefault();
            redraw();
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && root.matches(':hover')) {
            e.preventDefault();
            if (e.shiftKey) $('redo').click();
            else $('undo').click();
        }
        if (e.key === 'Escape' && picking) setView('Selection');
    });
    window.addEventListener('keyup', (e) => {
        if (e.code === 'Space') {
            space = false;
            redraw();
        }
    });
    window.addEventListener('blur', () => {
        space = false;
    });
    preview.hidden = true;
    panel('Select');
    outputs();
    demo();
})();
