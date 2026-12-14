const { test } = require('node:test');
const assert = require('node:assert/strict');
const { wrap, layout } = require('../src/layout.js');
const Papa = require('../vendor/papaparse.min.js');
const metrics = (s, f, z) => ({ width: Array.from(s).length * z * 0.55, height: z * 1.25 });
const options = {
    paper: 'A4',
    margin: 40,
    pad: 6,
    size: 10,
    band: 10,
    repeat: true,
    brandScope: 'Every page',
    company: 'Brand',
    tagline: 'Tagline',
    contact: 'Contact',
    titleScope: 'First page',
    titleSize: 20,
    title: 'Title',
    intro: 'Intro',
    introSize: 10,
    offset: 12,
    footerScope: 'Every page',
    footer: 'Internal',
    signScope: 'Every page',
    signer: 'Name',
    role: 'Director',
};
const columns = (n) => Array.from({ length: n }, (_, id) => ({ name: 'Heading' + id, id, align: 'Right' }));
const values = (page) => page.filter(([k]) => k === 'text').map((cmd) => cmd[1]);
test('CSV values preserve quotations, newlines and leading zeroes', () => {
    assert.deepEqual(Papa.parse('ID,Detail\r\n0001,"a, ""b""\r\nc"').data, [
        ['ID', 'Detail'],
        ['0001', 'a, "b"\r\nc'],
    ]);
});
test('multiline and grapheme wrapping', () => {
    assert.deepEqual(
        wrap('a\n\nb', 6, (s) => s.length),
        ['a', '', 'b'],
    );
    assert.deepEqual(
        wrap('e\u0301e\u0301', 2, (s) => s.length),
        ['e\u0301', 'e\u0301'],
    );
});
test('page bounds, body order and section scopes', () => {
    const rows = Array.from({ length: 150 }, (_, i) => ['R' + i, 'Other']);
    const { pages, w, h } = layout(options, columns(2), rows, metrics);
    assert(pages.length > 2);
    pages.forEach((page, index) => {
        const content = values(page);
        for (const field of ['Heading0', 'Brand', 'Contact', 'Internal', 'Name'])
            assert(content.includes(field));
        assert.equal(content.includes('Intro'), index === 0);
        for (const [cmd, s, f, z, c, x, y] of page)
            if (cmd === 'text') {
                assert(x >= 39.99 && x + metrics(s, f, z).width <= w - 39.99);
                assert(y >= 40 && y + metrics(s, f, z).height <= h - 39.99);
            }
    });
    assert.deepEqual(
        pages.flatMap(values).filter((s) => /^R\d/.test(s)),
        rows.map((r) => r[0]),
    );
});
test('oversized row splits without losing characters', () => {
    const s = 'ABCDEFGH'.repeat(900);
    const { pages } = layout(options, columns(1), [[s]], metrics);
    assert(pages.length > 1);
    assert.equal(
        pages
            .flatMap(values)
            .filter((s) => /^[A-H]+$/.test(s))
            .join(''),
        s,
    );
});
test('wide tables repeat the key and preserve other columns once', () => {
    const data = columns(27).map((c) => 'V' + c.id);
    const { pages, groups } = layout(options, columns(27), [data], metrics);
    assert(groups > 1);
    for (const page of pages) assert(values(page).includes('V0'));
    assert.deepEqual(
        pages.flatMap(values).filter((s) => /^V[1-9]/.test(s)),
        data.slice(1),
    );
});
test('impossible margins or offsets prevent export', () => {
    assert.throws(() => layout({ ...options, offset: 900 }, columns(1), [['x']], metrics), /room/);
});
