const { chromium } = require('playwright-core');
const fs = require('node:fs'),
    assert = require('node:assert/strict');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        const p = await b.newPage({ viewport: { width: 1540, height: 980 } });
        p.on('pageerror', (e) => console.log(e.message.slice(0, 200)));
        p.on('requestfailed', (r) => console.log('Load issue', r.url().slice(0, 94), r.failure().errorText));
        const root = 'http://127.0.0.1:' + (process.env.CERT_PORT || 43829) + '/certificate-maker/';
        const source = fs.readFileSync(__dirname + '/../src/app.js', 'utf8');
        await p.route('**/src/app.js*', (r) =>
            r.fulfill({
                contentType: 'text/javascript',
                body: source.replace(
                    'start().catch(fail);',
                    'window.inspectVoice=()=>({entries:memory.entries,items:doc.items,ready:mic?.ready,status:meter.textContent,tip:document.querySelector("#note").innerText});start().catch(fail);',
                ),
            }),
        );
        await p.addInitScript((model) => {
            localStorage.setItem(
                'pz-studio-help-v1',
                JSON.stringify({ voice: model, pause: 3.1, auto: true, review: false }),
            );
            Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
                value: async () => {
                    const ctx = new AudioContext();
                    await ctx.resume();
                    const dest = ctx.createMediaStreamDestination();
                    window.offer = async (audio) => {
                        const src = ctx.createBufferSource();
                        src.buffer = await ctx.decodeAudioData(
                            Uint8Array.from(atob(audio), (c) => c.charCodeAt(0)).buffer,
                        );
                        src.connect(dest);
                        src.start();
                        await new Promise((res) => (src.onended = res));
                    };
                    return dest.stream;
                },
            });
        }, process.env.VOICE_MODEL || 'tiny');
        await p.goto(root);
        await p.waitForSelector('#drawing svg');
        await p.locator('.voiceControl').click();
        try {
            await p.waitForFunction(() => inspectVoice().ready, null, { timeout: 150000 });
            const n = await p.evaluate(() => inspectVoice().items.length);
            const wav = (file) => fs.readFileSync(file).toString('base64');
            await p.evaluate((a) => offer(a), wav(process.env.VOICE_ONE));
            await p.waitForTimeout(3750);
            await p.evaluate((a) => offer(a), wav(process.env.VOICE_TWO));
            await p.waitForFunction((n) => inspectVoice().items.length >= n + 2, n, { timeout: 45000 });
            const state = await p.evaluate(() => inspectVoice());
            const [circle, tri] = state.items.slice(n);
            assert.equal(circle.kind, 'Oval');
            assert.equal(circle.ink, '#235ccc');
            assert.ok(circle.x > 600 && circle.y < 424);
            assert.equal(tri.kind, 'Triangle');
            assert.equal(tri.ink, '#da2936');
            assert.ok(tri.x < 600 && tri.y > 424);
            assert.equal(state.entries.length, 2);
            console.log(
                process.env.VOICE_MODEL,
                'continuous microphone pipeline',
                state.entries.map((e) => e.prompt),
            );
            await p.locator('.voiceControl').click();
        } catch (e) {
            console.log(
                await p.evaluate(() => {
                    const s = inspectVoice();
                    return [
                        s.ready,
                        s.status,
                        s.tip,
                        s.entries.map((e) => e.prompt),
                        s.items.slice(22).map((v) => v.kind),
                    ];
                }),
            );
            throw e;
        }
    } finally {
        await b.close();
    }
})();
