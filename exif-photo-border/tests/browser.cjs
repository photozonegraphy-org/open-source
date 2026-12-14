// Optional integration check. Start bin/serve.mjs, install playwright-core separately and use local Chrome.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { PDFDocument } = require('../vendor/pdf-lib.min.js');
const JSZip = require('../vendor/jszip/jszip.min.js');

(async () => {
    const browser = await chromium.launch({channel:'chrome'});
    try {
        const page = await browser.newPage({viewport:{width:1400,height:900}});
        const errors = [];
        page.on('pageerror',e=>errors.push(e.message));
        await page.goto('http://127.0.0.1:43819/');
        await page.waitForSelector('#stage canvas');
        const sample = await page.locator('#stage canvas').evaluate(c=>c.toDataURL());
        await page.click('[data-tab="Effects"]');
        await page.selectOption('#look','Monochrome');
        await page.waitForFunction(original => {
            const c = document.querySelector('#stage canvas');
            return c && c.toDataURL() !== original;
        },sample);
        const jpg = require('node:path').resolve(__dirname,'../assets/earthrise.jpg');
        const png = Buffer.from(sample.split(',')[1],'base64');
        await page.setInputFiles('#files',[
            {name:'first.jpg',mimeType:'image/jpeg',buffer:await fs.readFile(jpg)},
            {name:'second.png',mimeType:'image/png',buffer:png}
        ]);
        await page.waitForSelector('#strip button:nth-child(2)');
        await page.click('[data-tab="EXIF"]');
        await page.fill('input[aria-label="Title"]','Test print');
        await page.click('[data-tab="Export"]');
        await page.selectOption('#limit','800');
        async function download(type) {
            await page.selectOption('#format',type);
            const pending = page.waitForEvent('download');
            await page.click('#download');
            return fs.readFile(await (await pending).path());
        }
        assert.equal((await download('PNG')).toString('ascii',1,4),'PNG');
        assert.equal((await download('JPG')).readUInt16BE(0),0xffd8);
        assert.equal((await download('WebP')).toString('ascii',8,12),'WEBP');
        for(const format of ['TXT','CSV','JSON'])assert((await download(format)).toString().includes('Test print'));
        await page.selectOption('#scope','All photos');
        const archive = await JSZip.loadAsync(await download('JPG'));
        assert.equal(Object.keys(archive.files).length,2);
        assert.equal((await PDFDocument.load(await download('PDF'))).getPageCount(),2);
        await page.selectOption('#sheet','Contact sheet');
        assert.equal((await PDFDocument.load(await download('PDF'))).getPageCount(),1);
        await page.setViewportSize({width:390,height:844});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=390));
        assert.deepEqual(errors,[]);
        console.log('Browser checks passed.');
    } finally {
        await browser.close();
    }
})().catch(e=>{console.error(e);process.exitCode=1});
