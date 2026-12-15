const { chromium } = require('playwright-core');
const fs = require('node:fs');
const assert = require('node:assert/strict');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        const p = await b.newPage({ viewport: { width: 1540, height: 1000 } });
        const errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        const app = fs.readFileSync(__dirname + '/../src/app.js', 'utf8');
        const hook = () => {
            window.studio = {
                read: () => ({ items: doc.items, selection: members(), rows: doc.rows }),
                apply: (s) => applyCommands(s),
                preview: (s) => applyCommands(s, true),
                check: () => {
                    const expect = (ok, cmd) => {
                        if (!ok) throw Error(cmd);
                    };
                    const tests = [
                        'remove the qr',
                        'remove the QR code',
                        'delete all the qr codes',
                        'clear every verification code',
                        'remvoe the Q R',
                        'delete the qr from the page',
                        'please erase the QR',
                        'Could you remove the QR?',
                        'remove all QR codes',
                        'delete the qr on the certificate',
                    ];
                    let scenarios = 0;
                    const run = (s, work, state) => {
                        try {
                            const ok = intents.run(s, work, state);
                            expect(ok, s);
                            scenarios++;
                        } catch (e) {
                            throw Error(s + ' → ' + e.message + ' in ' + work.index);
                        }
                    };
                    for (let n = 0; n < 1000; n++) {
                        const work = {
                            ...doc,
                            ...D.make(182532 + ((n * 7919) % 250000), undefined, undefined, undefined, {
                                qr: true,
                            }),
                        };
                        const state = { i: -1, group: [] };
                        run(tests[n % tests.length], work, state);
                        expect(!work.items.some((e) => e.type === 'qr'), 'QR persisted');
                        run('select heading and main text and borders', work, state);
                        expect(
                            state.group.length >= 3 &&
                                state.group.some(isFrame) &&
                                state.group.some((e) => e.role === 'name') &&
                                state.group.some((e) => e.role === 'title'),
                            'Wrong selection',
                        );
                        run('group selection', work, state);
                        expect(
                            state.group.every((e) => e.group && e.group === state.group[0].group),
                            'Groups differ',
                        );
                        run('ungroup selection', work, state);
                        run('make the heading navy', work, state);
                        expect(state.group.length === 1 && state.group[0].ink === inks.navy, 'Wrong title');
                        run('select all lines', work, state);
                        expect(state.group.every(isRule), 'Expected lines');
                        run('remove all the texts', work, state);
                        expect(!work.items.some((e) => e.type === 'text'), 'Text persisted');
                        run(
                            'make the certiifcate written to certifiaacte of participation, given by pz graph',
                            work,
                            state,
                        );
                        expect(
                            work.items.at(-2).txt === 'Certificate of Participation' &&
                                work.items.at(-1).txt === 'pz graph',
                            'Copy',
                        );
                        A.validate(work, fonts);
                    }
                    return scenarios;
                },
                recipes: () => {
                    let count = 0;
                    const base = { ...doc, ...D.make(0) };
                    for (const category of ['Typography', 'Artwork']) {
                        const { total } = intents.recipes(category, [], 0, 0);
                        for (let i = 0; i < total; i += 10000) {
                            const { results } = intents.recipes(category, [], i, 10000);
                            for (const command of results) {
                                const work = category === 'Typography' ? base : { ...base, items: [] };
                                const state = { i: -1, group: [] };
                                if (!intents.run(command, work, state)) throw Error(command);
                                const e = state.group[0];
                                if (!e || !command.includes(Object.keys(inks).find((k) => inks[k] === e.ink)))
                                    throw Error(command);
                                if (category === 'Artwork') {
                                    if (!D.ornaments.has(e.kind) || !command.endsWith(e.kind))
                                        throw Error(command);
                                } else if (
                                    !command.toLowerCase().includes(e.font.replaceAll('-', ' ')) &&
                                    !fonts.some(
                                        ([id, label]) =>
                                            id === e.font && command.includes('with ' + label + ' at '),
                                    )
                                )
                                    throw Error(command);
                                count++;
                            }
                        }
                    }
                    return count;
                },
            };
        };
        await p.route('**/src/app.js*', (r) =>
            r.fulfill({
                contentType: 'text/javascript',
                body: app.replace('start().catch(fail);', '(' + hook.toString() + ')();start().catch(fail);'),
            }),
        );
        await p.goto('http://127.0.0.1:' + (process.env.CERT_PORT || 43829) + '/certificate-maker/');
        await p.waitForSelector('#drawing svg');
        const read = () => p.evaluate(() => studio.read()),
            apply = (s) => p.evaluate((s) => studio.apply(s), s);
        const start = await read();
        const screenshots =
            'remove all the texts and make the certiifcate written to certifiaacte of participation, given by pz graph';
        const preview = await p.evaluate((s) => studio.preview(s), screenshots);
        assert.ok(preview.deleted);
        assert.deepEqual(
            preview.work.items.filter((e) => e.type === 'text').map((e) => e.txt),
            ['Certificate of Participation', 'pz graph'],
        );
        assert.deepEqual((await read()).items, start.items);
        await apply('add QR bottom right; select heading; remove the qr');
        assert.deepEqual((await read()).items, start.items);
        await assert.rejects(apply('remove all text then remove a nonexistent object'));
        assert.deepEqual((await read()).items, start.items);
        await apply('select heading and main text and borders then group selection');
        assert.ok((await read()).selection.length >= 4);
        await p.locator('#undo').click();
        await apply('lock heading; remove all texts');
        assert.equal((await read()).items.filter((e) => e.type === 'text').length, 1);
        await p.locator('#undo').click();
        await apply('change heading to "Science and Design"; make heading red; change name to "Alymo Laiba"');
        const change = await read();
        assert.ok(change.items.some((e) => e.txt === 'Science and Design' && e.ink === '#da2936'));
        assert.equal(change.rows[0].name, 'Alymo Laiba');
        await p.locator('#undo').click();
        await apply('select all texts except name and date');
        const except = (await read()).selection;
        assert.ok(
            except.length > 3 && except.every((e) => e.type === 'text' && !/\{\{(name|date)\}\}/.test(e.txt)),
        );
        await apply('duplicate heading then bring selected to front; make selected gold');
        assert.equal((await read()).items.at(-1).ink, '#bc9035');
        await p.locator('#undo').click();
        await apply('select borders and heading; move selected backward; bring selected to front');
        assert.equal((await read()).items.at(-1).txt, 'Certificate of Achievement');
        await p.locator('#undo').click();
        await apply(
            'lock main text; unlock main text; select all text; align selection center; distribute selection vertically',
        );
        assert.ok((await read()).selection.every((e) => e.type === 'text' && !e.locked));
        await p.locator('#undo').click();
        await apply('add a red star; add a blue star; remove all red stars');
        assert.ok(!(await read()).items.some((e) => e.kind === 'Star' && e.ink === '#da2936'));
        await p.locator('#undo').click();
        await assert.rejects(apply('add QR; add QR; select heading; remove the qr'));
        assert.deepEqual((await read()).items, start.items);
        const scenarios = await p.evaluate(() => studio.check());
        assert.equal(scenarios, 8000);
        console.log(scenarios, 'target and rewrite checks passed');
        await p.selectOption('#interaction', 'Select');
        await p.locator('#page').scrollIntoViewIfNeeded();
        const box = await p.locator('#page').boundingBox();
        async function drag(x, y, a, b) {
            await p.mouse.move(box.x + box.width * x, box.y + box.height * y);
            await p.mouse.down();
            await p.mouse.move(box.x + box.width * a, box.y + box.height * b, { steps: 8 });
            await p.mouse.up();
        }
        // Pick two text roles, a signature rule and an outer border by mouse.
        const mouseAt = async (x, y) => p.mouse.click(box.x + box.width * x, box.y + box.height * y);
        await mouseAt(0.5, 0.338);
        await p.keyboard.down('Shift');
        await mouseAt(0.5, 0.567);
        const rule = start.items.find((e) => e.kind === 'Line');
        await mouseAt(rule.x / 1200, ((rule.y / 1200) * 297) / 210);
        const frame = start.items.find((e) => e.kind === 'Frame');
        await mouseAt((frame.x - frame.w / 2) / 1200, 0.5);
        await p.keyboard.up('Shift');
        const set = (await read()).selection;
        assert.equal(set.length, 4, JSON.stringify(set.map((v) => v.txt || v.kind)));
        assert.ok(set.some((v) => v.kind === 'Line') && set.some((v) => v.kind === 'Frame'));
        await p.keyboard.press('Control+g');
        assert.equal((await read()).items.filter((e) => e.group).length, 4);
        await p.locator('#undo').click();
        await p.fill('#quickCommand', 'Add QR bottom right');
        await p.press('#quickCommand', 'Enter');
        await p.fill('#quickCommand', 'remove the qr');
        await p.press('#quickCommand', 'Enter');
        assert.deepEqual((await read()).items, start.items);
        await p.fill('#quickCommand', screenshots);
        await p.press('#quickCommand', 'Enter');
        assert.deepEqual((await read()).items, preview.work.items);
        await p.locator('#undo').click();
        await apply('add red circle; add blue circle');
        await mouseAt(0.5, 0.5);
        const top = (await read()).selection[0];
        await p.keyboard.down('Alt');
        await mouseAt(0.5, 0.5);
        await p.keyboard.up('Alt');
        assert.equal((await read()).selection[0].kind, 'Oval');
        assert.notEqual((await read()).selection[0].ink, top.ink);
        await p.locator('#undo').click();
        await drag(0.43, 0.29, 0.55, 0.59);
        const chosen = (await read()).selection;
        assert.ok(
            chosen.some((e) => e.txt === '{{name}}') &&
                chosen.some((e) => e.txt === 'Certificate of Achievement'),
        );
        assert.ok(!chosen.some((e) => e.kind === 'Frame'));
        await drag(-0.01, 0.38, 0.06, 0.54);
        assert.equal((await read()).selection.filter((e) => e.kind === 'Frame').length, 2);
        await p.locator('[data-tool="Layers"]').click();
        await p.getByRole('button', { name: 'Heading', exact: true }).click();
        await p
            .getByRole('button', { name: /^Select Line ·/ })
            .first()
            .click();
        await p
            .getByRole('button', { name: /^Select Frame ·/ })
            .first()
            .click();
        await p
            .getByRole('button', { name: /^Select \{\{name\}\} ·/ })
            .first()
            .click();
        const selected = (await read()).selection;
        assert.equal(selected.length, 4);
        await p.getByRole('button', { name: 'Group', exact: true }).click();
        assert.ok((await read()).selection.every((e) => e.group));
        await p.locator('[data-tool="Assistant"]').click();
        await p.locator('.catalogActions summary').first().click();
        await p.selectOption('select[aria-label="Recipe category"]', 'Artwork');
        await p.fill('#recipes', 'navy gilded border 0001');
        await p.getByRole('button', { name: 'Insert navy Gilded border 0001', exact: true }).click();
        assert.equal(await p.inputValue('#brief'), 'Insert navy Gilded border 0001');
        assert.deepEqual(errors, []);
        console.log('Mouse, Layers, grouping, recipe search and transactional command checks passed');
        if (process.env.CERT_FULL) {
            const count = await p.evaluate(() => studio.recipes());
            assert.equal(count, 1000000);
            console.log(count, 'new recipes executed');
        }
    } finally {
        await b.close();
    }
})();
