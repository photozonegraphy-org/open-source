const { test } = require('node:test');
const assert = require('node:assert/strict');
const { dimensions, convert, match, crop, sheet, compress, density } = require('../src/core.js');
test('DPI conversion and width-first lookup', () => {
    const size = dimensions(3.5, 4.5, 'cm', 300);
    assert.deepEqual(size.px, [413, 531]);
    assert.deepEqual(convert(size, 'mm'), [35, 45]);
    assert.deepEqual(dimensions(2, 2, 'in', 300).px, [600, 600]);
    const record = { w: 35, h: 45, u: 'mm' };
    assert.ok(match(record, 3.5, 4.5, 'cm', 300));
    assert.ok(match(record, 413, 531, 'px', 300));
    assert.ok(!match(record, 45, 35, 'mm', 300));
    assert.ok(!match({ w: 600, h: 600, u: 'px' }, 2, 2, 'in', 300));
});
test('reject excessive or invalid dimensions', () => {
    for (const args of [
        [0, 5, 'mm'],
        [1.5, 10, 'px'],
        [7000, 8000, 'px'],
    ])
        assert.throws(() => dimensions(...args, 300));
});
test('rotating and dragging keep all corners inside source', () => {
    for (const angle of [-90, -18, 0, 15, 90, 180]) {
        const p = crop(1200, 800, 413, 531, angle, 1.25, -500, 9000);
        for (const x of [-206.5, 206.5])
            for (const y of [-265.5, 265.5]) {
                const sx = p.x + (x * p.cos + y * p.sin) / p.scale,
                    sy = p.y + (-x * p.sin + y * p.cos) / p.scale;
                assert.ok(sx >= -1e-6 && sx <= 1200.000001 && sy >= -1e-6 && sy <= 800.000001);
            }
    }
});
test('4 × 6 sheet capacity and margins', () => {
    const d = dimensions(35, 45, 'mm', 300);
    const points = sheet(d, 101.6, 152.4, 2, 4, 8);
    assert.equal(points.length, 6);
    for (const [x, y] of points) assert.ok(x >= 4 && y >= 4 && x + 35 <= 97.6 && y + 45 <= 148.4);
    assert.throws(() => sheet(d, 30, 30, 2, 4, 1));
});
test('target search retains dimensions and returns an honest miss', async () => {
    const attempt = async (q) => ({ size: q * 100 });
    assert.equal((await compress(95, 5340, attempt)).quality, 53);
    assert.equal((await compress(95, 100, attempt)).file.size, 2000);
});
test('JFIF density uses dots per inch', () => {
    const b = density(Uint8Array.of(255, 216, 255, 217), 300, true);
    assert.deepEqual([...b.slice(13, 18)], [1, 1, 44, 1, 44]);
});
test('catalog has valid country, dimensions, source, and trust levels', () => {
    global.window = {};
    require('../src/catalog.js');
    const { countries, records } = window.PassportCatalog;
    assert.ok(Object.keys(countries).length >= 249);
    for (const r of records) {
        assert.ok(countries[r.c]);
        assert.ok(r.w > 0 && r.h > 0);
        assert.equal(new URL(r.src).protocol, 'https:');
        assert.ok(['authority', 'reference', 'archive', 'catalog', 'regional', 'directory'].includes(r.kind));
    }
    assert.ok(records.some((r) => r.c === 'GB' && r.info));
});
