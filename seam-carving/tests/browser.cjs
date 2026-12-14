const { chromium } = require('playwright-core'),
    fs = require('fs'),
    assert = require('node:assert/strict');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        for (const host of [false]) {
            const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
            p.setDefaultTimeout(90000);
            const errors = [];
            p.on('pageerror', (e) => {
                errors.push(e.message);
                console.log('error', e.stack?.slice(0, 300));
            });
            p.on('console', (m) => {
                if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 130));
            });
            await p.goto('http://127.0.0.1:43820/');
            const wait = async () => {
                await p.waitForFunction(
                    () =>
                        !document.querySelector('#save').disabled ||
                        document.querySelector('#warning').textContent,
                );
                const err = await p.innerText('#warning');
                console.log(host, err, await p.innerText('#state'));
                if (err) throw Error(err);
            };
            await wait();
            const pane = (n) => p.locator('[data-tab="' + n + '"]').click();
            const set = async (id, value) =>
                p.evaluate(
                    ([id, v]) => {
                        const el = document.getElementById(id);
                        el.value = v;
                        el.dispatchEvent(new Event('input', { bubbles: true }));
                    },
                    [id, value],
                );
            const save = async (id) => {
                const promise = p.waitForEvent('download');
                await p.click('#' + id);
                const d = await promise;
                const data = fs.readFileSync(await d.path());
                console.log(d.suggestedFilename(), data.length);
                return data;
            };

            const sample = await p.evaluate(() => {
                const c = document.createElement('canvas');
                c.width = 400;
                c.height = 320;
                const x = c.getContext('2d');
                x.fillStyle = '#006aa5';
                x.fillRect(0, 0, 400, 320);
                x.fillStyle = '#ffd014';
                x.fillRect(150, 65, 100, 175);
                x.clearRect(0, 0, 50, 30);
                return c.toDataURL().split(',')[1];
            });
            await p.setInputFiles('#file', {
                name: 'photo.png',
                mimeType: 'image/png',
                buffer: Buffer.from(sample, 'base64'),
            });
            await p.waitForFunction(() => document.querySelector('#fileName').textContent === 'photo.png');
            await wait();
            await set('width', 451);
            await set('height', 275);
            await wait();
            await pane('Mask');
            assert.match(await p.innerText('#aiInfo'), /detection|threshold|subject/i);
            await p.click('#wipe');
            await wait();
            await p.selectOption('#shape', 'Rectangle');
            const box = await p.locator('#preview').boundingBox();
            await p.mouse.move(box.x + 0.35 * box.width, box.y + 0.2 * box.height);
            await p.mouse.down();
            await p.mouse.move(box.x + 0.65 * box.width, box.y + 0.8 * box.height, { steps: 4 });
            await p.mouse.up();
            await p.waitForTimeout(120);
            await wait();
            assert.equal(await p.isEnabled('#undo'), true);
            const mask = await save('saveMask');
            await p.click('#undo');
            await wait();
            await p.click('#redo');
            await wait();
            await p.click('#wipe');
            await wait();
            await p.setInputFiles('#maskFile', { name: 'mask.png', mimeType: 'image/png', buffer: mask });
            await p.waitForTimeout(200);
            await wait();
            await p.click('#grow');
            await wait();
            await p.click('#shrink');
            await wait();
            await p.click('#replay');
            await p.waitForTimeout(350);
            assert(+(await p.inputValue('#timeline')) < +(await p.getAttribute('#timeline', 'max')));
            await p.click('#play');
            await pane('Effects');
            const view = () => p.locator('#preview').evaluate((c) => c.toDataURL());
            const before = await view();
            await p.selectOption('#look', 'Noir');
            await p.waitForTimeout(200);
            assert.notEqual(await view(), before);
            await pane('Analyze');
            assert((await p.locator('#colors button').count()) > 1);
            assert.equal((await save('exportHist')).toString().split('\n').length, 257);
            await pane('Export');
            for (const format of ['PNG', 'WebP', 'JPG']) {
                await p.selectOption('#format', format);
                const data = await save('save2');
                const [w, h] = await p.evaluate(async (d) => {
                    const bmp = await createImageBitmap(
                        new Blob([Uint8Array.from(atob(d), (v) => v.charCodeAt(0))]),
                    );
                    return [bmp.width, bmp.height];
                }, data.toString('base64'));
                assert.deepEqual([w, h], [451, 275]);
            }

            await pane('Resize');
            await set('scaleX', 82);
            await p.locator('#cancel').evaluate((b) => b.click());
            assert(await p.isDisabled('#save'));
            await set('scaleX', 90);
            await wait();
            await p.fill('#width', '');
            assert(await p.isDisabled('#save'));
            await p.fill('#width', '350');
            await wait();
            await p.selectOption('#order', 'Height first');
            await wait();
            await p.selectOption('#energy', 'Gradient');
            await wait();
            await p.setViewportSize({ width: 375, height: 812 });
            assert.equal(await p.evaluate(() => document.querySelector('.pzseam').scrollWidth), 375);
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
