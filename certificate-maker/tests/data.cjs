const fs = require('node:fs'),
    path = require('node:path'),
    test = require('node:test'),
    assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
    read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
// Run the catalogue in the test's realm. A VM proxy per geometry coordinate
// makes validating the full collection unnecessarily expensive.
const [D, A, art] = new Function(
    'Papa',
    'crypto',
    ['science', 'symbols', 'designs', 'data', 'art'].map((file) => read('src/' + file + '.js')).join(';\n') +
        ';return [CertDesign, certData(), certArt]',
)(require('../../csv-to-pdf/vendor/papaparse.min.js'), require('node:crypto').webcrypto);
const catalog = JSON.parse(read('fonts/catalog.json'));
test('every font has an OFL notice and an outline for Latin text', () => {
    const opentype = require('../vendor/opentype.min.js');
    assert.ok(catalog.length === 13470);
    assert.equal(new Set(catalog.map((f) => f[0])).size, catalog.length);
    for (const [id, , , , license] of catalog) {
        assert.match(read('fonts/' + (license || id) + '.txt'), /Open Font License/i);
        const a = fs.readFileSync(path.join(root, 'fonts', id + '.woff')),
            font = opentype.parse(a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength));
        assert.ok(font.hasChar('A') && font.getPath('Award of Excellence', 0, 0, 100).commands.length, id);
    }
});
test('every built-in design passes project validation', () => {
    const fresh = A.fresh();
    for (let i = 0; i < D.layouts.length; i++) A.validate({ ...fresh, ...D.make(i) }, catalog);
});
test('432500 generated layouts and 249521 unique ornament geometries', () => {
    assert.equal(D.layouts.length, 432532);
    assert.equal(D.elements.length, 249585);
    const paths = new Set(),
        layouts = new Set();
    for (const kind of D.elements.slice(64)) {
        const parts = art(kind, 100, 100);
        assert.ok(parts.length);
        const data = JSON.stringify(parts.map((p) => p[0]));
        assert.doesNotMatch(data, /NaN|Infinity/);
        paths.add(require('node:crypto').createHash('sha256').update(data).digest('hex'));
    }
    assert.equal(paths.size, 249521);
    const fresh = A.fresh();
    for (let i = 32; i < D.layouts.length; i++) {
        const doc = D.make(i, undefined, undefined, undefined, { qr: true });
        A.validate({ ...fresh, ...doc }, catalog);
        assert.equal(doc.items.filter((e) => e.type === 'qr').length, 1);
        assert.ok(doc.items.some((e) => e.txt === '{{name}}'));
        layouts.add(
            require('node:crypto')
                .createHash('sha256')
                .update(JSON.stringify(doc.items.map((e) => [e.kind, e.txt, e.x, e.y, e.w, e.h, e.font])))
                .digest('hex'),
        );
    }
    assert.equal(layouts.size, 432500);
});
test('500 recipients get distinct stable 10-digit IDs', () => {
    const list = Array.from({ length: 500 }, (_, i) => 'Name ' + i),
        one = A.rows(list.join('\n')),
        two = A.rows(list.reverse().join('\n'), one);
    assert.equal(new Set(one.map((r) => r.code)).size, 500);
    one.forEach((r, i) => {
        assert.match(r.code, /^[1-9]\d{9}$/);
        assert.equal(r.code, two[499 - i].code);
    });
});
test('preserve supplied IDs and reject conflicts', () => {
    assert.equal(A.rows('name,code\n"West, Mina",0123456789')[0].code, '0123456789');
    assert.throws(() => A.rows('name,code\nA,1234567890\nB,1234567890'));
    assert.throws(() => A.rows('name,code\nA,123'));
    assert.throws(() => A.rows('name,name\nA,B'));
});
test('verification links support paths and query strings', () => {
    assert.equal(A.url('https://photozonegraphy.com/certificates/verify/2016345022'), A.link);
    assert.equal(A.url('https://example.org/?id=2345678912'), 'https://example.org/?id={code}');
    assert.throws(() => A.url('javascript:alert(1)'));
    assert.throws(() => A.url('https://example.org/{code}/{code}'));
});
test('reject markup in untrusted style attributes', () => {
    const obj = A.fresh();
    obj.items[0].ink = '" onclick="';
    assert.throws(() => A.validate(obj, catalog));
});
