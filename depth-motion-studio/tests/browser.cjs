const { chromium } = require('playwright-core'),
    assert = require('node:assert/strict'),
    fs = require('node:fs');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        for (const host of process.env.DM_SITE ? [false, true] : [false]) {
            const p = await b.newPage({ viewport: { width: 1440, height: 960 } }),
                errors = [];
            p.on('pageerror', (e) => {
                errors.push(e.message);
                console.log(e.message);
            });
            p.setDefaultTimeout(60000);
            if (host)
                await p.route('**/*', (route) => {
                    const u = new URL(route.request().url()),
                        headers = { 'access-control-allow-origin': '*' };
                    if (u.hostname === 'photozonegraphy.com' && u.pathname === '/tools/depth-motion-studio')
                        return route.fulfill({
                            path: '../PhotoZone_Live/tools/depth-motion-studio.html',
                            contentType: 'text/html',
                        });
                    if (u.hostname === 'opensource.photozonegraphy.com')
                        return route.fulfill({ path: '.' + u.pathname, headers });
                    if (u.pathname.endsWith('cloud-save.js'))
                        return route.fulfill({
                            body: 'window.PZCCloudSave={save:([x],o)=>window.saved=[x.blob.type,o.folder]}',
                            contentType: 'text/javascript',
                        });
                    return route.fulfill({ body: '', contentType: 'text/javascript' });
                });
            let models = [];
            p.on('request', (r) => {
                if (r.url().endsWith('.onnx')) models.push(r.url());
            });
            await p.goto(
                host ? 'https://photozonegraphy.com/tools/depth-motion-studio' : 'http://127.0.0.1:43826/',
            );

            const idle = async () => {
                await p.waitForSelector('#busy', { state: 'hidden', timeout: 120000 });
                assert.equal(await p.locator('#notice.error').count(), 0, await p.innerText('#notice'));
            };
            const click = (s) => p.click(s),
                tab = (t) => click('[data-tab="' + t + '"]'),
                button = (t) => p.getByRole('button', { name: t, exact: true }).click(),
                set = (k, v) => p.selectOption('#' + k, v);
            const save = async (s) => {
                const d = p.waitForEvent('download', { timeout: 60000 });
                await click(s);
                const file = await d;
                await idle();
                return fs.readFileSync(await file.path());
            };
            await idle();
            await p.waitForFunction(() => document.querySelector('#stats').textContent.includes('planes'));
            await click('#play');
            assert.equal(models.length, 0);
            await tab('Paint');
            await click('[data-view=Depth]');
            const initial = await save('#save');
            const settings = JSON.parse(initial).settings;
            await p.evaluate(async (s) => {
                const C = () => Object.assign(document.createElement('canvas'), { width: 240, height: 180 }),
                    a = C(),
                    m = C(),
                    o = C();
                for (const c of [a, m]) {
                    const k = c.getContext('2d');
                    k.fillStyle = c === m ? 'black' : '#4477aa';
                    k.fillRect(0, 0, 240, 180);
                    k.fillStyle = 'white';
                    k.fillRect(80, 35, 80, 110);
                }
                const scene = depthScene(o, a, m, 6);
                for (const path of [
                    'Orbit',
                    'Slider',
                    'Crane',
                    'Diagonal',
                    'Figure eight',
                    'Drift',
                    'Dolly in',
                    'Dolly out',
                    'Still',
                ]) {
                    s.path = path;
                    scene.render(0, s);
                    const start = o.toDataURL();
                    scene.render(1, s);
                    if (start !== o.toDataURL()) throw Error('Not seamless ' + path);
                    scene.render(0.25, s);
                    if (path !== 'Still' && start === o.toDataURL()) throw Error('Static ' + path);
                }
                let tilt = [0, 0],
                    mouse = [0, 0];
                const toggle = depthInput(o, (x, y, mode) => {
                    if (mode === 'tilt') tilt = [x, y];
                    else mouse = [x, y];
                });
                o.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 180 });
                o.dispatchEvent(new PointerEvent('pointermove', { clientX: 240, clientY: 90 }));
                if (mouse[0] !== 1 || mouse[1] !== 0) throw Error('Pointer');
                if (window.DeviceOrientationEvent && !DeviceOrientationEvent.requestPermission) {
                    await toggle(true);
                    for (const gamma of [0, 22])
                        window.dispatchEvent(
                            new DeviceOrientationEvent('deviceorientation', { beta: 0, gamma }),
                        );
                    if (Math.abs(tilt[0]) + Math.abs(tilt[1]) < 0.9) throw Error('Orientation');
                    await toggle(false);
                }
            }, settings);
            console.log('Loop endpoints and input checks passed');
            await p.locator('#out').scrollIntoViewIfNeeded();
            let box = await p.locator('#out').boundingBox();
            await p.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
            await p.mouse.down();
            await p.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 6 });
            await p.mouse.up();
            const map = (data) => JSON.parse(data).map,
                changed = map(await save('#save'));
            assert.ok(changed !== map(initial));
            await button('Undo');
            assert.ok(map(await save('#save')) === map(initial));
            await button('Redo');
            assert.ok(map(await save('#save')) === changed);
            await click('#clear');
            await p.setInputFiles('#project', {
                name: 'test.json',
                mimeType: 'application/json',
                buffer: initial,
            });
            await idle();
            assert.ok(map(await save('#save')) === map(initial));
            await tab('Camera');
            await set('ratio', '16:9');
            await set('path', 'Figure eight');
            await tab('Look');
            await button('Cinema');
            await tab('Export');
            await set('resolution', '480');
            await set('fps', '10');
            await p.locator('#seconds').fill('1');
            for (const f of ['MP4', 'WebM', 'GIF', 'Interactive HTML', 'PNG frame', 'Depth PNG']) {
                await set('format', f);
                let data = await save('#panel .primary');
                console.log(host ? 'Hosted' : 'Standalone', f, data.length);
                if (f === 'Interactive HTML') {
                    const player = await b.newPage();
                    player.on('pageerror', (e) => errors.push(e.message));
                    await player.setContent(data.toString());
                    await player.waitForFunction(
                        () =>
                            document.querySelector('canvas').getContext('2d').getImageData(240, 135, 1, 1)
                                .data[3] > 0,
                    );
                    await player.waitForTimeout(600);
                    assert.ok(
                        await player.evaluate(
                            () => document.querySelector('canvas').toDataURL().length > 50000,
                        ),
                    );
                    await player.close();
                } else if (f.includes('PNG'))
                    assert.equal(data.readUInt32BE(16), f === 'Depth PNG' ? 1920 : 480);
                else {
                    let info = await p.evaluate(
                        async ([f, raw]) => {
                            const data = Uint8Array.from(atob(raw), (x) => x.charCodeAt(0));
                            if (f === 'GIF') {
                                const dec = new ImageDecoder({ data, type: 'image/gif' });
                                await dec.tracks.ready;
                                const res = await dec.decode({ frameIndex: 9 });
                                return [
                                    res.image.displayWidth,
                                    res.image.displayHeight,
                                    dec.tracks.selectedTrack.frameCount,
                                ];
                            }
                            const v = document.createElement('video');
                            v.muted = true;
                            v.src = URL.createObjectURL(
                                new Blob([data], { type: 'video/' + f.toLowerCase() }),
                            );
                            await new Promise((ok, no) => {
                                v.onloadeddata = ok;
                                v.onerror = () => no(Error('Decode failed'));
                            });
                            const c = document.createElement('canvas'),
                                k = c.getContext('2d'),
                                pixels = () => {
                                    k.drawImage(v, 0, 0, 300, 150);
                                    return c.toDataURL();
                                };
                            const start = pixels();
                            await new Promise((ok) => {
                                v.onseeked = ok;
                                v.currentTime = 0.5;
                            });
                            return [
                                v.videoWidth,
                                v.videoHeight,
                                Math.round(v.duration * 10),
                                start !== pixels(),
                            ];
                        },
                        [f, data.toString('base64')],
                    );
                    assert.deepEqual(info, f === 'GIF' ? [480, 270, 10] : [480, 270, 10, true]);
                }
            }
            if (host) {
                await button('Save to Cloud');
                await p.waitForFunction(() => window.saved);
                assert.deepEqual(await p.evaluate(() => window.saved), [
                    'image/png',
                    'Tools/Depth Motion Studio',
                ]);
            }
            await p.setInputFiles('#photo', 'depth-motion-studio/assets/earthrise.jpg');
            await idle();
            await tab('Depth');
            await button('Invert');
            await button('Smooth');
            await button('Cutout');
            assert.equal(models.length, 0);
            if (process.env.DM_AI) {
                await click('#demo');
                await idle();
                await tab('Depth');
                for (const model of ['u2netp', 'modnet', 'depth']) {
                    await set('model', model);
                    await button('Run AI');
                    await idle();
                    console.log(model, await p.innerText('#notice'));
                }
                assert.equal(models.length, 3);
            }
            await p.setViewportSize({ width: 360, height: 780 });
            for (const key of ['Camera', 'Paint', 'Depth', 'Look', 'Export']) {
                await tab(key);
                assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), key);
            }
            assert.deepEqual(errors, []);
            console.log('Passed');
            await p.close();
        }
    } finally {
        await b.close();
    }
})();
