const { chromium } = require('playwright-core'),
    fs = require('fs'),
    assert = require('node:assert/strict');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        for (const host of [false]) {
            const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
            p.setDefaultTimeout(20000);
            const errors = [];
            p.on('pageerror', (e) => {
                errors.push(e.message);
                console.log('error', e.stack?.slice(0, 300));
            });
            p.on('console', (m) => {
                if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 130));
            });
            await p.goto('http://127.0.0.1:43818/');
            const wait = async () => {
                await p.waitForFunction(
                    () =>
                        !document.querySelector('#download').disabled ||
                        document.querySelector('#status').textContent.includes('unavailable'),
                );
                const err = await p.locator('#notice').innerText();
                console.log(host, err, await p.locator('#status').innerText());
                if (await p.locator('#download').isDisabled()) throw Error(err);
            };
            await wait();
            const set = async (id, value) =>
                p.evaluate(
                    ([id, v]) => {
                        const el = document.getElementById(id);
                        el.value = v;
                        el.dispatchEvent(new Event('input', { bubbles: true }));
                    },
                    [id, value],
                );
            const file = async (data) =>
                p.setInputFiles('#file', {
                    name: 'ledger.csv',
                    mimeType: 'text/csv',
                    buffer: Buffer.from(data),
                });

            p.on('dialog', (d) => d.accept());
            await p.click('#localLibrary summary');
            await file('Item,Amount\nSECRETROW,101\nMore,200');
            await p.waitForTimeout(500);
            await wait();
            await set('company', 'A Test Company');
            await set('body', 'Lato');
            await set('title', 'Custom report');
            await set('filter', 'SECRETROW');
            await set('templateName', 'Custom');
            await p
                .locator('[data-k=name]')
                .first()
                .evaluate((el) => {
                    el.value = 'Product';
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                });
            const png = await p.evaluate(() => {
                const c = document.createElement('canvas'),
                    x = c.getContext('2d');
                x.fillStyle = '#007766';
                x.fillRect(10, 10, 80, 120);
                x.fillRect(125, 60, 125, 70);
                return c.toDataURL().split(',')[1];
            });
            for (let id of ['logo', 'signature'])
                await p.setInputFiles('#' + id, {
                    name: id + '.png',
                    mimeType: 'image/png',
                    buffer: Buffer.from(png, 'base64'),
                });

            await p.waitForTimeout(500);
            await wait();
            await p.click('#saveTemplate');
            await p.waitForSelector('#templates button');
            const d = p.waitForEvent('download');
            await p.click('#exportTemplate');
            const path = await (await d).path();
            const json = fs.readFileSync(path, 'utf8');
            assert(!json.includes('SECRETROW'));
            assert(JSON.parse(json).images.logo);
            assert(!JSON.parse(json).images.signature);
            await p.click('#saveDraft');
            await p.waitForSelector('#drafts button');
            await p.reload();
            await wait();
            if (!(await p.locator('#localLibrary').evaluate((e) => e.open)))
                await p.click('#localLibrary summary');
            await p.locator('#drafts button').first().click();
            await p.waitForFunction(() => document.querySelector('#company').value === 'A Test Company');
            await wait();
            assert.equal(await p.inputValue('#company'), 'A Test Company');
            assert.equal(await p.inputValue('#filter'), 'SECRETROW');
            assert.equal(await p.locator('[data-k=name]').first().inputValue(), 'Product');
            assert(!(await p.isDisabled('#clearsignature')));
            await p.click('#reset');
            await wait();
            await p.locator('#templates button').first().click();
            await p.waitForFunction(() => document.querySelector('#company').value === 'A Test Company');
            await wait();
            assert.equal(await p.inputValue('#body'), 'Lato');
            assert(await p.isDisabled('#clearsignature'));
            assert(!(await p.isDisabled('#clearlogo')));
            await p.click('#reset');
            await wait();
            await p.setInputFiles('#templateFile', {
                name: 'backup.json',
                mimeType: 'application/json',
                buffer: Buffer.from(json),
            });
            await p.waitForTimeout(350);
            console.log(await p.innerText('#localMessage'));
            assert.equal(await p.inputValue('#company'), 'A Test Company');
            await p.setInputFiles('#templateFile', {
                name: 'invalid.json',
                mimeType: 'application/json',
                buffer: Buffer.from('{"kind":"bad"}'),
            });
            await p.waitForFunction(() => document.querySelector('#localMessage').hasAttribute('data-error'));
            assert.equal(await p.inputValue('#company'), 'A Test Company');
            await file('Name,Address\nJohn,London');
            await p.waitForFunction(() => document.querySelector('[data-k=name]').value === 'Name');
            await wait();
            await p.locator('#templates button').first().click();
            await p.waitForFunction(() =>
                document.querySelector('#localMessage').textContent.includes('same source headings'),
            );
            assert.equal(await p.locator('[data-k=name]').first().inputValue(), 'Name');
            await wait();
            await p.setViewportSize({ width: 375, height: 850 });
            assert.equal(await p.evaluate(() => document.querySelector('.pzcsv').scrollWidth), 375);
            await p.evaluate(() => {
                const now = Date.now();
                Date.now = () => now + 43200001;
                window.dispatchEvent(new Event('pageshow'));
            });
            await p.waitForSelector('#drafts button', { state: 'detached' });
            assert.equal(await p.locator('#templates button').count(), 2);
            await p.locator('#templates button').last().click();
            await p.waitForSelector('#templates button', { state: 'detached' });
            assert.deepEqual(errors, []);
            console.log('local library passed', host);
        }
    } finally {
        await b.close();
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
