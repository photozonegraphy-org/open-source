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
                    if (u.hostname === 'photozonegraphy.com' && u.pathname === '/tools/star-trail-stacking')
                        return route.fulfill({
                            path: '../PhotoZone_Live/tools/star-trail-stacking.html',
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
                host ? 'https://photozonegraphy.com/tools/star-trail-stacking' : 'http://127.0.0.1:43824/',
            );
            await p.waitForFunction(() => !document.querySelector('#download').disabled);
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

            if (process.argv.length > 2) {
                const files = process.argv.slice(2);
                assert(files.length > 1, 'Pass two or more test image paths in filename order');
                console.log(
                    'sources',
                    files.length,
                    new Set(
                        files.map((f) =>
                            require('crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex'),
                        ),
                    ).size,
                );
                await p.evaluate(() =>
                    document
                        .querySelector('#files')
                        .addEventListener('change', (e) => (window.stars = [...e.target.files]), {
                            capture: true,
                            once: true,
                        }),
                );
                await p.setInputFiles('#files', files);
                await ready();
                console.log(await p.innerText('#fileinfo'), await p.innerText('#msg'));
                const img = await save();
                const check = await p.evaluate(async (data) => {
                    const out = await createImageBitmap(
                        new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]),
                    );
                    const { width: w, height: h } = out;
                    const c = document.createElement('canvas');
                    c.width = w;
                    c.height = h;
                    const q = c.getContext('2d', { willReadFrequently: true });
                    q.drawImage(out, 0, 0);
                    const result = q.getImageData(0, 0, w, h).data;
                    const expected = new Uint8ClampedArray(result.length);
                    for (const f of window.stars) {
                        const b = await createImageBitmap(f);
                        q.drawImage(b, 0, 0);
                        const a = q.getImageData(0, 0, w, h).data;
                        for (let i = 0; i < a.length; i++) if (a[i] > expected[i]) expected[i] = a[i];
                        b.close();
                    }
                    let fail = 0,
                        max = 0;
                    for (let i = 0; i < expected.length; i++) {
                        const diff = Math.abs(expected[i] - result[i]);
                        if (diff) fail++;
                        max = Math.max(diff, max);
                    }
                    return { w, h, fail, max };
                }, img.toString('base64'));
                console.log(check);
                assert.equal(check.fail, 0);
                if (process.env.STACK_AI) {
                    await tab('Sky');
                    await click('#detect');
                    await ready();
                    console.log(await p.innerText('#msg'), await p.inputValue('#region'));
                    assert.equal(await p.inputValue('#region'), 'AI sky');
                    await dims(await save('#maskSave'), check.w, check.h, 'png');
                }
                assert.deepEqual(errors, []);
                await p.close();
                continue;
            }
            const set = async (id, x) =>
                p.locator('#' + id).evaluate((el, x) => {
                    el.value = x;
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                }, x);
            await ready();
            await click('[data-view="Compare"]');
            await drag(0.5, 0.5, 0.15, 0);
            assert.equal(await p.inputValue('#wipe'), '65');
            await click('#next');
            await p.waitForFunction(() => document.querySelector('#counter').textContent.startsWith('2 /'));
            await click('#include');
            await ready();
            assert.match(await p.innerText('#fileinfo'), /47 \/ 48/);
            await click('#all');
            await ready();
            await click('#play');
            await p.waitForTimeout(450);
            await click('#play');
            await tab('Adjust');
            await click('[data-look="Midnight"]');
            await ready();
            await set('ev', -30);
            await ready();
            await tab('Sky');
            await p.selectOption('#region', 'Horizon');
            await ready();
            await tool('Protect');
            await drag(0.3, 0.35, 0.17, 0.03);
            await ready();
            await click('#undo');
            await ready();
            await click('#redo');
            await ready();
            await tab('Crop');
            await drag(0.1, 0.1, 0.55, 0.55);
            await click('[data-ratio="1:1"]');
            await click('#apply');
            await tab('Export');
            await dims(await save(), 800, 800, 'png');
            console.log('Demo, comparison, masking, crop', host);
            const samples = await p.evaluate(() => {
                const c = document.createElement('canvas');
                c.width = 288;
                c.height = 180;
                const q = c.getContext('2d');
                return Array.from({ length: 7 }, (_, i) => {
                    q.fillStyle = i === 6 ? 'rgb(3,3,3)' : 'rgb(8,13,26)';
                    q.fillRect(0, 0, 288, 180);
                    if (i !== 6) {
                        q.fillStyle = 'white';
                        q.fillRect(49 + i * 5, 80 + i, 5, 2);
                    }
                    return c.toDataURL().split(',')[1];
                });
            });
            const f = samples.map((s, i) => ({
                name: 'night-' + (10 - i) + '.png',
                mimeType: 'image/png',
                buffer: Buffer.from(s, 'base64'),
            }));
            await p.setInputFiles('#files', f.slice(0, 6));
            await ready();
            assert.match(await p.innerText('#fileinfo'), /288 × 180/);
            const [fc] = await Promise.all([p.waitForEvent('filechooser'), click('#darks')]);
            await fc.setFiles(f[6]);
            await ready();
            assert.match(await p.innerText('#darkCount'), /1 dark/);
            for (const mode of [
                'Comet',
                'Reverse comet',
                'Both ends',
                'Brightest RGB',
                'Screen',
                'Add',
                'Average',
                'Darken',
                'Lighten',
            ]) {
                await p.selectOption('#mode', mode);
                await ready();
            }
            await set('gap', 2);
            await ready();
            await click('#reverse');
            await ready();
            await click('#sort');
            await ready();
            await tab('Export');
            for (const ext of ['JPG', 'WebP']) {
                await p.selectOption('#format', ext);
                await dims(await save(), 288, 180, ext.toLowerCase());
            }
            if (host) {
                await click('#cloud');
                await p.waitForFunction(() => window.saved);
                assert.deepEqual(await p.evaluate(() => window.saved), [
                    'image/webp',
                    'Tools/Star Trail Stacking',
                ]);
            }
            await p.setViewportSize({ width: 375, height: 812 });
            await p.waitForTimeout(200);
            assert.equal(await p.evaluate(() => document.querySelector('.pztrail').scrollWidth), 375);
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
