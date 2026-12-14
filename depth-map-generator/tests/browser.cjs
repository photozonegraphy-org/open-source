const { chromium } = require('playwright-core'),
    assert = require('node:assert/strict'),
    fs = require('node:fs');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        for (const host of process.env.DEPTH_SITE ? [false, true] : [false]) {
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
                    if (u.hostname === 'photozonegraphy.com' && u.pathname === '/tools/depth-map-generator')
                        return route.fulfill({
                            path: '../PhotoZone_Live/tools/depth-map-generator.html',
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
            let models = [];
            p.on('request', (r) => {
                if (r.url().endsWith('.onnx')) models.push(r.url());
            });
            await p.goto(
                host ? 'https://photozonegraphy.com/tools/depth-map-generator' : 'http://127.0.0.1:43827/',
            );

            const idle = async () => {
                await p.waitForSelector('#busy', { state: 'hidden', timeout: 180000 });
                assert.equal(await p.locator('#notice.error').count(), 0, await p.innerText('#notice'));
            };
            const click = (s) => p.click(s),
                tab = (t) => click('[data-tab="' + t + '"]'),
                button = (t) => p.getByRole('button', { name: t, exact: true }).click(),
                set = (k, v) => p.selectOption('#' + k, v);
            const save = async (s) => {
                const d = p.waitForEvent('download');
                await click(s);
                const file = await d;
                await idle();
                return fs.readFileSync(await file.path());
            };
            await idle();
            assert.match(await p.innerText('#stats'), /float/);
            assert.equal(models.length, 0);
            const original = await save('#save');
            assert.equal(original[24], 16);
            assert.equal(original[25], 0);
            await p.setInputFiles('#depthFile', { name: 'map.png', mimeType: 'image/png', buffer: original });
            await idle();
            assert.ok(original.equals(await save('#save')));
            async function drag() {
                await p.locator('#out').scrollIntoViewIfNeeded();
                const b = await p.locator('#out').boundingBox();
                await p.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.5);
                await p.mouse.down();
                await p.mouse.move(b.x + b.width * 0.6, b.y + b.height * 0.6, { steps: 4 });
                await p.mouse.up();
            }
            await tab('3D');
            await drag();
            assert.notEqual(await p.inputValue('#yaw'), '-18');
            await tab('Paint');
            await drag();
            assert.ok(!original.equals(await save('#save')));
            await button('Undo');
            assert.ok(original.equals(await save('#save')));
            await tab('Effects');
            await p.locator('#out').click();
            assert.notEqual(await p.inputValue('#focus'), '70');
            await p.locator('#far').fill('65');
            await p.locator('#near').fill('50');
            assert.equal(await p.inputValue('#far'), '50');
            await button('Shift focus');
            await p.waitForTimeout(250);
            await button('Freeze');
            await tab('Export');
            await set('format', 'Motion project');
            if (!host) {
                const popup = p.waitForEvent('popup');
                await click('#panel button');
                const child = await popup;
                await child.waitForFunction(() =>
                    document.querySelector('#name')?.textContent.includes('depth-motion.json'),
                );
                await child.close();
            }
            for (const f of [
                'Motion project',
                'Relief STL',
                '3D PNG',
                'Map PNG',
                'Mask PNG',
                'Cutout PNG',
                'Effects PNG',
                'Normals PNG',
            ]) {
                await set('format', f);
                let data = await save('#panel .primary');
                console.log(host ? 'Hosted' : 'Standalone', f, data.length);
                if (f === 'Motion project') assert.equal(JSON.parse(data).version, 'PZDM1');
                else if (f === 'Relief STL') assert.equal(data.readUInt32LE(80) * 50 + 84, data.length);
                else {
                    assert.equal(data.readUInt32BE(16), 1920);
                    assert.equal(data.readUInt32BE(20), 1440);
                    assert.equal(data[24], 8);
                }
            }
            if (host) {
                await button('Save to Cloud');
                await p.waitForFunction(() => window.saved);
                assert.deepEqual(await p.evaluate(() => window.saved), ['image/png', 'Tools/Depth Studio']);
            }
            await p.setInputFiles('#photo', 'depth-motion-studio/assets/earthrise.jpg');
            await idle();
            await button('Invert');
            await button('Stretch');
            await button('Smooth');
            await button('Refine along photo edges');
            await idle();
            assert.equal(models.length, 0);
            if (!host && process.env.DEPTH_AI) {
                await set('detail', '294');
                await p.check('#mirror');
                await button('Generate depth');
                await idle();
                console.log(await p.innerText('#notice'));
                assert.equal(models.length, 1);
            }
            await p.setViewportSize({ width: 360, height: 780 });
            for (const key of ['3D', 'Paint', 'Depth', 'Effects', 'Export']) {
                await tab(key);
                assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), key);
            }
            assert.deepEqual(errors, []);
            console.log('Passed');
            await p.close();
        }
    } finally {
        await b.close();
    }
})();
