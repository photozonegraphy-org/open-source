(() => {
    'use strict';
    const base = new URL('../', document.currentScript.src).href;
    const root = document.querySelector('.pzcsv'),
        $ = (id) => root.querySelector('#' + id);
    const palette = [
        'ffffff 142e46 007969 516677 142e46 ffffff 243b51 ffffff eff5f7 cddbe1',
        'faf9f7 292726 955529 605e5a 383533 ffffff 292726 faf9f7 f1efeb ccccc8',
        'ffffff 173a31 16714e 48655e 194a3a ffffff 213a32 ffffff edf6f1 caded3',
        'ffffff 571632 952349 755567 581e37 ffffff 422939 ffffff f9eff4 e6d1dd',
        'ffffff 0b2052 2150c2 475675 1b45a0 ffffff 14264e ffffff eef4ff c8d5ef',
        'ffffff 000000 222222 444444 000000 ffffff 000000 ffffff f3f3f3 cccccc',
    ];
    function theme() {
        palette[$('theme').selectedIndex]
            .split(' ')
            .forEach((c, i) => (root.querySelectorAll('#design input[type=color]')[i].value = '#' + c));
    }
    const sample = [
        'Project,Lead,Department,Delivery,Status',
        'Harbor House,M. Reid,Architecture,03 Apr,Complete',
        'Lake Avenue,A. Patel,Interiors,10 Apr,Complete',
        'West Pier,J. Chen,Planning,18 Apr,Approved',
        'Birch Court,A. Patel,Interiors,24 Apr,In review',
        'Union Square,M. Reid,Architecture,06 May,Approved',
        'Field Office,J. Chen,Planning,11 May,In review',
        'City Archive,S. Jones,Research,15 May,In review',
        'Civic Library,M. Reid,Architecture,02 Jun,Scheduled',
        'South Park,S. Jones,Research,09 Jun,Scheduled',
        'East Gallery,A. Patel,Interiors,17 Jun,Scheduled',
    ].join('\n');
    let source = sample,
        label = 'Example data',
        example = true,
        rows = [],
        cols = [],
        images = {},
        index = 0,
        count = 0,
        revision = 0,
        timer,
        worker,
        pending,
        ready = false,
        warning = '',
        busy = false,
        previewPage,
        task;
    let headings = [],
        pendingTemplate = null;
    const demoValues = new Map();
    const versions = { logo: 0, signature: 0 };
    function reset() {
        pendingTemplate = null;
        for (const field of root.querySelectorAll('#design input,#design select,#design textarea')) {
            if (field.type === 'checkbox') field.checked = field.defaultChecked;
            else if (field.tagName === 'SELECT') field.selectedIndex = 0;
            else field.value = field.defaultValue || '';
        }
        for (const id of Object.keys(versions)) clearImage(id);
        theme();
        $('title').value = $('name').value = label.replace(/\.[^.]+$/, '');
        if (example) {
            for (const [id, v] of Object.entries({
                title: 'PhotoZone Project Register',
                company: 'PhotoZone Studio',
                tagline: 'Cloud Architecture Design',
                reference: 'OPERATIONS     /     Q2 2026',
                contact: 'Sylhet, Bd\ninfo@photozonegraphy.com',
                intro: 'Project milestones for December through February. Delivery dates reflect the latest review with each core department lead.',
                signer: 'Istiak Ahmed Mozumder',
                role: 'Founder and Director',
                footer: 'PhotoZone Graphy     /     Internal circulation',
                name: 'project-register',
            })) {
                $(id).value = v;
                demoValues.set(id, v);
            }
        }
    }
    function importData(value, name, isSample = false) {
        source = value;
        label = name;
        $('fileName').textContent = name;
        $('filter').value = '';
        $('delimiter').selectedIndex = $('encoding').selectedIndex = $('direction').selectedIndex = 0;
        $('headers').checked = $('blank').checked = true;
        const clean = example || isSample;
        example = isSample;
        if (isSample) reset();
        else {
            if (clean && !pendingTemplate)
                for (const [id, v] of demoValues) if ($(id).value === v) $(id).value = '';
            const filename = name.replace(/\.[^.]+$/, '');
            $('name').value = filename;
            if (!clean || !$('title').value) $('title').value = filename;
        }
        parse();
    }
    function parse() {
        headings = [];
        rows = [];
        cols = [];
        warning = '';
        index = 0;
        $('columns').replaceChildren();
        $('sort').replaceChildren(new Option('File order', ''));
        try {
            let s =
                typeof source === 'string'
                    ? source
                    : new TextDecoder($('encoding').value, { fatal: true }).decode(source);
            if (s.length > 5000000) throw Error('Use up to 5 million characters.');
            if (!s.trim() || s.includes('\0'))
                throw Error('Empty data or incorrect encoding. Check the CSV encoding.');
            let size = 0,
                max = 0,
                quotes = false;
            Papa.parse(s.replace(/^\ufeff/, ''), {
                delimiter: ['', ',', ';', '\t', '|'][$('delimiter').selectedIndex],
                delimitersToGuess: [',', ';', '\t', '|'],
                skipEmptyLines: $('blank').checked ? 'greedy' : false,
                step({ data, errors }, parser) {
                    if (errors.some((e) => e.type === 'Quotes')) quotes = true;
                    max = Math.max(max, data.length);
                    size += data.join('').length;
                    if (
                        max > 100 ||
                        max * (rows.length + 1) > 60100 ||
                        rows.length >= 10001 ||
                        size > 1200000 ||
                        data.some((s) => s.length > 12000)
                    ) {
                        parser.abort();
                        throw Error(
                            'Reduce the file to 100 columns, 10,000 rows, 60,000 cells, 1.2 million characters and 12,000 characters per cell.',
                        );
                    }
                    rows.push(data);
                },
            });
            if (quotes) throw Error('Unbalanced or invalid quotes. Check your separator and quoted fields.');
            const names = $('headers').checked ? rows.shift() : [];
            if (!rows.length) throw Error('No data rows. Turn off the header option for a single row.');
            if (rows.length > 10000 || max * rows.length > 60000)
                throw Error('Reduce the number of rows or columns.');
            if (rows.some((r) => r.length !== max) || ($('headers').checked && names.length !== max))
                warning = 'Uneven rows were padded with empty cells. Check your separator.';
            for (const r of rows) while (r.length < max) r.push('');
            for (let id = 0; id < max; id++) {
                const name = names[id] || 'Column ' + (id + 1);
                headings.push(name);
                cols.push({
                    name,
                    id,
                    on: true,
                    align: rows.slice(0, 40).every((r) => /^-?\d+(\.\d+)?$/.test(r[id])) ? 'Right' : 'Left',
                    format: 'Original',
                    weight: 0,
                    bold: false,
                });
                $('sort').add(new Option(name, String(id)));
            }
            drawCols();
            if (pendingTemplate && !example) {
                if (!setColumns(pendingTemplate))
                    warning += ' Template columns skipped because the source headings differ.';
                pendingTemplate = null;
            }
            update();
        } catch (e) {
            rows = [];
            fail(e.message);
        }
    }
    function drawCols() {
        $('columns').replaceChildren();
        cols.forEach((c, i) => {
            const box = document.createElement('div');
            box.className = 'col';
            box.innerHTML =
                '<div class="row"><label><input type="checkbox" data-k="on">Column ' +
                (c.id + 1) +
                '</label><label><input type="checkbox" data-k="bold">Bold</label><button aria-label="Move up">↑</button><button aria-label="Move down">↓</button></div><label>Heading<textarea rows="1" data-k="name"></textarea></label><div class="pair"><label>Align<select data-k="align"><option>Left</option><option>Center</option><option>Right</option></select></label><label>Width weight<input type="number" data-k="weight" min="0" max="100" required></label></div><label>Format<select data-k="format"><option>Original</option><option>Decimal</option><option>Percent</option><option>USD</option><option>EUR</option><option>GBP</option><option>INR</option></select></label>';
            box.querySelectorAll('[data-k]').forEach((el) => {
                const k = el.dataset.k,
                    attr = el.type === 'checkbox' ? 'checked' : 'value';
                el[attr] = c[k];
                el.oninput = () => {
                    c[k] = k === 'weight' ? +el.value : el[attr];
                    if (k === 'name') $('sort').options[c.id + 1].text = c.name;
                };
            });
            box.querySelectorAll('button').forEach((btn, j) => {
                const to = i + (j ? 1 : -1);
                btn.disabled = !cols[to];
                btn.onclick = () => {
                    [cols[i], cols[to]] = [cols[to], cols[i]];
                    drawCols();
                    update();
                };
            });
            $('columns').append(box);
        });
    }
    function settings() {
        const o = { ...images };
        for (const el of root.querySelectorAll('#design input,#design textarea,#design select')) {
            if (el.type === 'file') continue;
            o[el.id] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? +el.value : el.value;
        }
        for (const k of ['body', 'display']) o[k] = o[k].toLowerCase().replaceAll(' ', '-');
        return o;
    }
    function prepare() {
        if (!rows.length) throw Error('Check your input data before continuing.');
        const invalid = root.querySelector('.side :invalid');
        if (invalid)
            throw Error(
                invalid.closest('label').firstChild.textContent +
                    ' — enter a value from ' +
                    invalid.min +
                    ' to ' +
                    invalid.max +
                    '.',
            );
        const active = cols.filter((c) => c.on);
        if (!active.length) throw Error('Show at least one column.');
        const q = $('filter').value.toLowerCase();
        let out = rows.filter((r) => !q || active.some((c) => r[c.id].toLowerCase().includes(q)));
        $('stats').textContent = out.length + ' of ' + rows.length + ' rows · ' + active.length + ' columns';
        if (!out.length) throw Error('No rows match your filter.');
        const sort = $('sort').value;
        if (sort !== '') {
            const cmp = new Intl.Collator(undefined, { numeric: true });
            out.sort(
                (a, b) =>
                    ($('direction').selectedIndex ? -1 : 1) *
                    (/^-?\d+(\.\d+)?$/.test(a[sort]) && /^-?\d+(\.\d+)?$/.test(b[sort])
                        ? Number(a[sort]) - Number(b[sort])
                        : cmp.compare(a[sort], b[sort])),
            );
        }
        const formats = active
            .filter((c) => c.format !== 'Original')
            .map((c) => [
                c.id,
                new Intl.NumberFormat('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                    ...(c.format === 'Decimal'
                        ? {}
                        : c.format === 'Percent'
                          ? { style: 'percent' }
                          : { style: 'currency', currency: c.format, currencyDisplay: 'code' }),
                }),
            ]);
        if (formats.length)
            out = out.map((r) => {
                const a = r.slice();
                for (const [i, fmt] of formats)
                    if (/^-?\d+(\.\d+)?$/.test(a[i]) && Number.isFinite(+a[i])) a[i] = fmt.format(a[i]);
                return a;
            });
        return { o: settings(), rows: out, cols: active };
    }

    function controls() {
        if ($('saveDraft')) $('saveDraft').disabled = !ready || busy;
        for (const id of ['cloud', 'download']) if ($(id)) $(id).disabled = !ready || busy;
        $('next').disabled = !ready || busy || index >= count - 1;
        $('prev').disabled = !ready || busy || index <= 0;
        $('pageNo').disabled = !ready || busy;
    }
    function stop() {
        clearTimeout(timer);
        revision++;
        ready = false;
        task?.cancel();
        if (pending) {
            worker.terminate();
            worker = null;
            pending.reject(Error('Cancelled'));
            pending = null;
        }
        controls();
    }
    function fail(message) {
        stop();
        $('notice').textContent = message;
        $('status').textContent = 'Preview unavailable';
        root.querySelector('canvas').hidden = true;
        $('total').textContent = '';
        if (!rows.length) $('stats').textContent = 'Import failed';
    }
    function request(data, full = false) {
        return new Promise((resolve, reject) => {
            if (!worker) {
                const url = URL.createObjectURL(
                    new Blob(
                        [
                            'const base=' +
                                JSON.stringify(base) +
                                ';importScripts(base+"vendor/pdfkit.standalone.js",base+"src/layout.js",base+"src/worker.js");',
                        ],
                        { type: 'text/javascript' },
                    ),
                );
                worker = new Worker(url);
                URL.revokeObjectURL(url);
                worker.onerror = (e) => {
                    worker?.terminate();
                    worker = null;
                    pending?.reject(
                        Error(
                            e.message || 'Unable to load the PDF engine. Check your connection and reload.',
                        ),
                    );
                    pending = null;
                };
                worker.onmessage = ({ data: d }) => {
                    const p = pending;
                    pending = null;
                    if (d.error) p.reject(Error(d.error));
                    else p.resolve(d);
                };
            }
            pending = { resolve, reject };
            worker.postMessage({ data, index, full });
        });
    }
    let pdfjs, viewSize;
    function fit() {
        if (!viewSize) return;
        const { width, height } = viewSize,
            box = $('paperView'),
            z = $('zoom').selectedIndex;
        const scale =
            z > 1
                ? (parseInt($('zoom').value) * 0.01 * 96) / 72
                : Math.min((box.clientWidth - 44) / width, z ? Infinity : (box.clientHeight - 44) / height);
        root.querySelector('canvas').style.width = Math.max(1, scale * width) + 'px';
    }
    new ResizeObserver(fit).observe($('paperView'));
    async function render(r) {
        const canvas = document.createElement('canvas');
        canvas.setAttribute('aria-label', 'PDF page ' + (index + 1));
        const view = previewPage.getViewport({ scale: 1 });
        const viewport = previewPage.getViewport({
            scale: Math.min(3, 2700 / Math.max(view.width, view.height)),
        });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        task = previewPage.render({ canvasContext: canvas.getContext('2d'), viewport });
        await task.promise;
        if (r !== revision) return;
        task = null;
        root.querySelector('canvas').replaceWith(canvas);
        viewSize = view;
        fit();
        $('pageNo').value = index + 1;
        $('pageNo').max = count;
        $('total').textContent = 'of ' + count;
    }
    function update(rebuild = true) {
        stop();
        $('notice').textContent = warning;
        const r = revision;
        $('status').textContent = 'Updating PDF…';
        timer = setTimeout(
            async () => {
                let pdf;
                try {
                    const result = await request(rebuild ? prepare() : null);
                    if (r !== revision) return;
                    const path = base + 'vendor/pdfjs/';
                    pdfjs ??= await import(path + 'pdf.min.mjs');
                    pdfjs.GlobalWorkerOptions.workerSrc = path + 'pdf.worker.min.mjs';
                    pdf = await pdfjs.getDocument({
                        data: result.bytes,
                        isEvalSupported: false,
                        standardFontDataUrl: path + 'standard_fonts/',
                        wasmUrl: path + 'wasm/',
                    }).promise;
                    if (r !== revision) return;
                    const page = await pdf.getPage(1);
                    if (r !== revision) return;
                    previewPage = page;
                    index = result.index;
                    count = result.count;
                    await render(r);
                    if (r !== revision) return;
                    $('status').textContent =
                        $('paper').value +
                        ' · ' +
                        (viewSize.width > viewSize.height ? 'Landscape' : 'Portrait') +
                        ' · ' +
                        count +
                        ' page' +
                        (count === 1 ? '' : 's') +
                        (result.groups > 1 ? ' · ' + result.groups + ' column groups' : '') +
                        ' · Selectable PDF text';
                    ready = true;
                    controls();
                } catch (e) {
                    if (r === revision) fail(e.message);
                } finally {
                    await pdf?.destroy();
                }
            },
            rebuild ? 250 : 0,
        );
    }
    async function save(cloud) {
        if (!ready || busy) return;
        const r = revision;
        busy = true;
        controls();
        const status = $('status').textContent;
        $('status').textContent = 'Building all pages…';
        try {
            const { bytes } = await request(null, true);
            if (r !== revision) return;
            const name =
                ($('name')
                    .value.trim()
                    .replace(/[\\/:*?"<>|]/g, '-')
                    .replace(/\.pdf$/i, '') || 'report') + '.pdf';
            const blob = new Blob([bytes], { type: 'application/pdf' });
            if (cloud) {
                if (!window.PZCCloudSave) throw Error('Cloud is unavailable. Download your PDF instead.');
                await window.PZCCloudSave.save([{ name, blob }], { folder: 'Tools/CSV to PDF' });
            } else {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = name;
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 60000);
            }
        } catch (e) {
            if (r === revision) $('notice').textContent = e.message;
        } finally {
            busy = false;
            if (r === revision) $('status').textContent = status;
            controls();
        }
    }
    function clearImage(id) {
        versions[id]++;
        delete images[id];
        $(id).value = '';
        $('clear' + id).disabled = true;
        $(id + 'Name').textContent = 'PNG with transparency, JPEG or WebP';
    }
    for (const id of Object.keys(versions)) {
        $('clear' + id).onclick = () => {
            clearImage(id);
            update();
        };
        $(id).onchange = async () => {
            const f = $(id).files[0];
            if (!f) return;
            const version = ++versions[id];
            stop();
            $('status').textContent = 'Preparing image…';
            try {
                if (f.size > 10000000 || !/^image\/(png|jpeg|webp)$/.test(f.type))
                    throw Error('Use a PNG, JPEG or WebP up to 10 MB.');
                const img = await createImageBitmap(f);
                try {
                    if (version !== versions[id]) return;
                    const canvas = document.createElement('canvas'),
                        scale = Math.min(1, 1400 / Math.max(img.width, img.height));
                    canvas.width = Math.max(1, Math.round(img.width * scale));
                    canvas.height = Math.max(1, Math.round(img.height * scale));
                    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                    images[id] = { data: canvas.toDataURL(), w: canvas.width, h: canvas.height };
                    $(id + 'Name').textContent = f.name;
                    $('clear' + id).disabled = false;
                    update();
                } finally {
                    img.close();
                }
            } catch (e) {
                if (version === versions[id]) {
                    update();
                    $('notice').textContent = e.message;
                }
            }
        };
    }
    let upload = 0;
    async function open(f) {
        if (!f) return;
        const ticket = ++upload;
        stop();
        $('status').textContent = 'Reading CSV…';
        try {
            if (f.size > 5000000) throw Error('Choose a CSV file up to 5 MB.');
            const data = await f.arrayBuffer();
            if (ticket === upload) importData(data, f.name);
        } catch (e) {
            if (ticket === upload) {
                source = '';
                label = f.name;
                $('fileName').textContent = label;
                rows = [];
                cols = [];
                $('columns').replaceChildren();
                fail(e.message);
            }
        }
    }
    $('file').onchange = () => {
        open($('file').files[0]);
        $('file').value = '';
    };
    root.ondragover = (e) => {
        e.preventDefault();
        $('importBar').classList.add('drag');
    };
    root.ondragleave = () => $('importBar').classList.remove('drag');
    root.ondrop = (e) => {
        e.preventDefault();
        root.ondragleave();
        open(e.dataTransfer.files[0]);
    };
    root.querySelectorAll('[data-pick]').forEach((btn) => (btn.onclick = () => $(btn.dataset.pick).click()));
    $('pasteBtn').onclick = () => ($('pasteBox').hidden = !$('pasteBox').hidden);
    $('applyPaste').onclick = () => {
        upload++;
        importData($('paste').value, 'Pasted data');
        $('pasteBox').hidden = true;
    };
    $('sample').onclick = () => {
        upload++;
        importData(sample, 'Example data', true);
    };
    $('reset').onclick = () => {
        reset();
        update();
    };
    root.querySelector('.side').addEventListener('input', ({ target: t }) => {
        if (t.type === 'file' || t.id === 'name') return;
        if (['delimiter', 'encoding', 'headers', 'blank'].includes(t.id)) {
            parse();
            return;
        }
        if (t.id === 'theme') theme();
        update();
    });
    $('jump').onclick = () => root.querySelector('.preview').scrollIntoView();
    $('zoom').onchange = fit;
    function go(n) {
        if (ready && !busy) {
            index = Math.max(0, Math.min(count - 1, n));
            update(false);
        }
    }
    $('next').onclick = () => go(index + 1);
    $('prev').onclick = () => go(index - 1);
    $('pageNo').onchange = () => go(Math.round(+$('pageNo').value) - 1);
    $('download').onclick = () => save(false);
    if ($('cloud')) $('cloud').onclick = () => save(true);
    const schema = Array.from(
        root.querySelectorAll('#design input:not([type=file]), #design select, #design textarea'),
    );
    const importOptions = ['encoding', 'delimiter', 'headers', 'blank'];
    const viewOptions = ['filter', 'sort', 'direction', 'zoom', 'name'];
    function getFields(fields) {
        return Object.fromEntries(
            fields.map((el) => [el.id, el.type === 'checkbox' ? el.checked : el.value]),
        );
    }
    function setFields(fields, values) {
        for (const el of fields) el[el.type === 'checkbox' ? 'checked' : 'value'] = values[el.id];
    }
    function snapshot(draft) {
        if (draft && (!ready || busy)) throw Error('Wait for a valid preview before saving a file.');
        if (root.querySelector('.side :invalid'))
            throw Error('Correct the highlighted report settings before saving.');
        const result = { fields: getFields(schema), images: { ...images } };
        if (!draft && !$('withSign').checked) delete result.images.signature;
        if ((draft || $('withColumns').checked) && cols.length && rows.length) {
            if (cols.some((c) => c.name.length > 12000))
                throw Error('Shorten the column headings before saving.');
            result.headings = headings;
            result.columns = cols;
        }
        if (draft)
            Object.assign(result, {
                source,
                label,
                example,
                index,
                options: getFields([...importOptions, ...viewOptions].map($)),
            });
        return result;
    }
    function setColumns(t) {
        if (!t.columns) return true;
        if (t.headings.length !== headings.length || t.headings.some((v, i) => headings[i] !== v))
            return false;
        cols = t.columns.map((c) => ({ ...c }));
        for (const c of cols) $('sort').options[c.id + 1].text = c.name;
        drawCols();
        return true;
    }
    function loadDesign(t) {
        setFields(schema, t.fields);
        for (const id of Object.keys(versions)) {
            clearImage(id);
            if (t.images[id]) {
                images[id] = t.images[id];
                $(id + 'Name').textContent = 'Restored image · ' + images[id].w + ' × ' + images[id].h;
                $('clear' + id).disabled = false;
            }
        }
    }
    function apply(t) {
        loadDesign(t);
        pendingTemplate = example ? t : null;
        const matched = setColumns(t);
        index = 0;
        update();
        return matched;
    }
    function restore(t) {
        ++upload;
        pendingTemplate = null;
        source = t.source;
        label = t.label;
        example = t.example;
        $('fileName').textContent = label;
        $('paste').value = '';
        $('pasteBox').hidden = true;
        setFields(importOptions.map($), t.options);
        loadDesign(t);
        parse();
        if (!rows.length || !setColumns(t)) throw Error('The saved file could not be restored.');
        setFields(viewOptions.map($), t.options);
        index = t.index;
        update();
    }
    if ($('localLibrary') && typeof setupReportLibrary === 'function')
        setupReportLibrary({ $, snapshot, apply, restore, schema });
    importData(sample, label, true);
})();
