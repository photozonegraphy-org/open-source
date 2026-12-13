(() => {
    'use strict';
    const $ = (id) => document.getElementById(id),
        meta = PhotoZoneMetadata,
        engine = PhotoZoneImage;
    const queue = [],
        checked = new Set(),
        closed = new Set(),
        cloud = $('lab').hasAttribute('data-cloud');
    let active,
        result,
        view = [],
        showAll = false,
        revision = 0,
        busy = false,
        stopped = false;
    const status = (text) => ($('status').textContent = text);
    const label = (k) => (Object.hasOwn(meta.sources, k) ? meta.sources[k] : k);
    const val = (k) => $(k).value;
    const el = (tag, text, css) => {
        const e = document.createElement(tag);
        if (text !== undefined) e.textContent = text;
        if (css) e.className = css;
        return e;
    };
    const size = (n) =>
        n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB';
    function download(blob, name) {
        const link = el('a');
        link.download = name;
        link.href = URL.createObjectURL(blob);
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
    function discard() {
        result = null;
        $('result').hidden = true;
        $('tagCheck').replaceChildren();
        $('verified').textContent = $('resultInfo').textContent = '';
    }
    function lock(flag, batch = false) {
        busy = flag;
        for (const id of [
            'add',
            'clear',
            'queue',
            'files',
            'extract',
            'batch',
            'mode',
            'settings',
            'writer',
            'inspector',
            'cloud',
            'hash',
            'discard',
        ])
            $(id).inert = flag;
        $('stop').hidden = !(flag && batch);
    }
    function queueUI() {
        $('count').textContent = queue.length;
        $('queue').hidden = !queue.length;
        $('queue').replaceChildren();
        queue.forEach((file) => {
            const item = el('div'),
                open = el('button', file.name),
                remove = el('button', '×');
            open.title = file.name;
            open.setAttribute('aria-pressed', active?.file === file);
            open.onclick = () => select(file);
            remove.setAttribute('aria-label', 'Remove ' + file.name);
            remove.onclick = () => {
                const index = queue.indexOf(file);
                queue.splice(index, 1);
                if (active?.file === file) select(queue[index] || queue[index - 1]);
                else queueUI();
            };
            item.append(open, remove);
            $('queue').append(item);
        });
        $('clear').disabled = !queue.length;
        $('batch').hidden = $('batchNote').hidden = queue.length < 2;
    }
    function resetFilters() {
        showAll = false;
        $('scope').value = $('source').value = $('search').value = '';
        closed.clear();
        $('all').textContent = 'Show all fields';
        $('all').setAttribute('aria-pressed', 'false');
    }
    async function select(file) {
        if (busy) return;
        const id = ++revision;
        discard();
        checked.clear();
        resetFilters();
        view = [];
        $('jump').hidden = true;
        $('reports').open = false;
        $('workspace').hidden = true;
        $('drop').hidden = !!file;
        $('rows').replaceChildren();
        $('photo').replaceChildren();
        $('source').replaceChildren(new Option('All sources', ''));
        $('mode').value = 'all';
        $('target').value = 'auto';
        $('target').disabled = false;
        $('originalName').checked = false;
        $('reportScope').value = 'checked';
        $('omit').checked = true;
        $('includePhoto').checked = false;
        for (const input of $('writer').querySelectorAll('input')) input.value = '';
        active = file ? { file } : null;
        queueUI();
        if (!file) {
            status('No photos loaded.');
            $('name').textContent = $('flags').textContent = $('summary').textContent = '';
            return;
        }
        status('Reading metadata…');
        try {
            const buffer = await file.arrayBuffer();
            if (id !== revision) return;
            const data = await meta.inspect(file, buffer);
            if (id !== revision) return;
            let preview,
                warning = data.warning;
            try {
                preview = await engine.preview(file, buffer, data.format);
            } catch {
                warning +=
                    ' Preview unavailable. Metadata can still be inspected. Try another browser for image conversion.';
            }
            if (id !== revision) return;
            active = { file, buffer, ...data, preview };
            if (preview) {
                $('photo').append(preview.canvas);
                active.rows.unshift(
                    ...meta.rowsFor({
                        local: {
                            'Pixel dimensions': preview.width + ' × ' + preview.height,
                            Megapixels: ((preview.width * preview.height) / 1e6).toFixed(2),
                            'Aspect ratio': (preview.width / preview.height).toFixed(4),
                        },
                    }),
                );
            } else $('photo').textContent = 'Preview unavailable';
            $('name').textContent = file.name;
            $('summary').textContent =
                data.format.toUpperCase() +
                ' · ' +
                size(file.size) +
                (preview ? ' · ' + preview.width + ' × ' + preview.height : '');
            $('thumb').hidden = !data.thumbnail;
            $('hash').disabled = false;
            $('hash').textContent = 'SHA-256';
            const lat = data.geo?.Latitude,
                lng = data.geo?.Longitude;
            $('map').hidden = $('gpsNote').hidden = !(
                Number.isFinite(lat) &&
                Number.isFinite(lng) &&
                Math.abs(lat) <= 90 &&
                Math.abs(lng) <= 180
            );
            $('jump').hidden = false;
            $('workspace').hidden = false;
            modeUI();
            refresh();
            status(warning || 'Inspection complete. Review sensitive fields before sharing.');
        } catch (error) {
            if (id === revision) {
                status(error.message);
                $('drop').hidden = false;
            }
        }
    }
    function add(list) {
        if (busy) return;
        const files = Array.from(list).filter((f) => f.size > 0 && f.size <= 80 * 1024 * 1024);
        if (!files.length) return status('Choose a non-empty photo up to 80 MiB.');
        queue.push(...files);
        select(files[0]);
        if (files.length !== list.length) alert('Empty files or files over 80 MiB were skipped.');
    }
    $('files').onchange = (e) => {
        add(e.target.files);
        e.target.value = '';
    };
    $('choose').onclick = $('add').onclick = () => $('files').click();
    $('clear').onclick = () => {
        queue.length = 0;
        select();
    };
    for (const event of ['dragover', 'dragleave', 'drop'])
        $('lab').addEventListener(event, (e) => {
            e.preventDefault();
            $('lab').classList.toggle('over', event === 'dragover');
            if (event === 'drop') add(e.dataTransfer.files);
        });
    document.addEventListener('paste', (e) => {
        if (!e.target.closest('input,textarea') && e.clipboardData?.files.length) add(e.clipboardData.files);
    });
    $('map').onclick = () =>
        window.open(
            'https://www.google.com/maps/search/?api=1&query=' +
                encodeURIComponent(active.geo.Latitude + ',' + active.geo.Longitude),
            '_blank',
            'noopener,noreferrer',
        );
    $('thumb').onclick = () =>
        download(new Blob([active.thumbnail], { type: 'image/jpeg' }), 'embedded-thumbnail.jpg');
    $('hash').onclick = async () => {
        const item = active;
        $('hash').disabled = true;
        try {
            const hash = await crypto.subtle.digest('SHA-256', item.buffer);
            if (item !== active) return;
            item.rows.push(
                ...meta.rowsFor({
                    local: {
                        'SHA-256': Array.from(new Uint8Array(hash), (n) =>
                            n.toString(16).padStart(2, '0'),
                        ).join(''),
                    },
                }),
            );
            $('hash').textContent = 'Hash ready';
            resetFilters();
            refresh();
        } catch {
            if (active === item) {
                status('SHA-256 needs a secure browsing context.');
                $('hash').disabled = false;
            }
        }
    };
    $('toTable').onclick = () => $('inspector').scrollIntoView({ block: 'start' });
    $('toClean').onclick = () => $('cleanTitle').scrollIntoView({ block: 'start' });
    $('toReport').onclick = () => {
        $('reports').open = true;
        $('reports').scrollIntoView({ block: 'start' });
    };
    function refresh() {
        active.missing = meta.catalog(active.rows);
        const flagged = active.rows.filter((r) => r.risk);
        $('riskCount').textContent = flagged.length + ' flagged fields';
        $('flags').textContent =
            [...new Set(flagged.map((r) => r.risk))].join(' · ') ||
            'No matches in the sensitivity list. This is not a privacy guarantee.';
        sources();
        render();
    }
    function sources() {
        const previous = val('source');
        $('source').replaceChildren(new Option('All sources', ''));
        const names = new Set([...active.rows, ...(showAll ? active.missing : [])].map((r) => r.source));
        for (const key of names) $('source').add(new Option(label(key), key));
        if (names.has(previous)) $('source').value = previous;
    }
    function matches(r) {
        if (val('source') && r.source !== val('source')) return false;
        const term = val('search').trim().toLowerCase();
        if (
            term &&
            [r.key, label(r.source), r.id, hex(r), ...($('mask').checked && r.risk ? [] : [r.pretty, r.raw])]
                .join(' ')
                .toLowerCase()
                .includes(term) === false
        )
            return false;
        switch (val('scope')) {
            case 'checked':
                return checked.has(r);
            case 'sensitive':
                return !!r.risk;
            case 'writable':
                return !!r.write;
            case 'location':
                return r.risk === 'Location';
            case 'rights':
                return r.risk === 'Identity';
            case 'camera':
                return /make|model|exposure|lens|iso|shutter|flash|aperture|fnumber|metering|focal|whitebalance/i.test(
                    r.key,
                );
            case 'date':
                return r.risk === 'Time or history';
            default:
                return true;
        }
    }
    function hex(r) {
        return typeof r.id === 'number' ? '0x' + r.id.toString(16).toUpperCase().padStart(4, '0') : '';
    }
    function shown(r) {
        return r.missing
            ? 'Not found'
            : $('mask').checked && r.risk
              ? 'Masked'
              : $('raw').checked
                ? r.raw
                : r.pretty;
    }
    function rowUI(r) {
        const row = el('div', undefined, 'field' + (r.missing ? ' missing' : ''));
        const title = el('label'),
            input = el('input');
        input.type = 'checkbox';
        input.disabled = r.missing;
        input.checked = checked.has(r);
        input.onchange = () => {
            if (input.checked) checked.add(r);
            else checked.delete(r);
            if (val('mode') === 'keep' || val('mode') === 'remove') discard();
            if (val('scope') === 'checked') render();
            else stats();
        };
        const name = el('span', r.key);
        if ($('ids').checked && r.id !== undefined) name.append(el('small', ' ' + (hex(r) || r.id)));
        if (r.risk && !r.missing) name.append(el('small', r.risk, 'risk'));
        if (r.write) name.append(el('small', 'Writable EXIF', 'write'));
        title.append(input, name);
        const value = el('div', undefined, 'value');
        const masked = $('mask').checked && r.risk;
        const text = shown(r);
        if (text.length > 350) {
            const details = el('details');
            details.append(el('summary', text.slice(0, 150) + '…'));
            details.ontoggle = () => {
                if (details.open && details.childElementCount === 1) details.append(el('pre', text));
            };
            value.append(details);
        } else value.textContent = text;
        if (!masked && !r.missing) {
            const action = el('button', r.binary ? 'Download bytes' : 'Copy', 'mini');
            action.onclick = async () => {
                if (r.binary) return download(new Blob([r.binary]), 'metadata.bin');
                try {
                    await navigator.clipboard.writeText(text);
                    action.textContent = 'Copied';
                    setTimeout(() => (action.textContent = 'Copy'), 1200);
                } catch {
                    action.textContent = 'Select text to copy';
                }
            };
            value.append(action);
        }
        row.append(title, value);
        return row;
    }
    function render() {
        view = [...active.rows, ...(showAll ? active.missing : [])].filter(matches);
        if (val('sort') === 'alpha') view.sort((a, b) => a.key.localeCompare(b.key));
        if (val('sort') === 'risk') view.sort((a, b) => Number(!!b.risk) - Number(!!a.risk));
        const groups = new Map();
        for (const r of view) {
            if (!groups.has(r.source)) groups.set(r.source, []);
            groups.get(r.source).push(r);
        }
        const block = document.createDocumentFragment();
        for (const [source, rows] of groups) {
            const group = el('details', undefined, 'category');
            group.open = !closed.has(source);
            group.ontoggle = () => {
                if (group.isConnected) {
                    if (group.open) closed.delete(source);
                    else closed.add(source);
                }
            };
            group.append(el('summary', label(source) + ' · ' + rows.length));
            for (const r of rows) group.append(rowUI(r));
            block.append(group);
        }
        $('rows').replaceChildren(block);
        if (!view.length)
            $('rows').append(el('p', 'No matching fields. Clear your filters or choose Show all fields.'));
        stats();
    }
    function selection(list) {
        checked.clear();
        for (const r of list) if (!r.missing) checked.add(r);
        if (['keep', 'remove'].includes(val('mode'))) discard();
        render();
    }
    $('select').onclick = () => selection([...checked, ...view]);
    $('sensitive').onclick = () => selection(active.rows.filter((r) => r.risk));
    $('safe').onclick = () => selection(active.rows.filter((r) => !r.risk));
    $('none').onclick = () => selection([]);
    $('review').onclick = () => {
        resetFilters();
        sources();
        $('scope').value = 'sensitive';
        render();
        $('inspector').scrollIntoView({ block: 'start' });
    };
    $('all').onclick = () => {
        showAll = !showAll;
        $('all').textContent = showAll ? 'Found fields only' : 'Show all fields';
        $('all').setAttribute('aria-pressed', showAll);
        sources();
        render();
    };
    for (const k of ['source', 'search', 'mask', 'scope', 'raw', 'ids', 'sort'])
        $(k).oninput = () => {
            if (k === 'mask' && result) {
                $('tagCheck').replaceChildren();
                for (const r of result.tags) $('tagCheck').append(el('p', r.key + ' · ' + shown(r)));
                if (!result.tags.length)
                    $('tagCheck').textContent = 'No EXIF, XMP, IPTC, thumbnail or ICC tags detected.';
            }
            render();
        };
    $('expand').onclick = () => {
        closed.clear();
        render();
    };
    $('collapse').onclick = () => {
        closed = new Set(view.map((r) => r.source));
        render();
    };
    function reportRows() {
        const source =
            val('reportScope') === 'checked'
                ? [...checked]
                : val('reportScope') === 'visible'
                  ? view
                  : active.rows;
        return source.filter((r) => !r.missing && (!r.risk || (!$('omit').checked && !$('mask').checked)));
    }
    function stats() {
        $('stats').textContent =
            active.rows.length +
            ' found · ' +
            view.length +
            ' shown · ' +
            checked.size +
            ' checked · ' +
            [...checked].filter((r) => r.write).length +
            ' writable checked';
        const n = reportRows().length;
        $('reportCount').textContent =
            n +
            ' report fields. ' +
            ($('mask').checked ? 'Masked fields are omitted. ' : '') +
            'Flags are estimates. Check values before sharing. Binary items show their size.';
        $('report').disabled = $('copy').disabled = !n;
        $('reports').querySelector('summary').textContent =
            'Extract information · ' + n + ' fields · JSON, CSV, PDF, TXT';
        $('photoLabel').hidden = val('reportType') !== 'PDF';
        $('copy').hidden = val('reportType') === 'PDF';
        if (['keep', 'remove'].includes(val('mode'))) modeNote();
    }
    for (const k of ['reportScope', 'reportType', 'omit']) $(k).onchange = stats;
    function makePDF(data) {
        const pdf = new jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true });
        const c = document.createElement('canvas');
        c.width = 1100;
        c.height = 1560;
        const ctx = c.getContext('2d');
        let y = 0,
            page = 0;
        function start() {
            if (page) pdf.addPage();
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.fillStyle = '#102539';
            ctx.font = 'bold 34px sans-serif';
            ctx.fillText('PhotoZone Graphy   /   Metadata report', 56, 76);
            ctx.font = '21px sans-serif';
            ctx.fillText('Page ' + ++page, 942, 76);
            y = 135;
        }
        function end() {
            pdf.addImage(c, 'JPEG', 0, 0, 595, 842, undefined, 'FAST');
        }
        function line(text, bold = false) {
            if (y > 1480) {
                end();
                start();
            }
            ctx.font = bold ? 'bold 22px sans-serif' : '22px sans-serif';
            ctx.fillStyle = bold ? '#08664e' : '#152738';
            ctx.fillText(text, 56, y, 984);
            y += 32;
        }
        start();
        if ($('includePhoto').checked && active.preview) {
            const img = active.preview.canvas,
                scale = Math.min(960 / img.width, 380 / img.height);
            ctx.drawImage(img, 56, y, img.width * scale, img.height * scale);
            y += img.height * scale + 42;
        }
        for (const row of data) {
            line(
                row.source + '  /  ' + row.field + (row.sensitivity ? '   ·   ' + row.sensitivity : ''),
                true,
            );
            for (const paragraph of row.value.split(/\r?\n/)) {
                let text = '';
                for (const ch of paragraph) {
                    if (ctx.measureText(text + ch).width > 974) {
                        line(text);
                        text = '';
                    }
                    text += ch;
                }
                line(text);
            }
            y += 14;
        }
        end();
        return pdf.output('blob');
    }
    async function exportReport(copy) {
        const type = val('reportType'),
            data = meta.report(reportRows(), $('raw').checked);
        if (!data.length) return;
        const info = $('reportCount');
        try {
            if (type === 'PDF') {
                if (data.reduce((sum, r) => sum + r.value.length, 0) > 80000)
                    throw Error('Large report. Select fewer fields for PDF or export JSON.');
                download(makePDF(data), 'metadata.pdf');
                return;
            }
            const text =
                type === 'JSON'
                    ? JSON.stringify(data, null, 2)
                    : type === 'CSV'
                      ? meta.csv(data)
                      : data.map((r) => '[' + r.source + '] ' + r.field + ' = ' + r.value).join('\n');
            if (copy) {
                await navigator.clipboard.writeText(text);
                info.textContent = 'Report copied. Clipboard history may retain it.';
            } else
                download(
                    new Blob([text], {
                        type:
                            { JSON: 'application/json', TXT: 'text/plain', CSV: 'text/csv' }[type] +
                            ';charset=utf-8',
                    }),
                    'metadata.' + type.toLowerCase(),
                );
        } catch (e) {
            info.textContent = e.message;
        }
    }
    $('copy').onclick = () => exportReport(true);
    $('report').onclick = () => exportReport(false);
    function choices() {
        const fields = {};
        for (const input of $('writer').querySelectorAll('input')) fields[input.id] = input.value;
        return {
            mode: val('mode'),
            selected: new Set(checked),
            fields,
            target: val('target'),
            quality: Number(val('quality')),
            matte: val('matte'),
            rebuild: $('rebuild').checked,
        };
    }
    function modeNote() {
        const writable = active.rows.filter((r) => r.write),
            selected = writable.filter((r) => checked.has(r));
        const n = val('mode') === 'remove' ? writable.length - selected.length : selected.length;
        $('modeNote').textContent = {
            all: 'Removes embedded metadata, thumbnails, profiles and comments. Image structure and visible content remain. Your original stays unchanged.',
            technical:
                'Creates a JPEG with supported exposure, focal length and shooting settings. All other source metadata is discarded.',
            keep:
                'Creates a JPEG with ' +
                n +
                ' checked writable EXIF fields. All other tags are discarded. Include both coordinates and references for GPS.',
            remove:
                'Creates a JPEG keeping ' +
                n +
                ' unchecked writable EXIF fields. All non-writable metadata is also removed. Remaining fields may be sensitive.',
            write: 'Creates a JPEG with only the new tags you enter. Original metadata is discarded.',
        }[val('mode')];
    }
    function modeUI() {
        const mode = val('mode');
        $('writer').hidden = mode !== 'write';
        $('target').disabled = mode !== 'all';
        $('extract').textContent =
            mode === 'all'
                ? 'Extract clean image'
                : mode === 'write'
                  ? 'Create tagged JPEG'
                  : 'Extract filtered JPEG';
        $('qualityLabel').value = val('quality');
        modeNote();
    }
    $('lab')
        .querySelector('aside')
        .addEventListener('input', () => {
            discard();
            modeUI();
        });
    $('discard').onclick = discard;
    $('extract').onclick = async () => {
        discard();
        lock(true);
        const opts = choices();
        try {
            const item = await engine.extract(active.file, active.buffer, active, opts);
            item.name =
                ($('originalName').checked
                    ? active.file.name.replace(/\.[^.]+$/, '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') + '-'
                    : '') +
                (opts.mode === 'all' ? 'clean-image' : 'edited-image') +
                '.' +
                item.extension;
            result = item;
            $('verified').textContent = item.tags.length ? 'JPEG with metadata' : 'Clean copy verified';
            $('resultInfo').textContent =
                item.name +
                ' · ' +
                size(item.blob.size) +
                ' · ' +
                item.dimensions +
                ' · ' +
                (item.direct ? 'Original compressed pixels' : 'Re-encoded pixels');
            $('check').open = false;
            $('tagCheck').replaceChildren();
            for (const r of item.tags) $('tagCheck').append(el('p', r.key + ' · ' + shown(r)));
            if (!item.tags.length)
                $('tagCheck').textContent =
                    'Output decoded again. No EXIF, XMP, IPTC, thumbnail or ICC tags detected.';
            $('cloud').hidden = !cloud;
            $('result').hidden = false;
            status('New image ready. The table still describes the original.');
            $('result').scrollIntoView({ block: 'nearest' });
        } catch (e) {
            status(e.message);
            $('status').scrollIntoView({ block: 'center' });
        } finally {
            lock(false);
        }
    };
    $('download').onclick = () => {
        if (result) download(result.blob, result.name);
    };
    $('cloud').onclick = async () => {
        if (!result || !cloud || busy) return;
        lock(true);
        try {
            if (!window.PZCCloudSave?.save)
                throw Error('Cloud is unavailable. You can still download the result.');
            await window.PZCCloudSave.save([{ name: result.name, blob: result.blob }], {
                folder: 'Tools/EXIF Extractor',
            });
            status('See the Cloud notification for the save result.');
        } catch (e) {
            status(e.message);
        } finally {
            lock(false);
        }
    };
    $('stop').onclick = () => {
        stopped = true;
    };
    $('batch').onclick = async () => {
        if (busy) return;
        const opts = { ...choices(), mode: 'all', selected: new Set() };
        if ($('target').disabled) opts.target = 'auto';
        const archive = new JSZip();
        let done = 0,
            total = 0;
        const failed = [];
        stopped = false;
        lock(true, true);
        try {
            for (const [i, file] of queue.entries()) {
                if (stopped) break;
                status('Cleaning ' + (i + 1) + ' of ' + queue.length + '…');
                const index = String(i + 1).padStart(3, '0');
                try {
                    const buffer = await file.arrayBuffer(),
                        data = await meta.inspect(file, buffer);
                    const out = await engine.extract(file, buffer, data, opts);
                    total += out.blob.size;
                    archive.file('clean-' + index + '.' + out.extension, out.blob);
                    done++;
                } catch (e) {
                    failed.push(index + ' (' + e.message + ')');
                }
                if (total > 200 * 1024 * 1024) throw Error('Batch exceeds 200 MiB. Use smaller batches.');
                await new Promise((r) => setTimeout(r, 0));
            }
            if (!stopped && done) {
                const zip = await archive.generateAsync({ type: 'blob', compression: 'STORE' });
                if (!stopped) download(zip, 'clean-photos.zip');
            }
            status(
                stopped
                    ? 'Batch canceled.'
                    : done + ' images cleaned.' + (failed.length ? ' Skipped ' + failed.join(', ') : ''),
            );
        } catch (e) {
            status(e.message);
        } finally {
            lock(false);
            $('status').scrollIntoView({ block: 'center' });
        }
    };
    queueUI();
})();
