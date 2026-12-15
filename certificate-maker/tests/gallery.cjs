const { chromium } = require('playwright-core'),
    assert = require('node:assert/strict'),
    fs = require('node:fs');
(async () => {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
        for (const host of process.env.CERT_SITE ? [false, true] : [false]) {
            const p = await browser.newPage({ viewport: { width: 1440, height: 960 } }),
                errors = [];
            p.on('pageerror', (e) => {
                console.log(e.message);
                errors.push(e.message);
            });
            if (host)
                await p.route('**/*', (route) => {
                    const u = new URL(route.request().url());
                    if (
                        u.hostname === 'photozonegraphy.com' &&
                        ['/tools/certificate-templates', '/tools/certificate-maker'].includes(u.pathname)
                    )
                        return route.fulfill({
                            path: '../PhotoZone_Live' + u.pathname + '.html',
                            contentType: 'text/html',
                        });
                    if (u.hostname === 'opensource.photozonegraphy.com')
                        return route.fulfill({
                            path: '.' + u.pathname,
                            headers: { 'access-control-allow-origin': '*' },
                        });
                    return route.fulfill({ body: '' });
                });
            const url = host
                ? 'https://photozonegraphy.com/tools/certificate-maker'
                : 'http://127.0.0.1:' + (process.env.CERT_PORT || 43829) + '/certificate-maker/';
            const click = (name) => p.getByRole('button', { name, exact: true }).click(),
                tool = (k) => p.locator('[data-tool="' + k + '"]').click(),
                project = async () => {
                    const d = p.waitForEvent('download');
                    await click('Save project');
                    return JSON.parse(fs.readFileSync(await (await d).path())).doc;
                };
            p.setDefaultTimeout(25000);
            await p.goto(url);
            await p.waitForSelector('#drawing svg');
            await p.locator('#properties h2').click({ button: 'right' });
            assert.equal(await p.locator('.editMenu strong').innerText(), 'Workspace');
            await p.keyboard.press('Escape');
            await p.selectOption('#interaction', 'Select');
            await p.locator('#page').scrollIntoViewIfNeeded();
            let b = await p.locator('#page').boundingBox();
            await p.mouse.move(b.x + b.width * 0.045, b.y + b.height * 0.26);
            await p.mouse.down();
            await p.mouse.move(b.x + b.width * 0.95, b.y + b.height * 0.71, { steps: 14 });
            await p.mouse.up();
            assert.ok(parseInt(await p.locator('#properties h2').textContent()) >= 3);
            await click('Group');
            assert.ok((await project()).items.filter((o) => o.group).length >= 3);
            await p.selectOption('#interaction', 'Edit');
            await tool('Signatures');
            await p.locator('.signaturePad').scrollIntoViewIfNeeded();
            b = await p.locator('.signaturePad').boundingBox();
            await p.mouse.move(b.x + 10, b.y + 25);
            await p.mouse.down();
            for (let i = 1; i < 65; i++)
                await p.mouse.move(b.x + 10 + (i * b.width) / 76, b.y + 36 + Math.sin(i / 4) * 19);
            await p.mouse.up();
            await click('Place signature');
            await click('Remove paper & enhance');
            await p.waitForSelector('#busy', { state: 'hidden' });
            let d = await project();
            assert.equal(d.items.at(-1).type, 'image');
            assert.notEqual(d.items.at(-1).asset, d.items.at(-1).original);
            await tool('QR codes');
            await click('Place QR');
            await p.locator('#page').click();
            await p.getByLabel('Gradient', { exact: true }).check();
            await p.locator('#drawing linearGradient').waitFor({ state: 'attached' });
            assert.ok(!(await p.getByLabel('Solid background').isChecked()));
            await p.getByLabel('Solid background').check();
            assert.ok((await project()).items.at(-1).qrSolid);
            await click('Test QR on page');
            await p.waitForSelector('#busy', { state: 'hidden' });
            assert.match(await p.innerText('#note'), /QR matches/);
            await tool('Templates');
            await click('Browse designs');
            await p.waitForSelector('.picture canvas');
            assert.equal(await p.locator('#cards .card').count(), 200);
            assert.equal(
                await p
                    .locator('#cards')
                    .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length),
                5,
            );
            await p.fill('#q', 'photograhy red');
            await p.waitForTimeout(450);
            assert.ok(await p.locator('#cards .card').count());
            await p.selectOption('#shape', 'Landscape');
            await p.waitForTimeout(180);
            await p.locator('#cards .card').first().click();
            await p.waitForSelector('#hero canvas');
            assert.equal(await p.locator('#related .card').count(), 40);
            await p.locator('#hero canvas').click();
            assert.ok(await p.locator('.details.zoom').isVisible());
            await p.mouse.click(6, 16);
            assert.ok(await p.locator('#preview').isHidden());
            await p.locator('#cards .card').first().click();
            const before = p.url();
            await p.keyboard.press('ArrowRight');
            assert.notEqual(before, p.url());
            await p.keyboard.press('ArrowLeft');
            assert.equal(p.url(), before);

            await p.locator('#save').click();
            await p.locator('#related .card').first().click();
            await p.waitForSelector('#hero canvas');
            const id = +new URL(p.url()).searchParams.get('preview');
            await p.locator('#use').click();
            await p.waitForSelector('#drawing svg');
            d = await project();
            assert.equal(d.index, id);
            assert.equal(d.sheets.length, 2);
            assert.ok(d.sheets[0].items.at(-1).qrGradient);
            await click('Browse designs');
            await p.waitForSelector('.picture canvas');
            await p.locator('#saved').click();
            assert.equal(await p.locator('#cards .card').count(), 1);
            await p.locator('#saved').click();
            await p.locator('#next').click();
            assert.equal(await p.locator('#number').inputValue(), '2');
            await p.setViewportSize({ width: 390, height: 844 });
            await p.locator('#cards .card').first().click();
            await p.waitForSelector('#hero canvas');
            assert.ok(
                await p.evaluate(
                    () =>
                        document.documentElement.scrollWidth <= innerWidth &&
                        document.querySelector('dialog').scrollWidth <=
                            document.querySelector('dialog').clientWidth + 1,
                ),
            );
            assert.deepEqual(errors, []);
            console.log(
                host ? 'Website passed' : 'Standalone passed',
                'drag grouping, signature enhancement, QR, 200 cards, filters, 40 suggestions, draft, pagination, mobile',
            );
            await p.close();
        }
    } finally {
        await browser.close();
    }
})();
