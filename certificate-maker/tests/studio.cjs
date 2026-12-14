const fs = require('node:fs'),
    assert = require('node:assert/strict');
(async () => {
    const browser = await require('playwright-core').chromium.launch({ channel: 'chrome' });
    try {
        const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
        const errors = [];
        p.on('pageerror', (e) => {
            errors.push(e.message);
            console.log('error', e.message);
        });
        p.setDefaultTimeout(22000);
        await p.goto('http://127.0.0.1:43829/');
        await p.waitForSelector('#drawing svg');
        const click = (t) => p.getByRole('button', { name: t, exact: true }).click(),
            tool = (t) => p.click('[data-tool="' + t + '"]'),
            save = async (id) => {
                let ev = p.waitForEvent('download');
                await click(id);
                return fs.readFileSync(await (await ev).path());
            },
            project = async () => JSON.parse(await save('Save project')).doc;
        const cmd = async (s) => {
            await p.fill('#quickCommand', s);
            await p.press('#quickCommand', 'Enter');
        };
        await cmd('Add a red circle top left');
        let box = await p.locator('#page').boundingBox(),
            x = box.x + (box.width * 109) / 1200,
            y = box.y + (box.width * 109) / 1200;
        await p.mouse.click(x, y, { button: 'right' });
        assert.ok(await p.locator('.editMenu').isVisible());
        await p.getByRole('menuitem', { name: 'Crop element' }).click();
        assert.equal(await p.locator('.cropTools').getAttribute('open'), '');
        await p.keyboard.down('Shift');
        await p.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.567);
        await p.keyboard.up('Shift');
        await click('Group');
        const group = (await project()).items.at(-1).group;
        assert.ok(group);
        await click('Deselect');
        await p.mouse.click(x, y);
        assert.equal(await p.locator('#properties h2').textContent(), '2 layers');
        await click('Ungroup');
        await click('Deselect');
        await p.selectOption('#interaction', 'View only');
        await p.mouse.click(x, y);
        assert.ok(!(await p.locator('#selection').isVisible()));
        await p.selectOption('#interaction', 'Edit');
        await tool('Text');
        await click('Add heading');
        await click('Italic');
        await click('Underline');
        await click('Strike');
        await p.fill('#fontSearch', 'Inter 700');
        assert.ok((await p.locator('#family option').count()) > 1);
        await click('Pages');
        await click('Duplicate page');
        assert.equal((await project()).sheets.length, 2);
        await tool('Export');
        await p.check('#allSheets');
        const pdf = await save('Download PDF');
        assert.equal((pdf.toString('latin1').match(/\/Type \/Page\b/g) || []).length, 2);
        await p.fill('#pdfSecret', 'private-preview-2026');
        const locked = await save('Download PDF');
        assert.ok(locked.includes(Buffer.from('/Encrypt')));
        if (process.env.CERT_PROOFS) fs.writeFileSync(process.env.CERT_PROOFS + '/protected.pdf', locked);
        console.log('Right-click, groups, text formatting, modes, pages, PDF protection passed');
        const upload = async (name, mimeType, buffer) => {
            const next = p.waitForEvent('filechooser');
            await click('Import design');
            await (await next).setFiles({ name, mimeType, buffer });
            await p.waitForSelector('#busy', { state: 'hidden' });
            console.log(await p.innerText('#note'));
        };
        const svg = Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><rect x="20" y="50" width="100" height="90" fill="#123456"/><text x="80" y="200" font-size="30">My award</text></svg>',
        );
        await upload('design.svg', 'image/svg+xml', svg);
        const middle = await project();
        assert.ok(middle.items.some((e) => e.txt === 'My award'));
        assert.ok(middle.items.some((e) => e.kind === 'Rectangle'));
        await upload('design.pdf', 'application/pdf', pdf);
        assert.equal((await project()).sheets.length, 5);
        await tool('QR codes');
        await click('Place QR');
        await p.locator('#page').click();
        let next = p.waitForEvent('filechooser');
        await click('Upload QR logo');
        await (await next).setFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: svg });
        await p.waitForSelector('#busy', { state: 'hidden' });
        assert.ok((await project()).items.at(-1).logo);
        await p.waitForTimeout(1400);
        await p.reload();
        await p.waitForSelector('#drawing svg');
        assert.equal((await project()).sheets.length, 5);
        assert.deepEqual(errors, []);
        console.log('SVG, PDF import, SVG QR logo and draft restored');
    } finally {
        await browser.close();
    }
})();
