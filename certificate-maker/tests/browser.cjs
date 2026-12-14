const { chromium } = require('playwright-core'),
    assert = require('node:assert/strict'),
    fs = require('node:fs');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        for (const host of process.env.CERT_SITE ? [false, true] : [false]) {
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
                    if (u.hostname === 'photozonegraphy.com' && u.pathname === '/tools/certificate-maker')
                        return route.fulfill({
                            path: '../PhotoZone_Live/tools/certificate-maker.html',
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
                host ? 'https://photozonegraphy.com/tools/certificate-maker' : 'http://127.0.0.1:43829/',
            );

            p.setDefaultTimeout(45000);
            const ready = () => p.waitForSelector('#drawing svg'),
                click = (s) => p.click(s),
                tool = (k) => click('[data-tool="' + k + '"]'),
                button = (k) => p.getByRole('button', { name: k, exact: true }).click(),
                tab = (k) => p.selectOption('#format', k);
            async function idle() {
                await p.waitForSelector('#busy', { state: 'hidden', timeout: 90000 });
                assert.equal(await p.locator('#note.error').count(), 0, await p.innerText('#note'));
            }
            async function save(label) {
                const d = p.waitForEvent('download', { timeout: 90000 });
                await button(label);
                await idle();
                const file = await d;
                return fs.readFileSync(await file.path());
            }
            const tmp = process.env.CERT_PROOFS;
            await ready();
            assert.equal((await p.locator('.thumb').count()) === 60, true);
            await p.waitForFunction(() => document.querySelectorAll('.thumb svg').length > 0);
            assert.equal(models.length, 0);
            await tool('Recipients');
            await p.fill(
                '#roster',
                'name,course,date,grade\nAria West,Photography,15 December 2026,A\n"Jamal, Khan",Art,14 December 2026,B\nMorgan Dale,Music,18 December 2026,C',
            );
            await button('Apply list');
            assert.equal(await p.innerText('#counter'), '1 of 3');
            await tool('QR codes');
            await p.fill('#pattern', 'https://photozonegraphy.com/certificates/verify/2016345022');
            await button('Place QR');
            const b1 = await p.locator('#page').boundingBox();
            await p.mouse.click(b1.x + b1.width * 0.147, b1.y + b1.height * 0.56);
            await p.waitForSelector('#properties #ecc', { state: 'attached', timeout: 300 }).catch(() => {});
            const chosen = p.waitForEvent('filechooser');
            await button('Upload QR logo');
            const icon = await p.evaluate(() => {
                const c = document.createElement('canvas');
                c.width = c.height = 100;
                const g = c.getContext('2d');
                g.fillStyle = '#084f72';
                g.fillRect(5, 5, 90, 90);
                g.fillStyle = '#fff';
                g.font = 'bold 65px sans-serif';
                g.fillText('P', 28, 73);
                return c.toDataURL().split(',')[1];
            });
            await (
                await chosen
            ).setFiles({ name: 'brand.png', mimeType: 'image/png', buffer: Buffer.from(icon, 'base64') });
            await p.getByText('Remove QR logo', { exact: true }).waitFor();
            const register = (await save('Download register')).toString(),
                urls = register.match(/https:\/\/photozonegraphy.com\/certificates\/verify\/\d{10}/g);
            assert.equal(new Set(urls).size, 3);
            assert.ok(!register.includes('{code}'));
            const first = await save('Save project'),
                doc = JSON.parse(first).doc;
            assert.equal(doc.items.at(-1).type, 'qr');
            assert.ok(doc.assets[doc.items.at(-1).logo]);
            assert.equal(doc.rows[1].name, 'Jamal, Khan');
            await p.waitForFunction(() => document.querySelector('#status').textContent.includes('Saved in'));
            await p.reload();
            await ready();
            assert.equal(await p.innerText('#counter'), '1 of 3');
            assert.equal(JSON.parse(await save('Save project')).doc.rows[1].code, doc.rows[1].code);
            await tool('Export');
            await p.selectOption('#scope', 'All');
            for (let f of ['PDF', 'CMYK PDF', 'SVG']) {
                await tab(f);
                const file = await save('Download ' + f);
                if (f === 'SVG') assert.equal(file.toString('ascii', 0, 2), 'PK');
                else {
                    assert.equal(file.toString('ascii', 0, 4), '%PDF');
                    assert.equal((file.toString('latin1').match(/\/Type \/Page\b/g) || []).length, 3);
                }
                if (tmp && !host) fs.writeFileSync(tmp + '/' + f + (f === 'SVG' ? '.zip' : '.pdf'), file);
            }
            await p.selectOption('#scope', 'Current');
            await tab('PNG');
            await p.selectOption('#dpi', '150');
            const data = await save('Download PNG');
            assert.equal(data.readUInt32BE(16), 1754);
            assert.equal(data.readUInt32BE(41), 5906);
            await p.addScriptTag({
                url: host
                    ? 'https://opensource.photozonegraphy.com/qr-generator/vendor/jsQR.js'
                    : '/qr-generator/vendor/jsQR.js',
            });
            const scan = async (bytes) =>
                p.evaluate(async (src) => {
                    const img = new Image();
                    img.src = 'data:image/png;base64,' + src;
                    await img.decode();
                    const c = document.createElement('canvas'),
                        k = c.getContext('2d');
                    c.width = img.width;
                    c.height = img.height;
                    k.drawImage(img, 0, 0);
                    return jsQR(k.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data;
                }, bytes.toString('base64'));
            assert.equal(await scan(data), urls[0]);
            if (tmp && !host) {
                fs.writeFileSync(tmp + '/urls.json', JSON.stringify(urls));
                fs.writeFileSync(tmp + '/proof.png', data);
            }
            await tab('JPEG');
            const jpg = await save('Download JPEG');
            assert.equal(jpg.readUInt16BE(0), 0xffd8);
            assert.equal(jpg.readUInt16BE(14), 150);
            await tab('SVG');
            const svg = await save('Download SVG');
            assert.ok(svg.toString().includes('<path'));
            if (host) {
                await button('Save to Cloud');
                await idle();
                await p.waitForFunction(() => window.saved);
                assert.deepEqual(await p.evaluate(() => window.saved), [
                    'image/svg+xml',
                    'Tools/Certificates',
                ]);
            }
            console.log(host ? 'Website' : 'Standalone', 'batch, QR, draft, PDF, PNG, JPEG and SVG passed');
            await tool('Text');
            await button('Add heading');
            await p.fill('#copy', 'Test 123');
            await p.selectOption('#family', 'lora');
            await button('Undo');
            await button('Redo');
            await tool('Uploads');
            await p.setInputFiles('#upload', 'depth-motion-studio/assets/earthrise.jpg');
            await idle();
            await p.locator('#properties select').first().selectOption('Oval');
            if (!host && process.env.CERT_AI) {
                await button('Object · 4.6 MB');
                await idle();
            }
            await tool('Export');
            await tab('CMYK PDF');
            const withImage = await save('Download CMYK PDF');
            assert.ok(withImage.includes(Buffer.from('/DeviceCMYK')));
            if (tmp && !host) fs.writeFileSync(tmp + '/logo.pdf', withImage);
            await tool('Assistant');
            if (!host && process.env.CERT_AI) {
                await p.fill(
                    '#brief',
                    'Elegant navy and gold university graduation titled "Academic Excellence"',
                );
                await button('Create with AI');
                await idle();
                assert.ok(
                    JSON.parse(await save('Save project')).doc.items.some(
                        (e) => e.txt === 'Academic Excellence',
                    ),
                );
                await p.fill('#brief', 'photography camera top left');
                await button('Suggest element with AI');
                await idle();
                await p.locator('.artLog button').first().click();
                assert.equal(await p.locator('.artLog details').count(), 2);
                await tool('Layers');
                await tool('Assistant');
                assert.equal(await p.locator('.artLog details').count(), 2);
                await tool('Templates');
                await p.fill('#templateFilter', 'red photography certificate of appreciation');
                await p.click('.searchTools summary');
                await button('Search with AI');
                await idle();
                await p.locator('.thumb').first().click();
                const picked = JSON.parse(await save('Save project')).doc;
                assert.equal(picked.theme, 10);
                assert.ok(picked.items.some((e) => /photography/i.test(e.txt || '')));
                assert.ok(picked.items.some((e) => e.txt === 'Certificate of Appreciation'));
                console.log('AI search, layout, recommendations and mask passed');
            }
            await p.setViewportSize({ width: 375, height: 800 });
            for (const k of [
                'Templates',
                'Page',
                'Text',
                'Elements',
                'Uploads',
                'QR codes',
                'Layers',
                'Recipients',
                'Assistant',
                'Export',
            ]) {
                await tool(k);
                assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), k);
            }
            p.once('dialog', (d) => d.accept());
            await button('Clear draft');
            await p.waitForFunction(() => document.querySelector('#status').textContent === 'No saved draft');
            assert.equal(await p.innerText('#counter'), '1 of 1');
            assert.deepEqual(errors, []);
            await p.close();
            console.log('Passed');
        }
    } finally {
        await b.close();
    }
})();
