const test = require('node:test');
const assert = require('node:assert/strict');
const { content, render, link } = require('../src/engine.js');
const fs = require('node:fs');
const vm = require('node:vm');
const ctx = {};
vm.runInNewContext(fs.readFileSync(require.resolve('../vendor/qrcode.js'), 'utf8'), ctx);
const matrix = ctx.QRCode.create('https://photozonegraphy.com/', { errorCorrectionLevel: 'H' });

test('links default to HTTPS and reject unsafe or broken addresses', () => {
    assert.equal(link('example.com/a?q=one'), 'https://example.com/a?q=one');
    for (const url of [
        'javascript:alert(1)',
        'http://',
        'https://a:b@example.com',
        'not a domain',
        'file:///x',
    ])
        assert.throws(() => link(url));
});
test('Unicode and special characters survive text, email and sharing payloads', () => {
    const message = 'বাংলা & hello?';
    assert.equal(content('text', { message }), message);
    assert.equal(
        content('whatsapp', { phone: '+880 123-4567', message }),
        'https://wa.me/8801234567?text=' + encodeURIComponent(message),
    );
    const url = new URL(content('telegramShare', { url: 'example.com/?x=1&y=2', message }));
    assert.equal(url.searchParams.get('url'), 'https://example.com/?x=1&y=2');
    assert.equal(url.searchParams.get('text'), message);
    assert.equal(
        content('email', { email: 'a@example.com', message }),
        'mailto:a@example.com?body=' + encodeURIComponent(message),
    );
});
test('network credentials escape reserved characters and open networks omit passwords', () => {
    assert.equal(
        content('wifi', { ssid: 'a;b', security: 'WPA', password: 'p:q', hidden: true }),
        'WIFI:T:WPA;S:a\\;b;P:p\\:q;H:true;;',
    );
    assert.equal(
        content('wifi', { ssid: 'guest', security: 'nopass', password: 'secret' }),
        'WIFI:T:nopass;S:guest;;',
    );
    assert.throws(() => content('wifi', { ssid: '', security: 'WPA' }));
});
test('contact, map and calendar values are constrained', () => {
    assert.match(content('contact', { name: 'J; A', message: 'one\ntwo' }), /FN:J\\; A\r\nNOTE:one\\ntwo/);
    assert.throws(() => content('map', { lat: '91', lng: '0' }));
    assert.throws(() => content('event', { start: '2026-04-05T12:00', end: '2026-04-05T11:00' }));
});
test('SVG reserves the margin, exports dimensions, gradients and transparent backgrounds', () => {
    const { svg, total, size, modules } = render(matrix, {
        mode: 'linear',
        middle: true,
        stop: 40,
        transparent: true,
        border: 2,
        size: 2048,
    });
    assert.equal(size, 2048);
    assert.equal(total, modules + 12);
    assert.match(svg, /offset="40%"/);
    assert.doesNotMatch(svg, /<rect/);
    assert.match(svg, /width="2048"/);
    assert.match(render(matrix, { mode: 'radial', shape: 'dot' }).svg, /<radialGradient/);
});
test('SVG only admits validated colors, raster data and bounded settings', () => {
    for (const options of [
        { size: 5000 },
        { margin: 3 },
        { ink: '" onload="bad' },
        { logo: 'https://example.com/' },
        { frame: 'data:image/svg+xml;base64,AAAA' },
    ])
        assert.throws(() => render(matrix, options));
});
