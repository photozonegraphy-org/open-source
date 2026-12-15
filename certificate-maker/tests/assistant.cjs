const { test } = require('node:test'),
    assert = require('node:assert/strict'),
    fs = require('node:fs');
const read = (name) => fs.readFileSync(__dirname + '/../src/' + name + '.js', 'utf8');
const [D, build, review, gate, clean, prepare] = new Function(
    ['science', 'designs', 'intents', 'coach', 'voice'].map(read).join(';\n') +
        ';return [CertDesign,certificateIntents,certificateReview,voiceGate,speechCommand,prepareSpeech]',
)();
const inks = Object.fromEntries(
    ['navy', 'gold', 'teal', 'black', 'burgundy', 'red', 'blue', 'green', 'purple', 'coral'].map((key, i) => [
        key,
        '#00000' + i,
    ]),
);
const deps = {
    D,
    fonts: JSON.parse(fs.readFileSync(__dirname + '/../fonts/catalog.json')),
    inks,
    isRule: (e) => e.kind === 'Line',
    isFrame: (e) => e.kind === 'Frame',
    dictionary: () => (s) => s,
};
const intents = build(deps);
const fresh = () => ({ ...D.make(0), rows: [{ name: 'Sam' }], indexRow: 0 });
test('background captions cannot become commands', () => {
    for (const s of [
        '[footsteps]',
        '[MUSIC] [applause]',
        '(keyboard clacking)',
        '[BLANK_AUDIO]',
        'Thank you for watching.',
        '♪',
        '  ',
        '[UNRECOGNIZED]',
    ])
        assert.equal(clean(s), '');
    assert.equal(
        clean('[noise] Could you add a blue circle at the top write?'),
        'add a blue circle at the top right',
    );
    assert.equal(clean('Please remove the cue are code.'), 'remove the QR code');
    assert.equal(clean('Move the heading down twenty five millimetres.'), 'Move the heading down 25 mm');
    assert.equal(clean('Set the angle to five degrees.'), 'Set the angle to 5 degrees');
});
test('audio segmentation rejects silence, steady background and impulses, retains separated speech', () => {
    let Processor;
    new Function('registerProcessor', 'AudioWorkletProcessor', 'sampleRate', '(' + gate.toString() + ')()')(
        (name, ctor) => (Processor = ctor),
        class {
            port = {};
        },
        48000,
    );
    const g = new Processor(),
        recordings = [];
    g.port.onmessage({ data: { level: 0.0012, pause: 155 } });
    g.port.postMessage = (data) => {
        if (data.audio) recordings.push(prepare(data.audio, data.rate));
    };
    const send = (frames, signal) => {
        for (let i = 0; i < frames; i++)
            g.process([[Float32Array.from({ length: 960 }, (_, j) => signal(i, j))]]);
    };
    const quiet = () => 0;
    send(200, quiet);
    send(1, (_, j) => (j === 15 ? 0.85 : 0));
    send(180, quiet);
    send(280, (_, j) => 0.006 * Math.sin((j * Math.PI) / 100));
    send(180, quiet);
    assert.equal(recordings.length, 0);
    for (const amplitude of [0.03, 0.006]) {
        send(65, (i, j) => amplitude * (i % 13 < 8 ? 1 : 0.15) * Math.sin(j * 0.083));
        send(180, quiet);
    }
    assert.equal(recordings.length, 2);
    for (const samples of recordings) assert.ok(samples.length > 18000 && samples.every(Number.isFinite));
});
test('separate certificate heading and issuer without changing recipient or quoted wording', () => {
    for (const phrase of [
        'make the certificate a certificate of appreciation by photography company brevo',
        'make a certificate of appreciation, given by photography company brevo',
        'change this certificate into a certificate of appreciation issued by photography company brevo',
    ]) {
        const doc = fresh();
        assert.ok(intents.run(phrase, doc, {}));
        assert.ok(doc.items.some((e) => e.role === 'title' && e.txt === 'Certificate of Appreciation'));
        assert.ok(doc.items.some((e) => e.role === 'issuer' && e.txt === 'photography company brevo'));
        assert.equal(doc.rows[0].name, 'Sam');
    }
});
test('layout measurements report specific fixes without mutating the page', () => {
    const doc = fresh(),
        line = D.shape('Line', 600, 320, 380, 2, '#000000', { angle: 1 });
    const logo = {
        type: 'image',
        logoLayer: true,
        opacity: 100,
        x: 600,
        y: doc.items.find((e) => e.txt === '{{name}}').y,
        w: 75,
        h: 82,
        angle: -1.5,
    };
    doc.items.push(line, logo);
    let result = review(doc, deps);
    const tilt = result.find((r) => r.i === 22 && r.key.startsWith('tilt'));
    assert.equal(tilt.patch.angle, 0);
    assert.match(tilt.message, /1\.00°.*1\.64 mm lower/);
    assert.ok(result.some((r) => r.i === 23 && r.key.startsWith('overlap') && r.patch));
    assert.equal(line.angle, 1);
    assert.equal(logo.angle, -1.5);
    logo.locked = true;
    result = review(doc, deps);
    assert.ok(result.filter((r) => r.i === 23).every((r) => !r.patch));
    line.angle = 32;
    logo.hidden = true;
    assert.ok(review(doc, deps).every((r) => r.i !== 23 && !(r.i === 22 && r.key.startsWith('tilt'))));
});
test('all science recipes resolve at their requested size, color and position', () => {
    const count = intents.recipes('Science', [], 0, 0).total;
    assert.equal(count, 5000000);
    const doc = fresh();
    doc.items = [];
    const state = {};
    let tested = 0;
    for (let i = 0; i < count; i += process.env.CERT_FULL ? 50000 : 49999) {
        const { results } = intents.recipes('Science', [], i, process.env.CERT_FULL ? 50000 : 1);
        for (const cmd of results) {
            if (!intents.run(cmd, doc, state)) throw Error(cmd);
            const e = doc.items.pop(),
                spec = D.ornaments.get(e.kind);
            if (
                !spec?.science ||
                !cmd.includes(' ' + spec.science.title + ' as ') ||
                !cmd.includes(' ' + Math.round((e.w * doc.mw) / 1200) + ' mm ') ||
                e.ink !== inks[cmd.split(' ')[1]] ||
                !(
                    e.x >= e.w / 2 &&
                    e.x <= 1200 - e.w / 2 &&
                    e.y >= e.h / 2 &&
                    e.y <= (doc.mh * 1200) / doc.mw - e.h / 2
                )
            )
                throw Error(cmd);
            tested++;
        }
    }
    if (process.env.CERT_FULL) assert.equal(tested, count);
    console.log(tested, 'science commands verified');
});
