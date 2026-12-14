// Optional integration test. Start bin/serve.mjs and make playwright-core available first.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { formats, signature } = require('../src/core');
const { PDFDocument } = require('../vendor/pdf-lib.min.js');
async function test() {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', (err) => errors.push(err.message));
        await page.goto('http://127.0.0.1:43816/');
        async function convert(format) {
            await page.selectOption('#format', format);
            await page.click('#convert');
            await page.waitForFunction(() => document.getElementById('progress').hidden, null, {
                timeout: 90000,
            });
            assert.equal(
                await page.locator('.error').count(),
                0,
                await page.locator('#outputs').textContent(),
            );
        }
        await page.setInputFiles('#files', {
            name: 'sample.svg',
            mimeType: 'image/svg+xml',
            buffer: Buffer.from(
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 60"><rect width="40" height="60" fill="red"/></svg>',
            ),
        });
        async function waitForPreview() {
            await page.waitForFunction(
                () =>
                    /^(Encoded preview|Scaled preview|Page preview)/.test(
                        document.getElementById('liveStatus').textContent,
                    ) || document.getElementById('liveStatus').hasAttribute('data-error'),
                null,
                { timeout: 90000 },
            );
            assert.equal(
                await page.locator('#liveStatus').getAttribute('data-error'),
                null,
                await page.textContent('#liveStatus'),
            );
            assert.ok(await page.isVisible('#liveCanvas'));
        }
        const dimensions = () => page.locator('#liveCanvas').evaluate((c) => [c.width, c.height]);
        await waitForPreview();
        assert.deepEqual(await dimensions(), [80, 60]);
        await page.selectOption('#liveZoom', '2');
        await page.locator('summary').first().click();
        await page.selectOption('#turn', '90');
        await waitForPreview();
        assert.deepEqual(await dimensions(), [60, 80]);
        await page.click('#original');
        assert.deepEqual(await dimensions(), [80, 60]);
        await page.click('#edited');
        assert.deepEqual(await dimensions(), [60, 80]);
        await page.selectOption('#format', 'JPEG');
        await page.fill('#quality', '42');
        await waitForPreview();
        assert.equal(await page.inputValue('#liveZoom'), '2');
        await page.click('#reset');
        await waitForPreview();
        assert.deepEqual(await dimensions(), [80, 60]);
        const results = [];
        for (const [f, [extension, mimeType]] of Object.entries(formats)) {
            await convert(f);
            const pending = page.waitForEvent('download');
            await page.click('#outputs .primary');
            const download = await pending;
            const buffer = await fs.readFile(await download.path());
            assert.ok(signature(f, buffer), f);
            if (f === 'PCX') assert.equal(buffer[65], 3, 'PCX must use three planes');
            if (f === 'PDF') assert.equal((await PDFDocument.load(buffer)).getPageCount(), 1);
            results.push({ name: 'test.' + extension, buffer, mimeType });
        }
        await page.click('#clear');
        await page.setInputFiles('#files', results);
        await convert('PNG');
        assert.equal(await page.locator('#outputs .primary').count(), results.length);
        await page.click('#clear');
        const doc = await PDFDocument.create();
        doc.addPage([144, 72]);
        doc.addPage([216, 72]);
        await page.setInputFiles('#files', {
            name: 'pages.pdf',
            mimeType: 'application/pdf',
            buffer: Buffer.from(await doc.save()),
        });
        await waitForPreview();
        assert.deepEqual(await dimensions(), [300, 150]);
        await page.selectOption('#livePage', '2');
        await waitForPreview();
        assert.deepEqual(await dimensions(), [450, 150]);
        await page.fill('#range', '2,1');
        await convert('PNG');
        assert.match(await page.locator('#outputs').textContent(), /p002.*450 × 150.*p001.*300 × 150/);
        await page.click('#clear');
        assert.ok(await page.isHidden('#livePanel'));
        await page.setInputFiles('#files', {
            name: 'invalid.png',
            mimeType: 'image/png',
            buffer: Buffer.from('invalid'),
        });
        await page.waitForSelector('#liveStatus[data-error]');
        assert.ok(await page.isHidden('#liveCanvas'));
        await page.click('#clear');
        assert.deepEqual(errors, []);
        console.log(results.length + ' encoders, round trips and PDF order passed.');
    } finally {
        await browser.close();
    }
}
test().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
