const test = require('node:test');
const assert = require('node:assert/strict');
const { dimensions, compress, render, outputName } = require('../src/engine.js');
const photo = { width: 800, height: 600 };

// Deterministic byte counts isolate search behavior from platform codecs.
global.document = {
    createElement() {
        return {
            getContext() {
                return { fillRect() {}, translate() {}, scale() {}, rotate() {}, drawImage() {} };
            },
            toBlob(done, type, quality) {
                const size = Math.ceil(this.width * this.height * (type === 'image/png' ? 1 : quality));
                done({ type, size });
            },
        };
    },
};

test('fit respects both limits and prevents accidental enlargement', () => {
    assert.deepEqual(dimensions(800, 600, { width: 1000, height: 300 }), [400, 300]);
    assert.deepEqual(dimensions(800, 600, { width: 1000 }), [800, 600]);
    assert.deepEqual(dimensions(800, 600, { width: 1000, upscale: true }), [1000, 750]);
    assert.throws(() => dimensions(9000, 9000), /40 MP/);
    assert.throws(() => dimensions(17000, 1), /16,384/);
});
test('crop precedes quarter turn and resize', () => {
    const canvas = render(photo, { crop: [0, 0, .5, 1], rotation: 90, width: 300 });
    assert.deepEqual([canvas.width, canvas.height], [300, 200]);
    assert.throws(() => render(photo, { crop: [.8, 0, .8, 1] }), /crop/);
});
test('quality search returns the highest fitting quality on a monotonic encoder', async () => {
    const out = await compress(photo, { target: 240000 });
    assert.equal(out.quality, 50);
    assert.equal(out.blob.size, 240000);
    assert.equal((await compress(photo, { quality: 30, target: 240000 })).quality, 30);
});
test('PNG only reduces dimensions with permission', async () => {
    const opts = { format: 'png', target: 240000 };
    await assert.rejects(compress(photo, opts), /target missed/);
    const out = await compress(photo, { ...opts, shrink: true });
    assert.ok(out.width < 800 && out.blob.size <= opts.target);
    assert.equal(out.reduced, true);
    assert.equal(out.quality, null);
});
test('rejects invalid encodes, impossible targets and canceled work', async () => {
    await assert.rejects(compress(photo, { format: 'gif' }), /format/);
    await assert.rejects(compress(photo, { quality: 0 }), /quality/);
    await assert.rejects(compress(photo, { target: 1 }), /target missed/);
    await assert.rejects(compress(photo, { signal: AbortSignal.abort() }), { name: 'AbortError' });
});
test('names replace path separators, number files and normalize extensions', () => {
    assert.equal(outputName('a/b.png', 'jpeg', '{n}-{name}', 1), '002-a_b.jpg');
    assert.equal(outputName('a.png', 'webp', '...', 0), 'image.webp');
});
