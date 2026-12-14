const fs = require('node:fs');
(async () => {
    const b = await require('playwright-core').chromium.launch({ channel: 'chrome' });
    try {
        const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
        p.setDefaultTimeout(20000);
        await p.goto('http://127.0.0.1:43829/');
        const assert = require('node:assert/strict');
        await p.waitForSelector('#drawing svg');
        const tool = (k) => p.click('[data-tool="' + k + '"]'),
            btn = (k) => p.getByRole('button', { name: k, exact: true }).click();
        const project = async () => {
            const d = p.waitForEvent('download');
            await p.click('#keep');
            return JSON.parse(fs.readFileSync(await (await d).path())).doc;
        };
        const box = () => p.locator('#page').boundingBox();
        const drag = async (x, y, dx, dy, b = 'left') => {
            await p.mouse.move(x, y);
            await p.mouse.down({ button: b });
            await p.mouse.move(x + dx, y + dy, { steps: 5 });
            await p.mouse.up({ button: b });
        };
        let r = await box(),
            x = r.x + r.width * 0.33,
            y = r.y + r.height * 0.43;
        await p.mouse.move(x, y);
        await p.mouse.wheel(0, -200);
        await p.waitForFunction(() => document.querySelector('#fit').innerText !== 'Fit');
        let z = await box();
        assert.ok(z.width > r.width);
        assert.ok(Math.abs((x - z.x) / z.width - 0.33) < 0.001);
        assert.ok(Math.abs((y - z.y) / z.height - 0.43) < 0.001);
        await drag(x, y, 60, 45, 'middle');
        assert.ok(Math.abs((await box()).x - z.x - 60) < 1);
        await p.keyboard.down('Space');
        await drag(x, y, -50, -20);
        await p.keyboard.up('Space');
        assert.ok(Math.abs((await box()).x - z.x - 10) < 1);
        await p.click('#fit');
        r = await box();
        const pt = (u, v) => [r.x + u * r.width, r.y + v * r.height];
        const get = (o, t) => o.items.find((e) => e.txt === t);
        await drag(...pt(0.5, 0.567), 25, 7);
        let o = await project(),
            n = get(o, '{{name}}');
        assert.ok(n.x > 620);
        await p.keyboard.down('Shift');
        await p.mouse.click(...pt(0.5, 0.674));
        await p.keyboard.up('Shift');
        assert.match(await p.innerText('#properties'), /2 layers/);
        await btn('Center X');
        o = await project();
        assert.equal(get(o, '{{name}}').x, get(o, '{{course}}').x);
        await btn('Duplicate');
        assert.equal((await project()).items.length, o.items.length + 2);
        await btn('Remove');
        assert.equal((await project()).items.length, o.items.length);
        await p.mouse.click(...pt(0.5, 0.567));
        let h = await p.locator('[data-handle=se]').boundingBox();
        await drag(h.x + h.width / 2, h.y + h.height / 2, 20, 10);
        let m = get(await project(), '{{name}}');
        assert.ok(m.w > n.w && m.h > n.h);
        let spin = await p.locator('[data-handle=rotate]').boundingBox();
        await drag(spin.x + 7, spin.y + 7, 28, 8);
        assert.ok(Math.abs(get(await project(), '{{name}}').angle) > 5);
        await p.locator('#properties summary').first().click();
        await p.selectOption('#treatment', 'Shadow');
        assert.equal(get(await project(), '{{name}}').fx, 'Shadow');
        await tool('Export');
        async function exportOne(f) {
            await p.selectOption('#format', f);
            const evt = p.waitForEvent('download');
            await btn('Download ' + f);
            return fs.readFileSync(await (await evt).path());
        }
        assert.match((await exportOne('SVG')).toString(), /#b78a43/i);
        const pdf = await exportOne('PDF');
        assert.equal(pdf.toString('ascii', 0, 4), '%PDF');
        await tool('Templates');
        assert.equal(await p.locator('.thumb').count(), 8);
        await p.fill('#templateFilter', 'podium');
        assert.equal(await p.locator('.thumb:visible').count(), 1);
        await tool('Elements');
        assert.equal(await p.locator('.shape').count(), 24);
        const command = async (t) => {
            await p.fill('#quickCommand', t);
            await p.press('#quickCommand', 'Enter');
        };
        await command('add a round shape element in the top right conrer');
        let item = (await project()).items.at(-1);
        assert.equal(item.kind, 'Oval');
        assert.equal(item.h, item.w);
        assert.ok(item.x > 1000 && item.y < 130);
        await command('change the name to alymo laiba');
        assert.equal((await project()).rows[0].name, 'alymo laiba');
        await command('add a blue star bottom left; rotate it 30 degrees; set opacity to 65%');
        item = (await project()).items.at(-1);
        assert.equal(item.angle, 30);
        assert.equal(item.opacity, 65);
        assert.equal(item.ink, '#235ccc');
        await btn('Undo');
        assert.equal((await project()).items.at(-1).kind, 'Oval');
        await btn('Redo');
        assert.equal((await project()).items.at(-1).kind, 'Star');
        await command('change the name to Wrong; add a blork');
        assert.equal((await project()).rows[0].name, 'alymo laiba');
        await command('add text "Hello; World" at top center');
        assert.equal((await project()).items.at(-1).txt, 'Hello; World');
        await tool('Templates');
        await p.fill('#templateFilter', '');
        await p.selectOption('#collection', 'Instagram square');
        await p.locator('.thumb').first().click();
        o = await project();
        assert.equal(o.mh, o.mw);
        await tool('Elements');
        await p.fill('#elementFilter', 'Blossom 17');
        await p.locator('.shape').first().click();
        assert.equal((await project()).items.at(-1).kind, 'Blossom 17');
        await p.getByText('Position & repeat', { exact: true }).click();
        await btn('Row');
        assert.equal((await project()).items.filter((e) => e.kind === 'Blossom 17').length, 3);
        await btn('Undo');
        assert.match((await exportOneAfter()).toString(), /#118b82/i);
        async function exportOneAfter() {
            await tool('Export');
            return exportOne('SVG');
        }
        await tool('Assistant');
        await p.fill('#brief', 'An exhibition in violet');
        await p.selectOption('#engine', 'small');
        await p.reload();
        await p.waitForSelector('#drawing svg');
        await tool('Assistant');
        assert.equal(await p.inputValue('#brief'), 'An exhibition in violet');
        assert.equal(await p.inputValue('#engine'), 'small');
        await btn('Clear commands');
        assert.equal(await p.inputValue('#brief'), '');
        console.log('Mouse, group, effects, library and prompt recovery passed');
    } finally {
        await b.close();
    }
})();
