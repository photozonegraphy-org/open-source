const test = require('node:test'),
    assert = require('node:assert/strict'),
    fs = require('node:fs'),
    path = require('node:path');
const { layout, tokens, dimensions } = require('../src/render.js');
test('crop size, rotation and output caps', () => {
    const item = { turn: 1, crop: [100, 45, 1600, 800] };
    assert.deepEqual(dimensions(item, 400), [200, 400]);
    assert.deepEqual(dimensions(item, 4000), [800, 1600]);
    assert.deepEqual(dimensions({ ...item, turn: 0 }), [1600, 800]);
});
test('rotation keeps a single watermark inside portrait and landscape frames', () => {
    for (const [W, H] of [
        [300, 900],
        [960, 400],
        [960, 960],
    ])
        for (const angle of [-120, -30, 0, 45, 90, 180])
            for (const x of [0, 50, 100]) {
                const box = layout({ x, y: 100 - x, angle }, W, H, 800, 300);
                for (const a of [-1, 1])
                    for (const b of [-1, 1]) {
                        const u =
                            box.x + (a * box.w * Math.cos(box.angle) - b * box.h * Math.sin(box.angle)) / 2;
                        const v =
                            box.y + (a * box.w * Math.sin(box.angle) + b * box.h * Math.cos(box.angle)) / 2;
                        assert(u >= -1e-6 && u <= W + 1e-6 && v >= -1e-6 && v <= H + 1e-6);
                    }
            }
});
test('template fields expand once for the correct item', () => {
    assert.equal(
        tokens('{file}-{number} © {year} {date}', { name: 'a.b.{year}.jpg' }, 8, new Date(2026, 3, 1)),
        'a.b.{year}-009 © 2026 2026-04-01',
    );
});
test('all unique font families have matching local files and license notices', () => {
    const source = fs.readFileSync(path.join(__dirname, '../src/fonts.js'), 'utf8');
    const fonts = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
    assert.equal(new Set(fonts.map((x) => x.slug)).size, 223);
    for (const { slug, subsets } of fonts) {
        const base = path.join(__dirname, '../fonts/', slug);
        assert(fs.statSync(base + '.txt').size > 200);
        for (const sub of subsets)
            assert.equal(fs.readFileSync(base + '-' + sub + '.woff2').toString('ascii', 0, 4), 'wOF2');
    }
});
test('both editors have the expected controls and structured data', () => {
    const files = ['../index.html', '../../../PhotoZone_Live/tools/watermark.html'];
    const pages = files.map((p) => path.join(__dirname, p)).filter((p) => fs.existsSync(p));
    assert(pages.length);
    for (const page of pages) {
        const text = fs.readFileSync(page, 'utf8'),
            ids = [...text.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
        assert.equal(ids.length, new Set(ids).size);
        for (const id of ['preview', 'ai', 'logoCrop', 'layers', 'zip', 'cloud', 'text'])
            assert(ids.includes(id));
        const graph = JSON.parse(text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])[
            '@graph'
        ];
        assert.equal(graph.find((o) => o['@type'] === 'FAQPage').mainEntity.length, 6);
    }
});
