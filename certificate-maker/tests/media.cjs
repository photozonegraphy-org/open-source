const { chromium } = require('playwright-core'),
    assert = require('node:assert/strict'),
    fs = require('node:fs');
(async () => {
    const b = await chromium.launch({ channel: 'chrome' });
    try {
        const p = await b.newPage();
        await p.goto('http://127.0.0.1:' + (process.env.CERT_PORT || 43829) + '/certificate-maker/');
        await p.waitForSelector('#drawing svg');
        await p.addScriptTag({ url: '/csv-to-pdf/vendor/pdfkit.standalone.js' });
        await p.addScriptTag({ url: '/qr-generator/vendor/jsQR.js' });
        const out = await p.evaluate(async () => {
            const R = certificateRender('/certificate-maker/'),
                list = [],
                docs = [R.pdf(false), R.pdf(true)],
                logo = R.canvas(60, 60);
            logo.getContext('2d').fillRect(17, 17, 26, 26);
            for (let i = 0; i < 4; i++) {
                const q = CertDesign.qr(600, 600, 1080);
                Object.assign(q, {
                    qrGradient: i !== 0,
                    qrRound: i * 10,
                    qrAngle: 30 * i,
                    qrEnd: '#00685b',
                    qrEye: '#24103a',
                    qrSolid: i === 2,
                    qrPaper: '#fbfbff',
                    clearLogo: i === 3,
                });
                if (i > 1) q.logo = 'mark';
                const scene = await R.build(
                    {
                        mw: 90,
                        mh: 90,
                        items: [q],
                        assets: { mark: logo.toDataURL() },
                        paper: '#f6f9fd',
                        link: 'https://example.org/verify/{code}',
                    },
                    { code: '201634502' + i },
                );
                const c = R.raster(scene, 240),
                    data = c.getContext('2d').getImageData(0, 0, c.width, c.height),
                    a = jsQR(data.data, c.width, c.height)?.data;
                const svg = R.svg(scene),
                    im = new Image();
                im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
                await im.decode();
                c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
                const b = jsQR(
                    c.getContext('2d').getImageData(0, 0, c.width, c.height).data,
                    c.width,
                    c.height,
                )?.data;
                list.push([a, b, scene.items[0].paths.length]);
                for (const doc of docs) doc.add(scene);
            }
            return {
                list,
                files: await Promise.all(
                    docs.map(async (d) => Array.from(new Uint8Array(await (await d.finish()).arrayBuffer()))),
                ),
            };
        });
        const urls = Array.from({ length: 4 }, (_, i) => 'https://example.org/verify/201634502' + i);
        assert.deepEqual(
            out.list,
            urls.map((url, i) => [url, url, i === 2 ? 3 : 2]),
        );
        for (const i of [0, 1]) {
            const bytes = Buffer.from(out.files[i]).toString('base64');
            assert.deepEqual(
                await p.evaluate(async (b) => {
                    const lib = await import('/certificate-maker/vendor/pdf.min.mjs');
                    lib.GlobalWorkerOptions.workerSrc = '/certificate-maker/vendor/pdf.worker.min.mjs';
                    const file = await lib.getDocument({
                        data: Uint8Array.from(atob(b), (c) => c.charCodeAt(0)),
                    }).promise;
                    const out = [];
                    for (let j = 1; j <= file.numPages; j++) {
                        const page = await file.getPage(j),
                            viewport = page.getViewport({ scale: 3 }),
                            c = document.createElement('canvas'),
                            ctx = c.getContext('2d');
                        c.width = viewport.width;
                        c.height = viewport.height;
                        await page.render({ canvasContext: ctx, viewport }).promise;
                        out.push(
                            jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data,
                        );
                    }
                    return out;
                }, bytes),
                urls,
            );
        }
        console.log('16 styled QR scans passed across raster, SVG, RGB and CMYK PDF');
        if (process.env.CERT_VOICE_WAV) {
            const samples = fs.readFileSync(process.env.CERT_VOICE_WAV).toString('base64');
            await p.waitForSelector('#drawing svg');
            await p.evaluate(async (b64) => {
                const ctx = new AudioContext();
                const wav = await ctx.decodeAudioData(
                    Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer,
                );
                Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
                    value: async () => {
                        await ctx.resume();
                        const a = ctx.createMediaStreamDestination();
                        for (let time of [1, 6 + wav.duration]) {
                            const s = ctx.createBufferSource();
                            s.buffer = wav;
                            const gain = ctx.createGain();
                            gain.gain.value = time === 1 ? 1 : 0.025;
                            s.connect(gain);
                            gain.connect(a);
                            s.start(ctx.currentTime + time);
                        }
                        return a.stream;
                    },
                });
            }, samples);
            const layers = await p.locator('#drawing [data-item]').count();
            await p.getByRole('button', { name: 'Speak', exact: true }).click();
            await p.waitForFunction(
                (layers) => document.querySelectorAll('#drawing [data-item]').length === layers + 2,
                layers,
                { timeout: 120000 },
            );
            assert.ok(await p.locator('#busy').isHidden());
            assert.ok(await p.locator('.voiceMeter').isVisible());
            await p.keyboard.press('Escape');
            assert.ok(await p.locator('.voiceMeter').isHidden());
            console.log('Continuous English voice and stop passed');
        }
    } finally {
        await b.close();
    }
})();
