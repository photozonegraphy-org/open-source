'use strict';
const fonts = new Map();
async function loadFont(id) {
    if (!fonts.has(id)) {
        const response = await fetch(base + 'fonts/' + id + '.ttf');
        if (!response.ok) throw Error('Font unavailable. Retry after checking your connection.');
        fonts.set(id, await response.arrayBuffer());
    }
    return fonts.get(id);
}
let report, settings;
async function generate({ data, index, full }) {
    if (data) {
        settings = data.o;
        report = null;
    }
    const o = settings;
    const doc = new PDFDocument({
        autoFirstPage: false,
        margin: 0,
        info: {
            Title: (o.titleScope !== 'Off' && o.title) || 'Table report',
            Author: (o.brandScope !== 'Off' && o.company) || 'PhotoZone Graphy',
            Creator: 'PhotoZone Graphy CSV to PDF',
        },
    });
    const faces = { display: o.display + '-700', bold: o.body + '-700', body: o.body + '-400' };
    const languages = [
        ['bengali', /[\u0980-\u09ff]/],
        ['devanagari', /[\u0900-\u097f]/],
    ];
    const raw = JSON.stringify(
        data ? [data.rows, data.cols, ...Object.values(o).filter((v) => typeof v === 'string')] : [],
    );
    const scripts = data ? languages.filter(([, re]) => re.test(raw)) : report.scripts;
    for (const [script] of scripts)
        for (const f of ['body', 'bold'])
            faces[script + f] = 'noto-sans-' + script + (f === 'body' ? '-400' : '-700');
    await Promise.all(
        Object.entries(faces).map(async ([id, file]) => doc.registerFont(id, await loadFont(file))),
    );
    const cache = new Map();
    function metrics(s, f, z) {
        const key = f + '|' + z + '|' + s;
        if (cache.has(key)) return cache.get(key);
        let width = 0,
            height = 0;
        const runs = [];
        let last;
        for (const ch of s || ' ') {
            const lang = scripts.find(([, re]) => re.test(ch));
            const face = lang ? lang[0] + (f === 'body' ? 'body' : 'bold') : f;
            if (last?.face !== face) {
                doc.font(face);
                last = { face, value: '', source: doc._font.font };
                runs.push(last);
            }
            if (!last.source.hasGlyphForCodePoint(ch.codePointAt(0)))
                throw Error(
                    'Unsupported character U+' +
                        ch.codePointAt(0).toString(16).toUpperCase() +
                        '. Try another font or replace that character.',
                );
            last.value += ch;
        }
        for (const run of runs) {
            doc.font(run.face).fontSize(z);
            run.width = doc.widthOfString(run.value);
            width += run.width;
            height = Math.max(height, doc.currentLineHeight(true));
        }
        for (const [script] of scripts)
            height = Math.max(
                height,
                doc
                    .font(script + (f === 'body' ? 'body' : 'bold'))
                    .fontSize(z)
                    .currentLineHeight(true),
            );
        const result = { width, height, runs };
        if (cache.size < 12000) cache.set(key, result);
        return result;
    }
    if (data) report = { ...Report.layout(o, data.cols, data.rows, metrics), scripts };
    const { pages, w, h, groups } = report;
    index = Math.max(0, Math.min(index, pages.length - 1));
    const chunks = [];
    const ready = new Promise((resolve, reject) => {
        doc.on('data', (c) => chunks.push(c));
        doc.on('error', reject);
        doc.on('end', () => resolve(new Blob(chunks).arrayBuffer()));
    });
    for (let i = full ? 0 : index; i < (full ? pages.length : index + 1); i++) {
        doc.addPage({ size: [w, h], margin: 0 });
        let skip = false;
        for (const [cmd, ...args] of pages[i]) {
            if (cmd === 'last') skip = i !== pages.length - 1;
            if (cmd === 'end') skip = false;
            if (skip) continue;
            if (cmd === 'rect') doc.rect(...args.slice(0, 4)).fill(args[4]);
            if (cmd === 'image') doc.image(args[0], args[1], args[2], { width: args[3], height: args[4] });
            if (cmd === 'number') {
                const s = i + 1 + ' / ' + pages.length;
                doc.font('bold')
                    .fontSize(9)
                    .fillColor(args[2])
                    .text(s, args[0] - doc.widthOfString(s), args[1], { lineBreak: false });
            }
            if (cmd === 'text') {
                let [s, f, z, c, x, y] = args;
                for (const run of metrics(s, f, z).runs) {
                    doc.font(run.face).fontSize(z).fillColor(c).text(run.value, x, y, { lineBreak: false });
                    x += run.width;
                }
            }
        }
    }
    doc.end();
    const bytes = await ready;
    postMessage({ bytes, index, count: pages.length, groups }, [bytes]);
}
onmessage = (e) => generate(e.data).catch((error) => postMessage({ error: error.message || String(error) }));
