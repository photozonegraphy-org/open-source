const test = require('node:test');
const assert = require('node:assert/strict');
global.PhotoZoneClean = require('../src/clean.js');
global.piexif = require('../vendor/piexif.js');
global.ExifReader = require('../vendor/exif-reader.js');
const { strip, inventory, attachJPEG } = PhotoZoneClean;
const { inspect, rowsFor, report, csv, catalog } = require('../src/metadata.js');
const bytes = (...parts) =>
    new Uint8Array(
        Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p)))),
    );
const marker = (id, value) => bytes([255, id, 0, value.length + 2], value);
const scan = bytes(marker(218, ''), [11, 0xff, 0, 15, 0xff, 0xd0, 11]);
const jpeg = bytes([255, 216], scan, scan, [255, 217]);
test('removes JPEG APP blocks, comments between scans and appended data', () => {
    const b = bytes(
        [255, 216],
        marker(224, 'JFIF'),
        marker(226, 'ICC'),
        marker(237, 'IPTC'),
        scan,
        marker(254, 'private text'),
        marker(225, 'XMP'),
        scan,
        [255, 217],
        'trailing',
    );
    assert.equal(inventory(b).length, 6);
    assert.deepEqual(strip(b), jpeg);
    assert.deepEqual(strip(strip(b)), jpeg);
    assert.throws(() => strip(b.subarray(0, 10)));
});
test('rebuilds a fresh EXIF tree with only supplied values', () => {
    const body = attachJPEG(jpeg, {
        '0th': { 315: 'Example', 33432: 'Rights' },
        Exif: { 34855: 100 },
        GPS: {},
    });
    assert.equal(inventory(body).length, 1);
    assert.deepEqual(strip(body), jpeg);
    const selected = attachJPEG(strip(body), { '0th': { 315: 'Example' }, Exif: {}, GPS: {} });
    assert.ok(Buffer.from(selected).includes('Example'));
    assert.ok(!Buffer.from(selected).includes('Rights'));
});
test('PNG strips text, EXIF and ICC while retaining alpha and image chunks', () => {
    const header = bytes([137, 80, 78, 71, 13, 10, 26, 10]);
    const chunk = (k, v = '') => bytes([0, 0, 0, v.length], k, v, [0, 0, 0, 0]);
    const pixels = bytes(chunk('PLTE', 'rgb'), chunk('tRNS', 'a'), chunk('IDAT', 'payload'), chunk('IEND'));
    const file = bytes(
        header,
        chunk('tEXt', 'comment'),
        chunk('iCCP', 'profile'),
        chunk('eXIf', 'metadata'),
        pixels,
        'junk',
    );
    assert.deepEqual(strip(file), bytes(header, pixels));
    assert.equal(inventory(file).length, 4);
});
test('WebP recalculates RIFF sizes, removes private chunks and resets flags', () => {
    const chunk = (name, v) => bytes(name, [v.length, 0, 0, 0], v, v.length % 2 ? [0] : []);
    const riff = (v) => bytes('RIFF', [v.length + 4, 0, 0, 0], 'WEBP', v);
    const frame = chunk('VP8L', 'abc');
    const file = riff(
        bytes(
            chunk('VP8X', [60, 0, 0, 0, 1, 0, 0, 1, 0, 0]),
            frame,
            chunk('EXIF', 'private'),
            chunk('XMP ', 'info'),
            chunk('ICCP', 'data'),
        ),
    );
    assert.deepEqual(strip(file), riff(bytes(chunk('VP8X', [16, 0, 0, 0, 1, 0, 0, 1, 0, 0]), frame)));
});
test('keeps source namespaces, zero values, raw rationals and sensitivity labels', () => {
    const rows = rowsFor({
        exif: {
            Make: { value: ['Camera'], description: 'Camera' },
            Aperture: { value: [25, 10], description: 'f/2.5' },
            Empty: { value: '', description: '' },
        },
        gps: { Latitude: 0 },
        xmp: { Make: { value: 'XMP' } },
    });
    assert.equal(rows.length, 4);
    assert.equal(rows[2].pretty, '0');
    assert.equal(rows[2].risk, 'Location');
    assert.equal(report([rows[1]], true)[0].value, '[25,10]');
    assert.ok(catalog(rows).length > 100);
    assert.ok(!catalog(rows).some((r) => r.key === 'Make' && r.source === 'exif'));
    assert.equal(report(catalog(rows)).length, 0);
});
test('CSV quotes spreadsheet formulas and preserves quotes', () => {
    const text = csv([{ field: 'test', value: '=1+"two"' }]);
    assert.ok(text.includes("'=1+"));
    assert.ok(text.includes('""two""'));
});
test('reads real TIFF with camera, author, shutter, ISO and coordinates', async () => {
    const buffer = bytes(
        piexif
            .dump({
                '0th': { 271: 'Example', 315: 'Photographer' },
                Exif: { 33434: [1, 125], 34855: 400 },
                GPS: {
                    1: 'N',
                    2: [
                        [23, 1],
                        [30, 1],
                        [0, 1],
                    ],
                    3: 'E',
                    4: [
                        [91, 1],
                        [0, 1],
                        [0, 1],
                    ],
                },
            })
            .slice(6),
    ).buffer;
    const data = await inspect({ name: 'fixture.tif', size: buffer.byteLength }, buffer);
    assert.equal(data.geo.Latitude, 23.5);
    assert.ok(data.rows.some((r) => r.id === 34855 && r.write?.technical));
    assert.ok(data.rows.some((r) => r.key === 'Artist' && r.risk === 'Identity'));
});
