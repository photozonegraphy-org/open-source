'use strict';
// Per-origin storage. Keep small listings separate from CSV buffers and artwork.
function setupReportLibrary({ $, snapshot, apply, restore, schema }) {
    const ttl = 12 * 60 * 60 * 1000;
    let database,
        alarm,
        listVersion = 0;
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('pz-csv-library-v1') : null;
    const formatDate = (t) =>
        new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    function tell(message, error = false) {
        $('localMessage').textContent = message;
        $('localMessage').toggleAttribute('data-error', error);
    }
    async function run(action) {
        try {
            await action();
        } catch (e) {
            tell(
                e.name === 'QuotaExceededError'
                    ? 'Browser storage is full. Delete older copies or download a template.'
                    : e instanceof DOMException
                      ? 'Browser storage or file access failed. Try downloading a template instead.'
                      : e.message,
                true,
            );
        }
    }
    async function open() {
        if (database) return database;
        if (!window.indexedDB) throw Error('Browser storage unavailable. Download a template for backup.');
        database = await new Promise((resolve, reject) => {
            const request = indexedDB.open('photozone-csv-reports-v1', 1);
            request.onupgradeneeded = () => {
                request.result.createObjectStore('list', { keyPath: 'id' });
                request.result.createObjectStore('data');
            };
            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result);
        });
        database.onversionchange = () => {
            database.close();
            database = null;
        };
        return database;
    }
    async function transaction(action) {
        const db = await open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(['list', 'data'], 'readwrite');
            const result = action(tx.objectStore('list'), tx.objectStore('data'));
            tx.oncomplete = () => resolve(result?.result);
            tx.onabort = () => reject(tx.error || Error('Could not save changes in this browser.'));
        });
    }
    async function refresh() {
        const seq = ++listVersion;
        const records = await transaction((list, data) => {
            const all = list.getAll();
            all.onsuccess = () => {
                for (const item of all.result)
                    if (item.expires <= Date.now()) {
                        list.delete(item.id);
                        data.delete(item.id);
                    }
            };
            return all;
        });
        if (seq !== listVersion) return;
        const now = Date.now();
        clearTimeout(alarm);
        const active = records.filter((r) => !r.expires || r.expires > now).sort((a, b) => b.saved - a.saved);
        const drafts = active.filter((r) => r.expires);
        if (drafts.length)
            alarm = setTimeout(
                () => run(refresh),
                Math.max(1, Math.min(...drafts.map((r) => r.expires)) - now + 5),
            );
        $('localCount').textContent = active.length
            ? active.length - drafts.length + ' templates · ' + drafts.length + ' temporary files'
            : '';
        $('templates').replaceChildren();
        $('drafts').replaceChildren();
        for (const record of active) {
            const draft = !!record.expires;
            const row = document.createElement('div'),
                label = document.createElement('div'),
                name = document.createElement('b'),
                note = document.createElement('small'),
                actions = document.createElement('div');
            row.className = 'row';
            actions.className = 'tabs';
            name.textContent = record.name;
            note.textContent = draft
                ? 'Expires ' + formatDate(record.expires)
                : 'Saved ' + formatDate(record.saved);
            label.append(name, note);
            row.append(label, actions);
            function button(title, fn) {
                const btn = document.createElement('button');
                btn.textContent = title;
                btn.onclick = () => run(fn);
                actions.append(btn);
            }
            button(draft ? 'Restore' : 'Apply', async () => {
                if (
                    draft &&
                    !confirm('Replace the current report with this saved copy? Unsaved edits will be lost.')
                )
                    return;
                const payload = await transaction((list, data) => data.get(record.id));
                if (!payload || record.expires <= Date.now()) {
                    await refresh();
                    throw Error('This copy expired or was deleted.');
                }
                if (draft) {
                    restore(payload);
                    tell('File restored. The saved copy still expires ' + formatDate(record.expires) + '.');
                } else use(payload);
            });
            button('Delete', async () => {
                if (!confirm('Delete “' + record.name + '” from this browser?')) return;
                await transaction((list, data) => {
                    list.delete(record.id);
                    data.delete(record.id);
                });
                tell('Deleted from this browser.');
                await changed();
            });
            $(draft ? 'drafts' : 'templates').append(row);
        }
    }
    async function changed() {
        channel?.postMessage('changed');
        await refresh();
    }
    function current() {
        const name =
            $('templateName').value.trim() || $('title').value.trim().slice(0, 80) || 'Report template';
        return { kind: 'photozone-csv-template', version: 1, name, ...snapshot(false) };
    }
    async function save(draft) {
        const payload = draft ? snapshot(true) : current();
        const name = draft ? payload.label : payload.name;
        const id = draft ? 'file:' + crypto.randomUUID() : 'template:' + name.toLowerCase();
        if (
            !draft &&
            (await transaction((list) => list.get(id))) &&
            !confirm('Replace the saved template “' + name + '”?')
        )
            return;
        const saved = Date.now();
        const meta = { id, name, saved };
        if (draft) meta.expires = saved + ttl;
        await transaction((list, data) => {
            list.put(meta);
            data.put(payload, id);
        });
        if (!draft) $('templateName').value = name;
        tell(
            draft
                ? 'Saved in this browser until ' + formatDate(meta.expires) + '.'
                : 'Template saved in this browser.',
        );
        await changed();
    }
    function use(template) {
        const matched = apply(template);
        $('templateName').value = template.name;
        $('withSign').checked = !!template.images.signature;
        $('withColumns').checked = !!template.columns;
        tell(
            matched
                ? 'Template applied. Review the preview before exporting.'
                : 'Design applied. Column settings need the same source headings in the same order.',
        );
    }
    // Only accept known controls, a complete column permutation and bounded PNG data.
    async function validate(t) {
        function check(ok) {
            if (!ok)
                throw Error('Invalid or incompatible template. Choose a PhotoZone CSV template JSON file.');
        }
        check(
            t?.kind === 'photozone-csv-template' &&
                t.version === 1 &&
                typeof t.name === 'string' &&
                t.name.length <= 80 &&
                t.fields &&
                t.images,
        );
        const clean = { name: t.name, fields: {}, images: {} };
        for (const field of schema) {
            const v = t.fields[field.id];
            if (field.type === 'checkbox') check(typeof v === 'boolean');
            else {
                check(typeof v === 'string' && v.length < 12001);
                const el = field.cloneNode(true);
                el.value = v;
                check(el.value === v && el.checkValidity());
            }
            clean.fields[field.id] = v;
        }
        for (const key of ['logo', 'signature']) {
            const img = t.images[key];
            if (!img) continue;
            check(
                typeof img.data === 'string' &&
                    img.data.length <= 12000000 &&
                    /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(img.data),
            );
            const bytes = Uint8Array.from(atob(img.data.split(',')[1].slice(0, 32)), (ch) =>
                ch.charCodeAt(0),
            );
            const header = new DataView(bytes.buffer);
            check(
                header.getUint32(16) === img.w &&
                    header.getUint32(20) === img.h &&
                    img.w > 0 &&
                    img.h > 0 &&
                    img.w <= 1400 &&
                    img.h <= 1400,
            );
            const image = new Image();
            image.src = img.data;
            await image.decode();
            check(image.naturalWidth === img.w && image.naturalHeight === img.h);
            clean.images[key] = { data: img.data, w: img.w, h: img.h };
        }
        if (t.columns) {
            check(
                Array.isArray(t.columns) &&
                    t.columns.length > 0 &&
                    t.columns.length <= 100 &&
                    Array.isArray(t.headings) &&
                    t.headings.length === t.columns.length &&
                    t.headings.every((s) => typeof s === 'string' && s.length <= 12000),
            );
            const seen = new Set();
            clean.headings = t.headings;
            clean.columns = t.columns.map((c) => {
                check(
                    c &&
                        Number.isInteger(c.id) &&
                        c.id >= 0 &&
                        c.id < t.columns.length &&
                        !seen.has(c.id) &&
                        typeof c.name === 'string' &&
                        c.name.length <= 12000 &&
                        typeof c.on === 'boolean' &&
                        typeof c.bold === 'boolean' &&
                        Number.isInteger(c.weight) &&
                        c.weight >= 0 &&
                        c.weight <= 100 &&
                        ['Left', 'Center', 'Right'].includes(c.align) &&
                        ['Original', 'Decimal', 'Percent', 'USD', 'EUR', 'GBP', 'INR'].includes(c.format),
                );
                seen.add(c.id);
                return {
                    id: c.id,
                    name: c.name,
                    on: c.on,
                    bold: c.bold,
                    weight: c.weight,
                    align: c.align,
                    format: c.format,
                };
            });
        }
        return clean;
    }
    $('saveTemplate').onclick = () => run(() => save(false));
    $('saveDraft').onclick = () => run(() => save(true));
    $('exportTemplate').onclick = () =>
        run(() => {
            const t = current(),
                a = document.createElement('a');
            a.download = t.name.replace(/[\\/:*?"<>|]/g, '-') + '.pzcsv.json';
            a.href = URL.createObjectURL(new Blob([JSON.stringify(t)], { type: 'application/json' }));
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
            tell('Template download requested. Store the file privately.');
        });
    $('importTemplate').onclick = () => $('templateFile').click();
    $('templateFile').onchange = () =>
        run(async () => {
            const file = $('templateFile').files[0];
            $('templateFile').value = '';
            if (!file) return;
            if (file.size > 32000000) throw Error('Choose a template smaller than 32 MB.');
            let t;
            try {
                t = JSON.parse(await file.text());
            } catch {
                throw Error('Choose a valid JSON template.');
            }
            use(await validate(t));
        });
    if (channel) channel.onmessage = () => run(refresh);
    window.addEventListener('pageshow', () => run(refresh));
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) run(refresh);
    });
    run(refresh);
}
