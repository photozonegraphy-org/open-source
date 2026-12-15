const { chromium } = require('playwright-core'),
    fs = require('node:fs'),
    assert = require('node:assert/strict');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
        p.setDefaultTimeout(25000);
        const errs = [];
        p.on('pageerror', (e) => errs.push(e.message));
        await p.goto('http://127.0.0.1:' + (process.env.CERT_PORT || 43829) + '/certificate-maker/');
        await p.waitForSelector('#drawing svg');
        const project = async () => {
            const d = p.waitForEvent('download');
            await p.click('#keep');
            return JSON.parse(fs.readFileSync(await (await d).path())).doc;
        };
        async function cmd(s) {
            await p.fill('#quickCommand', s);
            await p.press('#quickCommand', 'Enter');
            assert.ok(!(await p.inputValue('#quickCommand')), s + ' ' + (await p.innerText('#note')));
        }
        async function drag(dx, dy) {
            const h = await p.locator('[data-handle="se"]').boundingBox();
            assert.ok(h);
            const x = h.x + h.width / 2,
                y = h.y + h.height / 2;
            await p.mouse.move(x, y);
            await p.mouse.down();
            await p.mouse.move(x + dx, y + dy, { steps: 6 });
            await p.mouse.up();
        }
        await cmd('add a blue circle top left');
        await cmd('replace it with a rectangle');
        let doc = await project();
        assert.equal(doc.items.at(-1).kind, 'Rectangle');
        await cmd('rotate it by 25 degrees');
        const rect = (await project()).items.at(-1);
        await drag(20, 15);
        const big = (await project()).items.at(-1);
        assert.ok(big.w > rect.w);
        assert.ok(Math.abs(big.w / big.h - rect.w / rect.h) < 0.00001);
        await cmd('add a red star top right');
        const page = await p.locator('#page').boundingBox();
        await p.keyboard.down('Shift');
        await p.mouse.click(page.x + (page.width * big.x) / 1200, page.y + (page.width * big.y) / 1200);
        await p.keyboard.up('Shift');
        await p.getByRole('button', { name: 'Group', exact: true }).click();
        const pair = async () => (await project()).items.slice(-2);
        const [a, c] = await pair();
        await drag(-75, -18);
        const [a2, c2] = await pair(),
            z = a2.w / a.w;
        assert.ok(z < 0.98);
        assert.ok(Math.abs(z - c2.h / c.h) < 0.00001);
        assert.ok(Math.abs(z - (a2.x - c2.x) / (a.x - c.x)) < 0.00001);
        await cmd('scale group to 75%');
        const [a3, c3] = await pair();
        assert.ok(Math.abs(a3.w / a2.w - 0.75) < 0.00001);
        await cmd('make it 20 percent bigger');
        assert.ok(Math.abs((await pair())[1].h / c3.h - 1.2) < 0.00001);
        await cmd('rotate group 15 degrees');
        await cmd('move group down 2 mm');
        assert.equal((await pair())[0].angle, 40);
        await cmd('add a Facebook icon');
        await cmd('add PhotoZone Graphy logo');
        await cmd('add a gilded border 0023');
        const last = (await project()).items.slice(-3);
        assert.deepEqual(
            last.map((e) => e.kind),
            ['Facebook icon', 'PhotoZone Graphy logo', 'Gilded border 0023'],
        );
        await p.waitForSelector('#drawing [data-item="' + ((await project()).items.length - 1) + '"] path');
        assert.deepEqual(errs, []);
        console.log(
            'Replacement, rotated resizing, group scaling, group movement and brand and border placement passed',
        );
    } finally {
        await b.close();
    }
})();
