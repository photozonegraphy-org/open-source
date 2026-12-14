// PhotoZone Graphy · MIT
(() => {
    'use strict';
    const root = document.querySelector('.pzconvert'),
        $ = (id) => root.querySelector('#' + id),
        val = (id) => $(id).value,
        num = (id) => Number(val(id)),
        on = (id) => $(id).checked,
        put = (id, s) => ($(id).textContent = s);
    const { formats, check, dimensions, signature, pages, input, raw, advanced, native, size } = PZImageTools;
    const base = new URL('../vendor/', document.currentScript.src).href;
    const say = (t) => put('status', t);
    const make = (w, h) => {
        check(w, h);
        return Object.assign(document.createElement('canvas'), { width: w, height: h });
    };
    const mime = (f) => formats[f][1];
    const encode = (c, f = 'PNG', q = 95) =>
        new Promise((resolve, reject) =>
            c.toBlob(
                (b) =>
                    b && b.type === mime(f)
                        ? resolve(b)
                        : reject(Error(f + ' encoding is unavailable in this browser.')),
                mime(f),
                q / 100,
            ),
        );
    const head = async (blob) => new Uint8Array(await blob.slice(0, 64).arrayBuffer());
    const release = (c) => {
        if (!c) return;
        if (c.close) c.close();
        else c.width = c.height = 1;
    };
    const urlWorker = (s) => {
        const url = URL.createObjectURL(new Blob([s], { type: 'text/javascript' }));
        try {
            return new Worker(url, { type: 'module' });
        } finally {
            URL.revokeObjectURL(url);
        }
    };
    let codec,
        active,
        abort,
        task,
        stopped = false,
        busy = false,
        files = [],
        results = [],
        pdfjs,
        totalBytes = 0;
    function halt() {
        if (stopped) throw Error('Canceled.');
    }
    async function rpc(worker, m, transfer = []) {
        halt();
        return new Promise((ok, no) => {
            active = worker;
            const timer = setTimeout(() => finish(Error('Codec timed out. Try a smaller file.')), 150000);
            function finish(err, res) {
                clearTimeout(timer);
                abort = active = null;
                worker.onmessage = worker.onerror = null;
                if (err) {
                    worker.terminate();
                    if (codec === worker) codec = null;
                    no(err);
                } else ok(res);
            }
            abort = () => finish(Error('Canceled.'));
            worker.onerror = (e) =>
                finish(Error(e.message || 'Codec failed to load. Check the worker and WebAssembly files.'));
            worker.onmessage = ({ data }) => finish(data.error ? Error(data.error) : null, data);
            worker.postMessage(m, transfer);
        });
    }
    async function magick(blob, format, encode = false, quality = 90) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        halt();
        codec ??= urlWorker('(' + codecThread.toString() + ')(' + JSON.stringify(base) + ')');
        return rpc(codec, { bytes, format, encode, quality }, [bytes.buffer]);
    }
    function raster({ rgba, w, h }) {
        const c = make(w, h);
        c.getContext('2d').putImageData(
            new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length), w, h),
            0,
            0,
        );
        return c;
    }
    async function camera(file, o) {
        const worker = urlWorker('import ' + JSON.stringify(base + 'raw/worker.js'));
        try {
            const buf = new Uint8Array(await file.arrayBuffer());
            await rpc(
                worker,
                {
                    id: 1,
                    fn: 'open',
                    args: [
                        buf,
                        {
                            useCameraWb: o.wb === 'camera',
                            useAutoWb: o.wb === 'auto',
                            halfSize: o.half,
                            outputBps: 8,
                            outputColor: 1,
                            bright: o.bright / 100,
                        },
                    ],
                },
                [buf.buffer],
            );
            const { out } = await rpc(worker, { id: 2, fn: 'imageData', args: [] });
            if (!out || out.colors !== 3 || out.bits !== 8 || out.data.length !== out.width * out.height * 3)
                throw Error('Unsupported camera layout.');
            const { width: w, height: h, data } = out;
            check(w, h);
            const rgba = new Uint8Array(w * h * 4);
            for (let i = 0, j = 0; i < data.length; i += 3, j += 4) {
                rgba[j] = data[i];
                rgba[j + 1] = data[i + 1];
                rgba[j + 2] = data[i + 2];
                rgba[j + 3] = 255;
            }
            return raster({ rgba, w, h });
        } catch (e) {
            throw Error('RAW decode failed. Try half size or another camera file. ' + e.message);
        } finally {
            worker.terminate();
        }
    }
    async function svg(file, o) {
        if (file.size > 10000000) throw Error('SVG exceeds 10 MB.');
        const xml = await file.text();
        if (
            /<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|@import|url\(\s*['"]?(?!#)[^)]/i.test(
                xml.replace(/url\(\s*['"]?#[^)]+\)/gi, ''),
            )
        )
            throw Error('Use self-contained SVG without external references or DTDs.');
        const doc = new DOMParser().parseFromString(xml, 'image/svg+xml'),
            el = doc.documentElement;
        if (
            el.localName !== 'svg' ||
            el.namespaceURI !== 'http://www.w3.org/2000/svg' ||
            doc.querySelector('parsererror,script,foreignObject,animate,animateMotion,animateTransform,set')
        )
            throw Error('Use a valid, static SVG without scripts or foreign content.');
        for (const n of doc.querySelectorAll('*'))
            for (const a of n.attributes)
                if (
                    /^on/i.test(a.name) ||
                    (a.localName === 'href' &&
                        !a.value.startsWith('#') &&
                        !/^data:image\/(png|jpeg|webp);base64,/i.test(a.value))
                )
                    throw Error('SVG contains active or external content.');
        const box = el.viewBox.baseVal;
        const length = (key, fallback) => {
            const v = el.getAttribute(key);
            return v && !v.includes('%') ? el[key].baseVal.value : fallback;
        };
        let w = length('width', box.width),
            h = length('height', box.height);
        if (!w || !h) throw Error('SVG needs dimensions or a viewBox.');
        if (!el.hasAttribute('viewBox')) el.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
        w = Math.round(w * o.svg);
        h = Math.round(h * o.svg);
        check(w, h);
        el.setAttribute('width', w);
        el.setAttribute('height', h);
        const url = URL.createObjectURL(
            new Blob([new XMLSerializer().serializeToString(el)], { type: 'image/svg+xml' }),
        );
        try {
            const img = new Image();
            img.src = url;
            await img.decode();
            const c = make(w, h);
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            return c;
        } finally {
            URL.revokeObjectURL(url);
        }
    }
    async function decode(file, f, o) {
        if (f === 'SVG') return svg(file, o);
        if (raw.includes(f)) return camera(file, o);
        if (!signature(f, await head(file)))
            throw Error('File contents do not match the expected ' + f + ' signature.');
        if (advanced.includes(f)) return raster(await magick(file, f));
        const bitmap = await createImageBitmap(file);
        try {
            check(bitmap.width, bitmap.height);
        } catch (e) {
            bitmap.close();
            throw e;
        }
        return bitmap;
    }
    async function loadPDF(file) {
        if (!pdfjs) {
            pdfjs = await import(base + 'pdfjs/pdf.min.mjs');
            pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdfjs/pdf.worker.min.mjs';
        }
        const job = pdfjs.getDocument({
            data: new Uint8Array(await file.arrayBuffer()),
            isEvalSupported: false,
            stopAtErrors: true,
            cMapPacked: true,
            cMapUrl: base + 'pdfjs/cmaps/',
            standardFontDataUrl: base + 'pdfjs/standard_fonts/',
            wasmUrl: base + 'pdfjs/wasm/',
        });
        try {
            return await job.promise;
        } catch (e) {
            await job.destroy();
            throw Error(
                e.name === 'PasswordException' ? 'Unlock this PDF first.' : 'PDF could not be opened.',
            );
        }
    }
    async function pageImage(pdf, n, o) {
        const page = await pdf.getPage(n),
            viewport = page.getViewport({ scale: o.dpi / 72 });
        const c = make(Math.round(viewport.width), Math.round(viewport.height));
        task = page.render({
            canvasContext: c.getContext('2d'),
            viewport,
            background: o.transparent ? 'rgba(0,0,0,0)' : o.matte,
        });
        try {
            await task.promise;
            return c;
        } finally {
            task = null;
            page.cleanup();
        }
    }
    function transform(img, o, scale = 1) {
        const { w, h, dw, dh } = dimensions(img.width, img.height, o),
            c = make(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))),
            g = c.getContext('2d');
        g.scale(c.width / w, c.height / h);
        if (o.flatten || ['JPEG', 'PPM', 'PGM', 'PCX', 'BMP', 'GIF'].includes(o.format)) {
            g.fillStyle = o.matte;
            g.fillRect(0, 0, w, h);
        }
        g.imageSmoothingEnabled = !o.pixel;
        g.imageSmoothingQuality = 'high';
        g.translate(w / 2, h / 2);
        g.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1);
        g.rotate((o.turn * Math.PI) / 180);
        const [a, b] = o.turn % 180 ? [dh, dw] : [dw, dh];
        if (o.effect !== 'none') {
            if (!('filter' in g)) throw Error('This browser cannot apply filters. Choose Original.');
            g.filter = o.effect;
        }
        g.drawImage(img, -a / 2, -b / 2, a, b);
        return c;
    }
    function thumbnail(img) {
        const scale = Math.min(1, 900 / img.width, 630 / img.height),
            c = make(Math.max(1, Math.round(img.width * scale)), Math.max(1, Math.round(img.height * scale)));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        return c;
    }
    async function output(c, o) {
        const f = o.format,
            w = c.width,
            h = c.height;
        let blob, proof;
        if (f === 'PDF') {
            const doc = await PDFLib.PDFDocument.create(),
                png = await encode(c),
                img = await doc.embedPng(await png.arrayBuffer()),
                factor = 72 / o.outDpi;
            const page = doc.addPage([w * factor, h * factor]);
            page.drawImage(img, { width: w * factor, height: h * factor, x: 0, y: 0 });
            blob = new Blob([await doc.save()], { type: mime(f) });
            const reopened = await PDFLib.PDFDocument.load(await blob.arrayBuffer());
            if (
                reopened.getPageCount() !== 1 ||
                Math.abs(reopened.getPage(0).getWidth() - w * factor) > 0.01 ||
                Math.abs(reopened.getPage(0).getHeight() - h * factor) > 0.01
            )
                throw Error('PDF verification failed.');
            proof = thumbnail(c);
        } else if (['PNG', 'JPEG', 'WEBP'].includes(f)) {
            blob = await encode(c, f, o.quality);
            const bitmap = await createImageBitmap(blob);
            try {
                if (bitmap.width !== w || bitmap.height !== h) throw Error('Encoded dimensions changed.');
                proof = thumbnail(bitmap);
            } finally {
                bitmap.close();
            }
        } else {
            const result = await magick(await encode(c), f, true, o.quality);
            if (result.w !== w || result.h !== h) throw Error('Encoded dimensions changed.');
            blob = new Blob([result.output], { type: mime(f) });
            proof = raster(result.proof);
        }
        if (!signature(f, await head(blob))) throw Error('Format verification failed. No file saved.');
        return { blob, proof, w, h };
    }
    function options() {
        const o = {};
        for (const el of root.querySelectorAll('#settings input,#settings select'))
            o[el.id] =
                el.type === 'checkbox'
                    ? el.checked
                    : el.dataset.number !== undefined
                      ? Number(el.value)
                      : el.value;
        return o;
    }
    function download(blob, name) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    function action(host, title, fn) {
        const b = document.createElement('button');
        b.textContent = title;
        b.onclick = fn;
        host.append(b);
        return b;
    }
    function row(title, detail) {
        const item = document.createElement('div');
        item.className = 'entry';
        const label = document.createElement('div'),
            name = document.createElement('b'),
            note = document.createElement('small');
        name.textContent = title;
        note.textContent = detail;
        label.append(name, note);
        item.append(label);
        return item;
    }
    function clearResults() {
        for (const r of results) {
            URL.revokeObjectURL(r.preview);
        }
        results = [];
        totalBytes = 0;
        $('outputs').replaceChildren();
        $('viewer').hidden = $('summary').hidden = true;
        $('zip').disabled = true;
        $('proof').removeAttribute('src');
    }
    // Preview and export share the decoder, PDF reader and worker. Serialize them so
    // rapid edits cannot replace a worker's reply handler or render a stale frame.
    const liveCanvas = $('liveCanvas'),
        stage = $('liveStage'),
        thumbs = new WeakMap();
    let selected,
        cache,
        frame,
        version = 0,
        timer,
        serial = Promise.resolve(),
        original = false,
        drag,
        displayBrightness = 100;
    function liveStatus(message, error = false) {
        put('liveStatus', message);
        $('liveStatus').toggleAttribute('data-error', error);
    }
    function forgetSource() {
        release(cache?.image);
        cache = null;
    }
    function forgetFrame() {
        release(frame);
        frame = null;
    }
    function fileKey(file, o) {
        const f = input(file.name);
        if (raw.includes(f)) return [o.wb, o.bright, o.half].join('/');
        if (f === 'PDF') return [o.range, o.dpi, o.transparent, o.matte, val('livePage')].join('/');
        return f === 'SVG' ? String(o.svg) : '';
    }
    function same(file, o) {
        return cache?.file === file && cache.key === fileKey(file, o);
    }
    function sizeLive() {
        if (liveCanvas.hidden) return;
        const zoom = num('liveZoom');
        const factor = Math.min(
            stage.clientWidth / liveCanvas.width,
            Math.min(innerHeight * 0.52, 540) / liveCanvas.height,
        );
        liveCanvas.style.width = Math.max(1, Math.floor(liveCanvas.width * factor * zoom)) + 'px';
        liveCanvas.style.height = 'auto';
        liveCanvas.classList.toggle('zoomed', zoom > 1);
    }
    new ResizeObserver(sizeLive).observe(stage);
    function paint() {
        const img = original ? (cache?.file === selected ? cache.image : null) : frame;
        if (!img) return;
        const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale)),
            height = Math.max(1, Math.round(img.height * scale));
        if (liveCanvas.width !== width) liveCanvas.width = width;
        if (liveCanvas.height !== height) liveCanvas.height = height;
        const g = liveCanvas.getContext('2d');
        g.clearRect(0, 0, width, height);
        g.drawImage(img, 0, 0, width, height);
        liveCanvas.style.filter = '';
        liveCanvas.hidden = false;
        $('liveEmpty').hidden = true;
        sizeLive();
    }
    function mode(showOriginal) {
        original = showOriginal;
        $('original').setAttribute('aria-pressed', original);
        $('edited').setAttribute('aria-pressed', !original);
        paint();
    }
    function empty(message) {
        liveCanvas.style.filter = '';
        liveCanvas.hidden = true;
        liveCanvas.width = liveCanvas.height = 1;
        $('liveEmpty').hidden = false;
        put('liveEmpty', message);
        put('liveSize', '');
    }
    function resetPage() {
        $('livePage').replaceChildren();
        $('livePage').hidden = true;
    }
    function selectFile(index) {
        const file = files[index];
        if (selected !== file) {
            task?.cancel();
            abort?.();
            selected = file;
            resetPage();
            forgetFrame();
            empty('Opening file…');
            $('liveZoom').value = '1';
            stage.scrollLeft = stage.scrollTop = 0;
            mode(false);
        }
        sync();
        schedule(0);
    }
    function updateThumb(file, image) {
        const scale = Math.min(1, 96 / Math.max(image.width, image.height));
        const c = make(
            Math.max(1, Math.round(image.width * scale)),
            Math.max(1, Math.round(image.height * scale)),
        );
        c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
        thumbs.set(file, c.toDataURL('image/png'));
        release(c);
        const thumb = $('queue').children[files.indexOf(file)]?.querySelector('img');
        if (thumb) {
            thumb.src = thumbs.get(file);
            thumb.hidden = false;
        }
    }
    async function openPreview(file, o) {
        const fmt = input(file.name);
        if (fmt !== 'PDF') return decode(file, fmt, o);
        const pdf = await loadPDF(file);
        try {
            const selection = pages(o.range, pdf.numPages);
            if (selection.length > 100) throw Error('Select up to 100 pages with a page range.');
            const page = $('livePage'),
                previous = Number(page.value);
            if (selected !== file || o.range !== val('range')) throw Error('Selection changed.');
            page.replaceChildren(...selection.map((n) => new Option('Page ' + n + ' of ' + pdf.numPages, n)));
            page.value = selection.includes(previous) ? previous : selection[0];
            page.hidden = selection.length < 2;
            const rendered = Number(page.value);
            const result = await pageImage(pdf, rendered, o);
            if (rendered !== num('livePage')) {
                release(result);
                throw Error('Page selection changed.');
            }
            return result;
        } finally {
            await pdf.destroy();
        }
    }
    async function renderLive(id) {
        if (version !== id || busy || !selected) return;
        const file = selected,
            o = options();
        let draft, proof;

        try {
            if (!same(file, o)) {
                forgetSource();
                const image = await openPreview(file, o);
                if (selected !== file || (input(file.name) === 'PDF' && id !== version)) {
                    release(image);
                    return;
                }
                cache = { file, key: fileKey(file, o), image };
                updateThumb(file, image);
            }
            if (id !== version) return;
            displayBrightness = o.bright;
            const image = cache.image;
            const dims = dimensions(image.width, image.height, o);
            const scale = Math.min(1, 1600 / Math.max(dims.w, dims.h));
            put(
                'liveSize',
                image.width + ' × ' + image.height + ' px → ' + dims.w + ' × ' + dims.h + ' px · ' + o.format,
            );
            draft = transform(image, o, scale);
            forgetFrame();
            frame = draft;
            draft = null;
            paint();
            if (input(file.name) === 'PDF' && o.format === 'PDF')
                throw Error('Choose an image destination for PDF pages.');
            liveStatus('Checking ' + o.format + ' preview…');
            const result = await output(frame, o);
            proof = result.proof;
            if (id !== version) return;
            forgetFrame();
            frame = proof;
            proof = null;
            paint();
            if (o.format === 'PDF')
                liveStatus(
                    'Page preview · ' +
                        (dims.w / o.outDpi).toFixed(2) +
                        ' × ' +
                        (dims.h / o.outDpi).toFixed(2) +
                        ' in at ' +
                        o.outDpi +
                        ' DPI',
                );
            else
                liveStatus(
                    scale < 1
                        ? 'Scaled preview · Convert for full resolution and exact file size.'
                        : 'Encoded preview · ' +
                              size(result.blob.size) +
                              ' (' +
                              result.blob.size.toLocaleString() +
                              ' bytes)',
                );
        } catch (e) {
            if (id !== version) return;
            liveCanvas.style.filter = '';
            if (!same(file, o)) {
                empty('Preview unavailable');
                forgetFrame();
            } else {
                forgetFrame();
                mode(true);
            }
            liveStatus(e.message || 'Unable to preview this file.', true);
        } finally {
            release(draft);
            release(proof);
        }
    }
    function invalidate() {
        clearTimeout(timer);
        version++;
    }
    function schedule(delay = 110) {
        invalidate();
        const id = version;
        $('livePanel').hidden = !files.length;
        $('drop').hidden = !!files.length;
        if (!selected) {
            task?.cancel();
            abort?.();
            forgetFrame();
            forgetSource();
            empty('Opening file…');
            codec?.terminate();
            codec = null;
            return;
        }
        stopped = false;
        put('liveName', selected.name + ' · ' + size(selected.size));
        liveStatus(
            same(selected, options())
                ? 'Updating preview…'
                : 'Opening ' + input(selected.name) + ' on this device…',
        );
        timer = setTimeout(() => {
            serial = serial.then(() => renderLive(id));
        }, delay);
    }
    $('original').onclick = () => mode(true);
    $('edited').onclick = () => mode(false);
    $('livePage').onchange = () => schedule(0);
    $('liveZoom').onchange = () => {
        const x = (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth;
        const y = (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight;
        sizeLive();
        stage.scrollLeft = stage.scrollWidth * x - stage.clientWidth / 2;
        stage.scrollTop = stage.scrollHeight * y - stage.clientHeight / 2;
    };
    liveCanvas.onpointerdown = (e) => {
        if (!e.isPrimary || num('liveZoom') === 1) return;
        liveCanvas.setPointerCapture(e.pointerId);
        drag = { x: stage.scrollLeft + e.clientX, y: stage.scrollTop + e.clientY };
    };
    liveCanvas.onpointermove = (e) => {
        if (drag && e.isPrimary) {
            stage.scrollLeft = drag.x - e.clientX;
            stage.scrollTop = drag.y - e.clientY;
        }
    };
    liveCanvas.onpointerup =
        liveCanvas.onpointercancel =
        liveCanvas.onlostpointercapture =
            () => (drag = null);
    $('addFiles').onclick = () => $('files').click();

    function sync() {
        const o = options();
        $('queue').replaceChildren();
        files.forEach((file, i) => {
            const item = row(file.name, size(file.size) + ' · ' + input(file.name));
            const thumb = document.createElement('img');
            thumb.className = 'fileThumb';
            thumb.alt = '';
            thumb.hidden = !thumbs.has(file);
            if (!thumb.hidden) thumb.src = thumbs.get(file);
            item.prepend(thumb);
            item.classList.toggle('current', selected === file);
            if (files.length > 1) {
                const show = action(item, selected === file ? 'Viewing' : 'Preview', () => selectFile(i));
                show.disabled = selected === file;
            }
            action(item, 'Remove', () => {
                files.splice(i, 1);
                if (file === selected) selectFile(Math.min(i, files.length - 1));
                changed();
            });
            $('queue').append(item);
        });
        put(
            'count',
            files.length
                ? files.length + ' selected · ' + size(files.reduce((s, f) => s + f.size, 0))
                : 'No files selected',
        );
        $('convert').disabled = !files.length || busy;
        $('clear').disabled = !files.length;
        $('pdfSettings').hidden = !files.some((f) => input(f.name) === 'PDF');
        $('svgSettings').hidden = !files.some((f) => input(f.name) === 'SVG');
        $('rawSettings').hidden = !files.some((f) => raw.includes(input(f.name)));
        $('boxSettings').hidden = !['fit', 'cover', 'contain'].includes(o.fit) || o.format === 'ICO';
        $('scaleSettings').hidden = o.fit !== 'scale' || o.format === 'ICO';
        $('fitSettings').hidden = o.format === 'ICO';
        $('iconSettings').hidden = o.format !== 'ICO';
        $('enlargeSettings').hidden = o.fit !== 'fit';
        $('outSettings').hidden = o.format !== 'PDF';
        $('qualitySettings').hidden = !['JPEG', 'WEBP', 'JXL', 'AVIF', 'JP2'].includes(o.format);
        put('q', o.quality + '%');
        put('exposure', o.bright + '%');
        put(
            'formatNote',
            ['JPEG', 'PPM', 'PGM', 'BMP', 'GIF', 'PCX'].includes(o.format)
                ? 'Transparency uses the matte color.'
                : o.format === 'PDF'
                  ? 'Each image becomes a separate PDF.'
                  : o.format === 'ICO'
                    ? 'Artwork is centered inside a square.'
                    : '',
        );
        put('convert', files.length > 1 ? 'Convert ' + files.length + ' files' : 'Convert to ' + o.format);
    }
    function changed(e) {
        clearResults();
        if (e?.target.id === 'range') resetPage();
        if (e && e.target.id !== 'suffix' && original) mode(false);
        if (
            e?.target.id === 'bright' &&
            selected &&
            raw.includes(input(selected.name)) &&
            !liveCanvas.hidden
        ) {
            // Immediate visual feedback while LibRaw develops the exact exposure.
            liveCanvas.style.filter = 'brightness(' + num('bright') / displayBrightness + ')';
        }
        if (!files.includes(selected)) selectFile(0);
        else {
            sync();
            if (e?.target.id !== 'suffix') schedule(e?.target.id === 'bright' ? 230 : 80);
        }
        say(
            files.length
                ? 'Ready. Check the settings and convert to verify each output.'
                : 'Choose files to begin.',
        );
    }
    function add(list) {
        if (busy) return;
        let failed = [];
        const before = files.length;
        for (const f of list) {
            try {
                input(f.name);
                if (
                    files.length >= 24 ||
                    f.size > 120000000 ||
                    files.reduce((s, a) => s + a.size, 0) + f.size > 300000000 ||
                    !f.size
                )
                    throw Error('Check file size or batch limit.');
                files.push(f);
            } catch (e) {
                failed.push(f.name + ' · ' + e.message);
            }
        }
        if (files.length > before) {
            selectFile(before);
            changed();
        }
        if (failed.length) say(failed.join(' / '));
    }
    function preview(r) {
        $('viewer').hidden = false;
        $('proof').src = r.preview;
        put('proofTitle', r.name + ' · ' + r.w + ' × ' + r.h + ' px · ' + size(r.blob.size));
        $('proof').classList.remove('actual');
    }
    async function saveCloud(r, b) {
        if (!window.PZCCloudSave?.save) return say('Cloud unavailable. Download this file instead.');
        b.disabled = true;
        try {
            await window.PZCCloudSave.save([{ name: r.name, blob: r.blob }], {
                folder: 'Tools/Image Converter',
            });
        } catch (e) {
            say(e.message);
        } finally {
            b.disabled = false;
        }
    }
    function record(file, page, result, o) {
        const stem =
            file.name
                .replace(/\.[^.]+$/, '')
                .replace(/[^\p{L}\p{N} ._-]/gu, '_')
                .slice(0, 90) || 'image';
        const name =
            String(results.length + 1).padStart(2, '0') +
            '-' +
            stem +
            (page ? '-p' + String(page).padStart(3, '0') : '') +
            o.suffix.replace(/[^a-zA-Z0-9_-]/g, '') +
            '.' +
            formats[o.format][0];
        const item = row(
            name,
            result.w + ' × ' + result.h + ' px · ' + size(result.blob.size) + ' · Verified ' + o.format,
        );
        const r = { ...result, name };
        results.push(r);
        totalBytes += r.blob.size;
        action(item, 'View', () => preview(r));
        action(item, 'Download', () => download(r.blob, name)).className = 'primary';
        if (root.hasAttribute('data-cloud')) {
            const b = action(item, 'Save to Cloud', () => saveCloud(r, b));
        }
        $('outputs').append(item);
        if (results.length === 1) preview(r);
    }
    function lock(state) {
        busy = state;
        for (const k of ['inputs', 'settings']) $(k).inert = state;
        $('progress').hidden = $('cancel').hidden = !state;
        $('convert').disabled = state || !files.length;
        $('zip').disabled = state || !results.length || totalBytes > 250000000;
    }
    async function run() {
        if (busy || !files.length) return;
        for (const el of root.querySelectorAll('#settings input'))
            if (!el.closest('[hidden]') && !el.reportValidity()) return;
        stopped = false;
        clearResults();
        lock(true);
        invalidate();
        say('Preparing conversion…');
        await serial;
        if (cache && !same(selected, options())) forgetSource();
        $('status').closest('section').scrollIntoView({ block: 'center' });
        let failures = 0,
            attempts = 0;
        const o = options();
        function report(title, e) {
            if (stopped) return;
            failures++;
            const node = row(title, e.message || 'Unable to convert.');
            node.classList.add('error');
            $('outputs').append(node);
        }
        try {
            for (const [index, file] of files.entries()) {
                if (stopped) break;
                let pdf;
                try {
                    const fmt = input(file.name);
                    say('Opening ' + file.name + '…');
                    if (fmt === 'PDF') {
                        if (o.format === 'PDF') throw Error('For PDF inputs choose an image output.');
                        pdf = await loadPDF(file);
                    }
                    const selection = pdf ? pages(o.range, pdf.numPages) : [0];
                    if (selection.length + attempts > 100)
                        throw Error('Limit this batch to 100 outputs using page ranges.');
                    for (const n of selection) {
                        if (stopped) break;
                        attempts++;
                        let source, c, encoded;
                        try {
                            say(
                                'Converting ' +
                                    file.name +
                                    (n ? ' · page ' + n + ' of ' + pdf.numPages : '') +
                                    ' → ' +
                                    o.format,
                            );
                            const cached = same(file, o) && (!n || n === num('livePage'));
                            source = cached
                                ? cache.image
                                : n
                                  ? await pageImage(pdf, n, o)
                                  : await decode(file, fmt, o);
                            halt();
                            c = transform(source, o);
                            if (!cached) release(source);
                            source = null;
                            encoded = await output(c, o);
                            halt();
                            if (totalBytes + encoded.blob.size > 350000000)
                                throw Error('Results exceed 350 MB. Reduce the batch or image size.');
                            const { proof, ...result } = encoded;
                            const thumb = thumbnail(proof),
                                previewBlob = await encode(thumb, 'PNG');
                            release(thumb);
                            halt();
                            record(file, n, { ...result, preview: URL.createObjectURL(previewBlob) }, o);
                        } catch (e) {
                            report(file.name + (n ? ' · page ' + n : ''), e);
                            if (n && !stopped && totalBytes > 340000000) break;
                        } finally {
                            if (source !== cache?.image) release(source);
                            release(c);
                            release(encoded?.proof);
                        }
                    }
                } catch (e) {
                    report(file.name, e);
                } finally {
                    await pdf?.destroy();
                }
            }
        } finally {
            codec?.terminate();
            codec = null;
            lock(false);
            if (
                !stopped &&
                (!same(selected, options()) ||
                    !frame ||
                    /Opening |Updating |Checking /.test($('liveStatus').textContent))
            )
                schedule(0);
            if (stopped) {
                liveCanvas.style.filter = '';
                liveStatus('Conversion canceled. Adjust settings to preview again.');
            }
            put(
                'summary',
                results.length +
                    ' verified · ' +
                    size(totalBytes) +
                    (totalBytes > 250000000 ? ' · Download separately above 250 MB.' : ''),
            );
            $('summary').hidden = false;
            say(
                (stopped ? 'Canceled. ' : '') +
                    results.length +
                    ' ready · ' +
                    failures +
                    ' failed. ' +
                    (results.length
                        ? 'Download individual files or a ZIP of completed results.'
                        : 'Check the file and settings.'),
            );
        }
    }
    $('zip').onclick = async () => {
        if (!results.length || busy) return;
        lock(true);
        $('cancel').hidden = true;
        try {
            const zip = new JSZip();
            for (const r of results) zip.file(r.name, r.blob);
            const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, (p) =>
                say('Creating ZIP · ' + Math.round(p.percent) + '%'),
            );
            download(blob, 'photozone-images.zip');
            say('ZIP ready.');
        } catch (e) {
            say('Download individually. ' + e.message);
        } finally {
            lock(false);
        }
    };
    $('cancel').onclick = () => {
        stopped = true;
        task?.cancel();
        abort?.();
        say('Stopping after the current operation…');
    };
    $('choose').onclick = () => $('files').click();
    $('files').onchange = (e) => {
        add(e.target.files);
        e.target.value = '';
    };
    $('inputs').ondragover = (e) => e.preventDefault();
    $('inputs').ondrop = (e) => {
        e.preventDefault();
        add(e.dataTransfer.files);
    };
    document.addEventListener('paste', (e) => {
        if (e.clipboardData.files.length) add(e.clipboardData.files);
    });
    $('clear').onclick = () => {
        files = [];
        changed();
    };
    $('convert').onclick = () => run().catch((e) => say(e.message));
    $('settings').oninput = changed;
    $('reset').onclick = () => {
        HTMLFormElement.prototype.reset.call($('settings'));
        resetPage();
        mode(false);
        changed();
    };
    $('proof').onclick = () => $('proof').classList.toggle('actual');
    for (const [f, info] of Object.entries(formats)) {
        if (f === 'WEBP' && !make(1, 1).toDataURL('image/webp').startsWith('data:image/webp')) continue;
        $('format').add(new Option(f + ' · ' + info[2], f));
    }
    $('files').accept = [
        ...native,
        ...raw,
        ...advanced,
        'svg',
        'pdf',
        'jpg',
        'tif',
        'jfif',
        'jpe',
        'hif',
        'jpf',
    ]
        .map((x) => '.' + x.toLowerCase())
        .join(',');
    sync();
})();
