const { chromium } = require('playwright-core'),
    assert = require('node:assert/strict'),
    fs = require('node:fs');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        for (const host of process.env.MW_SITE ? [false, true] : [false]) {
            const p = await b.newPage({ viewport: { width: 1440, height: 960 } }),
                errors = [];
            p.on('pageerror', (e) => {
                errors.push(e.message);
                console.log(e.message);
            });
            p.setDefaultTimeout(18000);
            if (host)
                await p.route('**/*', (route) => {
                    const u = new URL(route.request().url()),
                        headers = { 'access-control-allow-origin': '*' };
                    if (u.hostname === 'photozonegraphy.com' && u.pathname === '/tools/mesh-warping')
                        return route.fulfill({
                            path: '../PhotoZone_Live/tools/mesh-warping.html',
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
            await p.goto(host ? 'https://photozonegraphy.com/tools/mesh-warping' : 'http://127.0.0.1:43822/');
            await p.waitForFunction(() => document.querySelector('#stats').innerText.includes('7 × 7'));
            const click = (s) => p.click(s),
                tab = (t) => click('[data-tab="' + t + '"]'),
                tool = (t) => click('[data-tool="' + t + '"]'),
                fx = (t) => click('[data-fx="' + t + '"]');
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
            await tool('Corners');
            await drag(0.02, 0.02, 0.08, 0.05);
            assert.match(await p.innerText('#note'), /Perspective applied/);
            await click('#undo');
            await tool('Move');
            await drag(0.5, 0.5, 0.04, 0.02);
            assert(await p.isEnabled('#undo'));
            await click('#pin');
            assert.match(await p.innerText('#stats'), /1 fixed/);
            await click('#undo');
            await click('#redo');
            await click('#free');
            await tool('Add point');
            await drag(0.36, 0.39, 0, 0);
            assert.match(await p.innerText('#stats'), /8 × 8/);
            await tool('Box select');
            await drag(0.11, 0.12, 0.49, 0.46);
            assert(!/0 selected/.test(await p.innerText('#stats')));
            await click('#none');
            await tab('Effects');
            await fx('Arc');
            await click('#keep');
            await click('#play');
            await p.waitForTimeout(250);
            await click('#play');
            await click('[data-view=Compare]');
            await drag(0.5, 0.5, 0.21, 0);
            assert.equal(await p.inputValue('#wipe'), '71');
            await dims(await save(), 2400, 2400, 'png');
            console.log('Earthrise controls and export', host);
            const fixture = async (kind) => {
                const b64 = await p.evaluate((kind) => {
                    const c = document.createElement('canvas');
                    c.width = kind ? 301 : 737;
                    c.height = kind ? 99 : 427;
                    const q = c.getContext('2d');
                    if (kind) {
                        q.fillStyle = 'red';
                        q.fillRect(16, 15, 268, 70);
                        q.clearRect(100, 30, 60, 28);
                    } else {
                        q.fillStyle = '#d2d9df';
                        q.fillRect(0, 0, 737, 427);
                        q.fillStyle = '#22334a';
                        for (let i = 0; i < 737; i += 30) q.fillRect(i, 0, 5, 427);
                    }
                    return c.toDataURL().split(',')[1];
                }, kind);
                return {
                    name: kind ? 'mark.png' : 'facade.png',
                    mimeType: 'image/png',
                    buffer: Buffer.from(b64, 'base64'),
                };
            };
            await p.setInputFiles('#photo', await fixture(false));
            await p.waitForFunction(() => document.querySelector('#fileinfo').innerText.includes('facade'));
            for (const id of ['cols', 'rows']) await p.fill('#' + id, '50');
            await click('#density');
            assert.match(await p.innerText('#stats'), /50 × 50/);
            for (const t of ['Push', 'Twist', 'Inflate', 'Restore']) {
                await tool(t);
                await drag(0.5, 0.5, 0.04, 0.01);
            }
            await tab('Effects');
            for (const el of await p.locator('[data-fx]').all()) await el.click();
            await click('#cancel');
            await tab('Layers');
            const file = await save('#saveMesh');
            assert.equal(JSON.parse(file).g.p.length, 2500);
            await p.setInputFiles('#art', await fixture(true));
            await p.waitForFunction(() =>
                document.querySelector('#layerName').innerText.includes('mark.png'),
            );
            await tab('Effects');
            await fx('Cylinder');
            await click('#keep');
            await tab('Export');
            for (const fmt of ['PNG', 'JPG', 'WebP']) {
                await p.selectOption('#format', fmt);
                await dims(await save(), 737, 427, fmt.toLowerCase());
            }
            if (host) {
                await click('#cloud');
                await p.waitForFunction(() => window.saved);
                assert.deepEqual(await p.evaluate(() => window.saved), ['image/webp', 'Tools/Mesh Warping']);
            }
            await tab('Layers');
            await click('#flatten');
            await p.waitForFunction(() => document.querySelector('#layerName').innerText.includes('Editing'));
            await click('#undo');
            await p.setInputFiles('#json', { name: 'mesh.json', mimeType: 'application/json', buffer: file });
            await p.waitForFunction(() => document.querySelector('#stats').innerText.includes('50 × 50'));
            await p.setViewportSize({ width: 375, height: 812 });
            await p.waitForTimeout(250);
            assert.equal(await p.evaluate(() => document.querySelector('.mw').scrollWidth), 375);
            console.log('Artwork, presets, JSON, exports, mobile', host, errors);
            assert.deepEqual(errors, []);
            await p.close();
        }
    } finally {
        await b.close();
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
