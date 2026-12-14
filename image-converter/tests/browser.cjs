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
        await page.fill('#range', '2,1');
        await convert('PNG');
        assert.match(await page.locator('#outputs').textContent(), /p002.*450 × 150.*p001.*300 × 150/);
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
