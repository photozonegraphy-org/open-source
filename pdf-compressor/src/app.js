/*! PhotoZone Graphy PDF Compressor | MIT */
(() => {
    'use strict';
    const root = document.querySelector('.pdfc'),
        $ = (id) => root.querySelector('#' + id),
        all = (q) => root.querySelectorAll(q),
        v = (id) => $(id).value,
        num = (id) => Number(v(id)),
        on = (id) => $(id).checked;
    const { size, choose, pages, processPixels } = PZPDFTools,
        base = new URL('../vendor/', document.currentScript.src);
    const pageLabel = (n) => n + ' page' + (n === 1 ? '' : 's');
    const cloud = root.hasAttribute('data-cloud');
    let files = [],
        index = 0,
        src,
        out,
        busy = false,
        stopped = false,
        worker,
        abortJob,
        renderJob,
        previewJob,
        viewId = 0,
        zoom = 1;
    const current = () => files[index],
        message = (t) => ($('status').textContent = t);
    const fmt = (n) => n.toLocaleString('en-US') + ' bytes';
    function check() {
        if (stopped) throw Error('Canceled. No incomplete download was kept.');
    }
    function report(t) {
        $('progress').removeAttribute('value');
        message(t);
    }
    function busyUI(state) {
        busy = state;
        for (const id of [
            'settings',
            'reset',
            'actions',
            'add',
            'remove',
            'clear',
            'queue',
            'viewer',
            'run',
            'batch',
            'choose',
            'batchList',
        ])
            $(id).inert = state;
        $('progress').hidden = $('cancel').hidden = !state;
    }
    async function job(fn) {
        if (busy) return;
        stopped = false;
        busyUI(true);
        try {
            await fn();
        } catch (e) {
            message(stopped ? 'Canceled.' : friendly(e));
        } finally {
            worker?.terminate();
            worker = null;
            abortJob = null;
            busyUI(false);
            sync();
        }
    }
    function friendly(e) {
        return /encrypt|password/i.test(e.message)
            ? 'Encrypted PDF. Choose an unlocked copy.'
            : e.message || 'Unable to process this PDF.';
    }
    $('cancel').onclick = () => {
        stopped = true;
        renderJob?.cancel();
        worker?.terminate();
        abortJob?.(Error('Canceled'));
        message('Stopping…');
    };
    // This PDF.js release shares page mapping within a module. Isolate readers
    // so an extracted one-page result cannot change the input page count.
    async function open(file, role = 'source') {
        const library = await import(new URL('pdfjs/pdf.min.mjs?reader=' + role, base));
        library.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.mjs', base).href;
        const task = library.getDocument({
            data: new Uint8Array(await file.arrayBuffer()),
            isEvalSupported: false,
            stopAtErrors: true,
            cMapPacked: true,
            cMapUrl: new URL('pdfjs/cmaps/', base).href,
            standardFontDataUrl: new URL('pdfjs/standard_fonts/', base).href,
            wasmUrl: new URL('pdfjs/wasm/', base).href,
        });
        try {
            return await task.promise;
        } catch (e) {
            await task.destroy();
            throw e;
        }
    }
    function rpc(op, data = {}, transfer = []) {
        return new Promise((resolve, reject) => {
            check();
            abortJob = reject;
            worker.onmessage = ({ data }) => {
                if (data.progress) return report(data.progress);
                abortJob = null;
                if (data.error) reject(Error(data.error));
                else resolve(data.result);
            };
            worker.onerror = () =>
                reject(Error('The local PDF engine could not start. Check the vendor files and reload.'));
            worker.postMessage({ op, ...data }, transfer);
        });
    }
    async function start(file) {
        worker?.terminate();
        const url = URL.createObjectURL(
            new Blob(['(' + window.pdfOptimizerWorker.toString() + ')()'], { type: 'text/javascript' }),
        );
        try {
            worker = new Worker(url);
        } finally {
            URL.revokeObjectURL(url);
        }
        const input = new Uint8Array(await file.arrayBuffer());
        return rpc('initialize', { input, base: base.href }, [input.buffer]);
    }
    async function paint(page, scale, type) {
        const viewport = page.getViewport({ scale });
        const w = Math.ceil(viewport.width),
            h = Math.ceil(viewport.height);
        if (!w || !h || w * h > 16000000 || Math.max(w, h) > 16384)
            throw Error('Page exceeds the 16 MP rendering limit. Lower the DPI or zoom.');
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const task = page.render({
            canvasContext: c.getContext('2d', { willReadFrequently: true }),
            viewport,
            background: 'white',
        });
        if (type === 'preview') previewJob = task;
        else renderJob = task;
        try {
            await task.promise;
            return c;
        } finally {
            if (renderJob === task) renderJob = null;
            if (previewJob === task) previewJob = null;
        }
    }
    function stopPreview() {
        viewId++;
        previewJob?.cancel();
        previewJob = null;
    }
    function split() {
        const draft = v('mode') === 'scan' && !out && on('proof');
        const compare = v('view') === 'split' && out;
        $('splitBar').hidden = $('divider').hidden = !compare;
        $('after').hidden = !draft && (!out || v('view') === 'before');
        $('after').style.clipPath = compare ? 'inset(0 0 0 ' + v('split') + '%)' : 'none';
        $('divider').style.left = v('split') + '%';
    }
    async function preview() {
        stopPreview();
        const id = viewId;
        if (!src || !current()) return;
        const result = current().result,
            selected = out ? result.map : null,
            count = selected?.length || src.numPages;
        const p = Math.max(1, Math.min(count, Math.round(num('page') || 1)));
        $('page').value = p;
        $('page').max = count;
        $('pages').textContent = '/ ' + count;
        $('prev').disabled = p === 1;
        $('next').disabled = p === count;
        const original = selected ? selected[p - 1] : p;
        $('caption').textContent = 'Rendering page…';
        try {
            const page = await src.getPage(original);
            if (id !== viewId) return;
            const unit = page.getViewport({ scale: 1 }),
                bounds = $('viewport');
            const fit = Math.min(
                (bounds.clientWidth - 30) / unit.width,
                (bounds.clientHeight - 26) / unit.height,
            );
            const scale = Math.max(0.02, Math.min(fit * zoom, 2950 / Math.max(unit.width, unit.height)));
            const density = Math.min(
                2,
                window.devicePixelRatio || 1,
                3200 / (scale * Math.max(unit.width, unit.height)),
            );
            const drawings = [];
            for (const pdfPage of [page, ...(out ? [await out.getPage(p)] : [])]) {
                if (id !== viewId) return;
                drawings.push(await paint(pdfPage, scale * density, 'preview'));
            }
            if (id !== viewId) return;
            drawings.forEach((c, i) => {
                const canvas = $(i ? 'after' : 'before');
                canvas.width = c.width;
                canvas.height = c.height;
                canvas.getContext('2d').drawImage(c, 0, 0);
                c.width = 0;
            });
            $('sheet').style.width = Math.round(unit.width * scale) + 'px';
            $('sheet').style.height = Math.round(unit.height * scale) + 'px';
            draftPreview();
            $('caption').textContent =
                'Source page ' +
                original +
                ' · ' +
                Math.round(unit.width) +
                ' × ' +
                Math.round(unit.height) +
                ' pt · ' +
                Math.round((scale / fit) * 100) +
                '% of fit';
            split();
        } catch (e) {
            if (id === viewId) $('caption').textContent = 'Preview unavailable. ' + friendly(e);
        }
    }
    function draftPreview() {
        const active = v('mode') === 'scan' && !out && on('proof') && src;
        $('draftNote').hidden = !active;
        if (active) {
            const c = $('before'),
                g = $('after');
            g.width = c.width;
            g.height = c.height;
            const d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
            processPixels(d.data, c.width, c.height, appearance());
            g.getContext('2d').putImageData(d, 0, 0);
        }
        split();
    }
    function closeDocs() {
        stopPreview();
        src?.destroy();
        out?.destroy();
        src = out = null;
        $('before').width = $('after').width = 1;
    }
    async function select(i) {
        closeDocs();
        index = i;
        zoom = 1;
        $('page').value = 1;
        $('view').value = 'before';
        sync();
        if (!current()) return;
        report('Opening ' + current().file.name);
        const item = current();
        try {
            src = await open(item.file);
            check();
            item.count = src.numPages;
            if (item.result) {
                out = await open(item.result.blob, 'output');
                $('view').value = 'split';
            }
            sync();
            await preview();
            message(item.error || 'Ready. Choose a method and compress to measure the output.');
        } catch (e) {
            item.error = friendly(e);
            throw e;
        }
    }
    function sync() {
        const item = current(),
            result = item?.result,
            n = files.length;
        $('empty').hidden = $('welcome').hidden = !!n;
        $('queue').hidden = $('remove').hidden = !n;
        $('clear').disabled = !n;
        $('viewer').hidden = !src;
        $('view').disabled = !out;
        $('details').hidden = !item;
        $('queue').replaceChildren(
            ...files.map(
                (f, i) =>
                    new Option(
                        i +
                            1 +
                            ' / ' +
                            n +
                            ' · ' +
                            f.file.name +
                            (f.result ? ' ✓' : f.error ? ' · Check file' : ''),
                        i,
                    ),
            ),
        );
        $('queue').value = index;
        $('run').disabled = !src;
        $('batch').hidden = n < 2;
        $('batch').textContent = 'Compress all (' + n + ')';
        $('actions').hidden = !files.some((f) => f.result);
        $('download').hidden = !result;
        $('zip').hidden = n < 2;
        $('cloud').hidden = !result || !cloud;
        $('report').hidden = !files.some((f) => f.result);
        for (const option of $('view').options) if (option.value !== 'before') option.disabled = !out;
        $('batchList').hidden = files.length < 2;
        $('batchRows').replaceChildren(
            ...files.map((f, i) => {
                const b = document.createElement('button'),
                    title = document.createElement('span'),
                    count = document.createElement('span');
                b.setAttribute('aria-label', 'Review document ' + (i + 1));
                b.setAttribute('aria-pressed', i === index);
                title.textContent = f.file.name;
                count.textContent =
                    size(f.file.size) +
                    ' → ' +
                    (f.result
                        ? size(f.result.blob.size) + (f.result.kept ? ' (original)' : '')
                        : f.error
                          ? 'Check file'
                          : 'Pending');
                b.append(title, count);
                b.onclick = () => job(() => select(i));
                return b;
            }),
        );
        $('batchTitle').textContent =
            'Batch results · ' + files.filter((f) => f.result).length + ' of ' + n + ' ready';
        if (!item) return;
        $('proof').disabled = !!result;
        $('originalSize').textContent = size(item.file.size);
        $('originalSize').title = fmt(item.file.size);
        $('newSize').textContent = result ? size(result.blob.size) : '—';
        $('newSize').title = result ? fmt(result.blob.size) : '';
        const diff = result ? (100 * (item.file.size - result.blob.size)) / item.file.size : 0;
        $('savings').textContent = result
            ? diff < 0
                ? '+' + (-diff).toFixed(1) + '% larger'
                : diff.toFixed(1) + '%'
            : '—';
        $('savings').classList.toggle('larger', diff < 0);
        $('summary').textContent =
            fmt(item.file.size) +
            (item.count ? ' · ' + pageLabel(item.count) : '') +
            (result ? ' → ' + fmt(result.blob.size) + ' · ' + pageLabel(result.map.length) : '');
        $('resultNote').textContent = result?.note || item.error || '';
        $('download').textContent = result?.kept ? 'Download original' : 'Download PDF';
        $('cloud').textContent = result?.kept ? 'Save original to Cloud' : 'Save to Cloud';
        $('zip').textContent = 'ZIP (' + files.filter((f) => f.result).length + ')';
    }
    function add(list) {
        if (busy || !list.length) return;
        let rejected = 0;
        let total = files.reduce((n, i) => n + i.file.size, 0);
        const first = files.length;
        for (const file of list) {
            if (
                files.length >= 12 ||
                !file.size ||
                file.size > 100000000 ||
                total + file.size > 200000000 ||
                !/\.pdf$/i.test(file.name)
            ) {
                rejected++;
                continue;
            }
            files.push({ file });
            total += file.size;
        }
        if (first === files.length)
            return message('Choose PDFs within the 12-file, 100 MB each and 200 MB total limits.');
        job(async () => {
            await select(first);
            if (rejected) message(rejected + ' files skipped. Check format and size limits.');
        });
    }
    $('add').onclick = $('choose').onclick = () => $('files').click();
    $('files').onchange = (e) => {
        add(Array.from(e.target.files));
        e.target.value = '';
    };
    for (const name of ['dragover', 'dragleave', 'drop'])
        $('drop').addEventListener(name, (e) => {
            e.preventDefault();
            $('drop').classList.toggle('over', name === 'dragover');
            if (name === 'drop') add(e.dataTransfer.files);
        });
    $('queue').onchange = () => job(() => select(num('queue')));
    $('remove').onclick = () =>
        job(async () => {
            files.splice(index, 1);
            await select(Math.max(0, index - 1));
            if (!files.length) message('All files removed.');
        });
    $('clear').onclick = () => {
        files = [];
        index = 0;
        closeDocs();
        sync();
        message('Files and results cleared.');
    };
    $('page').onchange = preview;
    $('prev').onclick = () => {
        $('page').value = num('page') - 1;
        preview();
    };
    $('next').onclick = () => {
        $('page').value = num('page') + 1;
        preview();
    };
    $('view').onchange = split;
    $('split').oninput = split;
    for (const [k, factor] of Object.entries({ minus: 0.75, plus: 1.4, fit: 0 }))
        $(k).onclick = () => {
            zoom = factor ? Math.max(0.5, Math.min(6, zoom * factor)) : 1;
            preview();
        };
    let resizeTimer;
    new ResizeObserver(() => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (!busy) preview();
        }, 150);
    }).observe($('viewport'));
    for (const [id, title, lo, hi, value] of [
        ['threshold', 'Ink threshold', 20, 245, 155],
        ['brightness', 'Brightness', -90, 90, 0],
        ['contrast', 'Contrast (%)', 30, 220, 100],
        ['clean', 'Whiten paper', 0, 100, 0],
        ['sharpness', 'Sharpen edges', 0, 100, 0],
    ]) {
        const label = document.createElement('label');
        label.innerHTML =
            '<span>' +
            title +
            ' <output for="' +
            id +
            '"></output></span><input id="' +
            id +
            '" type="range" min="' +
            lo +
            '" max="' +
            hi +
            '" value="' +
            value +
            '">';
        $('sliders').append(label);
    }
    function set(values) {
        for (const [id, x] of Object.entries(values)) $(id).value = x;
    }
    const presets = {
        balanced: { quality: 80, dpi: 150, edge: 2048 },
        small: { quality: 52, dpi: 96, edge: 1024 },
        print: { quality: 94, dpi: 300, edge: 3200 },
    };
    const looks = {
        reset: { tone: 'color', contrast: 100, brightness: 0, threshold: 155, clean: 0, sharpness: 0 },
        clean: { tone: 'gray', contrast: 118, brightness: 6, clean: 32, sharpness: 18 },
        ink: { tone: 'binary', contrast: 110, threshold: 146, brightness: 8, clean: 48, sharpness: 10 },
    };
    function settings() {
        const scan = v('mode') === 'scan',
            lossless = v('mode') === 'lossless',
            binary = scan && v('tone') === 'binary';
        $('method').textContent = scan
            ? 'Creates a new image-only PDF from the pages you choose. Review the output before sharing.'
            : lossless
              ? 'Optimizes PDF structure and streams without re-encoding image pixels. Savings may be small.'
              : 'Shrinks eligible embedded images while preserving text and vector objects. Complex images are left intact.';
        $('scan').hidden = !scan;
        $('smart').hidden = scan;
        $('lossy').hidden = $('presets').hidden = lossless;
        $('targets').hidden = !on('goal');
        $('qualityLabel').hidden = $('floorLabel').hidden = binary;
        $('threshold').parentNode.hidden = !binary;
        $('floor').max = v('quality');
        if (num('floor') > num('quality')) $('floor').value = v('quality');
        $('guardLabel').hidden = scan || on('strip');
        $('stripLabel').hidden = $('packLabel').hidden = scan;
        $('advancedNote').textContent = scan
            ? 'Rebuilding can produce a larger file. Edits and page selection take priority.'
            : 'Removing document properties does not redact page content or guarantee removal of all metadata.';
        for (const o of all('output')) o.value = v(o.htmlFor[0]);
        for (const b of all('[data-preset]')) {
            const p = presets[b.dataset.preset];
            b.setAttribute(
                'aria-pressed',
                p[scan ? 'dpi' : 'edge'] === num(scan ? 'dpi' : 'edge') &&
                    (binary || p.quality === num('quality')),
            );
        }
    }

    function invalidate() {
        if (busy) return;
        const had = files.some((f) => f.result);
        for (const f of files) f.result = null;
        if (had) {
            stopPreview();
            out?.destroy();
            out = null;
            $('view').value = 'before';
            split();
            preview();
            message('Settings changed. Compress again to measure the new output.');
        }
        settings();
        sync();
        cancelAnimationFrame(draftFrame);
        draftFrame = requestAnimationFrame(draftPreview);
    }
    let draftFrame;
    $('settings').oninput = (e) => {
        if (e.target.id === 'proof') {
            draftPreview();
            return;
        }
        if (e.target.id === 'suffix') {
            for (const f of files) if (f.result) f.result.name = outputName(f, f.result.kept);
            return;
        }
        invalidate();
    };
    for (const b of all('[data-preset]'))
        b.onclick = () => {
            set(presets[b.dataset.preset]);
            invalidate();
        };
    for (const b of all('[data-look]'))
        b.onclick = () => {
            set({ ...looks.reset, ...looks[b.dataset.look] });
            invalidate();
        };
    for (const b of all('[data-size]'))
        b.onclick = () => {
            set({ target: b.dataset.size, unit: 'KB' });
            invalidate();
        };
    $('reset').onclick = () => {
        for (const e of all('#settings input')) {
            if (e.type === 'checkbox') e.checked = e.defaultChecked;
            else e.value = e.defaultValue;
        }
        for (const e of all('#settings select'))
            e.selectedIndex = Math.max(
                0,
                [...e.options].findIndex((o) => o.defaultSelected),
            );
        invalidate();
    };
    function appearance() {
        return {
            tone: v('tone'),
            brightness: num('brightness'),
            contrast: num('contrast'),
            threshold: num('threshold'),
            clean: num('clean'),
            sharpness: num('sharpness'),
        };
    }
    function options() {
        const mode = v('mode'),
            target =
                mode !== 'lossless' && on('goal')
                    ? Math.floor(num('target') * (v('unit') === 'KB' ? 1000 : 1000000))
                    : 0;
        if (
            mode !== 'lossless' &&
            on('goal') &&
            (!Number.isSafeInteger(target) || target < 1000 || target > 100000000)
        )
            throw Error('Choose a target from 1 KB to 100 MB.');
        if (mode === 'scan' && !on('accept'))
            throw Error('Confirm the image-only conversion in settings first.');
        return {
            mode,
            quality: num('quality'),
            floor: num('floor'),
            edge: num('edge'),
            minimum: num('minimum'),
            dpi: num('dpi'),
            range: v('range'),
            ...appearance(),
            target,
            verify: on('verify'),
            strip: mode !== 'scan' && on('strip'),
            repack: on('repack'),
            guard: mode !== 'scan' && !on('strip') && on('guard'),
        };
    }
    async function rebuild(pdf, map, cfg) {
        await rpc('begin');
        let total = 0;
        for (const [i, n] of map.entries()) {
            check();
            report('Rebuilding page ' + (i + 1) + ' of ' + map.length + ' at ' + cfg.dpi + ' DPI…');
            const page = await pdf.getPage(n),
                unit = page.getViewport({ scale: 1 });
            if (Math.max(unit.width, unit.height) > 14400)
                throw Error('Page too large to rebuild. Try Smart instead.');
            const canvas = await paint(page, cfg.dpi / 72, 'scan'),
                w = canvas.width,
                h = canvas.height;
            try {
                const g = canvas.getContext('2d'),
                    pixels = g.getImageData(0, 0, w, h);
                const binary = processPixels(pixels.data, w, h, cfg);
                let bytes = binary;
                if (!binary) {
                    g.putImageData(pixels, 0, 0);
                    const blob = await new Promise((resolve) =>
                        canvas.toBlob(resolve, 'image/jpeg', cfg.quality / 100),
                    );
                    if (!blob || blob.type !== 'image/jpeg')
                        throw Error('JPEG encoding failed. Lower the resolution.');
                    bytes = new Uint8Array(await blob.arrayBuffer());
                }
                total += bytes.length;
                if (total > 250000000)
                    throw Error('Rebuild is too large. Reduce resolution or select fewer pages.');
                await rpc('page', { bytes, w, h, size: [unit.width, unit.height], binary: !!binary }, [
                    bytes.buffer,
                ]);
            } finally {
                canvas.width = 0;
                page.cleanup();
            }
        }
        return rpc('finish');
    }
    async function verify(pdf, blob, map, opts) {
        report('Checking output…');
        const candidate = await open(blob, 'output');
        try {
            if (candidate.numPages !== map.length) throw Error('The output page count is incorrect.');
            const indexes = opts.verify ? map.map((_, i) => i) : [0];
            for (const i of indexes) {
                check();
                const a = await pdf.getPage(map[i]),
                    b = await candidate.getPage(i + 1);
                const ga = a.getViewport({ scale: 1 }),
                    gb = b.getViewport({ scale: 1 });
                if (Math.abs(ga.width - gb.width) > 0.1 || Math.abs(ga.height - gb.height) > 0.1)
                    throw Error('Page dimensions changed unexpectedly.');
                if (opts.mode !== 'scan') {
                    const text = async (page) =>
                        (await page.getTextContent()).items.map((o) => o.str || '').join('');
                    if ((await text(a)) !== (await text(b)))
                        throw Error('Text verification failed. Keep the original.');
                }
                const scale = 300 / Math.max(gb.width, gb.height);
                const c = await paint(b, scale, 'verify');
                if (opts.mode !== 'scan') {
                    const before = await paint(a, scale, 'verify');
                    const rgb = (canvas) =>
                        canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
                    const left = rgb(before),
                        right = rgb(c);
                    let delta = 0;
                    for (let j = 0; j < left.length; j++) delta += Math.abs(left[j] - right[j]);
                    before.width = 0;
                    if (delta / left.length > (opts.mode === 'lossless' ? 0.05 : 14))
                        throw Error(
                            'Visual check failed on page ' +
                                (i + 1) +
                                '. Keep the original or try a higher quality.',
                        );
                }
                c.width = 0;
                a.cleanup();
                b.cleanup();
            }
        } finally {
            await candidate.destroy();
        }
    }
    async function compress(item, pdf, opts) {
        report('Inspecting ' + item.file.name);
        const info = await start(item.file);
        item.count = pdf.numPages;
        if (info.pages !== pdf.numPages)
            throw Error('PDF readers disagree about page count. Keep the original.');
        const isScan = opts.mode === 'scan';
        const map = pages(isScan ? opts.range : '', pdf.numPages);
        let tries = 0;
        const best = await choose(opts, async (cfg) => {
            check();
            tries++;
            report('Compression pass ' + tries + ' · ' + item.file.name);
            return isScan ? rebuild(pdf, map, cfg) : rpc('compact', { options: cfg });
        });
        check();
        let blob = new Blob([best.bytes], { type: 'application/pdf' }),
            kept = false,
            notes = [];
        if (opts.guard && blob.size >= item.file.size) {
            blob = item.file;
            kept = true;
            notes.push('No smaller result. The original was kept.');
        } else {
            await verify(pdf, blob, map, opts);
            notes.push(opts.verify ? 'All output pages checked.' : 'First output page checked.');
            if (isScan)
                notes.push(
                    'Image only · ' +
                        best.used.dpi +
                        ' DPI' +
                        (opts.tone === 'binary' ? ' · 1-bit' : ' · JPEG ' + best.used.quality + '%') +
                        '.',
                );
            else {
                notes.push(
                    best.packed +
                        (best.packed === 1 ? ' stream' : ' streams') +
                        ' optimized. ' +
                        best.changed +
                        ' of ' +
                        info.images +
                        ' images re-encoded.',
                );
                if (best.changed)
                    notes.push('JPEG ' + best.used.quality + '% · ' + best.used.edge + ' px maximum.');
                if (info.forms) notes.push('Check form fields before use.');
                if (opts.strip) notes.push('Document Info and catalog XMP removed.');
            }
            if (blob.size > item.file.size) notes.push('This copy is larger than the original.');
        }
        if (opts.target)
            notes.unshift(
                (blob.size <= opts.target ? 'Target met' : 'Target missed') +
                    ' · ' +
                    size(opts.target) +
                    ' · ' +
                    tries +
                    ' pass' +
                    (tries === 1 ? '' : 'es') +
                    '.',
            );
        check();
        return { blob, map, kept, note: notes.join(' '), name: outputName(item, kept) };
    }
    function outputName(item, kept) {
        const base =
            item.file.name
                .replace(/\.pdf$/i, '')
                .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
                .slice(0, 120) || 'document';
        const suffix =
            v('suffix')
                .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
                .trim() || '-compressed';
        return base + (kept ? '-original' : suffix) + '.pdf';
    }
    async function run(batch) {
        const opts = options();
        stopPreview();
        cancelAnimationFrame(draftFrame);
        if (out) {
            await out.destroy();
            out = null;
            $('view').value = 'before';
            split();
        }
        const items = batch ? files : [current()];
        if (batch)
            for (const f of items) {
                f.result = null;
                f.error = '';
            }
        let good = 0,
            failed = 0;
        for (const item of items) {
            check();
            let pdf;
            item.error = '';
            item.result = null;
            try {
                pdf = item === current() && src ? src : await open(item.file, 'batch');
                item.result = await compress(item, pdf, opts);
                good++;
            } catch (e) {
                check();
                item.error = friendly(e);
                failed++;
            } finally {
                worker?.terminate();
                worker = null;
                if (pdf && pdf !== src) await pdf.destroy();
            }
        }
        check();
        if (current().result || !batch) {
            await select(index);
        } else if (src) {
            await preview();
        }
        message(
            batch
                ? good + ' ready · ' + failed + ' failed. ZIP includes successful results only.'
                : current().error || 'Ready. Use Compare to inspect edges and text before downloading.',
        );
    }
    $('run').onclick = () => job(() => run(false));
    $('batch').onclick = () => job(() => run(true));
    function download(blob, name) {
        const a = document.createElement('a');
        a.download = name;
        a.href = URL.createObjectURL(blob);
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    $('download').onclick = () => {
        const r = current().result;
        download(r.blob, r.name);
    };
    $('cloud').onclick = async () => {
        if (!window.PZCCloudSave?.save) return message('Cloud is unavailable. Use Download instead.');
        const { name, blob } = current().result;
        $('cloud').disabled = true;
        try {
            await window.PZCCloudSave.save([{ name, blob }], { folder: 'Tools/PDF Compressor' });
        } catch (e) {
            message(friendly(e));
        } finally {
            $('cloud').disabled = false;
        }
    };
    $('zip').onclick = () =>
        job(async () => {
            const zip = new JSZip();
            let total = 0;
            files.forEach(({ result: r }, i) => {
                if (r) {
                    total += r.blob.size;
                    zip.file(String(i + 1).padStart(2, '0') + '-' + r.name, r.blob);
                }
            });
            if (total > 250000000) throw Error('ZIP exceeds 250 MB. Download individually.');
            report('Packing results…');
            const blob = await zip.generateAsync({ type: 'blob' });
            check();
            download(blob, 'photozone-pdfs.zip');
            message('ZIP ready.');
        });
    $('report').onclick = () =>
        download(
            new Blob(
                [
                    JSON.stringify(
                        files.map((f) => ({
                            file: f.file.name,
                            originalBytes: f.file.size,
                            pages: f.count,
                            outputBytes: f.result?.blob.size,
                            outputPages: f.result?.map,
                            originalKept: f.result?.kept,
                            details: f.result?.note || f.error || 'Pending',
                        })),
                        null,
                        2,
                    ),
                ],
                { type: 'application/json' },
            ),
            'pdf-size-report.json',
        );
    settings();
    sync();
})();
