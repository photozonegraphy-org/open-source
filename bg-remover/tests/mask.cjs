const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { join } = require('node:path');
const { colorMask, spread, smooth, bounds } = require('../src/mask.js');
test('Wand respects boundaries, global sampling reaches disjoint colors', () => {
    const data = new Uint8ClampedArray([0, 0, 255, 255, 0, 0].flatMap((x) => [x, x, x, 255]));
    const pick = (global, custom) => [...colorMask(data, 3, 2, 0, 0, 0, global, custom)];
    assert.deepEqual(pick(false), [255, 255, 0, 0, 255, 255]);
    data[4] = 100;
    assert.deepEqual(pick(false), [255, 0, 0, 0, 0, 0]);
    assert.deepEqual(pick(true), [255, 0, 0, 0, 255, 255]);
    assert.deepEqual(pick(true, [255, 255, 255]), [0, 0, 255, 255, 0, 0]);
});
test('Edge growth, erosion and smoothing agree with a direct neighborhood scan', () => {
    const w = 9,
        h = 6,
        a = Uint8ClampedArray.from({ length: w * h }, (_, i) => (i * 37) % 256);
    for (const r of [0, 1, 3, 16]) {
        for (const grow of [true, false, null]) {
            let src = a;
            for (const vertical of [false, true]) {
                src = src.map((_, i) => {
                    const pos = vertical ? Math.floor(i / w) : i % w,
                        values = [];
                    for (let k = -r; k <= r; k++)
                        if (pos + k >= 0 && pos + k < (vertical ? h : w))
                            values.push(src[i + k * (vertical ? w : 1)]);
                    return grow === null
                        ? values.reduce((a, b) => a + b) / values.length
                        : grow
                          ? Math.max(...values)
                          : Math.min(...values);
                });
            }
            assert.deepEqual(grow === null ? smooth(a, w, h, r) : spread(a, w, h, r, grow), src);
        }
    }
});
test('Trim clamps padding and rejects empty masks', () => {
    assert.equal(bounds([0, 0], 1, 2), null);
    assert.deepEqual(bounds([0, 255, 0, 0], 2, 2), [1, 0, 1, 1]);
    assert.deepEqual(bounds([0, 255, 0, 0], 2, 2, 10), [0, 0, 2, 2]);
});
for (const [name, hash] of Object.entries({
    u2netp: '309C8469258DDA742793DCE0EBEA8E6DD393174F89934733ECC8B14C76F4DDD8',
    modnet: '92E49898C3E05A6D7A944FC67A8CB87C4AAD754FFB6EBD949528C7D1105FEE3A',
})) {
    test(name + ' model integrity', () =>
        assert.equal(
            createHash('sha256')
                .update(readFileSync(join(__dirname, '../vendor/' + name + '.onnx')))
                .digest('hex'),
            hash.toLowerCase(),
        ),
    );
}
