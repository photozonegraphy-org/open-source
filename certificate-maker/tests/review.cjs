const { chromium } = require('playwright-core'),
    assert = require('node:assert/strict'),
    fs = require('node:fs');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        const p = await b.newPage({ viewport: { width: 1460, height: 946 } });
        const errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        const script = fs.readFileSync(__dirname + '/../src/app.js', 'utf8');
        await p.route('**/src/app.js*', (r) =>
            r.fulfill({
                contentType: 'text/javascript',
                body: script.replace('start().catch(fail);', 'window.readPage=()=>doc;start().catch(fail);'),
            }),
        );
        await p.goto('http://127.0.0.1:' + (process.env.CERT_PORT || 43829) + '/certificate-maker/');
        await p.waitForSelector('#drawing svg');
        const cmd = async (text) => {
            await p.fill('#quickCommand', text);
            await p.press('#quickCommand', 'Enter');
            assert.equal(await p.inputValue('#quickCommand'), '', await p.innerText('#note'));
        };
        const items = () => p.evaluate(() => readPage().items);
        await cmd('make the certificate a certificate of appreciation by photography company brevo');
        assert.equal((await items()).find((e) => e.role === 'title').txt, 'Certificate of Appreciation');
        assert.equal((await items()).find((e) => e.role === 'issuer').txt, 'photography company brevo');
        await cmd('add a straight line; rotate it 1 degree');
        assert.equal((await items()).at(-1).angle, 1);
        const panel = p.locator('.helpPanel');
        await p.waitForTimeout(3300);
        await p.locator('#quickCommand').press('ArrowLeft');
        await p.waitForTimeout(3200);
        assert.ok(await panel.isHidden());
        await panel.waitFor({ state: 'visible', timeout: 5000 });
        await p.mouse.move(480, 460, { steps: 10 });
        assert.ok(await panel.isVisible());
        assert.match(await panel.innerText(), /1\.00°/);
        await panel.getByRole('button', { name: /Straighten to/ }).click();
        assert.equal((await items()).at(-1).angle, 0);
        await p.locator('#undo').click();
        assert.equal((await items()).at(-1).angle, 1);
        await cmd('straighten line');
        await cmd('add a pentagon top left');
        await cmd('add infinity symbol top right');
        await cmd('place navy Mass energy equivalence as round 20 mm at open space');
        await cmd('add water bottom left');
        const names = (await items()).slice(-4).map((e) => e.kind.split(' · ')[0]);
        assert.deepEqual(names, ['Pentagon', 'Infinity', 'Mass energy equivalence', 'Water']);
        await p.locator('[data-tool="Elements"]').click();
        await p.fill('#elementFilter', 'π');
        assert.match(await p.locator('.shape').first().textContent(), /Pi/);
        await p.fill('#elementFilter', 'calcium');
        assert.match(await p.locator('.shape').first().textContent(), /Calcium/);
        await p.locator('[data-tool="Assistant"]').click();
        await p.locator('.catalogActions summary').first().click();
        await p.selectOption('select[aria-label="Recipe category"]', 'Science');
        await p.fill('#recipes', 'navy water plain 20 mm top left');
        await p
            .getByRole('button', { name: 'Place navy Water as plain 20 mm at top left', exact: true })
            .click();
        assert.match(await p.inputValue('#brief'), /Place navy Water/);
        await p.getByRole('button', { name: 'Apply edits', exact: true }).click();
        assert.match((await items()).at(-1).kind, /Water/);
        const verified = await p.evaluate(async () => {
            const renderer = certificateRender(location.href),
                doc = readPage();
            const scene = await renderer.build(doc, doc.rows[0]);
            const svg = renderer.svg(scene);
            const bmp = renderer.raster(scene, 72);
            const ctx = bmp.getContext('2d');
            const rgb = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
            return !/NaN|Infinity/.test(svg) && rgb.some((n, i) => i % 4 === 0 && n < 50);
        });
        assert.ok(verified);
        assert.deepEqual(errors, []);
        console.log(
            'Idle reset, measured 1° warning and fix, undo, screenshot prompt, science search, recipes, SVG and raster passed',
        );
    } finally {
        await b.close();
    }
})();
