const { chromium } = require('playwright-core'),
    assert = require('node:assert/strict'),
    fs = require('node:fs');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        for (const host of process.env.STACK_SITE ? [false, true] : [false]) {
            const p = await b.newPage({ viewport: { width: 1440, height: 960 } }),
                errors = [];
            p.on('pageerror', (e) => {
                errors.push(e.message);
                console.log(e.message);
            });
            p.setDefaultTimeout(60000);
            if (host)
                await p.route('**/*', (route) => {
                    const u = new URL(route.request().url()),
                        headers = { 'access-control-allow-origin': '*' };
                    if (u.hostname === 'photozonegraphy.com' && u.pathname === '/tools/median-stacking')
                        return route.fulfill({
                            path: '../PhotoZone_Live/tools/median-stacking.html',
                            contentType: 'text/html',
                        });
                    if (u.hostname === 'opensource.photozonegraphy.com')
                        return route.fulfill({ path: '.' + u.pathname, headers });
                    if (u.pathname.endsWith('cloud-save.js'))
                        return route.fulfill({
                            body: 'window.PZCCloudSave={save:([x],o)=>window.saved=[x.blob.type,o.folder]}',
                            contentType: 'text/javascript',
                        });
                    return route.fulfill({ body: '', contentType: 'text/javascript' });
                });
            await p.goto(
                host ? 'https://photozonegraphy.com/tools/median-stacking' : 'http://127.0.0.1:43823/',
            );
            await p.waitForFunction(() => document.querySelector('#stats').innerText.includes('5 samples'));
            const click = (s) => p.click(s),
                tab = (t) => click('[data-tab="' + t + '"]'),
                tool = (t) => click('[data-tool="' + t + '"]');
            const save = async (s = '#download') => {
                const d = p.waitForEvent('download');
                await click(s);
                return fs.readFileSync(await (await d).path());
            };
            const dims = async (data, w, h, mime) => {
                const info = await p.evaluate(async (data) => {
                    const b = new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]);
                    const a = await createImageBitmap(b);
                    return [a.width, a.height];
                }, data.toString('base64'));
                assert.deepEqual(info, [w, h]);
                if (mime === 'png') assert.equal(data[0], 137);
                else if (mime === 'jpg') assert.equal(data[0], 255);
                else assert.equal(data.subarray(8, 12).toString(), 'WEBP');
            };
            const drag = async (x, y, dx, dy) => {
                await p.locator('#overlay').scrollIntoViewIfNeeded();
                const r = await p.locator('#overlay').boundingBox();
                await p.mouse.move(r.x + x * r.width, r.y + y * r.height);
                await p.mouse.down();
                await p.mouse.move(r.x + (x + dx) * r.width, r.y + (y + dy) * r.height, { steps: 4 });
                await p.mouse.up();
            };

            const ready = () =>
                p.waitForFunction(
                    () =>
                        document.querySelector('#process').hidden &&
                        !document.querySelector('#download').disabled,
                );
            await ready();
            const original = await save();
            await dims(original, 1080, 720, 'png');
            const compare = async (a, b) =>
                p.evaluate(
                    async ([data, expected]) => {
                        const img = async (str) =>
                            createImageBitmap(new Blob([Uint8Array.from(atob(str), (v) => v.charCodeAt(0))]));
                        const out = await img(data),
                            ref = await img(expected),
                            c = document.createElement('canvas');
                        c.width = out.width;
                        c.height = out.height;
                        const q = c.getContext('2d');
                        function pixels(im) {
                            q.clearRect(0, 0, c.width, c.height);
                            q.drawImage(im, 0, 0, c.width, c.height);
                            return new Uint32Array(q.getImageData(0, 0, c.width, c.height).data.buffer);
                        }
                        const a = pixels(out),
                            b = pixels(ref);
                        let changed = 0;
                        for (let i = 0; i < a.length; i++) changed += a[i] !== b[i];
                        return changed;
                    },
                    [a.toString('base64'), b.toString('base64')],
                );
            const mismatches = await compare(
                original,
                fs.readFileSync('content-aware-fill/photography-by-istiak-removed.png'),
            );
            console.log(host, 'demo differences', mismatches);
            assert.equal(mismatches, 0);
            await drag(0.5, 0.5, 0.18, 0);
            assert.equal(await p.inputValue('#wipe'), '68');
            await tab('Brush');
            await tool('Use');
            await drag(0.51, 0.47, 0.04, 0.04);
            await ready();
            const painted = await save();
            assert((await compare(painted, original)) > 500);
            await click('#undo');
            await ready();
            assert.equal(await compare(await save(), original), 0);
            await click('#redo');
            await click('#clearMask');
            await ready();
            await tab('Stack');
            for (const mode of [
                'Average',
                'Clean mean',
                'Lighten',
                'Darken',
                'Percentile',
                'Closest frame',
                'Median',
            ]) {
                await p.selectOption('#mode', mode);
                await ready();
            }
            await tab('Export');
            await dims(await save('#motion'), 1080, 720, 'png');
            await dims(await save('#coverage'), 1080, 720, 'png');
            for (const fmt of ['JPG', 'WebP']) {
                await p.selectOption('#format', fmt);
                await dims(await save(), 1080, 720, fmt.toLowerCase());
            }
            if (host) {
                await click('#cloud');
                await p.waitForFunction(() => window.saved);
                assert.deepEqual(await p.evaluate(() => window.saved), [
                    'image/webp',
                    'Tools/Median Stacking',
                ]);
            }
            const fixture = await p.evaluate(() => {
                const c = document.createElement('canvas');
                c.width = 640;
                c.height = 400;
                const q = c.getContext('2d');
                return [0, 6, -4, 2, 4].map((x, i) => {
                    q.fillStyle = '#efefef';
                    q.fillRect(0, 0, 640, 400);
                    for (let k = 0; k < 310; k++) {
                        q.fillStyle = 'rgb(' + ((k * 43) % 240) + ',' + ((k * 23) % 210) + ',100)';
                        q.fillRect(
                            x + ((k * 71) % 640),
                            (k * 197) % 400,
                            8 + ((k * 13) % 33),
                            8 + ((k * 7) % 23),
                        );
                    }
                    q.fillStyle = '#cc2310';
                    q.fillRect(20 + i * 100, 80, 55, 220);
                    return c.toDataURL().split(',')[1];
                });
            });
            await p.setInputFiles(
                '#files',
                fixture.map((b, i) => ({
                    name: 'photo' + i + '.png',
                    mimeType: 'image/png',
                    buffer: Buffer.from(b, 'base64'),
                })),
            );
            await p.waitForFunction(() => document.querySelector('#fileinfo').innerText.includes('640'));
            await ready();
            await tab('Align');
            await click('#strip button:nth-child(2)');
            const dx = await p.inputValue('#dx');
            console.log('recovered X', dx);
            assert(Math.abs(Number(dx) + 6) < 0.5);
            await click('#include');
            await ready();
            assert.match(await p.innerText('#fileinfo'), /4 of 5/);
            await click('#include');
            await ready();
            await tab('Export');
            await click('#crop');
            await p.selectOption('#format', 'PNG');
            console.log('crop', await p.innerText('#dims'));
            await dims(await save(), 630, 400, 'png');
            await p.setViewportSize({ width: 375, height: 812 });
            await p.waitForTimeout(200);
            assert.equal(await p.evaluate(() => document.querySelector('.msx').scrollWidth), 375);
            await click('#clear');
            assert(await p.isDisabled('#download'));
            assert.deepEqual(errors, []);
            console.log('PASS', host);
            await p.close();
        }
    } finally {
        await b.close();
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
