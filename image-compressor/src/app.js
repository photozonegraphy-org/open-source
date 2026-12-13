(() => {
    'use strict';
    const root = document.querySelector('#compressor');
    const $ = (id) => root.querySelector('#' + id);
    const engine = window.PhotoZoneCompressor;
    const files = [];
    let dirty = false,
        saving = false,
        revision = 0,
        sliderPending = false,
        liveJob = null,
        active,
        source,
        format = 'jpeg',
        result,
        url,
        job,
        timer,
        cropping = false,
        region,
        zoom = 1,
        pan = [0, 0],
        drag,
        loading = false;
    const status = (text) => ($('message').textContent = text);
    const bytes = (n) =>
        n >= 1e6 ? (n / 1e6).toFixed(2) + ' MB' : n >= 1000 ? (n / 1000).toFixed(1) + ' KB' : n + ' B';
    const val = (id) => $(id).value;
    const number = (id) => Number(val(id));
    const choices = {
        web: ['webp', 80, 1600],
        portfolio: ['jpeg', 92, 2560],
        small: ['jpeg', 85, 0, 500],
        form: ['jpeg', 85, 0, 100],
        thumb: ['webp', 76, 400],
        archive: ['png', 100, 0],
    };
    const ranges = {
        brightness: 100,
        contrast: 100,
        saturation: 100,
        hue: 180,
        temperature: 100,
        tint: 100,
        exposure: 30,
        fade: 60,
        sharpness: 10,
    };
    for (const [name, max] of Object.entries(ranges)) {
        const label = document.createElement('label');
        label.innerHTML =
            '<span>' +
            name[0].toUpperCase() +
            name.slice(1) +
            ' <output for="' +
            name +
            '"></output></span><input type="range" id="' +
            name +
            '" min="' +
            (['sharpness', 'fade'].includes(name) ? 0 : -max) +
            '" max="' +
            max +
            '" value="0">';
        $('adjustments').append(label);
    }
    for (const key of Object.keys(engine.looks))
        $('look').add(new Option(key[0].toUpperCase() + key.slice(1), key));
    function panel(name) {
        for (const btn of root.querySelectorAll('[data-panel]')) {
            const selected = btn.dataset.panel === name;
            btn.setAttribute('aria-pressed', selected);
            $(btn.dataset.panel).hidden = !selected;
        }
        if (name === 'color' && number('split') === 100) syncSplit(0);
        if (cropping && name !== 'geometry') endCrop(false);
    }
    for (const btn of root.querySelectorAll('[data-panel]')) btn.onclick = () => panel(btn.dataset.panel);
    for (const btn of root.querySelectorAll('[data-format]'))
        btn.onclick = () => {
            format = btn.dataset.format;
            changed();
        };
    function outputName(file, ext = format) {
        const pattern = val('naming') === 'custom' ? val('pattern') : val('naming');
        return engine.outputName(file.file.name, ext, pattern, files.indexOf(file));
    }
    const history = [],
        future = [];
    let baseline, group;
    function snapshot() {
        const values = { format, crop: active?.crop };
        for (const id of presetFields) values[id] = $(id).type === 'checkbox' ? $(id).checked : val(id);
        return JSON.stringify(values);
    }
    function record(key) {
        const next = snapshot();
        if (next === baseline) return;
        if (baseline && (!key || group !== key)) {
            history.push(baseline);
            if (history.length > 40) history.shift();
        }
        group = key;
        baseline = next;
        future.length = 0;
    }
    function restore(from, to) {
        if (!from.length || cropping) return;
        to.push(baseline);
        group = null;
        baseline = from.pop();
        const values = JSON.parse(baseline);
        format = values.format;
        if (active) active.crop = values.crop;
        for (const id of presetFields) $(id)[$(id).type === 'checkbox' ? 'checked' : 'value'] = values[id];
        changed();
    }
    $('undo').onclick = () => restore(history, future);
    $('redo').onclick = () => restore(future, history);
    $('options').onchange = () => {
        group = null;
    };
    function controls() {
        $('undo').disabled = !history.length || cropping || $('queue').inert;
        $('redo').disabled = !future.length || cropping || $('queue').inert;
        const limited = val('mode') !== 'quality',
            percent = val('mode') === 'percent';
        $('qualityBox').hidden = format === 'png';
        $('matte').hidden = format !== 'jpeg';
        $('limit').hidden = $('shrinkLabel').hidden = !limited;
        $('units').hidden = percent;
        $('targetLabel').textContent = percent ? 'Reduce by (%)' : 'Maximum size';
        $('patternLabel').hidden = val('naming') !== 'custom';
        $('example').textContent = active ? outputName(active) : '';
        for (const btn of root.querySelectorAll('[data-format]'))
            btn.setAttribute('aria-pressed', btn.dataset.format === format);
        for (const out of root.querySelectorAll('output')) {
            const id = out.getAttribute('for');
            out.value = id === 'exposure' ? (number(id) / 10).toFixed(1) + ' EV' : val(id);
        }
        $('reset').disabled = $('inspect').disabled = $('live').disabled = $('queue').inert;
        $('run').disabled = !source || loading || cropping || !!job;
        $('batch').disabled = !files.length || loading || cropping || !!job;
        $('clear').disabled = !files.length || loading || $('queue').inert;
        $('stop').hidden = !job;
        $('download').disabled = $('inspect').disabled = dirty || !!job;
        $('cloud').disabled = dirty || !!job || saving;
        $('cloud').hidden = !root.hasAttribute('data-cloud');
        $('customRatio').hidden = val('ratio') !== 'custom';
        $('cropFields').hidden = $('cropBar').hidden = !cropping;
        $('quickCrop').hidden = cropping;
        $('crop').disabled = $('quickCrop').disabled = $('uncrop').disabled = !source || $('queue').inert;
        $('downloads').hidden = !result;
        $('stats').hidden = !result;
        $('compare').hidden = !result;
        syncSplit();
        $('after').hidden = !result;
        $('region').hidden = $('cropHelp').hidden = !cropping;
        $('crop').textContent = cropping ? 'Apply crop' : 'Crop original';
    }
    function options(item) {
        const percent = val('mode') === 'percent';
        let target = 0;
        if (val('mode') !== 'quality') {
            if (number('target') <= 0 || (percent && number('target') >= 100))
                throw Error('Enter a positive target. Percentage must be under 100.');
            target = percent
                ? Math.max(1, Math.floor(item.file.size * (1 - number('target') / 100)))
                : Math.round(number('target') * (val('unit') === 'MB' ? 1e6 : 1000));
        }
        if (val('mode') !== 'quality' && target < 1) throw Error('Choose a target of at least one byte.');
        if (!$('width').validity.valid || !$('height').validity.valid)
            throw Error('Use whole dimensions from 1 to 16,384 px.');
        return {
            format,
            quality: number('quality'),
            target,
            shrink: $('shrink').checked,
            background: val('background'),
            width: number('width'),
            height: number('height'),
            fit: val('scale'),
            upscale: $('upscale').checked,
            rotation: number('rotation'),
            flipX: val('flip').includes('x'),
            flipY: val('flip').includes('y'),
            crop: item.crop,
            look: val('look'),
            ...Object.fromEntries(Object.keys(ranges).map((key) => [key, number(key)])),
        };
    }
    function cancel() {
        clearTimeout(timer);
        liveJob = null;
        sliderPending = false;
        job?.abort();
        job = null;
        $('options').inert = $('queue').inert = false;
        $('add').disabled = $('choose').disabled = false;
        $('progress').hidden = true;
        $('formats').inert = false;
    }
    function invalidate() {
        cancel();
        dirty = false;
        result = null;
        $('choices').hidden = true;
        $('formats').replaceChildren();
        if (url) URL.revokeObjectURL(url);
        url = null;
        $('after').removeAttribute('src');
        controls();
    }
    function changed(reset = true, key) {
        record(key);
        revision++;
        if (reset) $('preset').value = '';
        // Let an in-flight slider frame finish. Coalesce remaining input into the newest frame.
        const streaming = key && $('live').checked && (sliderPending || (liveJob && liveJob === job));
        if (!streaming) cancel();
        dirty = true;
        $('choices').hidden = true;
        $('formats').replaceChildren();
        controls();
        if (!source || cropping || loading) return;
        if (!result && !$('before').width) displayOriginal();
        status($('live').checked ? 'Updating preview…' : 'Preview pending. Compress to apply changes.');
        if ($('live').checked && !streaming) {
            sliderPending = !!key;
            timer = setTimeout(
                () => {
                    sliderPending = false;
                    process('live');
                },
                key ? 32 : 85,
            );
        }
    }
    const presetFields = [
        'quality',
        'mode',
        'target',
        'unit',
        'shrink',
        'background',
        'dimensions',
        'width',
        'height',
        'scale',
        'upscale',
        'rotation',
        'flip',
        'look',
        ...Object.keys(ranges),
    ];
    const presetKey = 'pzg-compressor-v1';
    let saved = new Map();
    try {
        saved = new Map(JSON.parse(localStorage.getItem(presetKey) || '[]'));
    } catch {}
    function refreshPresets() {
        for (const option of root.querySelectorAll('option[data-saved]')) option.remove();
        for (const name of saved.keys()) {
            const option = new Option(name, 'user:' + name);
            option.dataset.saved = '';
            $('preset').add(option);
        }
    }
    refreshPresets();
    function persist(next) {
        try {
            localStorage.setItem(presetKey, JSON.stringify([...next]));
            saved = next;
            refreshPresets();
            return true;
        } catch {
            status('Browser storage unavailable.');
            return false;
        }
    }
    $('savePreset').onclick = () => {
        const name = val('profile').trim();
        if (!name) {
            status('Enter a preset name.');
            return;
        }
        const values = { format };
        for (const id of presetFields) values[id] = $(id).type === 'checkbox' ? $(id).checked : val(id);
        if (persist(new Map(saved).set(name, values))) {
            $('preset').value = 'user:' + name;
            status('Preset saved.');
        }
    };
    $('removePreset').onclick = () => {
        if (!val('preset').startsWith('user:')) {
            status('Select one of your saved presets first.');
            return;
        }
        const next = new Map(saved);
        next.delete(val('preset').slice(5));
        if (persist(next)) status('Preset removed.');
    };
    function syncPreset() {
        if (val('preset').startsWith('user:')) {
            const name = val('preset').slice(5),
                values = saved.get(name);
            $('profile').value = name;
            format = values.format;
            for (const key of Object.keys(ranges)) $(key).value = 0;
            for (const id of presetFields)
                if (id in values) $(id)[$(id).type === 'checkbox' ? 'checked' : 'value'] = values[id];
            return;
        }
        const p = choices[val('preset')];
        if (!p) return;
        format = p[0];
        $('quality').value = p[1];
        $('height').value = '';
        $('width').value = p[2] || '';
        $('dimensions').value = p[2] ? 'custom' : '0';
        $('scale').value = 'contain';
        $('upscale').checked = false;
        $('mode').value = p[3] ? 'bytes' : 'quality';
        $('target').value = p[3] || 200;
        $('unit').value = 'KB';
        $('shrink').checked = !!p[3];
    }
    $('adjustments').ondblclick = (e) => {
        if (e.target.type === 'range') {
            e.target.value = 0;
            changed();
        }
    };
    $('options').onsubmit = (e) => e.preventDefault();
    $('options').oninput = (e) => {
        const id = e.target.id;
        if (e.target.closest('#color') && number('split') === 100) syncSplit(0);
        if (id === 'profile') return;
        if (id === 'preset') syncPreset();
        if (id === 'mode') $('target').value = val(id) === 'percent' ? 50 : 200;
        if (id === 'dimensions' && val(id) !== 'custom') {
            const [width, height] = val(id).split('×');
            $('width').value = +width || '';
            $('height').value = height || '';
        }
        if (['width', 'height'].includes(id)) $('dimensions').value = 'custom';
        if (id.startsWith('crop')) {
            editCrop(id);
            return;
        }
        if (id === 'ratio' || id === 'ratioW' || id === 'ratioH') {
            controls();
            if (source) startCrop(true);
            return;
        }
        if (['naming', 'pattern'].includes(id)) {
            controls();
            return;
        }
        changed(id !== 'preset', e.target.type === 'range' ? id : null);
    };
    $('live').onchange = () => {
        if ($('live').checked && (dirty || !result)) changed(false);
        else {
            clearTimeout(timer);
            sliderPending = false;
        }
    };
    $('reset').onclick = () => {
        $('options').reset();
        format = 'jpeg';
        cropping = false;
        if (active) delete active.crop;
        syncSplit(0);
        panel('export');
        changed();
    };
    $('neutral').onclick = () => {
        for (const key of Object.keys(ranges)) $(key).value = 0;
        $('look').value = 'original';
        changed();
    };
    function queue() {
        $('count').textContent = files.length;
        $('queue').replaceChildren();
        for (const item of files) {
            const row = document.createElement('div'),
                btn = document.createElement('button'),
                remove = document.createElement('button');
            btn.textContent = item.file.name;
            btn.title = item.file.name;
            btn.setAttribute('aria-pressed', item === active);
            btn.onclick = () => select(item);
            remove.textContent = '×';
            remove.setAttribute('aria-label', 'Remove ' + item.file.name);
            remove.onclick = () => {
                const i = files.indexOf(item);
                files.splice(i, 1);
                if (item === active) select(files[i] || files[i - 1]);
                else {
                    queue();
                    controls();
                }
            };
            row.append(btn, remove);
            $('queue').append(row);
        }
        $('queue').hidden = !files.length;
    }
    async function decode(file) {
        if (!/^(image\/(jpeg|png|webp|gif|bmp))$/i.test(file.type)) throw Error('Unsupported file type.');
        const image = await createImageBitmap(file);
        if (image.width * image.height > 40000000) {
            image.close();
            throw Error('Image exceeds 40 megapixels.');
        }
        return image;
    }
    async function select(item) {
        invalidate();
        cropping = false;
        source?.close();
        source = null;
        active = item;
        baseline = snapshot();
        history.length = future.length = 0;
        group = null;
        loading = !!item;
        $('desk').hidden = !item;
        $('welcome').hidden = !!item;
        referenceKey = null;
        $('before').width = 0;
        $('meta').replaceChildren();
        $('metaStatus').textContent = '';
        queue();
        controls();
        if (!item) {
            status('Images are processed on this device.');
            return;
        }
        status('Reading image…');
        try {
            const bitmap = await decode(item.file);
            if (item !== active || !loading) {
                bitmap.close();
                return;
            }
            source = bitmap;
            loading = false;
            changed(false);
            const metadata = await readPhotoMetadata(item.file);
            if (active !== item || source !== bitmap) return;
            $('metaStatus').textContent = Object.keys(metadata).length
                ? 'Available EXIF tags are shown below.'
                : 'No supported EXIF tags found in the first 256 KB.';
            const basic = {
                Name: item.file.name,
                Type: item.file.type,
                'File size': bytes(item.file.size),
                Dimensions: bitmap.width + ' × ' + bitmap.height,
                Megapixels: ((bitmap.width * bitmap.height) / 1e6).toFixed(2),
                'Aspect ratio': (bitmap.width / bitmap.height).toFixed(3),
                Modified: new Date(item.file.lastModified).toLocaleString(),
            };
            for (const [key, value] of Object.entries({ ...basic, ...metadata })) {
                const term = document.createElement('dt'),
                    desc = document.createElement('dd');
                term.textContent = key;
                desc.textContent = value;
                $('meta').append(term, desc);
            }
        } catch (error) {
            if (active === item) {
                loading = false;
                status(error.message);
                controls();
            }
        }
    }
    document.addEventListener('paste', (event) => {
        if (event.target.closest('input,textarea,[contenteditable]')) return;
        add([...event.clipboardData.files].filter((file) => file.type.startsWith('image/')));
    });
    function add(input) {
        if ($('queue').inert) return;
        const items = Array.from(input, (file) => ({ file }));
        if (!items.length) return;
        files.push(...items);
        select(items[0]);
    }
    $('choose').onclick = $('add').onclick = () => $('files').click();
    $('files').onchange = (e) => {
        add(e.target.files);
        e.target.value = '';
    };
    $('clear').onclick = () => {
        files.length = 0;
        select(null);
    };
    for (const event of ['dragover', 'dragleave', 'drop'])
        $('drop').addEventListener(event, (e) => {
            e.preventDefault();
            $('drop').classList.toggle('over', event === 'dragover');
            if (event === 'drop') add(e.dataTransfer.files);
        });
    function place() {
        const canvas = $('before'),
            stage = $('stage');
        if (!canvas.width || !canvas.height) return;
        const scale = Math.min(stage.clientWidth / canvas.width, stage.clientHeight / canvas.height) * zoom;
        const box = $('surface');
        box.style.width = canvas.width * scale + 'px';
        box.style.height = canvas.height * scale + 'px';
        const limit = [
            (stage.clientWidth + canvas.width * scale) / 2 - 32,
            (stage.clientHeight + canvas.height * scale) / 2 - 32,
        ];
        pan = pan.map((v, i) => Math.max(-limit[i], Math.min(limit[i], v)));
        box.style.transform = 'translate(' + pan[0] + 'px,' + pan[1] + 'px)';
    }
    function fit() {
        zoom = 1;
        pan = [0, 0];
        place();
    }
    let referenceKey;
    function showCanvas(canvas) {
        const before = $('before');
        before.width = canvas.width;
        before.height = canvas.height;
        before.getContext('2d').drawImage(canvas, 0, 0);
        canvas.width = 0;
        place();
    }
    function displayOriginal() {
        referenceKey = null;
        const ratio = Math.min(1, 1800 / Math.max(source.width, source.height));
        const canvas = $('before');
        canvas.width = Math.max(1, Math.round(source.width * ratio));
        canvas.height = Math.max(1, Math.round(source.height * ratio));
        canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
        $('size').textContent = source.width + ' × ' + source.height + ' px';
        fit();
    }
    new ResizeObserver(() => {
        if (source) place();
    }).observe($('stage'));
    $('fit').onclick = fit;
    function zoomBy(factor) {
        if (!source || cropping) return;
        zoom = Math.max(0.5, Math.min(16, zoom * factor));
        place();
    }
    $('plus').onclick = () => zoomBy(1.25);
    $('minus').onclick = () => zoomBy(0.8);
    $('actual').onclick = () => {
        if (cropping || !source) return;
        zoom = Math.max(
            $('before').width / $('stage').clientWidth,
            $('before').height / $('stage').clientHeight,
        );
        pan = [0, 0];
        place();
    };
    $('stage').onwheel = (e) => {
        if (e.ctrlKey || cropping) return;
        e.preventDefault();
        zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1);
    };
    function syncSplit(value) {
        if (typeof value === 'number') $('split').value = value;
        const split = number('split');
        $('surface').style.setProperty('--split', split + '%');
        $('surface').classList.toggle('comparing', !!result);
        $('divider').hidden = !result || split === 0 || split === 100;
        $('beforeView').setAttribute('aria-pressed', split === 100);
        $('afterView').setAttribute('aria-pressed', split === 0);
        $('splitView').setAttribute('aria-pressed', split > 0 && split < 100);
    }
    $('split').oninput = syncSplit;
    $('beforeView').onclick = () => syncSplit(100);
    $('splitView').onclick = () => syncSplit(50);
    $('afterView').onclick = () => syncSplit(0);
    $('showEffects').onclick = () => {
        syncSplit(0);
        if (!job && (dirty || !result)) process('one');
    };
    function point(e) {
        const rect = $('surface').getBoundingClientRect();
        const bound = (n) => Math.min(1, Math.max(0, n));
        return [bound((e.clientX - rect.left) / rect.width), bound((e.clientY - rect.top) / rect.height)];
    }
    function cropRatio() {
        if (val('ratio') === 'free') return 0;
        const [w, h] =
            val('ratio') === 'custom'
                ? [number('ratioW'), number('ratioH')]
                : val('ratio').split(':').map(Number);
        if (!(w > 0 && h > 0)) return 0;
        return (w * source.height) / (h * source.width);
    }
    function drawCrop(skip) {
        const [x, y, w, h] = region;
        const dims = [source.width, source.height, source.width, source.height];
        ['cropX', 'cropY', 'cropW', 'cropH'].forEach((id, i) => {
            if (id !== skip) $(id).value = Math.round(region[i] * dims[i]);
            $(id).max = dims[i] - (i < 2 ? 1 : 0);
        });
        Object.assign($('region').style, {
            left: x * 100 + '%',
            top: y * 100 + '%',
            width: w * 100 + '%',
            height: h * 100 + '%',
        });
        $('size').textContent = Math.round(w * source.width) + ' × ' + Math.round(h * source.height) + ' px';
    }
    function editCrop(id) {
        if (!cropping) return;
        const ratio = cropRatio();
        let [x, y, w, h] = region;
        const v = number(id);
        if (id === 'cropX') x = v / source.width;
        if (id === 'cropY') y = v / source.height;
        if (id === 'cropW') {
            w = Math.max(1, v) / source.width;
            if (ratio) h = w / ratio;
        }
        if (id === 'cropH') {
            h = Math.max(1, v) / source.height;
            if (ratio) w = h * ratio;
        }
        if (ratio) {
            const scale = Math.max(1, w, h);
            w /= scale;
            h /= scale;
        }
        w = Math.min(1, w);
        h = Math.min(1, h);
        region = [Math.max(0, Math.min(1 - w, x)), Math.max(0, Math.min(1 - h, y)), w, h];
        drawCrop(id);
    }
    $('cropFields').onchange = () => drawCrop();
    function startCrop(fresh = false) {
        if (!source || $('queue').inert) return;
        invalidate();
        cropping = true;
        displayOriginal();
        controls();
        const ratio = cropRatio() || 1,
            w = 0.88 * Math.min(1, ratio),
            h = w / ratio;
        region = !fresh && active.crop ? [...active.crop] : [(1 - w) / 2, (1 - h) / 2, w, h];
        drawCrop();
        status('Select a crop on the original image.');
    }
    function endCrop(save) {
        if (save) {
            if (
                (val('ratio') === 'custom' && !cropRatio()) ||
                region[2] * source.width < 0.5 ||
                region[3] * source.height < 0.5
            )
                return status('Choose a valid crop of at least one pixel.');
            active.crop = [...region];
        }
        if (cropping) $('before').width = 0;
        cropping = false;
        changed(false);
    }
    $('quickCrop').onclick = () => {
        panel('geometry');
        startCrop();
    };
    $('applyCrop').onclick = () => endCrop(true);
    $('cancelCrop').onclick = () => endCrop(false);
    $('fullCrop').onclick = () => {
        $('ratio').value = 'free';
        region = [0, 0, 1, 1];
        controls();
        drawCrop();
    };
    $('crop').onclick = () => {
        if (!cropping) startCrop();
        else endCrop(true);
    };
    $('uncrop').onclick = () => {
        if (active) delete active.crop;
        $('ratio').value = 'free';
        endCrop(false);
    };
    const pointers = new Map();
    function gesture() {
        const [a, b] = pointers.values();
        return {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        };
    }
    $('surface').onpointerdown = (e) => {
        if (!source) return;
        e.preventDefault();
        if (pointers.size >= (cropping ? 1 : 2)) return;
        $('surface').setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 2) {
            drag = null;
            return;
        }
        const [x, y] = point(e);
        drag = {
            x,
            y,
            left: e.clientX - pan[0],
            top: e.clientY - pan[1],
            pan: e.altKey || !result || $('divider').hidden,
            move: cropping && e.target === $('region'),
            region,
        };
        const edge = e.target.dataset.edge;
        if (cropping && edge) {
            drag.x = region[0] + (edge.endsWith('w') ? region[2] : 0);
            drag.y = region[1] + (edge.startsWith('n') ? region[3] : 0);
        }
    };
    $('surface').onpointermove = (e) => {
        if (!pointers.has(e.pointerId)) return;
        const previous = pointers.size === 2 && gesture();
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (previous && !cropping && source) {
            const next = gesture();
            const rect = $('surface').getBoundingClientRect();
            const scale = Math.max(0.5, Math.min(16, (zoom * next.distance) / previous.distance)) / zoom;
            pan[0] += next.x - previous.x + (1 - scale) * (previous.x - rect.left - rect.width / 2);
            pan[1] += next.y - previous.y + (1 - scale) * (previous.y - rect.top - rect.height / 2);
            zoom *= scale;
            place();
            return;
        }
        if (!drag) return;
        const [x, y] = point(e);
        if (cropping) {
            if (drag.move) {
                const [a, b, w, h] = drag.region;
                region = [
                    Math.max(0, Math.min(1 - w, a + x - drag.x)),
                    Math.max(0, Math.min(1 - h, b + y - drag.y)),
                    w,
                    h,
                ];
            } else {
                const ratio = cropRatio();
                let w = Math.abs(x - drag.x),
                    h = Math.abs(y - drag.y);
                if (ratio) {
                    w = Math.min(w, h * ratio);
                    h = w / ratio;
                }
                region = [x < drag.x ? drag.x - w : drag.x, y < drag.y ? drag.y - h : drag.y, w, h];
            }
            drawCrop();
        } else if (drag.pan) {
            pan = [e.clientX - drag.left, e.clientY - drag.top];
            place();
        } else {
            $('split').value = x * 100;
            $('split').oninput();
        }
    };
    $('surface').onlostpointercapture = (e) => {
        pointers.delete(e.pointerId);
        drag = null;
    };
    function download(blob, name) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = name;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
    async function display(out, opts, frame = revision) {
        const next = URL.createObjectURL(out.blob);
        const preview = new Image();
        preview.src = next;
        try {
            await preview.decode();
            opts.signal?.throwIfAborted();
        } catch (error) {
            URL.revokeObjectURL(next);
            throw error;
        }
        if (url) URL.revokeObjectURL(url);
        url = next;
        result = out;
        dirty = frame !== revision;
        preview.id = 'after';
        preview.alt = 'Encoded preview';
        $('after').replaceWith(preview);
        // The comparison canvas only changes with geometry or matting, never with quality.
        const key = JSON.stringify([
            out.width,
            out.height,
            opts.rotation,
            opts.flipX,
            opts.flipY,
            opts.crop,
            opts.format === 'jpeg' ? opts.background : null,
        ]);
        if (key !== referenceKey) {
            showCanvas(
                engine.render(source, { ...opts, width: out.width, height: out.height, fit: 'exact' }, true),
            );
            referenceKey = key;
        }
        $('size').textContent = out.width + ' × ' + out.height + ' px';
        $('original').textContent = bytes(active.file.size);
        $('output').textContent = bytes(out.blob.size);
        const diff = (out.blob.size / active.file.size - 1) * 100;
        $('savings').textContent = Math.abs(diff).toFixed(1) + '% ' + (diff > 0 ? 'larger' : 'smaller');
        $('download').textContent = 'Download ' + format.toUpperCase();
        status(
            diff > 0
                ? 'Output is larger. Lower the quality or compare formats.'
                : format.toUpperCase() +
                      (out.quality ? ' · Quality ' + out.quality + '%' : ' · Lossless encoding') +
                      (opts.target ? ' · Within target' : ''),
        );
        controls();
    }
    async function batch(signal) {
        const zip = new JSZip(),
            used = new Set(),
            failed = [];
        let total = 0;
        for (const [i, item] of files.entries()) {
            signal.throwIfAborted();
            status('Compressing ' + (i + 1) + ' of ' + files.length + ' · ' + item.file.name);
            let bitmap;
            try {
                bitmap = item === active && source ? source : await decode(item.file);
                const out = await engine.compress(bitmap, { ...options(item), signal });
                const name = outputName(item);
                let unique = name,
                    n = 1;
                while (used.has(unique.toLowerCase()))
                    unique = name.replace(/\.[^.]+$/, (suffix) => '-' + ++n + suffix);
                used.add(unique.toLowerCase());
                total += out.blob.size;
                zip.file(unique, out.blob);
            } catch (error) {
                signal.throwIfAborted();
                failed.push(item.file.name + ' — ' + error.message);
            } finally {
                if (bitmap && bitmap !== source) bitmap.close();
            }
            signal.throwIfAborted();
            $('progress').value = i + 1;
            if (total > 256 * 1024 * 1024) throw Error('ZIP exceeds 256 MB. Use smaller batches.');
        }
        if (used.size) {
            status('Packing ZIP…');
            const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
            signal.throwIfAborted();
            download(blob, 'photozone-images.zip');
        }
        status(
            used.size +
                ' of ' +
                files.length +
                ' exported · ' +
                bytes(total) +
                (failed.length ? ' · Skipped ' + failed.join(' · ') : ''),
        );
    }
    async function compare(signal) {
        const formats = $('formats');
        formats.replaceChildren();
        const prefs = options(active);
        const reduced = result.reduced;
        const list = [];
        for (const type of ['jpeg', 'webp', 'png']) {
            signal.throwIfAborted();
            try {
                const opts = {
                    ...prefs,
                    format: type,
                    target: 0,
                    width: result.width,
                    height: result.height,
                    fit: 'exact',
                    signal,
                };
                const out = await engine.compress(source, opts);
                list.push({ type, out, opts });
            } catch (error) {
                signal.throwIfAborted();
            }
        }
        signal.throwIfAborted();
        for (const { type, out, opts } of list.sort((a, b) => a.out.blob.size - b.out.blob.size)) {
            const button = document.createElement('button');
            button.textContent = type.toUpperCase() + ' · ' + bytes(out.blob.size);
            button.onclick = () => {
                format = type;
                $('mode').value = 'quality';
                $('preset').value = '';
                // Preserve the batch geometry unless target-size encoding reduced this preview.
                if (prefs.target && prefs.shrink && reduced) {
                    $('dimensions').value = 'custom';
                    $('width').value = out.width;
                    $('height').value = out.height;
                }
                record();
                cancel();
                job = new AbortController();
                const { signal } = job;
                dirty = true;
                controls();
                display(out, { ...opts, signal })
                    .catch((e) => {
                        if (!signal.aborted) status(e.message);
                    })
                    .finally(() => {
                        if (!signal.aborted) {
                            cancel();
                            controls();
                        }
                    });
            };
            formats.append(button);
        }
        $('choices').hidden = false;
        status('Choose a format to use its measured result.');
    }
    async function process(mode) {
        if ((!source && mode !== 'batch') || cropping || job || loading) return;
        clearTimeout(timer);
        job = new AbortController();
        const { signal } = job;
        const frame = revision;
        sliderPending = false;
        if (mode === 'live') liveJob = job;
        const bulk = mode !== 'one' && mode !== 'live';
        $('options').inert = $('queue').inert = bulk;
        $('add').disabled = $('choose').disabled = bulk;
        $('formats').inert = bulk;
        $('progress').hidden = mode !== 'batch';
        $('progress').max = files.length;
        $('progress').value = 0;
        controls();
        status('Encoding…');
        try {
            if (mode === 'batch') await batch(signal);
            else if (mode === 'compare') await compare(signal);
            else {
                const opts = { ...options(active), signal };
                const out = await engine.compress(source, opts);
                signal.throwIfAborted();
                await display(out, opts, frame);
            }
        } catch (error) {
            if (!signal.aborted) status(error.message);
        } finally {
            if (!signal.aborted) {
                cancel();
                if (mode === 'live' && frame !== revision && $('live').checked) {
                    timer = setTimeout(() => process('live'), 0);
                }
                controls();
            }
        }
    }
    $('run').onclick = () => process('one');
    $('inspect').onclick = () => process('compare');
    $('batch').onclick = () => process('batch');
    $('stop').onclick = () => {
        cancel();
        controls();
        status('Processing canceled.');
    };

    $('cloud').onclick = async () => {
        if (!result || dirty || saving) return;
        saving = true;
        controls();
        const current = result;
        try {
            if (!window.PZCCloudSave?.save)
                throw Error('Cloud unavailable. You can still download your image.');
            await window.PZCCloudSave.save([{ blob: current.blob, name: outputName(active) }], {
                folder: 'Tools/Image Compressor',
            });
            if (current === result) status('Check the Cloud notification for the save result.');
        } catch (error) {
            if (current === result) status(error.message);
        } finally {
            saving = false;
            controls();
        }
    };
    $('download').onclick = () => download(result.blob, outputName(active));
    $('originalFile').onclick = () => download(active.file, active.file.name);
    baseline = snapshot();
    panel('export');
    queue();
    controls();
})();
