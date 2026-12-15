'use strict';
function certData() {
    const ttl = 86400000,
        link = 'https://photozonegraphy.com/certificates/verify/{code}';
    function code(seen) {
        const n = new Uint32Array(1);
        let id = '';
        while (id.length < 10) {
            crypto.getRandomValues(n);
            if (n[0] >= 4294967290) continue;
            const v = n[0] % 10;
            if (!id && !v) continue;
            id += v;
        }
        return seen.has(id) ? code(seen) : id;
    }
    function rows(raw, prior = []) {
        const result = Papa.parse(raw.trim().replace(/^\uFEFF/, ''), {
            skipEmptyLines: 'greedy',
            delimitersToGuess: [',', '\t', ';'],
        });
        const err = result.errors.find((x) => x.type !== 'Delimiter');
        if (err) throw Error('CSV row ' + ((err.row || 0) + 1) + ' · ' + err.message);
        const data = result.data;
        if (!data.length) throw Error('Add at least one recipient.');
        const fields = data[0].map((v) => v.trim().toLowerCase()),
            header = fields.includes('name') && (data.length > 1 || fields.length > 1);
        if (header) {
            if (
                new Set(fields).size !== fields.length ||
                fields.some(
                    (f) => !/^[a-z][a-z0-9_-]{0,31}$/.test(f) || ['prototype', 'constructor'].includes(f),
                )
            )
                throw Error('Use unique headers starting with a letter. Use underscores instead of spaces.');
            data.shift();
        }
        if (!data.length || data.length > 500) throw Error('Use 1–500 rows per register.');
        const seen = new Set(),
            parsed = data.map((r, i) => {
                if (header && r.length !== fields.length)
                    throw Error('Column count differs on row ' + (i + 2) + '.');
                const row = header
                    ? Object.fromEntries(fields.map((k, j) => [k, r[j].trim()]))
                    : { name: r.join(result.meta.delimiter || ',').trim() };
                if (!row.name || Object.values(row).some((v) => v.length > 500))
                    throw Error('Check the name and field lengths on recipient ' + (i + 1) + '.');
                if (row.code) {
                    if (!/^\d{10}$/.test(row.code) || seen.has(row.code))
                        throw Error('Duplicate or invalid ten-digit ID on recipient ' + (i + 1) + '.');
                    seen.add(row.code);
                }
                return row;
            });
        const queues = new Map();
        for (const r of prior) {
            if (!queues.has(r.name)) queues.set(r.name, []);
            queues.get(r.name).push(r.code);
        }
        for (const r of parsed) {
            if (r.code) continue;
            const q = queues.get(r.name);
            while (q?.length && seen.has(q[0])) q.shift();
            r.code = q?.shift() || code(seen);
            seen.add(r.code);
        }
        return parsed;
    }
    function url(raw) {
        let s = raw.trim();
        if (!s.includes('{code}'))
            s = /\d{10}(?=\/?(?:[?#]|$))/.test(s)
                ? s.replace(/\d{10}(?=\/?(?:[?#]|$))/, '{code}')
                : s.replace(/\/?$/, '/{code}');
        if (s.split('{code}').length !== 2) throw Error('Use one {code} placeholder.');
        const u = new URL(s.replace('{code}', '1234567890'));
        if (
            !['http:', 'https:'].includes(u.protocol) ||
            u.username ||
            u.password ||
            u.href.length > 512 ||
            u.hostname.includes('1234567890') ||
            !u.href.includes('1234567890')
        )
            throw Error('Use a public HTTP(S) link with {code} in its path or query.');
        return s;
    }
    function fresh() {
        return {
            ...CertDesign.make(0),
            assets: {},
            link,
            rows: rows('Alexandra Ellis'),
            course: 'For outstanding work in documentary photography',
            date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
            indexRow: 0,
        };
    }
    const faceIds = new WeakMap();
    const knownElements = new Set(CertDesign.elements);
    function validate(o, fonts) {
        if (!faceIds.has(fonts)) faceIds.set(fonts, new Set(fonts.map((f) => f[0])));
        const bad = () => {
            throw Error('Unsupported or invalid certificate project.');
        };
        if (
            !o ||
            !Array.isArray(o.items) ||
            o.items.length > 180 ||
            !Array.isArray(o.rows) ||
            !o.rows.length ||
            o.rows.length > 500 ||
            typeof o.assets !== 'object' ||
            !o.assets ||
            !CertDesign.themes[o.theme] ||
            !Number.isInteger(o.theme) ||
            !Number.isInteger(o.index) ||
            !CertDesign.layouts[o.index]
        )
            bad();
        const num = (v, l, r) => {
                if (!Number.isFinite(v) || v < l || v > r) bad();
            },
            color = (v) => {
                if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) bad();
            };
        num(o.mw, 25, 650);
        num(o.mh, 25, 650);
        if (Math.max(o.mw / o.mh, o.mh / o.mw) > 4) bad();
        color(o.paper);
        if (
            typeof o.date !== 'string' ||
            typeof o.course !== 'string' ||
            typeof o.link !== 'string' ||
            url(o.link) !== o.link
        )
            bad();
        const seen = new Set();
        for (const r of o.rows) {
            if (
                typeof r.name !== 'string' ||
                typeof r.code !== 'string' ||
                !/^\d{10}$/.test(r.code) ||
                seen.has(r.code)
            )
                bad();
            for (const [k, v] of Object.entries(r))
                if (!/^[a-z][a-z0-9_-]{0,31}$/.test(k) || typeof v !== 'string' || v.length > 500) bad();
            seen.add(r.code);
        }
        if (!Number.isInteger(o.indexRow) || !o.rows[o.indexRow]) bad();
        for (const v of Object.values(o.assets))
            if (typeof v !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(v)) bad();
        for (const e of o.items) {
            if (!['shape', 'qr', 'image', 'text'].includes(e.type)) bad();
            color(e.ink);
            if (e.highlight) color(e.highlight);
            for (const key of ['trimL', 'trimR', 'trimT', 'trimB'])
                if (e[key] !== undefined) num(e[key], 0, 49);
            if (e.group !== undefined && (typeof e.group !== 'string' || e.group.length > 64)) bad();
            if (e.secondary !== undefined) color(e.secondary);
            if (e.accent !== undefined) color(e.accent);
            if (
                e.fx !== undefined &&
                ![
                    'None',
                    'Shadow',
                    'Keyline',
                    'Outline',
                    'Extrude',
                    'Inline',
                    'Engraved',
                    'Echo',
                    'Duotone',
                    'Relief',
                    'Misprint',
                    'Halo',
                    'Letterpress',
                    'Trail',
                    'Stencil',
                    'Offset',
                ].includes(e.fx)
            )
                bad();
            for (const [key, min, max] of [
                ['sat', 0, 250],
                ['sepia', 0, 100],
                ['negative', 0, 100],
                ['blur', 0, 15],
                ['hue', -180, 180],
                ['bearing', -180, 180],
                ['depth', 0, 24],
                ['weight', 0.1, 12],
            ])
                if (e[key] !== undefined) num(e[key], min, max);
            for (const k of ['x', 'y', 'angle']) num(e[k], -10000, 10000);
            for (const k of ['w', 'h']) num(e[k], 0.01, 10000);
            num(e.opacity, 0, 100);
            if (e.stroke !== undefined) num(e.stroke, 0.1, 100);
            if (e.type === 'text') {
                if (
                    typeof e.txt !== 'string' ||
                    e.txt.length > 3000 ||
                    !faceIds.get(fonts).has(e.font) ||
                    !['Left', 'Center', 'Right'].includes(e.align)
                )
                    bad();
                num(e.spacing, -5, 50);
            }
            if (
                e.logo !== undefined &&
                (e.type !== 'qr' || typeof e.logo !== 'string' || !Object.hasOwn(o.assets, e.logo))
            )
                bad();
            for (const k of ['qrPaper', 'qrEnd', 'qrEye']) if (e[k] !== undefined) color(e[k]);
            if (e.qrAngle !== undefined) num(e.qrAngle, -180, 180);
            if (e.qrRound !== undefined) num(e.qrRound, 0, 40);
            if (e.qrPad !== undefined) {
                num(e.qrPad, 4, 12);
                if (!Number.isInteger(e.qrPad)) bad();
            }
            if (e.logoSize !== undefined) num(e.logoSize, 8, 18);
            if (e.type === 'qr' && !['L', 'M', 'Q', 'H'].includes(e.ecc)) bad();
            if (e.type === 'shape' && !knownElements.has(e.kind)) bad();
            if (e.sourceWidth !== undefined || e.sourceHeight !== undefined) {
                num(e.sourceWidth, 0.01, 10000);
                num(e.sourceHeight, 0.01, 10000);
            }
            if (e.type === 'image') {
                if (
                    !Object.hasOwn(o.assets, e.asset) ||
                    !Object.hasOwn(o.assets, e.original) ||
                    !['Rectangle', 'Oval', 'Diamond', 'Hexagon', 'Star', 'Shield'].includes(e.mask)
                )
                    bad();
                for (const k of ['zoom', 'brightness', 'gray', 'contrast', 'panX', 'panY'])
                    num(e[k], -500, 500);
            }
        }
        return o;
    }
    let db;
    async function store(mode, value) {
        if (!db)
            db = await new Promise((resolve, reject) => {
                let req = indexedDB.open('pz-certificate-maker', 1);
                req.onupgradeneeded = () => req.result.createObjectStore('draft');
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
        return new Promise((resolve, reject) => {
            const tx = db.transaction('draft', 'readwrite'),
                s = tx.objectStore('draft');
            const req =
                mode === 'save'
                    ? s.put({ expires: Date.now() + ttl, value }, 'current')
                    : mode === 'clear'
                      ? s.delete('current')
                      : s.get('current');
            let data;
            req.onsuccess = () => {
                if (mode === 'load' && req.result) {
                    if (req.result.expires <= Date.now()) s.delete('current');
                    else data = req.result;
                }
            };
            tx.oncomplete = () => resolve(data);
            tx.onabort = () => reject(tx.error);
        });
    }
    return { link, rows, url, code, validate, store, ttl, fresh };
}
