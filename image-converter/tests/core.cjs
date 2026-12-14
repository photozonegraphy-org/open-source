const test = require('node:test');
const assert = require('node:assert/strict');
const { input, signature, formats, dimensions, pages, check } = require('../src/core.js');
test('normalize only supported names', () => {
    assert.equal(input('2026.family.JpG'), 'JPEG');
    assert.equal(input('a.CR2'), 'CR2');
    assert.equal(input('document.pdf'), 'PDF');
    assert.throws(() => input('a.ps'));
});
test('detect mismatched signatures', () => {
    const png = Buffer.from('89504e470d0a1a0a', 'hex');
    assert.ok(signature('PNG', png));
    for (const f in formats) if (f !== 'PNG') assert.ok(!signature(f, png));
    assert.equal(signature('JPEG', Buffer.from('ffd8ff', 'hex')), true);
    assert.equal(signature('TIFF', Buffer.from('49492a00', 'hex')), true);
});
test('preserve requested PDF order without duplicates', () => {
    assert.deepEqual(pages('3,1–2,1', 3), [3, 1, 2]);
    assert.throws(() => pages('1-10', 9));
    assert.throws(() => pages('0', 2));
});
test('rotation and cover geometry', () => {
    const o = { turn: 90, fit: 'cover', width: 100, height: 100 };
    assert.deepEqual(dimensions(600, 300, o), { w: 100, h: 100, dw: 100, dh: 200 });
    assert.deepEqual(dimensions(600, 300, { ...o, fit: 'contain' }), { w: 100, h: 100, dw: 50, dh: 100 });
    assert.deepEqual(dimensions(600, 300, { ...o, fit: 'fit' }), { w: 50, h: 100, dw: 50, dh: 100 });
});
test('bound canvas allocation', () => {
    for (const args of [
        [0, 1],
        [9000, 7000],
        [16500, 100],
        [-1, 2],
    ])
        assert.throws(() => check(...args));
    check(6000, 4000);
});
