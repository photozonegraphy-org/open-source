const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/metadata.js');

function fixture() {
    const t = Buffer.alloc(146);
    t.write('II');
    t.writeUInt16LE(42, 2);
    t.writeUInt32LE(8, 4);
    function directory(offset, entries) {
        t.writeUInt16LE(entries.length, offset);
        entries.forEach(([tag, type, count, value], i) => {
            const pos = offset + 2 + 12 * i;
            t.writeUInt16LE(tag, pos);
            t.writeUInt16LE(type, pos + 2);
            t.writeUInt32LE(count, pos + 4);
            t.writeUInt32LE(value, pos + 8);
        });
    }
    directory(8, [
        [0x110, 2, 6, 116],
        [0x8769, 4, 1, 50],
        [0x8825, 4, 1, 80],
    ]);
    directory(50, [
        [0x8827, 3, 1, 320],
        [0x9209, 3, 1, 1],
    ]);
    directory(80, [
        [1, 2, 2, 78],
        [2, 5, 3, 122],
    ]);
    t.write('Photo', 116);
    [23, 1, 30, 1, 0, 1].forEach((n, i) => t.writeUInt32LE(n, 122 + i * 4));
    return t;
}
test('camera, exposure and GPS tags in JPEG, PNG and WebP containers', async () => {
    const t = fixture();
    for (const header of [
        'ffd8ffe1009a457869660000',
        '89504e470d0a1a0a0000009265584966',
        '524946469e000000574542504558494692000000',
    ]) {
        const meta = await readPhotoMetadata(new Blob([Buffer.from(header, 'hex'), t]));
        assert.equal(meta['Camera model'], 'Photo');
        assert.equal(meta.ISO, 320);
        assert.equal(meta.Flash, 'Fired');
        assert.equal(meta.Latitude, '23.500000° N');
    }
});
test('incomplete and invalid metadata are ignored', async () => {
    for (const data of ['', 'ffd8ffe1ffff', 'ffd8ffe10008457869660000']) {
        assert.deepEqual(await readPhotoMetadata(new Blob([Buffer.from(data, 'hex')])), {});
    }
});
