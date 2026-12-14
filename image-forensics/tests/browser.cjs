const { chromium } = require('playwright-core'),
    assert = require('node:assert/strict'),
    fs = require('node:fs');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        for (const host of process.env.FS_SITE ? [false, true] : [false]) {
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
                    if (u.hostname === 'photozonegraphy.com' && u.pathname === '/tools/image-forensics')
                        return route.fulfill({
                            path: '../PhotoZone_Live/tools/image-forensics.html',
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
            let models = 0;
            p.on('request', (r) => {
                if (r.url().endsWith('.onnx')) models++;
            });
            await p.goto(
                host ? 'https://photozonegraphy.com/tools/image-forensics' : 'http://127.0.0.1:43825/',
            );

            const click = (s) => p.click(s),
                choose = (t) => click('[data-mode="' + t + '"]'),
                done = async () => {
                    await p.waitForSelector('#busy', { state: 'hidden' });
                    assert.equal(await p.locator('#message.error').count(), 0, await p.innerText('#message'));
                };
            await p.waitForFunction(() =>
                document.querySelector('#sourceName').textContent.includes('practice'),
            );
            for (const t of [
                'Compare tags',
                'Hashes',
                'Metadata',
                'Magnifier',
                'AI',
                'Credentials',
                'Thumbnail',
                'JPEG',
                'Difference',
                'ELA',
                'Blocks',
                'Noise',
                'Lighting',
                'Edges',
                'Channels',
                'Resampling',
                'Ghosts',
                'Clones',
            ]) {
                await choose(t);
                if (['Ghosts', 'Clones'].includes(t)) await click('#run');
                await done();
                if (t === 'Ghosts') {
                    const q = await p.innerText('.levels button:first-child');
                    await click('.levels button:first-child');
                    await done();
                    assert.ok((await p.innerText('#summary')).includes(q));
                }
                console.log(t, (await p.innerText('#summary')).slice(0, 45).replaceAll('\n', ' '));
                if (
                    [
                        'Difference',
                        'ELA',
                        'Blocks',
                        'Noise',
                        'Lighting',
                        'Edges',
                        'Channels',
                        'Resampling',
                        'Ghosts',
                        'Clones',
                    ].includes(t)
                )
                    assert.equal(await p.getAttribute('[data-view=Analysis]', 'aria-pressed'), 'true');
            }
            assert.match(await p.innerText('#data'), /256\s+0\s+\d+/);
            assert.equal(models, 0);
            const save = async (s) => {
                const d = p.waitForEvent('download');
                await click(s);
                return fs.readFileSync(await (await d).path());
            };
            await click('[data-view=Split]');
            assert.equal((await save('#save')).readUInt32BE(16), 960);
            p.once('dialog', (d) => d.accept());
            assert.equal(JSON.parse(await save('#report')).latestAnalyses.length, 10);
            if (host) {
                await click('#cloud');
                await p.waitForFunction(() => window.saved);
                assert.deepEqual(await p.evaluate(() => window.saved), [
                    'image/png',
                    'Tools/Image Forensics',
                ]);
            }
            if (process.env.FS_FIXTURES) {
                const open = async (f) => {
                    await p.setInputFiles('#file', process.env.FS_FIXTURES + '/' + f);
                    await p.waitForFunction(
                        (f) => document.querySelector('#sourceName').textContent.includes(f),
                        f,
                    );
                };
                await open('gps_DSCN0010.jpg');
                await choose('Metadata');
                assert.match(await p.innerText('#data'), /Latitude/i);
                await choose('Thumbnail');
                await p.waitForSelector('#data img');
                await choose('JPEG');
                assert.ok(await p.locator('#data table').count());
                for (const name of ['C.jpg', 'XCA.jpg']) {
                    await open(name);
                    await choose('Credentials');
                    await click('#params button');
                    await done();
                    console.log(name, await p.innerText('#summary'));
                    assert.match(await p.innerText('#summary'), name === 'C.jpg' ? /\bValid\b/i : /Invalid/i);
                }
                await choose('AI');
                assert.equal(models, 0);
                await click('#data .cards section:first-child button');
                await done();
                assert.equal(models, 1);
                assert.ok(await p.locator('#data progress').count());
            }
            await choose('Magnifier');
            await click('#region');
            await p
                .locator('#overlay')
                .evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
            const box = await p.locator('#overlay').boundingBox();
            await p.mouse.move(box.x + 10, box.y + 10);
            await p.mouse.down();
            await p.mouse.move(box.x + 70, box.y + 70);
            await p.mouse.up();
            assert.notEqual(await p.innerText('#area'), 'Full image');
            await click('#whole');
            if (!host && process.env.FS_BATCH) {
                const q = process.env.FS_BATCH + '/';
                const results = {};
                p.setDefaultTimeout(10000);
                for (const f of fs.readdirSync(q).filter((x) => x !== 'ui.png' && /\.(jpg|png)$/.test(x))) {
                    await p.setInputFiles('#file', q + f);
                    await p.waitForFunction(
                        (f) => document.querySelector('#sourceName').textContent.includes(f),
                        f,
                    );
                    for (const mode of ['ELA', 'Noise', 'Resampling']) {
                        await p.click('[data-mode=' + mode + ']');
                        await p.waitForSelector('#busy', { state: 'hidden' });
                        if (
                            (await p.getAttribute('[data-view=Analysis]', 'aria-pressed')) !== 'true' ||
                            /NaN|undefined/.test(await p.innerText('#summary'))
                        )
                            throw Error(f + mode + (await p.innerText('#message')));
                        results[mode] = (results[mode] || 0) + 1;
                    }
                }
                console.log(results);
            }
            await p.setViewportSize({ width: 375, height: 800 });
            await p.waitForTimeout(200);
            assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            await click('#clear');
            assert.deepEqual(errors, []);
            await p.close();
            console.log(host ? 'Hosted OK' : 'Standalone OK');
        }
    } finally {
        await b.close();
    }
})();
