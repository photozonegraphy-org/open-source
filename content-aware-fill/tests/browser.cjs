const { chromium } = require('playwright-core'),
    fs = require('fs'),
    assert = require('node:assert/strict');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        for (const host of [false]) {
            const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
            p.setDefaultTimeout(240000);
            const errors = [];
            p.on('pageerror', (e) => {
                errors.push(e.message);
                console.log('error', e.stack?.slice(0, 300));
            });
            p.on('response', (r) => {
                if (r.status() >= 400) console.log('HTTP', r.status(), r.url());
            });
            p.on('console', (m) => {
                if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 130));
            });
            await p.goto('http://127.0.0.1:43821/');
            await p.waitForSelector('#generate:enabled');
            const wait = async () => {
                await p.waitForFunction(
                    () =>
                        !document.querySelector('#apply').disabled ||
                        document.querySelector('#warning').textContent,
                );
                assert.equal(await p.innerText('#warning'), '');
            };
            const save = async (id) => {
                const pending = p.waitForEvent('download');
                await p.click('#' + id);
                const d = await pending;
                return fs.readFileSync(await d.path());
            };
            assert.equal(await p.inputValue('#wipe'), '50');
            assert(await p.isVisible('#wipeBox'));
            assert.equal(await p.locator('#stage').evaluate(el => getComputedStyle(el).overflow), 'clip');
            const mask = await save('maskSave');
            const t = Date.now();
            await p.click('#generate');
            await wait();
            const img = await save('save');
            console.log('AI elapsed seconds', (Date.now() - t) / 1000);
            const exact = await p.evaluate(
                async ([data, selection]) => {
                    const orig = await createImageBitmap(await (await fetch('./photography-by-istiak.png')).blob());
                    const decode = (b) =>
                        createImageBitmap(new Blob([Uint8Array.from(atob(b), (v) => v.charCodeAt(0))]));
                    const repair = await decode(data),
                        m = await decode(selection);
                    const c = document.createElement('canvas');
                    c.width = 2048;
                    c.height = 1366;
                    const p = c.getContext('2d', { willReadFrequently: true });
                    const read = (im) => {
                        p.drawImage(im, 0, 0);
                        return p.getImageData(0, 0, 2048, 1366).data;
                    };
                    const a = read(orig),
                        b = read(repair),
                        d = read(m),
                        size = 2048 * 1366;
                    const inside = fillEngine().expand(
                        Uint8Array.from({ length: size }, (_, i) => (d[i * 4] === 255 ? 1 : 0)),
                        2048,
                        1366,
                        Number(document.getElementById('expand').value),
                    );
                    let changed = 0,
                        elsewhere = 0;
                    for (let i = 0; i < size; i++)
                        if (
                            a[4 * i] !== b[4 * i] ||
                            a[4 * i + 1] !== b[4 * i + 1] ||
                            a[4 * i + 2] !== b[4 * i + 2]
                        ) {
                            changed++;
                            if (!inside[i]) elsewhere++;
                        }
                    return [changed, elsewhere];
                },
                [img.toString('base64'), mask.toString('base64')],
            );
            console.log('Changed pixels and changes outside the mask', exact);
            assert.equal(exact[1], 0);
            assert(exact[0] > 8000);
            await p.click('#apply');
            await p.click('#undo');
            assert(await p.isEnabled('#generate'));
            await p.click('#redo');
            assert(await p.isDisabled('#generate'));
            await p.setViewportSize({ width: 375, height: 812 });
            assert.equal(await p.evaluate(() => document.querySelector('.pzfill').scrollWidth), 375);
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
