// PhotoZone Graphy · MIT
(() => {
    'use strict';
    const root = document.querySelector('.pzc'),
        $ = (id) => root.querySelector('#' + id),
        all = (s) => root.querySelectorAll(s),
        num = (id) => Number($(id).value),
        v = (id) => $(id).value,
        put = (id, s) => ($(id).textContent = s);
    const { hex, describe, contrast, hsl, lab } = paletteEngine(),
        names = window.paletteNames;
    const rgb = (s) =>
        s
            .slice(1)
            .match(/../g)
            .map((x) => parseInt(x, 16));
    const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const say = (s) => put('status', s);
    function workerThread() {
        const engine = paletteEngine(),
            cache = new Map();
        let data, w, h, small, sw, sh;
        self.onmessage = ({ data: m }) => {
            const { id, type, edits, fx, rect, settings } = m;
            try {
                if (type === 'init') {
                    ({ data, w, h, small, sw, sh } = m);
                    return;
                }
                const full = () =>
                    edits.length ||
                    fx.brightness !== 0 ||
                    fx.contrast !== 100 ||
                    fx.saturation !== 100 ||
                    fx.temperature !== 0 ||
                    fx.levels !== 256 ||
                    fx.invert
                        ? engine.render(data, w, h, edits, fx).result
                        : data;
                if (type === 'analysis') {
                    const stats = engine.analyze(m.edited ? full() : data, w, rect, settings);
                    postMessage({ id, stats });
                    return;
                }
                if (type === 'export') {
                    let result = full();
                    if (result === data) result = data.slice();
                    postMessage({ id, result }, [result.buffer]);
                    return;
                }
                const reduced = edits.map((e) => {
                    const { x, y, w: rw, h: rh } = e.rect;
                    return {
                        ...e,
                        rect: {
                            x: Math.floor((x * sw) / w),
                            y: Math.floor((y * sh) / h),
                            w: Math.ceil(((x + rw) * sw) / w) - Math.floor((x * sw) / w),
                            h: Math.ceil(((y + rh) * sh) / h) - Math.floor((y * sh) / h),
                        },
                        seed: e.seed && {
                            x: Math.floor((e.seed.x * sw) / w),
                            y: Math.floor((e.seed.y * sh) / h),
                        },
                    };
                });
                const { result, matched } = engine.render(small, sw, sh, reduced, fx, m.mask, cache);
                postMessage({ id, result, matched }, [result.buffer]);
            } catch (e) {
                postMessage({ id, error: e.message });
            }
        };
    }
    const workerURL = URL.createObjectURL(
        new Blob([paletteEngine.toString(), '\n(', workerThread.toString(), ')()'], {
            type: 'text/javascript',
        }),
    );
    let worker,
        pending = new Map(),
        serial = 0,
        generation = 0,
        revision = 0,
        analysis = 0,
        loading = 0;
    function request(type, params) {
        return new Promise((resolve, reject) => {
            const id = ++serial;
            pending.set(id, { resolve, reject });
            worker.postMessage({ id, type, ...params });
        });
    }
    function stop() {
        worker?.terminate();
        worker = null;
        generation++;
        analysis++;
        revision++;
        for (const p of pending.values()) p.reject(Error('Image closed'));
        pending.clear();
    }
    let w,
        h,
        sw,
        sh,
        data,
        small,
        rect,
        stats,
        selected,
        seed,
        draft,
        history = [],
        future = [],
        mode = 'region',
        view = 'edit',
        edited = false,
        filename,
        drag,
        timer,
        drawing = false;
    const whole = () => ({ x: 0, y: 0, w, h });
    const effects = ['brightness', 'contrast', 'saturation', 'temperature', 'levels'];
    function fx() {
        return { ...Object.fromEntries(effects.map((k) => [k, num(k)])), invert: $('invert').checked };
    }
    const params = () => ({ edits: draft ? [...history, draft] : history.slice(), fx: fx() });
    function sync() {
        for (const el of all('input[type=range]')) el.previousElementSibling.textContent = el.value;
        $('undo').disabled = !history.length && !draft;
        $('redo').disabled = !future.length;
        $('apply').disabled = $('discard').disabled = !draft;
        $('mask').disabled = !draft && !history.length;
        $('original').setAttribute('aria-pressed', view === 'original');
        $('mask').setAttribute('aria-pressed', view === 'mask');
        put('original', view === 'original' ? 'Show edits' : 'Show original');
    }
    function pixels(d) {
        $('photo')
            .getContext('2d')
            .putImageData(new ImageData(d, sw, sh), 0, 0);
    }
    function refresh(changed = true) {
        if (edited && changed) {
            edited = false;
            seed = null;
            overlay();
            extract();
        }
        if (!draft && !history.length && view === 'mask') view = 'edit';
        sync();
        revision++;
        clearTimeout(timer);
        if (!data) return;
        if (view === 'original') {
            pixels(small);
            return;
        }
        if (!drawing) timer = setTimeout(draw, 25);
    }
    async function draw() {
        if (!data || view === 'original') return;
        const gen = generation,
            id = revision;
        drawing = true;
        try {
            const { result, matched } = await request('preview', { ...params(), mask: view === 'mask' });
            if (gen === generation && view !== 'original') {
                pixels(result);
                put(
                    'matches',
                    draft || history.length
                        ? ((100 * matched) / (sw * sh)).toFixed(2) +
                              '% of preview pixels matched · ' +
                              history.length +
                              ' applied changes'
                        : '',
                );
            }
        } catch (e) {
            if (gen === generation) say(e.message);
        } finally {
            if (gen === generation) {
                drawing = false;
                if (id !== revision && view !== 'original') timer = setTimeout(draw, 10);
            }
        }
    }
    async function extract() {
        $('bits').disabled = v('mode') === 'exact';
        $('exactNote').hidden = !$('bits').disabled;
        if (!data) return;
        let id = ++analysis;
        stats = null;
        for (const k of ['band', 'swatches', 'charts', 'stats', 'caption', 'bucket']) $(k).replaceChildren();
        put('area', 'Analyzing…');
        try {
            const response = await request('analysis', {
                ...params(),
                edited,
                rect,
                settings: { count: num('count'), alpha: num('alpha'), mode: v('mode'), bits: num('bits') },
            });
            if (id !== analysis) return;
            stats = response.stats;
            put(
                'area',
                (edited ? 'Edited' : 'Original') +
                    ' · ' +
                    rect.w +
                    ' × ' +
                    rect.h +
                    ' at ' +
                    rect.x +
                    ', ' +
                    rect.y,
            );
            showColors();
            charts();
            if (!stats.total) {
                if (!seed && !draft) {
                    selected = null;
                    for (const id of ['codes', 'family', 'chip', 'score', 'from']) $(id).replaceChildren();
                    for (const id of ['chip', 'from', 'contrastSample']) $(id).removeAttribute('style');
                }
                put('caption', 'No eligible pixels. Expand the area or lower minimum alpha.');
                return;
            }
            if (!draft && (!seed || edited)) inspect(stats.colors[0].rgb);
        } catch (e) {
            if (id === analysis) say('Analysis failed. Try a smaller image. ' + e.message);
        }
    }
    function colors() {
        return [...(stats?.colors || [])].sort((a, b) => {
            switch (v('sort')) {
                case 'light':
                    return lab(a.rgb)[0] - lab(b.rgb)[0];
                case 'hue':
                    return hsl(...a.rgb)[0] - hsl(...b.rgb)[0];
                case 'sat':
                    return hsl(...b.rgb)[1] - hsl(...a.rgb)[1];
                default:
                    return b.share - a.share;
            }
        });
    }
    function button(parent, label, action, bg) {
        const b = document.createElement('button');
        b.textContent = label;
        b.onclick = action;
        if (bg) {
            b.style.backgroundColor = bg;
            b.style.color = contrast(rgb(bg), [0, 0, 0]) > 4.58 ? '#000' : '#fff';
        }
        $(parent).append(b);
        return b;
    }
    function showColors() {
        $('swatches').replaceChildren();
        $('band').replaceChildren();
        if (!stats) return;
        for (const item of colors()) {
            const c = describe(item.rgb, names);
            const pick = () => {
                if (edited) {
                    inspect(item.rgb);
                    say(
                        'Edited swatch selected for inspection. Analyze original to choose a replacement source.',
                    );
                    return;
                }
                cancel();
                seed = null;
                overlay();
                $('scope').value = 'area';
                inspect(item.rgb);
                tab(1);
                say('Choose a replacement color or select Recolor this.');
            };
            const strip = button('band', '', pick, c.HEX);
            strip.style.flex = item.share + ' 1 0';
            strip.title = c.HEX + ' · ' + c.name + ' · ' + (item.share * 100).toFixed(2) + '%';
            strip.setAttribute('aria-label', c.HEX);
            const b = button('swatches', '', pick);
            b.dataset.hex = c.HEX;
            const face = document.createElement('span');
            face.style.backgroundColor = c.HEX;
            const title = document.createElement('b');
            title.textContent = c.HEX;
            const detail = document.createElement('span');
            detail.textContent = c.name + ' · ' + (item.share * 100).toFixed(2) + '%';
            b.append(face, title, detail);
            b.title = item.pixels.toLocaleString() + ' pixels';
        }
        put(
            'caption',
            stats.exact
                ? 'Top exact RGB values by eligible pixel count. Bar widths are relative to displayed colors.'
                : 'Swatches show representative source pixels and cluster coverage. Click one to inspect or replace it.',
        );
        highlight();
    }
    function highlight() {
        for (const b of all('[data-hex]'))
            b.setAttribute('aria-pressed', !!selected && b.dataset.hex === hex(selected));
    }
    function inspect(c) {
        selected = c;
        highlight();
        const info = describe(c, names);
        put(
            'chip',
            info.name +
                ' · ' +
                (info.delta ? 'nearest CSS match · ΔE OK ' + info.delta.toFixed(4) : 'exact CSS match'),
        );
        $('chip').style.backgroundColor = info.HEX;
        $('chip').style.color = contrast(c, [0, 0, 0]) > 4.58 ? 'black' : 'white';
        put('from', info.HEX);
        $('from').style.borderLeft = '18px solid ' + info.HEX;
        $('codes').replaceChildren();
        for (const [key, value] of Object.entries(info).slice(0, 7))
            button('codes', key + '   ' + value, () => copy(value));
        put('score', '');
        score();
        family();
    }
    function score() {
        if (!selected) return;
        const ratio = contrast(selected, rgb(v('bg')));
        $('contrastSample').style.cssText = 'background:' + v('bg') + ';color:' + hex(selected);
        const grade = (aa, aaa) => (ratio >= aaa ? 'AAA' : ratio >= aa ? 'AA' : 'Fail');
        put(
            'score',
            ratio.toFixed(3) +
                ':1 · Normal text ' +
                grade(4.5, 7) +
                ' · Large text ' +
                grade(3, 4.5) +
                ' · Relative luminance ' +
                describe(selected, names).luminance.toFixed(4),
        );
    }
    function family() {
        $('family').replaceChildren();
        if (!selected) return;
        const [h, s, l] = hsl(...selected),
            i = $('harmony').selectedIndex;
        const angles = [
            [0, 180],
            [-30, 0, 30],
            [0, 120, 240],
            [0, 150, 210],
            [0, 90, 180, 270],
        ][i];
        const ctx = canvas(1, 1).getContext('2d', { willReadFrequently: true });
        for (const n of angles || [0.15, 0.3, 0.45, 0.6, 0.75]) {
            let color;
            if (angles) {
                ctx.fillStyle = 'hsl(' + (h + n) + ' ' + s * 100 + '% ' + l * 100 + '%)';
                ctx.fillRect(0, 0, 1, 1);
                color = hex([...ctx.getImageData(0, 0, 1, 1).data]);
            } else color = hex(selected.map((c) => c * (1 - n) + (i === 5 ? 255 : 0) * n));
            button(
                'family',
                color,
                () => {
                    tab(1);
                    $('to').value = color;
                    replace();
                },
                color,
            );
        }
    }
    function charts() {
        $('charts').replaceChildren();
        if (!stats) return;
        put(
            'stats',
            stats.total.toLocaleString() +
                ' eligible pixels · ' +
                (rect.w * rect.h - stats.total).toLocaleString() +
                ' excluded · ' +
                stats.unique.toLocaleString() +
                ' unique RGB colors · ' +
                (stats.exact ? '' : stats.bins.toLocaleString() + ' occupied RGB bins · ') +
                stats.neutral.toLocaleString() +
                ' neutral pixels' +
                (stats.total ? ' · Alpha-weighted mean ' + hex(stats.average) : ''),
        );
        put('bucket', 'Point to a bin for its pixel count.');
        stats.hist.forEach((arr, i) => {
            const title = ['Red', 'Green', 'Blue', 'Luma · sRGB', 'Hue · excludes neutrals', 'Opacity'][i],
                box = document.createElement('div'),
                c = canvas(512, 160),
                ctx = c.getContext('2d'),
                scale = (x) => ($('log').checked ? Math.log1p(x) : x),
                max = scale(Math.max(...arr)) || 1;
            box.textContent = title;
            box.append(c);
            const summary = document.createElement('small'),
                total = arr.reduce((s, n) => s + n, 0);
            if (total) {
                const peak = arr.indexOf(Math.max(...arr));
                let median = 0,
                    s = 0;
                while (s + arr[median] < total / 2) s += arr[median++];
                summary.textContent =
                    i === 4
                        ? 'Peak ' + peak * 5 + '–' + (peak + 1) * 5 + '°'
                        : 'Mean ' +
                          (arr.reduce((s, n, k) => s + n * k, 0) / total).toFixed(1) +
                          ' · Median ' +
                          median +
                          ' · Peak ' +
                          peak;
            } else summary.textContent = 'No samples';
            box.append(summary);
            $('charts').append(box);
            arr.forEach((n, j) => {
                ctx.fillStyle = [
                    '#cc3941',
                    '#008462',
                    '#3265cd',
                    '#495664',
                    'hsl(' + j * 5 + ' 72% 45%)',
                    '#8750bf',
                ][i];
                ctx.fillRect(
                    (j * 512) / arr.length,
                    160,
                    Math.ceil(512 / arr.length),
                    (-scale(n) * 157) / max,
                );
            });
            c.onpointermove = (e) => {
                const k = Math.max(
                    0,
                    Math.min(arr.length - 1, Math.floor((e.offsetX / c.clientWidth) * arr.length)),
                );
                put(
                    'bucket',
                    title +
                        ' · ' +
                        (i === 4 ? k * 5 + '–' + (k + 1) * 5 + '°' : k) +
                        ' · ' +
                        arr[k].toLocaleString() +
                        ' pixels',
                );
            };
        });
    }
    function tab(i) {
        ['extract', 'recolor', 'effects'].forEach((k, n) => {
            $(k).hidden = n !== i;
            all('[data-tab]')[n].setAttribute('aria-pressed', n === i);
        });
    }
    function cancel() {
        draft = null;
        view = 'edit';
        refresh();
    }
    function replace() {
        if (!selected) return say('Choose a visible source color first.');
        if (edited) {
            say('Choose a source from the original image to replace a color.');
            return;
        }
        if (v('scope') === 'seed' && !seed) {
            tool('wand');
            say('Click a pixel to start a connected selection.');
            return;
        }
        $('custom').value = v('to').toUpperCase();
        draft = {
            from: selected,
            to: rgb(v('to')),
            rect: v('scope') === 'all' ? whole() : rect,
            seed: v('scope') === 'seed' ? seed : null,
            style: v('style'),
            amount: num('amount'),
            softness: num('softness'),
            tolerance: num('tolerance'),
        };
        if (view === 'original') view = 'edit';
        refresh();
    }
    function tool(t) {
        mode = t;
        for (const k of ['region', 'pick', 'wand', 'pan']) $(k).setAttribute('aria-pressed', k === t);
        photo.style.cursor = t === 'pan' ? 'grab' : 'crosshair';
        put(
            'hint',
            t === 'pan'
                ? 'Drag to move around a zoomed image.'
                : t === 'region'
                  ? 'Drag a rectangle to analyze it. Click once to read an original pixel.'
                  : t === 'pick'
                    ? 'Click to inspect an original pixel. Set the sample size under Sampling options.'
                    : 'Click inside an object. Only touching, similar pixels in the selection are matched.',
        );
    }
    function overlay() {
        const full = rect.w === w && rect.h === h;
        $('box').hidden = full;
        $('box').style.cssText =
            'left:' +
            (rect.x * 100) / w +
            '%;top:' +
            (rect.y * 100) / h +
            '%;width:' +
            (rect.w * 100) / w +
            '%;height:' +
            (rect.h * 100) / h +
            '%';
        $('marker').hidden = !seed;
        if (seed)
            $('marker').style.cssText =
                'left:' + ((seed.x + 0.5) * 100) / w + '%;top:' + ((seed.y + 0.5) * 100) / h + '%';
    }
    function point(e) {
        const r = $('photo').getBoundingClientRect();
        return {
            x: Math.max(0, Math.min(w - 1, Math.floor(((e.clientX - r.left) * w) / r.width))),
            y: Math.max(0, Math.min(h - 1, Math.floor(((e.clientY - r.top) * h) / r.height))),
        };
    }
    function sample({ x, y }, r) {
        let sum = [0, 0, 0],
            weight = 0;
        for (let j = Math.max(y - r, 0); j <= Math.min(y + r, h - 1); j++)
            for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) {
                const k = (j * w + i) * 4,
                    a = data[k + 3];
                weight += a;
                for (let c = 0; c < 3; c++) sum[c] += data[k + c] * a;
            }
        return weight ? sum.map((v) => Math.round(v / weight)) : null;
    }
    function bounds(a, b) {
        return {
            x: Math.min(a.x, b.x),
            y: Math.min(a.y, b.y),
            w: Math.abs(a.x - b.x) + 1,
            h: Math.abs(a.y - b.y) + 1,
        };
    }
    const photo = $('photo');
    photo.onpointerdown = (e) => {
        if (!data || !e.isPrimary || e.button) return;
        photo.setPointerCapture(e.pointerId);
        drag = {
            a: point(e),
            old: rect,
            left: $('viewport').scrollLeft + e.clientX,
            top: $('viewport').scrollTop + e.clientY,
        };
    };
    photo.onpointermove = (e) => {
        if (!data || !e.isPrimary) return;
        if (mode === 'pan' && drag) {
            $('viewport').scrollLeft = drag.left - e.clientX;
            $('viewport').scrollTop = drag.top - e.clientY;
            return;
        }
        const p = point(e),
            color = sample(p, 0);
        put(
            'pixel',
            p.x +
                ', ' +
                p.y +
                ' · ' +
                (color ? hex(color) : 'Transparent') +
                ' · α ' +
                data[(p.y * w + p.x) * 4 + 3],
        );
        if (drag && mode === 'region') {
            rect = bounds(drag.a, p);
            overlay();
        }
    };
    photo.onpointercancel = () => {
        if (drag) {
            rect = drag.old;
            drag = null;
            overlay();
        }
    };
    photo.onpointerup = (e) => {
        if (!drag || !e.isPrimary) return;
        if (mode === 'pan') {
            drag = null;
            return;
        }
        const p = point(e),
            area = bounds(drag.a, p);
        rect = drag.old;
        drag = null;
        seed = null;
        cancel();
        edited = false;
        if (mode === 'region' && (area.w > 1 || area.h > 1)) {
            rect = area;
            overlay();
            extract();
            tab(0);
            say('Selection updated.');
            return;
        }
        if (
            mode === 'wand' &&
            (p.x < rect.x || p.y < rect.y || p.x >= rect.x + rect.w || p.y >= rect.y + rect.h)
        ) {
            overlay();
            say('Click inside the selection or choose Whole image.');
            return;
        }
        const color = sample(p, mode === 'wand' ? 0 : num('radius'));
        if (!color) {
            overlay();
            say('Transparent pixel. Pick a visible color.');
            return;
        }
        seed = p;
        overlay();
        inspect(color);
        $('scope').value = mode === 'wand' ? 'seed' : 'area';
        say('Original sample ' + hex(color) + ' at ' + p.x + ', ' + p.y);
        tab(1);
        if (mode === 'wand') replace();
    };
    function clear() {
        stop();
        loading++;
        clearTimeout(timer);
        drawing = false;
        drag = null;
        data = small = stats = selected = seed = draft = null;
        history = [];
        future = [];
        view = 'edit';
        edited = false;
        for (const key of [
            'area',
            'filename',
            'dimensions',
            'status',
            'codes',
            'family',
            'swatches',
            'band',
            'matches',
            'from',
            'score',
            'stats',
            'caption',
            'charts',
            'chip',
            'bucket',
            'saveStatus',
        ])
            $(key).replaceChildren();
        $('chip').removeAttribute('style');
        $('contrastSample').removeAttribute('style');
        $('from').removeAttribute('style');
        photo.width = photo.height = 1;
        $('box').hidden = $('marker').hidden = true;
        $('viewport').hidden = true;
        $('zoom').value = 1;
        $('frame').style.width = '100%';
        $('scope').value = 'area';
        put('pixel', 'Drop or paste an image');
        sync();
        tab(0);
        tool('region');
    }
    function start(img, name) {
        const width = img.width,
            height = img.height;
        if (!width || !height || width * height > 16000000 || Math.max(width, height) > 16384)
            throw Error('Choose an image up to 16 megapixels and 16,384 px per side.');
        const scale = Math.min(1, 1280 / Math.max(width, height)),
            c = canvas(width, height),
            ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const original = ctx.getImageData(0, 0, width, height).data;
        clear();
        w = width;
        h = height;
        rect = whole();
        data = original;
        sw = photo.width = Math.max(1, Math.round(w * scale));
        sh = photo.height = Math.max(1, Math.round(h * scale));
        photo.getContext('2d').drawImage(img, 0, 0, sw, sh);
        small = photo.getContext('2d').getImageData(0, 0, sw, sh).data;
        filename = name.replace(/\.[^.]+$/, '');
        put('filename', name);
        put('dimensions', w + ' × ' + h + ' px');
        $('viewport').hidden = false;
        fit();
        overlay();
        preset('Natural', false);
        worker = new Worker(workerURL);
        worker.onmessage = ({ data: m }) => {
            const task = pending.get(m.id);
            if (!task) return;
            pending.delete(m.id);
            if (m.error) task.reject(Error(m.error));
            else task.resolve(m);
        };
        worker.onerror = () => {
            stop();
            say('Processing blocked. Check worker permissions and reopen the image.');
        };
        worker.postMessage({ type: 'init', data, w, h, small, sw, sh });
        say(
            'Processing locally · ' +
                (sw === w ? 'Full-size preview' : 'Scaled preview · exports use original dimensions'),
        );
        extract();
    }
    async function open(file) {
        if (!file) return;
        const ticket = ++loading;
        try {
            if (!/^image\/(jpeg|png|webp|avif|gif|bmp)$/.test(file.type))
                throw Error('Use a JPEG, PNG, WebP, AVIF, GIF or BMP image.');
            say('Decoding…');
            const img = await createImageBitmap(file);
            try {
                if (ticket === loading) start(img, file.name);
            } finally {
                img.close();
            }
        } catch (e) {
            say(e.message);
        }
    }
    function demo() {
        const c = canvas(1100, 660),
            g = c.getContext('2d');
        function shape(fill, pts) {
            g.fillStyle = fill;
            g.beginPath();
            pts.forEach(([x, y]) => g.lineTo(x, y));
            g.closePath();
            g.fill();
        }
        function circle(x, y, r, color) {
            g.fillStyle = color;
            g.beginPath();
            g.arc(x, y, r, 0, Math.PI * 2);
            g.fill();
        }
        g.fillStyle = '#9fcdd4';
        g.fillRect(0, 0, 1100, 660);
        circle(755, 205, 127, '#ffdb82');
        shape('#447c92', [
            [0, 375],
            [250, 165],
            [390, 300],
            [483, 246],
            [645, 375],
            [1100, 270],
            [1100, 660],
            [0, 660],
        ]);
        shape('#1e495c', [
            [0, 224],
            [314, 413],
            [642, 413],
            [1100, 190],
            [1100, 660],
            [0, 660],
        ]);
        g.fillStyle = '#278b94';
        g.fillRect(0, 397, 1100, 263);
        for (let i = 0; i < 15; i++) {
            g.fillStyle = '#9fcdd4';
            g.fillRect(740 + Math.sin(i * 12) * 58 - i * 6, 410 + i * 14, 95 + i * 6, 4);
        }
        shape('#142d41', [
            [0, 443],
            [585, 660],
            [0, 660],
        ]);
        shape('#ee583e', [
            [1100, 446],
            [484, 660],
            [1100, 660],
        ]);
        shape('#ffdb82', [
            [357, 448],
            [475, 239],
            [475, 448],
        ]);
        shape('#ee583e', [
            [482, 448],
            [482, 294],
            [562, 448],
        ]);
        shape('#142d41', [
            [342, 458],
            [579, 458],
            [540, 486],
            [383, 486],
        ]);
        start(c, 'Harbor · sample.png');
    }
    function preset(name, live = true) {
        const values = {
            Natural: [0, 100, 100, 0, 256],
            Mono: [0, 108, 0, 0, 256],
            Fade: [16, 78, 74, 4, 256],
            Vivid: [0, 116, 152, 0, 256],
            Warm: [4, 105, 102, 24, 256],
            Cool: [0, 102, 97, -24, 256],
            Poster: [0, 115, 138, 0, 5],
            Negative: [0, 100, 100, 0, 256],
        }[name];
        effects.forEach((k, i) => ($(k).value = values[i]));
        $('invert').checked = name === 'Negative';
        view = 'edit';
        if (live) refresh();
        else sync();
    }
    async function copy(s) {
        try {
            await navigator.clipboard.writeText(s);
            say('Copied ' + s);
        } catch {
            window.prompt('Copy this value', s);
        }
    }
    function download(blob, name) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    function encode(c, type) {
        return new Promise((resolve, reject) =>
            c.toBlob(
                (blob) => (blob ? resolve(blob) : reject(Error('Encoding failed'))),
                type,
                num('quality') / 100,
            ),
        );
    }
    async function save(cloud) {
        if (!worker) return say('Open an image first.');
        const gen = generation,
            type = 'image/' + v('format').toLowerCase();
        $('save').disabled = true;
        if ($('cloud')) $('cloud').disabled = true;
        put('saveStatus', 'Rendering original dimensions…');
        try {
            const { result } = await request('export', params());
            const c = canvas(w, h),
                g = c.getContext('2d');
            g.putImageData(new ImageData(result, w, h), 0, 0);
            if (type === 'image/jpeg') {
                g.globalCompositeOperation = 'destination-over';
                g.fillStyle = 'white';
                g.fillRect(0, 0, w, h);
            }
            const blob = await encode(c, type);
            if (generation !== gen) return;
            if (blob.type !== type) throw Error('Format unsupported. Try PNG.');
            const name = filename + '-recolored.' + type.split('/')[1];
            if (cloud) {
                if (!window.PZCCloudSave?.save) throw Error('Cloud unavailable. Download the image instead.');
                await window.PZCCloudSave.save([{ name, blob }], { folder: 'Tools/Color Palette Extractor' });
            } else download(blob, name);
            put('saveStatus', w + ' × ' + h + ' · ' + blob.size.toLocaleString() + ' bytes');
        } catch (e) {
            if (gen === generation) put('saveStatus', e.message);
        } finally {
            $('save').disabled = false;
            if ($('cloud')) $('cloud').disabled = false;
        }
    }
    async function exportPalette() {
        if (!stats?.total) return say('No colors to export.');
        const rows = colors().map(({ rgb, pixels, share }) => ({ ...describe(rgb, names), pixels, share })),
            list = rows.map((c) => c.HEX),
            type = v('export'),
            name = filename + '-palette.';
        let content,
            ext = type.toLowerCase();
        switch (type) {
            case 'PNG': {
                const c = canvas(240 * Math.min(5, list.length), 180 * Math.ceil(list.length / 5)),
                    g = c.getContext('2d');
                rows.forEach((r, i) => {
                    const x = (i % 5) * 240,
                        y = Math.floor(i / 5) * 180;
                    g.fillStyle = r.HEX;
                    g.fillRect(x, y, 240, 180);
                    g.fillStyle = contrast(rgb(r.HEX), [0, 0, 0]) > 4.58 ? 'black' : 'white';
                    g.font = 'bold 24px monospace';
                    g.fillText(r.HEX, x + 14, y + 130);
                    g.font = '16px sans-serif';
                    g.fillText(r.name, x + 14, y + 156);
                });
                return download(await encode(c, 'image/png'), name + 'png');
            }
            case 'SVG':
                content =
                    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
                    list.length * 100 +
                    '" height="120">' +
                    list
                        .map(
                            (c, i) => '<rect x="' + i * 100 + '" width="100" height="120" fill="' + c + '"/>',
                        )
                        .join('') +
                    '</svg>';
                break;
            case 'CSS':
                content =
                    ':root {\n' +
                    list.map((c, i) => '  --color-' + (i + 1) + ': ' + c + ';').join('\n') +
                    '\n}';
                break;
            case 'JSON':
                content = JSON.stringify({ rect, edited, total: stats.total, colors: rows }, null, 2);
                break;
            case 'Tailwind':
                ext = 'css';
                content =
                    '@theme {\n' +
                    list.map((c, i) => '  --color-palette-' + (i + 1) + ': ' + c + ';').join('\n') +
                    '\n}';
                break;
            case 'GPL':
                content =
                    'GIMP Palette\nName: PhotoZone\n#\n' +
                    rows.map((r) => rgb(r.HEX).join(' ') + ' ' + r.name).join('\n');
                break;
            case 'CSV':
                content = [
                    Object.keys(rows[0]).join(','),
                    ...rows.map((r) =>
                        Object.values(r)
                            .map((v) => '"' + v + '"')
                            .join(','),
                    ),
                ].join('\n');
        }
        download(new Blob([content], { type: 'text/plain' }), name + ext);
    }
    $('open').onclick = () => $('file').click();
    $('file').onchange = (e) => {
        open(e.target.files[0]);
        e.target.value = '';
    };
    root.ondragover = (e) => e.preventDefault();
    root.ondrop = (e) => {
        e.preventDefault();
        open(e.dataTransfer.files[0]);
    };
    document.addEventListener('paste', (e) => {
        if (e.clipboardData.files[0]?.type.startsWith('image/')) open(e.clipboardData.files[0]);
    });
    $('clear').onclick = clear;
    $('demo').onclick = demo;
    for (const id of ['pick', 'wand', 'region', 'pan']) $(id).onclick = () => tool(id);
    $('whole').onclick = () => {
        if (!data) return;
        seed = null;
        rect = whole();
        $('scope').value = 'area';
        cancel();
        overlay();
        extract();
        tool('region');
    };
    function fit() {
        if (!data) return;
        const width = Math.min($('viewport').clientWidth, (innerHeight * 0.62 * sw) / sh);
        $('frame').style.width = Math.max(1, Math.floor(width * num('zoom'))) + 'px';
    }
    new ResizeObserver(fit).observe($('viewport'));
    $('zoom').onchange = fit;
    for (const b of all('[data-tab]')) b.onclick = () => tab(+b.dataset.tab);
    for (const b of all('[data-fx]')) b.onclick = () => preset(b.dataset.fx);
    root.addEventListener('input', sync);
    for (const id of ['bits', 'alpha', 'mode', 'count']) $(id).onchange = extract;
    $('sort').onchange = showColors;
    $('analyze').onclick = () => {
        edited = true;
        extract();
    };
    $('source').onclick = () => {
        edited = false;
        seed = null;
        overlay();
        extract();
    };
    $('bg').oninput = score;
    $('black').onclick = () => {
        $('bg').value = '#000000';
        score();
    };
    $('white').onclick = () => {
        $('bg').value = '#ffffff';
        score();
    };
    $('harmony').onchange = family;
    $('replace').onclick = () => {
        tab(1);
        replace();
        $('recolor').scrollIntoView({ block: 'center' });
    };
    for (const id of ['to', 'scope', 'style', 'amount', 'softness', 'tolerance']) $(id).oninput = replace;
    $('custom').oninput = () => {
        const s = v('custom');
        if (/^#?[\da-f]{6}$/i.test(s)) {
            $('to').value = '#' + s.replace('#', '');
            replace();
        }
    };
    $('preview').onclick = replace;
    $('discard').onclick = cancel;
    $('apply').onclick = () => {
        if (draft) {
            history.push(draft);
            future = [];
            cancel();
            say('Replacement applied. Pick another source color to continue.');
        }
    };
    $('undo').onclick = () => {
        if (draft) cancel();
        else if (history.length) {
            future.push(history.pop());
            cancel();
        }
    };
    $('redo').onclick = () => {
        if (future.length) {
            history.push(future.pop());
            cancel();
        }
    };
    $('reset').onclick = () => {
        draft = null;
        history = [];
        future = [];
        preset('Natural');
    };
    $('original').onclick = () => {
        view = view === 'original' ? 'edit' : 'original';
        refresh(false);
    };
    $('mask').onclick = () => {
        view = view === 'mask' ? 'edit' : 'mask';
        refresh(false);
    };
    $('effects').oninput = () => {
        view = 'edit';
        refresh();
    };
    $('log').onchange = charts;
    $('format').onchange = () => ($('qualityBox').hidden = v('format') === 'PNG');
    $('save').onclick = () => save(false);
    if ($('cloud')) $('cloud').onclick = () => save(true);
    $('paletteSave').onclick = exportPalette;
    $('copy').onclick = () => {
        if (stats?.total)
            copy(
                colors()
                    .map((c) => hex(c.rgb))
                    .join(', '),
            );
    };
    $('histSave').onclick = () => {
        if (stats)
            download(
                new Blob([
                    'channel,bin,pixels\n' +
                        stats.hist
                            .map((a, i) =>
                                Array.from(
                                    a,
                                    (n, k) =>
                                        ['red', 'green', 'blue', 'luma', 'hueDegrees', 'alpha'][i] +
                                        ',' +
                                        (i === 4 ? k * 5 : k) +
                                        ',' +
                                        n,
                                ).join('\n'),
                            )
                            .join('\n'),
                ]),
                filename + '-histograms.csv',
            );
    };
    demo();
})();
