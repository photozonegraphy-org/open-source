const test = require('node:test'),
    assert = require('node:assert/strict'),
    fs = require('node:fs'),
    path = require('node:path');
const { effect, adjust, box, focus, aperture } = require('../src/effects.js');
const { colorMask, bounds, smooth, spread } = require('../src/mask.js');
const config = {
    strength: 100,
    radiusBlur: 40,
    protect: 'off',
    samples: '31',
    shape: 'hexagon',
    originX: 50,
    originY: 50,
    direction: 15,
    threshold: 120,
    boost: 40,
};
const fixture = Uint8ClampedArray.from({ length: 65 * 31 * 4 }, (_, i) =>
    i % 4 === 3 ? 255 : (i * 73) % 251,
);
test('every effect changes a patterned image, preserves alpha and supports a zero mix', () => {
    const modes = [
        'gaussian',
        'box',
        'motion',
        'zoom',
        'spin',
        'twist',
        'cross',
        'bokeh',
        'glow',
        'frost',
        'double',
        'pixel',
    ];
    for (const mode of modes) {
        const s = { ...config, effect: mode };
        const out = effect(fixture, 65, 31, s);
        assert.notDeepEqual(out, fixture, mode);
        assert.deepEqual(
            out.filter((_, i) => i % 4 === 3),
            fixture.filter((_, i) => i % 4 === 3),
        );
        assert.deepEqual(effect(fixture, 65, 31, { ...s, strength: 0 }), fixture);
    }
});
test('uniform inputs stay uniform even with a kernel larger than the photo', () => {
    const uniform = new Uint8ClampedArray([12, 34, 56, 255, 12, 34, 56, 255]);
    assert.deepEqual(box(uniform, 2, 1, 80, 3), uniform);
});
test('protected subject colors do not bleed into an adjacent backdrop', () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 255]);
    const out = effect(
        pixels,
        3,
        1,
        { ...config, effect: 'gaussian', protect: 'on' },
        new Uint8Array([255, 0, 0]),
    );
    assert.equal(out[4], 0);
    assert.equal(out[6], 255);
});
test('focus types, multiple zones, soft falloff and rotation', () => {
    const s = {
        axis: 0,
        zone: 10,
        transition: 20,
        pins: [
            [25, 50],
            [75, 50],
        ],
        stretch: 100,
        zoneType: 'iris',
    };
    const a = focus(101, 101, s);
    assert.equal(a[50 * 101 + 25], 255);
    assert.equal(a[50 * 101 + 75], 255);
    assert.equal(a[0], 0);
    assert(a[50 * 101 + 44] > 0 && a[50 * 101 + 44] < 255);
    assert.equal(focus(101, 101, { ...s, zoneType: 'tilt' })[50 * 101], 255);
    assert.equal(focus(101, 101, { ...s, zoneType: 'tilt', axis: 90 })[25], 255);
    assert.equal(focus(101, 101, { ...s, zoneType: 'linear' })[0], 255);
    assert.equal(focus(101, 101, { ...s, zoneType: 'square' })[0], 0);
});
test('five distinct aperture sampling patterns', () => {
    const shapes = ['circle', 'ring', 'hexagon', 'star', 'heart'].map((k) => aperture(k, 73));
    for (const taps of shapes) assert.equal(taps.length, 73);
    assert.equal(new Set(shapes.map((x) => JSON.stringify(x))).size, 5);
});
test('adjustments only affect the selected layer', () => {
    const s = {
        target: 'sharp',
        hue: 0,
        brightness: 90,
        contrast: 100,
        saturation: 0,
        exposure: 0,
        warmth: 0,
        shadows: 0,
        highlights: 0,
        vignette: 0,
        grain: 0,
    };
    assert.deepEqual(adjust(fixture.slice(), 65, 31, s, 'blur'), fixture);
    const out = adjust(fixture.slice(), 65, 31, s, 'sharp');
    assert.equal(out[0], out[1]);
    assert.equal(out[1], out[2]);
});
test('connected and global sampling, mask refinement and trim', () => {
    const p = new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255]);
    assert.deepEqual([...colorMask(p, 3, 1, 0, 0, 1, false)], [255, 0, 0]);
    assert.deepEqual([...colorMask(p, 3, 1, 0, 0, 1, true)], [255, 0, 255]);
    const m = new Uint8Array([0, 255, 0]);
    assert.deepEqual(bounds(m, 3, 1), [1, 0, 1, 1]);
    assert.deepEqual([...spread(m, 3, 1, 1, true)], [255, 255, 255]);
    assert.equal(smooth(m, 3, 1, 1)[1], 85);
});
test('no duplicate page IDs and matching accessible FAQ structured data', () => {
    const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'),
        ids = Array.from(html.matchAll(/\bid="([^"]+)"/g), (m) => m[1]);
    assert.equal(ids.length, new Set(ids).size);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    for (const q of schema['@graph'].find((o) => o['@type'] === 'FAQPage').mainEntity)
        assert(html.includes('<summary>' + q.name + '</summary>'));
});
