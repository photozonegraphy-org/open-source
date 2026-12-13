(() => {
    'use strict';
    const root = document.querySelector('.bg-app'),
        $ = (id) => root.querySelector('#' + id),
        all = (q) => root.querySelectorAll(q),
        v = (id) => $(id).value,
        num = (id) => Number(v(id));
    const R = PZRender,
        M = PZMask,
        base = new URL('../vendor/', document.currentScript.src).href;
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
        baseDirty = true,
        stylesDirty = true;
    const history = [],
        future = [],
        recent = [],
        colors = {},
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
    sliders('adjust', [
        ['brightness', 'Brightness', 0, 200, 100],
        ['contrast', 'Contrast', 0, 200, 100],
        ['saturation', 'Saturation', 0, 250, 100],
        ['hue', 'Hue', -180, 180, 0],
        ['gray', 'Grayscale', 0, 100, 0],
        ['sepia', 'Sepia', 0, 100, 0],
        ['blur', 'Blur', 0, 16, 0],
        ['opacity', 'Opacity', 0, 100, 100],
    ]);
    sliders('rimSliders', [
        ['width', 'Radius', 1, 50, 12],
        ['power', 'Intensity', 1, 100, 85],
        ['shadowX', 'Shadow X', -80, 80, 12],
        ['shadowY', 'Shadow Y', -80, 80, 16],
        ['speed', 'Animation speed', 1, 10, 4],
    ]);
    sliders('bgSliders', [
        ['direction', 'Gradient angle', 0, 360, 45],
        ['bgBlur', 'Backdrop blur', 0, 40, 0],
        ['bgBrightness', 'Backdrop brightness', 10, 180, 100],
        ['bgZoom', 'Photo scale', 25, 300, 100],
        ['bgX', 'Horizontal position', 0, 100, 50],
        ['bgY', 'Vertical position', 0, 100, 50],
    ]);
    sliders('qualitySlider', [['quality', 'JPG / WebP quality', 1, 100, 95]], false);
    for (const name in R.looks) $('look').add(new Option(name, name));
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
        $('light').className = s?.rim || '';
        $('light').style.animationDuration = 12 / (s?.speed || 4) + 's';
        $('applyColor').parentElement.hidden = tool !== 'color';
        if (!s) return;
        const type = s.bg;
        for (const [id, hide] of Object.entries({
            direction: type !== 'linear',
            bgBlur: !['blur', 'photo'].includes(type),
            bgBrightness: !['blur', 'photo'].includes(type),
            bgZoom: type !== 'photo',
            bgX: type !== 'photo',
            bgY: type !== 'photo',
            bgFit: type !== 'photo',
            shadowX: s.rim !== 'shadow',
            shadowY: s.rim !== 'shadow',
            speed: !['pulse', 'cycle'].includes(s.rim),
        }))
            $(id).closest('label').hidden = hide;
        $('rimSliders').hidden = $('rimColor').parentNode.hidden = s.rim === 'none';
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
        if (full) baseDirty = stylesDirty = true;
        if (!frame) frame = requestAnimationFrame(draw);
    }
    const filtered = R.canvas(1, 1);
    if (!('filter' in document.createElement('canvas').getContext('2d'))) {
        for (const id of [
            'look',
            'brightness',
            'contrast',
            'saturation',
            'hue',
            'gray',
            'sepia',
            'blur',
            'bgBlur',
            'bgBrightness',
        ])
            $(id).disabled = true;
        $('bg').querySelector('option[value=blur]').disabled = true;
        $('effects').insertAdjacentHTML(
            'afterbegin',
            '<p>Use a browser with Canvas filter support for color adjustments and blur.</p>',
        );
    }
    function draw() {
        frame = 0;
        if (!s) return;
        const [w, h] = R.size(s),
            mode = v('view'),
            special = ['mask', 'overlay'].includes(mode);
        if (baseDirty) {
            R.source(R.clear($('original'), w, h), proxy, s, w, h);
            const bg = R.clear($('back'), w, h);
            R.backdrop(bg, proxy, s, w, h);
            baseDirty = false;
            place();
        }
        const subject = R.clear($('subject'), w, h);
        if (special) R.foreground(subject, proxy, mask, s, w, h, mode);
        else {
            if (stylesDirty) {
                const layer = R.clear(filtered, w, h);
                R.foreground(layer, proxy, solid, s, w, h);
                stylesDirty = false;
            }
            subject.drawImage(filtered, 0, 0);
            subject.globalCompositeOperation = 'destination-in';
            R.source(subject, mask, s, w, h);
            subject.globalCompositeOperation = 'source-over';
        }
        const light = R.clear($('light'), w, h);
        if (!special && !drag) R.rim(light, $('subject'), s, w, h);
        $('back').hidden = special;
        $('original').hidden = !['before', 'compare'].includes(mode);
        $('original').style.clipPath =
            mode === 'compare' ? 'inset(0 ' + (100 - num('split')) + '% 0 0)' : 'none';
        guides();
    }
    let solid;
    function panel(tab) {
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
        tool = k;
        drag = null;
        box = null;
        path = [];
        $('cursor').hidden = true;
        if (['before', 'compare'].includes(v('view'))) $('view').value = 'result';
        $('toolHint').textContent = {
            brush: 'Paint to erase. Hold Alt to restore. Use [ and ] to resize.',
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
    for (const el of all('[data-style]')) {
        el.oninput = () => {
            if (!s || task) return;
            if (el.id === 'bg' && el.value === 'photo' && !s.photo) {
                el.value = s.bg;
                $('bgFile').click();
                return;
            }
            save(false, el.id);
            s[el.id] = el.type === 'range' ? Number(el.value) : el.value;
            if (el.id === 'rim' && s.rim === 'shadow') s.rimColor = '#142334';
            else if (el.id === 'rim' && s.rim !== 'none' && s.rimColor === '#142334') s.rimColor = '#1ce8b3';
            if (el.id === 'bgColor' && s.bg === 'transparent') s.bg = 'solid';
            if (el.closest('#background')) baseDirty = true;
            if (el.closest('#adjust') || el.id === 'look') stylesDirty = true;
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
    $('resetFx').onclick = () => {
        save();
        for (const e of all('#effects [data-style]')) s[e.id] = defaults[e.id];
        sync();
        schedule(true);
    };
    for (const hex of ['#ffffff', '#111921', '#e4e9ef', '#1d4e89', '#adebdc', '#f5b7ac', '#00ff00']) {
        const b = document.createElement('button');
        b.style.backgroundColor = hex;
        b.title = hex;
        b.setAttribute('aria-label', 'Background ' + hex);
        b.onclick = () => {
            save();
            s.bgColor = hex;
            s.bg = 'solid';
            sync();
            schedule(true);
        };
        $('swatches').append(b);
    }
    $('noBg').onclick = () => {
        save();
        s.bg = 'transparent';
        s.photo = null;
        $('bgFile').value = '';
        sync();
        schedule(true);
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
        maskOp((a) => a.fill(0), 'Mask cleared. Use Restore to paint the subject back.');
    $('resetMask').onclick = () => maskOp((a) => a.fill(255), 'Original visibility restored.');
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
        serial++;
        img?.close();
        img = mask = proxy = solid = file = sourcePixels = s = null;
        history.length = future.length = 0;
        box = drag = null;
        path = [];
        touches.clear();
        lastGroup = '';
        $('aiStatus').textContent = '';
        $('info').textContent = '';
        $('filename').value = 'cutout';
        $('cursor').hidden = true;
        for (const c of [...all('canvas:not(#recent canvas)'), filtered]) c.width = 1;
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
            s = { ...defaults, w, h, crop: [0, 0, w, h], angle: 0, flipX: false, flipY: false, photo: null };
            mask = R.canvas(w, h);
            const ctx = mask.getContext('2d', { willReadFrequently: true });
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, w, h);
            solid = R.canvas(w, h);
            solid.getContext('2d').drawImage(mask, 0, 0);
            if (previous) put(previous);
            $('info').textContent =
                f.name +
                ' · ' +
                img.width +
                ' × ' +
                img.height +
                ' px · ' +
                (f.size / 1048576).toFixed(2) +
                ' MiB';
            $('filename').value = (f.name.replace(/\.[^.]+$/, '').slice(0, 68) || 'photo') + '-cutout';
            $('resize').value = '0';
            $('view').value = 'result';
            $('action').value = 'erase';
            panel('mask');
            selectTool('brush');
            fit();
            schedule(true);
            note('Ready. Run AI or choose a manual selection tool.');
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
    for (const k of ['bgFile', 'maskFile'])
        $(k).onchange = async (e) => {
            const f = e.target.files[0];
            e.target.value = '';
            if (!f || !s || task) return;
            const key = serial;
            let image;
            try {
                image = await decode(f);
                if (key !== serial || task) return;
                if (k === 'bgFile') {
                    const photo = scaled(image, 2400);
                    save();
                    s.photo = photo;
                    s.bg = 'photo';
                    // Drop very old backdrop references to bound memory.
                    const seen = new Set([photo]);
                    for (let i = history.length - 1; i >= 0; i--) {
                        if (history[i].state.photo) seen.add(history[i].state.photo);
                        if (seen.size > 3) {
                            history.splice(0, i + 1);
                            break;
                        }
                    }
                    sync();
                    schedule(true);
                } else {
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
            value && ai ? 'Processing on device…' : 'Remove background with AI';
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
                const icon = scaled(proxy, 72);
                icon.getContext('2d').globalCompositeOperation = 'destination-in';
                icon.getContext('2d').drawImage(mask, 0, 0, icon.width, icon.height);
                recent.unshift({ file, icon, a: alpha() });
                if (recent.length > 6) recent.pop();
                recentUI();
                $('view').value = 'result';
                path = [];
                endAI('AI mask ready. Refine with Brush or hold Alt to restore.');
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
                .replace(/^\.+|\.+$/g, '') || 'cutout') +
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
            } else output = R.exportCanvas(img, mask, s, w, h, format, mode === 'pure');
            const blob = await new Promise((resolve) => output.toBlob(resolve, mime, num('quality') / 100));
            if (blob?.type !== mime) throw Error('Encoding failed. Try PNG or a smaller output.');
            if (mode === 'cloud') {
                if (!window.PZCCloudSave?.save)
                    throw Error('Cloud is unavailable. Download the image instead.');
                await window.PZCCloudSave.save([{ name, blob }], { folder: 'Tools/Background Remover' });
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
