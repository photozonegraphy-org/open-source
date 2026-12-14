'use strict';
(() => {
    const root = document.querySelector('.pzfs'),
        $ = (id) => root.querySelector('#' + id),
        all = (q) => [...root.querySelectorAll(q)],
        v = (id) => $(id).value,
        n = (id) => Number(v(id)),
        base = new URL('../', document.currentScript.src),
        E = forensicEngine(),
        pic = $('picture'),
        over = $('overlay'),
        stage = $('stage'),
        sheet = $('sheet'),
        data = $('data'),
        params = $('params');
    const C = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
        ctx = (c) => c.getContext('2d', { willReadFrequently: true }),
        el = (tag, text = '', cls = '') => {
            const e = document.createElement(tag);
            e.textContent = text;
            e.className = cls;
            return e;
        },
        btn = (name, fn) => {
            const b = el('button', name);
            b.onclick = fn;
            return b;
        };
    const group = (...nodes) => {
            const g = el('div', '', 'row');
            g.append(...nodes);
            return g;
        },
        msg = (s = '', error = false) => {
            $('message').textContent = s;
            $('message').classList.toggle('error', error);
        },
        press = (k, x) =>
            all('[data-' + k + ']').forEach((b) => b.setAttribute('aria-pressed', b.dataset[k] === x));
    const sections = {
        File: ['Overview', 'Metadata', 'Thumbnail', 'JPEG', 'Credentials', 'AI'],
        Compare: ['Difference', 'Compare tags', 'Hashes'],
        Compression: ['ELA', 'Ghosts', 'Blocks'],
        'Image structure': ['Clones', 'Noise', 'Lighting', 'Resampling', 'Edges', 'Channels', 'Magnifier'],
    };
    const tools = {
        Overview: [
            'Overview',
            'Start with the original file. These observations cannot by themselves establish authenticity.',
        ],
        Metadata: [
            'Metadata inspector',
            'Search decoded EXIF, GPS, IPTC, XMP and other supported tags. Metadata can be changed or removed.',
        ],
        Thumbnail: [
            'Hidden thumbnail',
            'Extract an embedded EXIF preview when present. Orientation, crop and color can differ from the main image.',
        ],
        JPEG: [
            'JPEG quantization',
            'Inspect recorded DQT matrices in natural order, sampling factors and coding markers. Matching tables do not identify a specific editor.',
        ],
        Credentials: [
            'C2PA verification',
            'Check embedded Content Credentials with the official SDK. Local signature and asset checks only. Signer trust, remote manifests and live revocation are outside this check.',
        ],
        AI: [
            'AI image detection',
            'Choose a model below. Files stay on device. Model scores can disagree and are not calibrated probabilities of authorship.',
        ],
        Difference: [
            'Image difference',
            'Compare decoded RGB and alpha values at matching coordinates. Metrics refer to the selected area. Geometry and color management affect the result.',
        ],
        'Compare tags': [
            'Metadata comparison',
            'Compare decoded fields by group and name. A is the submission and B the reference.',
        ],
        Hashes: [
            'Perceptual hashes',
            'SHA-256 compares original file bytes. Visual hashes compare low-frequency content, brightness and horizontal gradients. Smaller bit distances indicate more similar signatures.',
        ],
        ELA: [
            'Error level analysis',
            'Re-encode at a chosen JPEG quality and amplify absolute RGB differences. Detail, sharpening and prior compression all affect brightness.',
        ],
        Ghosts: [
            'JPEG ghost scan',
            'Compare JPEG errors across quality levels. Select an area and inspect local minima against the whole image. Minima alone cannot establish an earlier save.',
        ],
        Blocks: [
            'JPEG block grid',
            'Compare edge differences across a chosen 8-pixel grid phase and other boundaries. Cropping or orientation may change grid alignment.',
        ],
        Clones: [
            'Clone detection',
            'Match textured blocks with consistent translations. Repeating textures can match naturally. Rotation, scaling, blur and heavy compression may hide matches.',
        ],
        Noise: [
            'Noise analysis',
            'Local RMS of a high-pass luminance residual. This estimates texture and noise together. It is not a camera fingerprint.',
        ],
        Lighting: [
            'Lighting analysis',
            'Inspect smoothed brightness and directional gradients. Color, material and geometry affect shading. This view does not recover a physical light source.',
        ],
        Resampling: [
            'Resampling traces',
            'Look for periodicity in average row and column second differences. Repeated patterns and JPEG grids also cause peaks. This cannot confirm an edit or its angle.',
        ],
        Edges: [
            'Edge strength',
            'Local RMS of horizontal and vertical brightness gradients. Look for inconsistent edge sharpness.',
        ],
        Channels: [
            'Channels & bits',
            'Isolate decoded RGB, alpha or luminance-derived channels and their bit planes. JPEG decoding changes low bits.',
        ],
        Magnifier: [
            'Pixel magnifier',
            'Click a pixel to lock the magnifier. Nudge with arrow keys and press Escape to unlock. Values are browser-decoded sRGB.',
        ],
    };
    const auto = ['ELA', 'Difference', 'Blocks', 'Noise', 'Lighting', 'Edges', 'Channels', 'Resampling'],
        maps = [...auto, 'Clones', 'Ghosts'];
    const controls = {
        quality: ['JPEG quality', 10, 100, 90],
        gain: ['Amplification', 1, 100, 12],
        threshold: ['Ignore values up to', 0, 100, 0],
        palette: ['Display', 'RGB|Heat|Gray|Cyan'],
        radius: ['Window radius (px)', 0, 60, 3],
        phase: ['Grid phase', 0, 7, 0],
        low: ['Minimum quality', 10, 95, 55],
        high: ['Maximum quality', 20, 100, 100],
        step: ['Quality increment', 1, 15, 5],
        block: ['Block side (px)', 6, 40, 12],
        texture: ['Minimum contrast', 2, 100, 22],
        error: ['Mean RGB tolerance', 0, 25, 4],
        distance: ['Minimum separation (px)', 5, 250, 36],
        matches: ['Minimum block pairs', 2, 50, 5],
        channel: ['Channel', 'Red|Green|Blue|Alpha|Luma|Cb|Cr'],
        plane: ['Bit plane · 8 shows all', 0, 8, 8],
        angle: ['Gradient direction (°)', 0, 360, 45],
        relief: ['Directional relief'],
        fit: ['Rescale B to match A'],
    };
    const sets = {
        ELA: 'quality gain threshold palette',
        Difference: 'fit gain threshold palette',
        Ghosts: 'low high step radius gain palette',
        Blocks: 'phase gain palette',
        Noise: 'radius gain palette',
        Lighting: 'radius relief angle gain palette',
        Resampling: 'radius gain palette',
        Clones: 'block texture error distance matches',
        Edges: 'radius gain palette',
        Channels: 'channel plane palette',
    };
    const models = [
        [
            'Detectra v3',
            '43.7 MB',
            '384 px center crop. Binary classifier. Fine details outside the crop are ignored.',
            'https://huggingface.co/TensorFold/detectra-v1',
        ],
        [
            'CIFAKE ViT',
            '87.3 MB',
            '224 px whole image. Trained on CIFAKE. Limited coverage of newer generators.',
            'https://huggingface.co/onnx-community/ai-image-detection-ONNX',
        ],
        [
            'AI source detector',
            '86.8 MB',
            '224 px whole image. Five training labels. These cannot identify which service created a photo.',
            'https://huggingface.co/onnx-community/ai-source-detector-ONNX',
        ],
    ];
    let A,
        B,
        W = 0,
        H = 0,
        r,
        mode = 'Overview',
        view = 'Original',
        result,
        details,
        tableRows,
        job,
        timer,
        readId = 0,
        loading = false,
        aiWorker,
        api,
        grid = false,
        selecting = false,
        drag,
        spot,
        fixed = false,
        thumbURL,
        history = [],
        serial = 0,
        paint;
    function download(blob, name) {
        const a = el('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    function createWorker(fn) {
        const u = URL.createObjectURL(
            new Blob([forensicEngine.toString() + ';(' + fn.toString() + ')()'], { type: 'text/javascript' }),
        );
        try {
            return new Worker(u);
        } finally {
            URL.revokeObjectURL(u);
        }
    }
    function compute(worker, payload) {
        return new Promise((resolve, reject) => {
            worker.onmessage = ({ data }) => {
                if (data.status) {
                    $('progress').textContent = data.status;
                    return;
                }
                if (data.error) reject(Error(data.error));
                else resolve(data);
            };
            worker.onerror = (e) => reject(Error(e.message || 'Worker unavailable. Try a smaller file.'));
            worker.postMessage(payload);
        });
    }
    function cancel() {
        clearTimeout(timer);
        if (job) {
            job.cancelled = true;
            if (job.worker === aiWorker) aiWorker = null;
            job.worker?.terminate();
            job = null;
        }
        $('busy').hidden = true;
        $('run').disabled = false;
    }
    async function jobRun(label, fn) {
        if (loading || !A) return;
        cancel();
        msg();
        const token = (job = {});
        $('busy').hidden = false;
        $('progress').textContent = label;
        $('run').disabled = true;
        try {
            await fn(token);
        } catch (e) {
            if (token === job) msg(e.message || 'Could not complete this analysis.', true);
        } finally {
            if (token === job) {
                if (token.worker !== aiWorker) token.worker?.terminate();
                job = null;
                $('busy').hidden = true;
                $('run').disabled = false;
            }
        }
    }
    function summary(rows) {
        $('summary').replaceChildren();
        for (const [label, value] of Object.entries(rows)) {
            $('summary').append(group(el('span', label), el('b', value)));
        }
    }
    function resetData(title) {
        $('resultTitle').textContent = title;
        data.replaceChildren();
        $('csv').hidden = true;
        tableRows = null;
        if (thumbURL) URL.revokeObjectURL(thumbURL);
        thumbURL = null;
    }
    function table(keys, rows, where = data, exportable = true) {
        const wrap = el('div', '', 'scroll'),
            t = el('table'),
            head = t.createTHead().insertRow();
        for (const k of keys) head.append(el('th', k));
        const body = t.createTBody();
        for (const row of rows.slice(0, 2000)) {
            const line = body.insertRow();
            for (const value of row) line.append(el('td', value));
        }
        wrap.append(t);
        where.append(wrap);
        if (rows.length > 2000)
            where.append(el('p', 'First 2,000 entries displayed. CSV includes all filtered rows.'));
        if (exportable) {
            tableRows = [keys, ...rows];
            $('csv').hidden = !rows.length;
        }
        return t;
    }
    function sync() {
        const f = A?.info;
        $('sourceName').textContent = f
            ? f.file + ' · ' + W + ' × ' + H + ' px · ' + (f.bytes / 1e6).toFixed(2) + ' MB'
            : 'Photograph under review';
        $('refName').textContent = B
            ? B.info.file + ' · ' + B.info.w + ' × ' + B.info.h + ' px'
            : 'Optional original';
        $('compare').textContent = B ? 'Replace reference' : 'Add reference';
        for (const id of ['swap', 'discard']) $(id).disabled = !B || loading;
        for (const id of ['compare', 'save', 'cloud', 'report', 'clear', 'region', 'whole', 'grid'])
            if ($(id)) $(id).disabled = !A || loading;
        $('empty').hidden = !!A;
        sheet.hidden = !A;
        for (const b of all('[data-view]'))
            b.disabled =
                !A ||
                (['Analysis', 'Split'].includes(b.dataset.view) && !result) ||
                (b.dataset.view === 'Reference' && !B);
        $('split').hidden = view !== 'Split';
        $('grid').setAttribute('aria-pressed', grid);
        $('region').setAttribute('aria-pressed', selecting);
        $('area').textContent = r
            ? r.w === W && r.h === H
                ? 'Full image'
                : r.x + ', ' + r.y + ' · ' + r.w + ' × ' + r.h + ' px'
            : '';
        press('view', view);
        press('mode', mode);
        $('tool').value = mode;
        over.style.cursor = selecting ? 'crosshair' : view === 'Split' ? 'ew-resize' : 'crosshair';
    }
    function source() {
        return view === 'Reference' && B ? B.canvas : view === 'Analysis' && result ? result : A?.canvas;
    }
    function fit() {
        if (!A) return;
        const c = source(),
            w = c.width,
            h = c.height,
            z =
                v('zoom') === 'Fit'
                    ? Math.min((stage.clientWidth - 28) / w, (stage.clientHeight - 28) / h)
                    : parseFloat(v('zoom')) / 100;
        stage.classList.toggle('fit', v('zoom') === 'Fit');
        sheet.style.width = Math.max(1, Math.round(w * z)) + 'px';
        sheet.style.height = Math.max(1, Math.round(h * z)) + 'px';
        const scale = Math.min(1, Math.max(1, devicePixelRatio || 1) * z, 4096 / Math.max(w, h));
        for (const e of [pic, over]) {
            e.width = Math.max(1, Math.round(w * scale));
            e.height = Math.max(1, Math.round(h * scale));
            e.style.imageRendering = z > 1 ? 'pixelated' : 'auto';
        }
        draw();
    }
    function draw() {
        if (!A) return;
        const p = ctx(pic),
            w = pic.width,
            h = pic.height;
        p.clearRect(0, 0, w, h);
        p.drawImage(source(), 0, 0, w, h);
        if (view === 'Split' && result) {
            const k = n('wipe') / 100;
            p.save();
            p.beginPath();
            p.rect(w * k, 0, w, h);
            p.clip();
            p.drawImage(result, 0, 0, w, h);
            p.restore();
        }
        guides();
        sample();
    }
    function guides() {
        if (!A) return;
        const p = ctx(over),
            w = over.width,
            h = over.height,
            c = source(),
            z = w / Math.max(1, over.clientWidth);
        p.clearRect(0, 0, w, h);
        if (grid && w / c.width / z >= 0.65) {
            p.beginPath();
            for (let i = 8; i < c.width; i += 8) {
                p.moveTo((i * w) / c.width, 0);
                p.lineTo((i * w) / c.width, h);
            }
            for (let j = 8; j < c.height; j += 8) {
                p.moveTo(0, (j * h) / c.height);
                p.lineTo(w, (j * h) / c.height);
            }
            p.lineWidth = 0.6 * z;
            p.strokeStyle = '#69f7e1a6';
            p.stroke();
        }
        if (view === 'Split') {
            p.fillStyle = 'white';
            p.fillRect((w * n('wipe')) / 100 - z, 0, z * 2, h);
        }
        if (view !== 'Reference' && r && (r.w < W || r.h < H)) {
            const x = (w * r.x) / W,
                y = (h * r.y) / H,
                a = (w * r.w) / W,
                b = (h * r.h) / H;
            p.fillStyle = '#04101b66';
            p.beginPath();
            p.rect(0, 0, w, h);
            p.rect(x, y, a, b);
            p.fill('evenodd');
            p.strokeStyle = '#51fcd7';
            p.lineWidth = 1.5 * z;
            p.strokeRect(x, y, a, b);
        }
        if (fixed && spot) {
            p.strokeStyle = '#ffb843';
            p.lineWidth = z * 1.5;
            p.beginPath();
            p.arc(((spot.x + 0.5) * w) / c.width, ((spot.y + 0.5) * h) / c.height, 6 * z, 0, 7);
            p.stroke();
        }
    }
    function sample() {
        if (!spot || !A) return;
        let c = source();
        const { x, y } = spot;
        if (x >= c.width || y >= c.height) return;
        if (view === 'Split' && x >= (n('wipe') * W) / 100 && result) c = result;
        const d = ctx(c).getImageData(x, y, 1, 1).data,
            hex =
                '#' +
                Array.from(d.slice(0, 3), (a) => a.toString(16).padStart(2, '0'))
                    .join('')
                    .toUpperCase();
        $('position').textContent = 'X ' + x + ' · Y ' + y;
        $('sample').textContent = hex + ' · RGBA ' + d.join(' / ');
        $('color').style.background = hex;
        const p = ctx($('detail')),
            z = parseInt(v('mag')),
            u = 128 - z / 2,
            t = 80 - z / 2;
        p.fillStyle = '#121e2b';
        p.fillRect(0, 0, 256, 160);
        p.imageSmoothingEnabled = false;
        p.drawImage(c, u - x * z, t - y * z, c.width * z, c.height * z);
        p.strokeStyle = '#0f1924';
        p.lineWidth = 3;
        p.strokeRect(u, t, z, z);
        p.strokeStyle = '#ffcc58';
        p.lineWidth = 1;
        p.strokeRect(u, t, z, z);
        $('pixel').textContent =
            (fixed ? 'Locked · click to release' : 'Click to lock') + ' · Luma ' + E.gray(d, 0).toFixed(1);
        if (B && A.canvas.width === B.canvas.width && A.canvas.height === B.canvas.height) {
            const a = ctx(A.canvas).getImageData(x, y, 1, 1).data,
                b = ctx(B.canvas).getImageData(x, y, 1, 1).data;
            $('pixel').textContent += ' · Δ RGB ' + [0, 1, 2].map((k) => Math.abs(a[k] - b[k])).join('/');
        }
    }
    function show(t) {
        view = t;
        selecting = false;
        const c = source();
        if (c && (!spot || spot.x >= c.width || spot.y >= c.height))
            spot = { x: c.width >> 1, y: c.height >> 1 };
        sync();
        fit();
    }
    function clearMap() {
        if (A && spot && (spot.x >= W || spot.y >= H)) spot = { x: W >> 1, y: H >> 1 };
        result = null;
        details = null;
        view = 'Original';
        selecting = false;
        sync();
        fit();
    }
    function current() {
        return Object.fromEntries(
            [...params.querySelectorAll('input,select')].map((e) => [
                e.id,
                e.type === 'checkbox' ? e.checked : e.type === 'range' ? Number(e.value) : e.value,
            ]),
        );
    }
    function settings() {
        params.replaceChildren();
        for (const id of (sets[mode] || '').split(' ').filter(Boolean)) {
            const [label, a, b, c] = controls[id],
                l = el('label', label);
            const input = el(typeof a === 'string' ? 'select' : 'input');
            input.id = id;
            if (a === undefined) {
                input.type = 'checkbox';
                l.prepend(input);
            } else if (typeof a === 'string') {
                for (const opt of a.split('|'))
                    if (id !== 'palette' || ['ELA', 'Difference'].includes(mode) || opt !== 'RGB')
                        input.add(new Option(opt, opt));
                l.append(input);
            } else {
                input.type = 'range';
                input.min = a;
                input.max = b;
                input.value =
                    id === 'radius' && mode === 'Lighting'
                        ? 24
                        : id === 'gain' && mode === 'Difference'
                          ? 4
                          : c;
                const out = el('output', input.value);
                l.append(out, input);
                input.oninput = () => (out.value = input.value);
            }
            input.addEventListener('input', () => {
                if (auto.includes(mode)) {
                    cancel();
                    timer = setTimeout(analyze, 220);
                } else {
                    cancel();
                    clearMap();
                    resetData('Settings changed');
                    data.append(el('p', 'Run the analysis to refresh results.'));
                    summary({});
                }
            });
            params.append(l);
        }
        $('runBar').hidden = !maps.includes(mode);
        $('run').textContent =
            mode === 'Ghosts' ? 'Scan qualities' : mode === 'Clones' ? 'Find matches' : 'Analyze';
    }
    function baseRows(info) {
        const entries = [
            ['File', info.file],
            ['Size', info.bytes.toLocaleString() + ' bytes'],
            ['Media type', info.type],
            ['Decoded pixels', info.w + ' × ' + info.h],
            ['SHA-256', info.sha],
        ];
        for (const row of info.rows)
            if (
                /^(make|model|lensmodel|lens|software|datetimeoriginal|orientation|iso|exposuretime|fnumber|focallength|latitude|longitude|copyright|artist)$/i.test(
                    row.key,
                )
            )
                entries.push([row.group + ' · ' + row.key, row.value]);
        return entries;
    }
    function metadata(compare) {
        if (compare && !B) return data.append(el('p', 'Add a reference to compare fields.'));
        const f = el('input');
        f.type = 'search';
        f.placeholder = 'Search field names, groups and values';
        f.setAttribute('aria-label', f.placeholder);
        const select = el('select');
        select.setAttribute('aria-label', 'Metadata group');
        select.add(new Option('All groups', ''));
        const rows = new Map();
        for (const [name, file] of [
            ['a', A],
            ['b', compare ? B : null],
        ])
            for (const tag of file?.info.rows || []) {
                const key = tag.group + '\0' + tag.key;
                if (!rows.has(key)) rows.set(key, { group: tag.group, key: tag.key });
                rows.get(key)[name] = tag;
            }
        for (const group of new Set([...rows.values()].map((t) => t.group)))
            select.add(new Option(group, group));
        const diff = el('input');
        diff.type = 'checkbox';
        const dl = el('label', 'Differences only');
        dl.prepend(diff);
        dl.hidden = !compare;
        const raw = el('input');
        raw.type = 'checkbox';
        const rl = el('label', 'Raw values');
        rl.prepend(raw);
        const dest = el('div'),
            count = el('p');
        data.append(group(f, select, dl, rl), count, dest);
        function update() {
            dest.replaceChildren();
            const out = [],
                changed = [];
            for (const { group, key, a, b } of rows.values()) {
                if (select.value && group !== select.value) continue;
                const change = a?.raw !== b?.raw || a?.value !== b?.value;
                if (compare && diff.checked && !change) continue;
                const k = raw.checked ? 'raw' : 'value',
                    values = [group, key, a?.[k] ?? '—'];
                if (compare) values.push(b?.[k] ?? '—');
                if (f.value && !values.join(' ').toLowerCase().includes(f.value.toLowerCase())) continue;
                out.push(values);
                changed.push(change);
            }
            count.textContent =
                out.length +
                ' fields' +
                (compare ? ' · ' + changed.filter(Boolean).length + ' differences' : '') +
                ' · CSV may contain private information.';
            const t = table(
                compare ? ['Group', 'Field', 'A · Submission', 'B · Reference'] : ['Group', 'Field', 'Value'],
                out,
                dest,
            );
            if (compare)
                changed.slice(0, 2000).forEach((d, i) => {
                    if (d) t.rows[i + 1].className = 'diff';
                });
        }
        for (const e of [f, select, raw, diff]) e.oninput = update;
        update();
    }
    function jpegTables() {
        const j = A.info.jpeg;
        if (!j)
            return data.append(
                el(
                    'p',
                    'This file has no JPEG container. Open the original JPEG for its quantization tables.',
                ),
            );
        summary({
            Encoding: j.encoding || 'Unknown',
            Scans: j.scans,
            Precision: j.bits + ' bits',
            Tables: j.tables.length,
            'IJG luminance match': j.quality ? 'Q ' + j.quality : 'No exact match',
        });
        if (j.truncated)
            data.append(el('p', 'Incomplete or unusually complex JPEG structure. Results are partial.'));
        data.append(
            el(
                'p',
                'Component sampling · ' +
                    j.components
                        .map((a) => a.id + ' = ' + a.h + '×' + a.v + ' (table ' + a.table + ')')
                        .join('  /  '),
            ),
            el(
                'p',
                j.trailing +
                    ' bytes after EOI. Encoded dimensions ' +
                    j.width +
                    ' × ' +
                    j.height +
                    '. An IJG match describes one table only.',
            ),
        );
        for (const [key, name] of [
            ['quantHash', 'Quantization'],
            ['huffmanHash', 'Huffman'],
        ])
            if (j[key])
                data.append(
                    el(
                        'div',
                        name +
                            ' SHA-256 · ' +
                            j[key] +
                            (B?.info.jpeg?.[key]
                                ? ' · ' + (j[key] === B.info.jpeg[key] ? 'Matches B' : 'Differs from B')
                                : ''),
                        'mono',
                    ),
                );
        const cards = el('div', '', 'cards');
        data.append(cards);
        for (const t of j.tables) {
            const card = el('section'),
                grid = el('table', '', 'matrix');
            card.append(el('h3', 'Table ' + t.id + ' · ' + t.bits + ' bit'), grid);
            for (let i = 0; i < 64; i += 8) {
                const row = grid.insertRow();
                for (const a of t.values.slice(i, i + 8)) {
                    const td = row.insertCell();
                    td.textContent = a;
                    td.style.background =
                        'rgba(25,142,170,' + (0.04 + (0.42 * a) / Math.max(...t.values)) + ')';
                }
            }
            cards.append(card);
        }
        data.append(el('h3', 'JPEG segments'));
        table(
            ['Marker', 'Offset', 'Segment length'],
            j.markers.map((m) => [m.type, m.offset, m.length]),
        );
    }
    function credentials() {
        summary({ 'Embedded only': 'Yes', 'Signer trust': 'Not checked' });
        params.append(
            btn('Verify credentials · 9.3 MB', () =>
                jobRun('Verifying embedded credentials…', async (t) => {
                    const file = A.file;
                    const lib = await import(new URL('vendor/credentials.mjs', base));
                    if (t.cancelled) return;
                    api ??= lib.createC2pa({ wasmSrc: new URL('vendor/c2pa.wasm', base).href }).catch((e) => {
                        api = null;
                        throw e;
                    });
                    const sdk = await api;
                    if (t.cancelled) return;
                    const context = new lib.Context({
                        verify: {
                            verifyAfterReading: true,
                            verifyTrust: false,
                            verifyTimestampTrust: false,
                            remoteManifestFetch: false,
                            ocspFetch: false,
                        },
                    });
                    const reader = await lib.Reader.fromBlob(sdk, file.type, file, context);
                    let store = null;
                    if (reader)
                        try {
                            store = await reader.manifestStore();
                        } finally {
                            await reader.free();
                        }
                    if (t.cancelled) return;
                    A.credentials = { store };
                    credentialResults();
                }),
            ),
        );
        credentialResults();
    }
    function credentialResults() {
        resetData('Embedded Content Credentials');
        if (!A.credentials)
            return data.append(
                el(
                    'p',
                    'Choose Verify credentials to load the verifier and inspect file A. No remote manifest lookup is performed.',
                ),
            );
        const s = A.credentials.store;
        if (!s)
            return data.append(
                el(
                    'p',
                    'No readable embedded C2PA manifest. Missing credentials cannot establish how an image was made.',
                ),
            );
        const m = s.manifests?.[s.active_manifest],
            sig = m?.signature_info || {},
            active = s.validation_results?.activeManifest || {};
        const status = s.validation_state || 'Unknown';
        summary({
            'SDK integrity state': status,
            'Signer trust': 'Not checked',
            Manifests: Object.keys(s.manifests || {}).length,
        });
        data.append(
            el(
                'p',
                'Local checks only. A valid binding links these bytes to a signed claim. It cannot establish whether the pictured scene is true or the signer is trusted.',
            ),
            el('div', 'Active claim · ' + (s.active_manifest || 'Unknown'), 'mono'),
        );
        table(
            ['Claim field', 'Recorded value'],
            [
                ['Issuer as recorded', sig.issuer || '—'],
                ['Signing time', sig.time || '—'],
                ['Algorithm', sig.alg || '—'],
                [
                    'Claim generator',
                    m?.claim_generator || m?.claim_generator_info?.map((a) => a.name).join(', ') || '—',
                ],
                ['Ingredients', m?.ingredients?.length ?? 0],
            ],
            data,
            false,
        );
        const rows = [];
        for (const group of ['failure', 'informational', 'success'])
            for (const s of active[group] || [])
                if (!['timeStamp.trusted', 'signingCredential.trusted'].includes(s.code))
                    rows.push([group, s.code, s.explanation || '']);
        for (const v of s.validation_status || [])
            if (!rows.some((a) => a[1] === v.code)) rows.push(['status', v.code, v.explanation || '']);
        table(['Check', 'Code', 'Detail'], rows);
        data.append(btn('Download SDK manifest JSON', () => saveJSON(s, 'manifest.json')));
    }
    function aiTools() {
        const cards = el('div', '', 'cards');
        data.append(
            el(
                'p',
                'Each choice downloads only that model plus a shared runtime of about 12 MB on first use. The browser may cache those files. Input images are decoded to RGB on white. Small images, crops, illustrations and compressed photos can produce misleading scores.',
            ),
            cards,
        );
        for (const [i, [name, size, description, href]] of models.entries()) {
            const card = el('section'),
                link = el('a', 'Model information ↗');
            link.href = href;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            card.append(el('h3', name + ' · ' + size), el('p', description), link);
            const result = A.ai[i];
            if (result)
                for (let j = 0; j < result.labels.length; j++) {
                    const p = el('progress');
                    p.max = 1;
                    p.value = result.scores[j];
                    p.setAttribute('aria-label', result.labels[j]);
                    card.append(el('span', result.labels[j] + ' · ' + (p.value * 100).toFixed(2) + '%'), p);
                }
            card.append(
                btn(result ? 'Run again' : 'Load and run · ' + size, () =>
                    jobRun('Preparing ' + name, async (t) => {
                        const w = (t.worker = aiWorker ??= createWorker(forensicsAI));
                        try {
                            const response = await compute(w, {
                                base: base.href,
                                runtime: new URL('../content-aware-fill/vendor/', base).href,
                                index: i,
                                file: A.file,
                            });
                            if (!t.cancelled) {
                                A.ai[i] = response;
                                resetData('Classifier scores');
                                aiTools();
                            }
                        } catch (e) {
                            w.terminate();
                            if (aiWorker === w) aiWorker = null;
                            throw e;
                        }
                    }),
                ),
            );
            cards.append(card);
        }
        data.append(
            btn('Release model from memory', () => {
                cancel();
                aiWorker?.terminate();
                aiWorker = null;
                msg('Model worker released. Browser cache settings still apply.');
            }),
            el(
                'p',
                'Do not average these scores. The source model can label a camera photo as a generator or assign a generated image to Real. Use independent evidence.',
            ),
        );
        summary({ 'Models run': Object.keys(A.ai).length + ' / 3', Processing: 'On device' });
    }
    function showStatic() {
        const f = A.info;
        summary({});
        resetData(tools[mode][0]);
        if (mode === 'Overview') {
            summary({
                'Native pixels': W + ' × ' + H,
                'Metadata fields': f.rows.length,
                'EXIF thumbnail': f.thumb ? 'Present' : 'Not found',
                Format: f.type,
            });
            data.append(
                el(
                    'p',
                    f.warning ||
                        'The SHA-256 digest covers the original bytes. Image maps use decoded, orientation-corrected pixels.',
                ),
                group(
                    btn('Inspect metadata', () => choose('Metadata')),
                    btn('Check credentials', () => choose('Credentials')),
                    btn('Find copies', () => choose('Clones')),
                    btn('AI detectors', () => choose('AI')),
                ),
            );
            table(['Property', 'File A'], baseRows(f));
        } else if (mode === 'Metadata' || mode === 'Compare tags') {
            if (f.warning) data.append(el('p', f.warning));
            metadata(mode !== 'Metadata');
        } else if (mode === 'Thumbnail') {
            const cards = el('div', '', 'cards');
            data.append(cards);
            for (const [label, file] of [
                ['A', A],
                ['B', B],
            ])
                if (file) {
                    const card = el('section');
                    card.append(el('h3', label + ' · ' + file.file.name));
                    cards.append(card);
                    const thumb = file.info.thumb;
                    if (!thumb) {
                        card.append(el('p', 'No supported embedded EXIF thumbnail found.'));
                        continue;
                    }
                    const img = el('img');
                    img.alt = 'Embedded thumbnail ' + label;
                    const url = URL.createObjectURL(thumb);
                    img.onload = () => {
                        URL.revokeObjectURL(url);
                        card.append(
                            el(
                                'p',
                                img.naturalWidth + ' × ' + img.naturalHeight + ' · ' + thumb.size + ' bytes',
                            ),
                        );
                    };
                    img.onerror = () => {
                        URL.revokeObjectURL(url);
                        card.append(el('p', 'This embedded thumbnail could not be decoded.'));
                    };
                    img.src = url;
                    card.append(
                        img,
                        btn('Download extracted JPEG', () => download(thumb, 'thumbnail-' + label + '.jpg')),
                    );
                }
        } else if (mode === 'JPEG') jpegTables();
        else if (mode === 'Hashes') {
            const rows = [
                [
                    'SHA-256',
                    f.sha,
                    B?.info.sha || '—',
                    B ? (f.sha === B.info.sha ? 'Same bytes' : 'Different bytes') : '—',
                ],
            ];
            for (const k of ['pHash', 'aHash', 'dHash'])
                rows.push([
                    k,
                    f.hashes[k],
                    B?.info.hashes[k] || '—',
                    B ? E.hamming(f.hashes[k], B.info.hashes[k]) + ' / 64 bits' : '—',
                ]);
            table(['Algorithm', 'A', 'B', 'Distance'], rows);
            data.append(
                el(
                    'p',
                    'Visual fingerprints use 32×32 DCT, 8×8 average and 9×8 horizontal comparisons. Values depend on resizing, orientation and implementation.',
                ),
            );
        } else if (mode === 'Credentials') credentials();
        else if (mode === 'AI') {
            resetData('Classifier scores');
            aiTools();
        } else if (mode === 'Magnifier') {
            data.append(
                el(
                    'p',
                    'Click the image to lock a native pixel. Use the arrow keys for adjacent pixels or Shift for steps of ten. The 8 px grid appears at a suitable zoom.',
                ),
            );
            regionStats();
        }
    }
    function regionStats() {
        if (!A) return;
        const pixels = ctx(A.canvas).getImageData(r.x, r.y, r.w, r.h).data;
        let s = 0,
            sq = 0;
        const rgb = [0, 0, 0],
            N = pixels.length / 4;
        for (let i = 0; i < pixels.length; i += 4) {
            const y = E.gray(pixels, i);
            s += y;
            sq += y * y;
            for (let k = 0; k < 3; k++) rgb[k] += pixels[i + k];
        }
        summary({
            'Sample size': N.toLocaleString() + ' px',
            'Mean RGB': rgb.map((x) => (x / N).toFixed(1)).join(', '),
            'Mean luma': (s / N).toFixed(2),
            'Luma deviation': Math.sqrt(Math.max(0, sq / N - (s / N) ** 2)).toFixed(2),
        });
    }
    function analysisResults(t) {
        resetData(tools[mode][0] + ' · measurements');
        summary(t.metrics);
        const d = t.details;
        data.append(
            el(
                'p',
                'Region · ' +
                    r.x +
                    ', ' +
                    r.y +
                    ' · ' +
                    r.w +
                    ' × ' +
                    r.h +
                    ' px. The image view retains full coordinates.',
            ),
        );
        if (d.sweep) {
            const c = C(1000, 160);
            c.id = 'graph';
            const p = ctx(c),
                max = Math.max(1, ...d.sweep.flatMap((a) => [a.whole, a.region]));
            for (const [k, color] of [
                ['whole', '#ffd281'],
                ['region', '#6cead1'],
            ]) {
                p.strokeStyle = color;
                p.lineWidth = 3;
                p.beginPath();
                d.sweep.forEach((point, i) =>
                    p.lineTo(12 + (i * 976) / (d.sweep.length - 1), 150 - (point[k] * 138) / max),
                );
                p.stroke();
            }
            data.append(
                c,
                el(
                    'p',
                    'JPEG quality increases left to right. Mint shows region mean squared error. Gold shows the whole image. Choose a quality to inspect its map.',
                ),
            );
            const list = el('div', '', 'levels');
            for (const s of d.sweep) list.append(btn('Q ' + s.quality, () => analyze(s.quality)));
            data.append(list);
            table(
                ['Quality', 'Region MSE', 'Whole MSE'],
                d.sweep.map((s) => [s.quality, s.region.toFixed(4), s.whole.toFixed(4)]),
            );
        } else if (d.clones) {
            const g = d.clones;
            data.append(
                el(
                    'p',
                    'Links join candidate copies without assigning an original. Caps limit repeated patterns and large searches. Use a smaller region around both suspected copies.',
                ),
            );
            if (!g.hits.length)
                data.append(el('p', 'No candidates at these settings. This does not exclude duplication.'));
            table(
                ['X shift', 'Y shift', 'Block pairs', 'First pair start'],
                g.hits.map((a) => [a.dx, a.dy, a.blocks.length, a.blocks[0].join(', ')]),
            );
        } else if (d.periods) {
            data.append(
                el(
                    'p',
                    'Peak correlations of horizontal and vertical second-difference profiles. Grid patterns can dominate. Flat areas may produce no peaks.',
                ),
            );
            table(
                ['Axis', 'Period (px)', 'Correlation'],
                Object.entries(d.periods).flatMap(([axis, arr]) =>
                    arr.map((a) => [axis, a.lag, a.score.toFixed(4)]),
                ),
            );
        } else if (d.diff) {
            table(['Measure', 'Value'], Object.entries(t.metrics));
        } else table(['Measure', 'Value'], Object.entries(t.metrics));
    }
    async function analyze(pick = 0) {
        if (!A || !maps.includes(mode)) return;
        cancel();
        const o = current();
        if (mode === 'Ghosts') {
            if (o.low >= o.high || o.low + o.step * 2 > o.high)
                return msg('Choose a range with at least three tested qualities.', true);
            o.pick = typeof pick === 'number' ? pick : 0;
        }
        if (mode === 'Difference' && !B) return msg('Choose Add reference first.', true);
        if (mode === 'Clones' && (r.w < o.block || r.h < o.block))
            return msg('The selected area must contain both candidate blocks.', true);
        await jobRun('Analyzing native pixels…', async (t) => {
            const worker = (t.worker = createWorker(forensicWorker));
            const response = await compute(worker, {
                file: A.file,
                previousSweep: mode === 'Ghosts' && o.pick ? details?.sweep : null,
                reference: mode === 'Difference' ? B?.file : null,
                r,
                mode,
                o,
            });
            if (t.cancelled) {
                response.bitmap?.close();
                return;
            }
            const c = C(W, H);
            ctx(c).drawImage(response.bitmap, 0, 0);
            response.bitmap.close();
            result = c;
            details = response.details;
            const rec = {
                mode,
                region: { ...r },
                settings: o,
                metrics: response.metrics,
                measurements: { ...details },
            };
            if (details.clones)
                rec.measurements.clones = details.clones.hits.map((a) => ({
                    dx: a.dx,
                    dy: a.dy,
                    count: a.blocks.length,
                    example: a.blocks[0],
                }));
            history = history.filter((a) => a.mode !== mode);
            history.push(rec);
            analysisResults(response);
            show(view === 'Split' ? 'Split' : 'Analysis');
            if ((mode === 'ELA' || mode === 'Ghosts') && !A.info.jpeg)
                msg('File A is not a JPEG. This simulates new JPEG compression only.');
        });
    }
    function choose(t) {
        if (!tools[t]) return;
        cancel();
        msg();
        mode = t;
        fixed = false;
        clearMap();
        settings();
        $('heading').textContent = tools[t][0];
        $('description').textContent = tools[t][1];
        summary({});
        resetData(tools[t][0]);
        if (!A) {
            $('runBar').hidden = true;
            data.append(el('p', 'Open a file to begin.'));
            return;
        }
        if (maps.includes(t)) {
            if (t === 'Difference' && !B) {
                data.append(el('p', 'Add an original photograph as reference B to compare pixels.'));
                return;
            }
            if (auto.includes(t)) analyze();
            else data.append(el('p', 'Choose a region or use the full image, then start the analysis.'));
        } else showStatic();
    }
    for (const [label, list] of Object.entries(sections)) {
        $('menu').append(el('strong', label));
        const g = el('optgroup');
        g.label = label;
        for (const t of list) {
            const b = btn(tools[t][0], () => choose(t));
            b.dataset.mode = t;
            $('menu').append(b);
            g.append(new Option(tools[t][0], t));
        }
        $('tool').append(g);
    }
    $('tool').onchange = () => choose(v('tool'));
    $('run').onclick = () => analyze();
    $('reset').onclick = () => choose(mode);
    $('stop').onclick = () => {
        cancel();
        msg('Analysis cancelled.');
    };
    const originalRect = () => ({ x: 0, y: 0, w: W, h: H });
    function roi(rect) {
        r = rect;
        selecting = false;
        if (maps.includes(mode)) {
            cancel();
            clearMap();
            summary({});
            resetData('Selected area');
            if (auto.includes(mode)) analyze();
            else data.append(el('p', 'Run the analysis again for the selected area.'));
        } else if (mode === 'Magnifier') regionStats();
        sync();
        guides();
    }
    $('region').onclick = () => {
        if (view === 'Reference' || view === 'Split') show('Original');
        selecting = !selecting;
        sync();
        if (selecting) msg('Drag a rectangle in A. Clone search needs both regions inside the rectangle.');
    };
    $('whole').onclick = () => roi(originalRect());
    $('grid').onclick = () => {
        grid = !grid;
        sync();
        guides();
        if (grid && over.clientWidth / source().width < 0.65)
            msg('Zoom to 100% or higher to inspect the grid.');
    };
    for (const b of all('[data-view]')) b.onclick = () => show(b.dataset.view);
    $('wipe').oninput = draw;
    $('mag').onchange = sample;
    $('zoom').onchange = () => {
        fit();
        if (spot) {
            const c = source();
            stage.scrollLeft = ((spot.x + 0.5) * sheet.clientWidth) / c.width - stage.clientWidth / 2 + 12;
            stage.scrollTop = ((spot.y + 0.5) * sheet.clientHeight) / c.height - stage.clientHeight / 2 + 12;
        }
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
    function point(e) {
        const box = over.getBoundingClientRect(),
            c = source();
        return {
            x: Math.max(0, Math.min(c.width - 1, Math.floor(((e.clientX - box.left) * c.width) / box.width))),
            y: Math.max(
                0,
                Math.min(c.height - 1, Math.floor(((e.clientY - box.top) * c.height) / box.height)),
            ),
        };
    }
    over.onpointerdown = (e) => {
        if (!A || loading || drag || e.button === 2) return;
        const a = point(e);
        over.setPointerCapture(e.pointerId);
        over.focus({ preventScroll: true });
        drag = {
            id: e.pointerId,
            a,
            x: e.clientX,
            y: e.clientY,
            left: stage.scrollLeft,
            top: stage.scrollTop,
            rect: selecting,
            split: view === 'Split',
        };
        if (drag.rect) cancel();
        if (drag.split) {
            $('wipe').value = (100 * a.x) / W;
            draw();
        }
    };
    over.onpointermove = (e) => {
        if (!A || loading) return;
        const a = point(e);
        if (!fixed) {
            spot = a;
            cancelAnimationFrame(paint);
            paint = requestAnimationFrame(sample);
        }
        if (!drag || e.pointerId !== drag.id) return;
        if (drag.rect) {
            const b = drag.a;
            r = {
                x: Math.min(a.x, b.x),
                y: Math.min(a.y, b.y),
                w: Math.abs(a.x - b.x) + 1,
                h: Math.abs(a.y - b.y) + 1,
            };
            guides();
        } else if (drag.split) {
            $('wipe').value = (100 * a.x) / W;
            draw();
        } else {
            stage.scrollLeft = drag.left + drag.x - e.clientX;
            stage.scrollTop = drag.top + drag.y - e.clientY;
        }
    };
    over.onpointerup =
        over.onlostpointercapture =
        over.onpointercancel =
            (e) => {
                if (!drag || e.pointerId !== drag.id) return;
                const d = drag;
                drag = null;
                if (d.rect) {
                    msg();
                    roi(r);
                } else if (!d.split && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) {
                    fixed = !fixed;
                    spot = d.a;
                    sample();
                    guides();
                }
            };
    over.tabIndex = 0;
    over.onkeydown = (e) => {
        if (!A) return;
        if (e.key === 'Escape') fixed = false;
        else if (e.key.startsWith('Arrow')) {
            e.preventDefault();
            const step = e.shiftKey ? 10 : 1,
                c = source();
            fixed = true;
            spot.x = Math.min(
                c.width - 1,
                Math.max(0, spot.x + step * ((e.key === 'ArrowRight') - (e.key === 'ArrowLeft'))),
            );
            spot.y = Math.min(
                c.height - 1,
                Math.max(0, spot.y + step * ((e.key === 'ArrowDown') - (e.key === 'ArrowUp'))),
            );
        }
        guides();
        sample();
    };
    async function inspect(file) {
        if (!file || file.size > 50000000) throw Error('Choose a JPEG, PNG or WebP up to 50 MB.');
        const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
        const type =
            b[0] === 255 && b[1] === 216
                ? 'image/jpeg'
                : b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71
                  ? 'image/png'
                  : String.fromCharCode(...b.slice(8)) === 'WEBP'
                    ? 'image/webp'
                    : '';
        if (!type) throw Error('This format is unsupported. Use an original JPEG, PNG or WebP.');
        if (file.type !== type) file = new File([file], file.name, { type, lastModified: file.lastModified });
        const image = await createImageBitmap(file),
            w = image.width,
            h = image.height;
        if (!w || !h || w * h > 16e6 || Math.max(w, h) > 8192) {
            image.close();
            throw Error('Choose an image up to 16 MP and 8192 pixels per side.');
        }
        const canvas = C(w, h);
        ctx(canvas).drawImage(image, 0, 0);
        image.close();
        const worker = createWorker(forensicWorker);
        try {
            const { info } = await compute(worker, { mode: 'info', base: base.href, file });
            return { file, canvas, info, ai: {} };
        } finally {
            worker.terminate();
        }
    }
    function initialize(which) {
        history = [];
        drag = null;
        fixed = false;
        grid = false;
        W = A?.info.w || 0;
        H = A?.info.h || 0;
        r = A ? originalRect() : null;
        spot = A ? { x: W >> 1, y: H >> 1 } : null;
        $('zoom').selectedIndex = 0;
        $('wipe').value = 50;
        if (!A) {
            ctx($('detail')).clearRect(0, 0, 256, 160);
            for (const id of ['position', 'sample', 'pixel']) $(id).textContent = '';
            $('color').style.background = 'none';
            for (const c of [pic, over]) c.width = 1;
        }
        choose(which);
    }
    async function load(files, asReference = false, demo = false) {
        if (!files.length) return;
        const token = ++readId;
        cancel();
        loading = true;
        sync();
        msg('Reading original bytes and metadata…');
        try {
            const a = await inspect(files[0]);
            if (token !== readId) return;
            const b = files[1] ? await inspect(files[1]) : null;
            if (token !== readId) return;
            if (asReference && A) B = a;
            else {
                A = a;
                B = b;
            }
            loading = false;
            initialize(asReference ? 'Difference' : 'Overview');
            if (demo)
                msg(
                    'Practice pair · A contains a second Earth copied 256 pixels to the left. B is the resized original. Try Clone detection or Image difference.',
                );
            else if (files.length > 2) msg('Loaded the first two photographs as A and B.');
        } catch (e) {
            if (token === readId) msg(e.message || 'This image could not be decoded.', true);
        } finally {
            if (token === readId) {
                loading = false;
                sync();
            }
        }
    }
    async function demo() {
        const id = ++readId;
        loading = false;
        sync();
        msg('Preparing the example…');
        try {
            const response = await fetch(new URL('assets/earthrise.jpg', base));
            if (!response.ok) throw Error('Example unavailable.');
            const img = await createImageBitmap(await response.blob());
            const c = C(960, 960),
                p = ctx(c);
            p.drawImage(img, 0, 0, 960, 960);
            img.close();
            const png = (name) =>
                new Promise((resolve) =>
                    c.toBlob((b) => resolve(new File([b], name, { type: 'image/png' }))),
                );
            const original = await png('Earthrise-reference.png');
            p.putImageData(p.getImageData(448, 404, 176, 172), 192, 404);
            const edited = await png('Earthrise-practice.png');
            if (id === readId) await load([edited, original], false, true);
        } catch (e) {
            if (id === readId) msg(e.message, true);
        }
    }
    $('open').onclick = $('empty').onclick = () => $('file').click();
    $('compare').onclick = () => $('reference').click();
    for (const id of ['file', 'reference'])
        $(id).onchange = (e) => {
            load([...e.target.files], id === 'reference');
            e.target.value = '';
        };
    root.ondragover = (e) => e.preventDefault();
    root.ondrop = (e) => {
        e.preventDefault();
        load([...e.dataTransfer.files], e.shiftKey);
    };
    $('swap').onclick = () => {
        [A, B] = [B, A];
        initialize(mode);
    };
    $('discard').onclick = () => {
        B = null;
        initialize('Overview');
    };
    $('clear').onclick = () => {
        readId++;
        loading = false;
        cancel();
        aiWorker?.terminate();
        aiWorker = null;
        A = B = null;
        initialize('Overview');
    };
    $('example').onclick = demo;
    function saveJSON(obj, name) {
        download(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }), name);
    }
    $('report').onclick = () => {
        const remove = ({ thumb, ...info }) => info;
        const report = {
            tool: 'PhotoZone Graphy Image Forensics Studio',
            created: new Date().toISOString(),
            scope: 'Local observations only. No authenticity verdict. Includes metadata that may reveal private locations. C2PA checks exclude signer trust and online revocation.',
            A: remove(A.info),
            B: B ? remove(B.info) : null,
            models: A.ai,
            credentials: A.credentials || 'Not checked',
            latestAnalyses: history,
        };
        if (
            confirm(
                'This JSON includes file names and metadata, which can contain GPS coordinates and personal details. Save locally?',
            )
        )
            saveJSON(report, 'image-inspection.json');
    };
    $('csv').onclick = () => {
        if (!tableRows) return;
        const quote = (x) => {
            let s = String(x);
            if (/^[\s\0]*[=+@-]/.test(s)) s = "'" + s;
            return '"' + s.replaceAll('"', '""') + '"';
        };
        download(
            new Blob(['\ufeff' + tableRows.map((row) => row.map(quote).join(',')).join('\r\n')], {
                type: 'text/csv;charset=utf-8',
            }),
            'inspection.csv',
        );
    };
    function save(cloud) {
        if (!A) return;
        const c = source(),
            name = 'inspection-' + mode.toLowerCase().replaceAll(' ', '-') + '.png';
        let output = c;
        if (view === 'Split' && result) {
            output = C(W, H);
            const p = ctx(output),
                x = Math.round((n('wipe') * W) / 100);
            p.drawImage(A.canvas, 0, 0);
            p.beginPath();
            p.rect(x, 0, W - x, H);
            p.clip();
            p.drawImage(result, 0, 0);
        }
        output.toBlob(async (blob) => {
            try {
                if (!blob) throw Error('Image encoding failed.');
                if (cloud) {
                    if (!window.PZCCloudSave) throw Error('Cloud unavailable. Save locally instead.');
                    await window.PZCCloudSave.save([{ name, blob }], { folder: 'Tools/Image Forensics' });
                } else download(blob, name);
                msg('Saved the native view without grid or selection overlays.');
            } catch (e) {
                msg(e.message, true);
            }
        });
    }
    $('save').onclick = () => save(false);
    if ($('cloud')) $('cloud').onclick = () => save(true);
    initialize('Overview');
    demo();
})();
