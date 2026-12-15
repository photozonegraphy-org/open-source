const { chromium } = require('playwright-core'),
    fs = require('node:fs'),
    assert = require('node:assert/strict');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
        const app = fs.readFileSync(__dirname + '/../src/app.js', 'utf8');
        const hook = () => {
            window.checkCommands = () => {
                const places = [
                    'top left',
                    'top center',
                    'top right',
                    'middle left',
                    'center',
                    'middle right',
                    'bottom left',
                    'bottom center',
                    'bottom right',
                ];
                let failed = 0,
                    checks = 0;
                const examples = [];
                for (const [index, kind] of D.elements.slice(0, 64).entries()) {
                    function check(color, location, mm) {
                        const cmd = 'Add ' + color + ' ' + kind + ' ' + (mm ? mm + ' mm ' : '') + location;
                        checks++;
                        try {
                            const work = { ...doc, items: [] },
                                clean = cleanPhrase(cmd).s;
                            commandStep(clean, work, { i: -1, group: [] });
                            const e = work.items[0];
                            if (
                                !e ||
                                e.kind !== kind ||
                                e.ink !== inks[color] ||
                                (mm && Math.abs((e.w * work.mw) / 1200 - mm) > 0.00001)
                            )
                                throw Error(clean + ' => ' + e?.kind + ' ' + e?.ink);
                        } catch (e) {
                            failed++;
                            if (examples.length < 6) examples.push([cmd, e.message]);
                        }
                    }
                    for (const color of [
                        'red',
                        'blue',
                        'navy',
                        'gold',
                        'green',
                        'purple',
                        'orange',
                        'black',
                        'pink',
                        'teal',
                    ])
                        for (const location of places) check(color, location);
                    if (index < 50)
                        for (const color of Object.keys(inks))
                            for (const location of places.filter((v) => v !== 'center'))
                                for (let mm = 5; mm <= 50; mm += 5) check(color, location, mm);
                }
                return { checks, failed, examples };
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
        const result = await p.evaluate(() => window.checkCommands());
        console.log(result);
        assert.equal(result.checks, 85760);
        assert.equal(result.failed, 0);
    } finally {
        await b.close();
    }
})();
