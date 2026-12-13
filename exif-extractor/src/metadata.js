/*! PhotoZone Graphy EXIF tools | MIT */
(function (root) {
    'use strict';
    const sources = {
        blocks: 'Embedded blocks',
        local: 'File details',
        file: 'Image structure',
        exif: 'EXIF',
        gps: 'GPS coordinates',
        xmp: 'XMP',
        iptc: 'IPTC',
        icc: 'ICC profile',
        makerNotes: 'Maker notes',
        photoshop: 'Photoshop',
        thumbnail: 'Thumbnail',
        mpf: 'Multi-picture',
        jfif: 'JFIF',
        png: 'PNG',
        pngText: 'PNG text',
        pngFile: 'PNG structure',
        gif: 'GIF',
        riff: 'WebP',
        composite: 'Calculated',
    };
    const technical = new Set([
        33434, 33437, 34850, 34855, 34864, 34865, 34866, 34867, 37377, 37378, 37379, 37380, 37381, 37382,
        37383, 37384, 37385, 37386, 41486, 41487, 41488, 41495, 41985, 41986, 41987, 41988, 41989, 41990,
        41991, 41992, 41993, 41994, 41996,
    ]);
    const editable = new Set([
        ...technical,
        270,
        271,
        272,
        305,
        306,
        315,
        33432,
        36867,
        36868,
        36880,
        36881,
        36882,
        37520,
        37521,
        37522,
        42016,
        42032,
        42033,
        42034,
        42035,
        42036,
        42037,
    ]);
    function risk(source, key) {
        if (
            source === 'gps' ||
            /gps|latitude|longitude|altitude|location|country|city|province|place|address|position|sublocation/i.test(
                key,
            )
        )
            return 'Location';
        if (
            /owner|artist|credit|copyright|author|creator|contact|email|phone|person|people|face|region|by.?line|name|rights|licen[cs]e/i.test(
                key,
            )
        )
            return 'Identity';
        if (
            /serial|unique|identifier|uuid|document.?id|instance.?id|digest|sha-?256|camera.?id|lens.?id|make|model|device/i.test(
                key,
            )
        )
            return 'Device or identifier';
        if (/date|time|modified|created|history/i.test(key)) return 'Time or history';
        if (
            ['xmp', 'iptc', 'mpf', 'thumbnail', 'makerNotes', 'photoshop', 'pngText'].includes(source) ||
            /unknown|comment|description|note|applicationnotes|software|keyword|title|profile|iptc|text|caption|user|image.?id|xml|document|raw/i.test(
                key,
            )
        )
            return 'Embedded information';
        return '';
    }
    function display(v) {
        if (v === undefined || v === null) return '';
        if (v instanceof ArrayBuffer || ArrayBuffer.isView(v))
            return v.byteLength ? v.byteLength.toLocaleString() + ' bytes' : '';
        if (typeof v === 'string') return v.replace(/\0+$/, '');
        if (typeof v === 'object') {
            if (!Object.keys(v).length) return '';
            if (Array.isArray(v) && v.length === 1) return display(v[0]);
            return JSON.stringify(v, (key, value) =>
                value instanceof ArrayBuffer || ArrayBuffer.isView(value) ? display(value) : value,
            );
        }
        return String(v);
    }
    function writable(source, key, tag) {
        if (source !== 'exif') return;
        const id = tag.id;
        const group =
            /^GPS/.test(key) && id >= 0 && id <= 31
                ? 'GPS'
                : editable.has(id)
                  ? id <= 33432
                      ? '0th'
                      : 'Exif'
                  : null;
        if (!group) return;
        const desc = root.piexif.TAGS[group][id];
        if (!desc) return;
        let value = tag.value;
        if (desc.type === 'Ascii') {
            value = tag.computed ?? (Array.isArray(value) ? value[0] : value);
            if (typeof value !== 'string' || !/^[\x20-\x7e]+$/.test(value)) return;
        } else if (
            !['Short', 'Long', 'Rational', 'SRational', 'Byte'].includes(desc.type) ||
            (!Array.isArray(value) && typeof value !== 'number')
        )
            return;
        return { group, id, value, technical: technical.has(id) };
    }
    function rowsFor(tags) {
        const rows = [];
        for (const [source, group] of Object.entries(tags)) {
            if (!group || typeof group !== 'object') continue;
            for (const key of Object.keys(group)) {
                if (source === 'thumbnail' && key === 'base64') continue;
                const tag = group[key];
                if (tag === null || tag === undefined) continue;
                const obj = typeof tag === 'object' && Object.hasOwn(tag, 'value');
                const value = obj ? tag.value : tag;
                const raw = display(value),
                    pretty = obj ? display(tag.description) : raw;
                if (!raw.trim() && !pretty.trim()) continue;
                if (
                    source === 'png' &&
                    (group[key] === tags.pngFile?.[key] || group[key] === tags.pngText?.[key])
                )
                    continue;
                if (source === 'pngText' && group[key] === tags.pngFile?.[key]) continue;
                const binary = value instanceof ArrayBuffer || ArrayBuffer.isView(value);
                const row = {
                    source,
                    key,
                    raw: raw || pretty,
                    pretty: pretty || raw,
                    id: tag.id,
                    risk: risk(source, key),
                    write: writable(source, key, tag),
                };
                if (binary) {
                    row.binary = value;
                    row.risk ||= 'Binary payload';
                }
                rows.push(row);
            }
        }
        return rows;
    }
    const extra = {
        xmp: [
            'CreatorTool',
            'CreateDate',
            'ModifyDate',
            'MetadataDate',
            'Rating',
            'Label',
            'Creator',
            'Title',
            'Description',
            'Rights',
            'Subject',
            'History',
            'DocumentID',
            'InstanceID',
        ],
        iptc: [
            'By-line',
            'Caption/Abstract',
            'Copyright Notice',
            'City',
            'Country/Primary Location Name',
            'Credit',
            'Date Created',
            'Headline',
            'Keywords',
            'Object Name',
            'Source',
        ],
        gps: ['Latitude', 'Longitude', 'Altitude'],
        icc: ['Profile Description', 'Profile Copyright', 'Color Space', 'Profile Date Time'],
        thumbnail: ['image'],
        local: ['SHA-256', 'Last modified', 'Pixel dimensions'],
    };
    function catalog(rows) {
        const known = new Set(rows.map((r) => r.source + '|' + r.key.toLowerCase()));
        const ids = new Set(rows.filter((r) => r.source === 'exif').map((r) => r.id));
        const missing = [];
        function add(source, key, id) {
            const k = source + '|' + key.toLowerCase();
            if (!known.has(k) && !(id !== undefined && ids.has(id))) {
                known.add(k);
                missing.push({
                    source,
                    key,
                    id,
                    missing: true,
                    raw: '',
                    pretty: '',
                    risk: risk(source, key),
                });
            }
        }
        for (const section of ['Image', 'Exif', 'GPS'])
            for (const [id, tag] of Object.entries(root.piexif.TAGS[section])) add('exif', tag.name, +id);
        for (const [source, keys] of Object.entries(extra)) for (const key of keys) add(source, key);
        return missing;
    }
    async function read(buffer) {
        return root.ExifReader.load(buffer, {
            expanded: true,
            includeUnknown: true,
            computed: true,
            async: true,
        });
    }
    async function inspect(file, buffer) {
        const format = root.PhotoZoneClean.type(new Uint8Array(buffer));
        const local = {
            'File name': file.name,
            'File size': file.size + ' bytes',
            'Detected format': format.toUpperCase(),
        };
        if (file.lastModified) local['Last modified'] = new Date(file.lastModified).toISOString();
        let tags = {},
            warning = '';
        try {
            tags = await read(buffer);
        } catch {
            warning =
                'The metadata parser could not read this file completely. Some fields may be unavailable.';
        }
        const rows = rowsFor({ local, ...tags });
        const blocks = root.PhotoZoneClean.inventory(new Uint8Array(buffer));
        if (blocks.incomplete) warning += ' The embedded block list may be incomplete.';
        for (const block of blocks) {
            const { name, start, data } = block;
            const prefix = String.fromCharCode(...data.subarray(0, 32))
                .split('\0')[0]
                .replace(/[^ -~]/g, '')
                .trim();
            const comment = name === 'JPEG comment' ? new TextDecoder().decode(data) : '';
            const pretty =
                comment || data.byteLength.toLocaleString() + ' bytes' + (prefix ? ' · ' + prefix : '');
            rows.push({
                source: 'blocks',
                key: name + ' @ ' + start,
                raw: pretty,
                pretty,
                binary: data,
                risk: 'Embedded information',
            });
        }
        return {
            format,
            rows,
            warning,
            orientation: Number(tags.exif?.Orientation?.value) || 1,
            thumbnail: tags.thumbnail?.image,
            geo: tags.gps,
        };
    }
    function report(rows, raw = false) {
        return rows
            .filter((r) => !r.missing)
            .map((r) => ({
                source: r.source,
                field: r.key,
                tag: r.id ?? '',
                value: raw ? r.raw : r.pretty,
                sensitivity: r.risk,
            }));
    }
    function csv(data) {
        const cell = (value) => {
            let s = String(value);
            if (/^[\s\0]*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
            return '"' + s.replaceAll('"', '""') + '"';
        };
        return (
            '\ufeff' +
            [Object.keys(data[0]), ...data.map((row) => Object.values(row))]
                .map((row) => row.map(cell).join(','))
                .join('\r\n')
        );
    }
    const api = { sources, risk, display, rowsFor, catalog, read, inspect, report, csv };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.PhotoZoneMetadata = api;
})(globalThis);
