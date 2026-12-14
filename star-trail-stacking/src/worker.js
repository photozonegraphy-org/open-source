'use strict';
function trailWorker() {
    const E = trailEngine(),
        C = (w, h) => new OffscreenCanvas(w, h),
        ctx = (c) => c.getContext('2d', { willReadFrequently: true });
    let session, stored;
    async function sky({ image, base, runtime, exposure }) {
        if (!session) {
            postMessage({ phase: 'Loading sky detector · 55 MB on first use' });
            importScripts(runtime + 'ort.wasm.min.js');
            ort.env.wasm.numThreads = 1;
            ort.env.wasm.proxy = false;
            ort.env.wasm.simd = true;
            ort.env.wasm.wasmPaths = runtime;
            const r = await fetch(base + 'vendor/skyseg-u8.onnx', {
                credentials: 'omit',
                cache: 'force-cache',
            });
            if (!r.ok) throw Error('Sky model unavailable. Use the horizon or brush.');
            const bytes = await r.arrayBuffer();
            const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) =>
                x.toString(16).padStart(2, '0'),
            ).join('');
            if (hash !== 'a0cd515e2895f3cb6b1f57efbade3415a3872efffc80ea5c7e55d4b80ecbc0c9')
                throw Error('Sky model integrity check failed.');
            session = await ort.InferenceSession.create(new Uint8Array(bytes), {
                executionProviders: ['wasm'],
            });
        }
        postMessage({ phase: 'Analyzing the horizon on this device…' });
        const n = 320 * 320,
            d = new Float32Array(n * 3),
            avg = [0.485, 0.456, 0.406],
            std = [0.229, 0.224, 0.225];
        for (let i = 0; i < n; i++)
            for (let j = 0; j < 3; j++)
                d[n * j + i] = (Math.min(1, (image[4 * i + j] * 2 ** exposure) / 255) - avg[j]) / std[j];
        const outputs = await session.run(
            { [session.inputNames[0]]: new ort.Tensor('float32', d, [1, 3, 320, 320]) },
            [session.outputNames[0]],
        );
        const mask = Uint8ClampedArray.from(outputs[session.outputNames[0]].data, (v) => 255 * v);
        postMessage({ mask }, [mask.buffer]);
    }
    function demo(w, h, num) {
        const c = C(w, h),
            p = ctx(c),
            scale = w / 1200;
        p.scale(scale, scale);
        let seed = 1307;
        const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
        const grad = p.createLinearGradient(0, 0, 0, 760);
        grad.addColorStop(0, '#04081c');
        grad.addColorStop(0.56, '#14244b');
        grad.addColorStop(0.83, '#514263');
        grad.addColorStop(1, '#d07955');
        p.fillStyle = grad;
        p.fillRect(0, 0, 1200, 800);
        for (let i = 0; i < 1300; i++) {
            const r = 15 + rand() * 920,
                a = rand() * Math.PI * 2 + num * 0.006,
                s = 0.35 + rand() ** 4 * 1.5;
            p.strokeStyle = ['#fff8dc', '#83c9ff', '#ffc895', '#c1d1ff', '#ffffff'][i % 5];
            p.globalAlpha = 0.18 + rand() * 0.81;
            p.lineWidth = s;
            p.beginPath();
            p.arc(432, 270, r, a, a + 0.0064);
            p.stroke();
        }
        p.globalAlpha = 1;
        for (let j = 0; j < 4; j++) {
            p.fillStyle = ['#35304c', '#211f36', '#13162b', '#090d18'][j];
            p.beginPath();
            p.moveTo(-1, 800);
            for (let x = -1; x <= 1202; x += 2)
                p.lineTo(
                    x,
                    534 +
                        j * 56 +
                        49 * Math.sin(x * 0.006 + j * 4) +
                        19 * Math.cos(x * 0.021 + j) +
                        5 * Math.sin(0.15 * x) +
                        rand() * 8,
                );
            p.lineTo(1202, 800);
            p.fill();
        }
        p.fillStyle = '#050912';
        for (let i = 0; i < 220; i++) {
            const x = rand() * 1200,
                y = 780 - Math.abs(x - 600) * 0.14,
                size = 20 + rand() ** 3 * (x > 900 ? 210 : 85);
            p.fillRect(x - size * 0.013, y - size, size * 0.026, 800 - y + size);
            for (let j = 0; j < 15; j++) {
                const t = j / 15,
                    b = y - size + size * 0.71 * t,
                    r = size * (0.025 + 0.12 * t);
                p.beginPath();
                p.moveTo(x, b);
                p.lineTo(x - r, b + size * 0.2);
                p.lineTo(x + r, b + size * 0.2);
                p.fill();
            }
        }
        return c;
    }
    async function decode(file, w, h) {
        if (file.demo !== undefined) return demo(w, h, file.demo);
        return createImageBitmap(file.blob, { imageOrientation: 'from-image' });
    }
    function maskFor(w, h, o, ai, strokes) {
        if (o.region === 'All pixels' && !strokes.length) return null;
        const c = C(w, h),
            p = ctx(c);
        if (o.region === 'AI sky' && ai) {
            const a = C(320, 320),
                q = ctx(a),
                d = q.createImageData(320, 320);
            for (let i = 0; i < ai.length; i++) {
                const f = Math.min(
                    1,
                    Math.max(0, (ai[i] / 2.55 - o.confidence + o.soft) / (2 * o.soft || 1)),
                );
                d.data[4 * i] = o.soft ? f * 255 : ai[i] / 2.55 >= o.confidence ? 255 : 0;
                d.data[4 * i + 3] = 255;
            }
            q.putImageData(d, 0, 0);
            p.drawImage(a, 0, 0, w, h);
        } else if (o.region === 'Horizon') {
            const y = (o.line * h) / 100,
                r = Math.max(0.5, (o.feather * h) / 100),
                grad = p.createLinearGradient(0, y - r, 0, y + r);
            grad.addColorStop(0, 'white');
            grad.addColorStop(1, 'black');
            p.fillStyle = grad;
            p.fillRect(0, 0, w, h);
        } else {
            p.fillStyle = o.region === 'Brush only' ? 'black' : 'white';
            p.fillRect(0, 0, w, h);
        }
        p.lineJoin = p.lineCap = 'round';
        for (const s of strokes) {
            p.strokeStyle = s.sky ? 'white' : 'black';
            p.lineWidth = s.size * Math.min(w, h);
            p.beginPath();
            for (const [x, y] of s.points) p.lineTo(x * w, y * h);
            if (s.points.length === 1) p.lineTo(s.points[0][0] * w + 0.01, s.points[0][1] * h);
            p.stroke();
        }
        const a = p.getImageData(0, 0, w, h).data,
            mask = new Uint8Array(w * h);
        for (let i = 0; i < mask.length; i++) mask[i] = a[4 * i];
        return mask;
    }
    self.onmessage = async ({ data: m }) => {
        try {
            if (m.job === 'sky') return await sky(m);
            const { w, h, files, darks, o, ai, strokes, full } = m;
            if (m.job === 'frame') {
                const image = await decode(m.file, w, h),
                    c = C(w, h);
                ctx(c).drawImage(image, 0, 0, w, h);
                image.close?.();
                const frame = c.transferToImageBitmap();
                postMessage({ frame }, [frame]);
                return;
            }
            let data = stored;
            if (m.job === 'stack' || !data) {
                const c = C(w, h),
                    p = ctx(c),
                    a = E.accumulate(w, h, o),
                    total = darks.length + files.length;
                let done = 0;
                async function pixels(f) {
                    const img = await decode(f, w, h);
                    try {
                        if (f.blob && (img.width !== m.W || img.height !== m.H))
                            throw Error('Dimensions differ. Expected ' + m.W + ' × ' + m.H + ' px.');
                        p.fillStyle = 'black';
                        p.fillRect(0, 0, w, h);
                        p.imageSmoothingQuality = 'high';
                        p.drawImage(img, 0, 0, w, h);
                        return p.getImageData(0, 0, w, h).data;
                    } finally {
                        img.close?.();
                    }
                }
                for (const f of darks) {
                    a.calibrate(await pixels(f));
                    postMessage({ progress: ++done / total, phase: 'Averaging dark frames' });
                }
                for (let i = 0; i < files.length; i++) {
                    const f = files[i];
                    let d;
                    try {
                        d = await pixels(f);
                    } catch (e) {
                        throw Error(f.name + ' · ' + e.message);
                    }
                    a.add(d, E.weight(i, files.length, o), f.hold);
                    done++;
                    postMessage({
                        progress: done / total,
                        phase: 'Stacking ' + (i + 1) + ' / ' + files.length,
                    });
                    if (!full && m.animate && (i === 0 || i % Math.ceil(files.length / 16) === 0)) {
                        const part = a.finish(true).peak;
                        postMessage({ part }, [part.buffer]);
                    }
                }
                data = a.finish();
                if (!full) stored = data;
            }
            const mask = maskFor(w, h, o, ai, strokes),
                result = E.process(data, w, h, mask, o);
            if (full) {
                const crop = E.crop(w, h, m.crop),
                    c = C(crop.width, crop.height);
                ctx(c).putImageData(new ImageData(result, w, h), -crop.x, -crop.y);
                const blob = await c.convertToBlob({ type: m.type, quality: o.quality / 100 });
                if (blob.type !== m.type)
                    throw Error('This browser cannot encode the selected format. Try PNG.');
                postMessage({ blob });
            } else {
                const before = data.ref.slice();
                postMessage({ result, mask, before }, [
                    result.buffer,
                    before.buffer,
                    ...(mask ? [mask.buffer] : []),
                ]);
            }
        } catch (e) {
            postMessage({ error: e.message || 'Could not finish this stack. Try smaller photos.' });
        }
    };
}
