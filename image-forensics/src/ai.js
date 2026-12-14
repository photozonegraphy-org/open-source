'use strict';
function forensicsAI() {
    const models = [
        [
            'detectra-v1',
            43684258,
            '1414b9aafaa01a644ed706224973f09b53a1388282104409862df9893b1b962b',
            ['Camera-like', 'AI-like'],
        ],
        [
            'ai-image-detection-ONNX',
            87333629,
            '11a8189f453b9bd7f3bbb6527f8aa5a116e6b6559ca933951ed434abf6ac8d95',
            ['Real', 'Fake'],
        ],
        [
            'ai-source-detector-ONNX',
            86805440,
            'd4f79e8e6d76ae4a42e9bdebdd7321e746706060148136a2e52edf5121516226',
            ['Stable Diffusion', 'Midjourney', 'DALL·E', 'Real', 'Other AI'],
        ],
    ];
    let session, loaded;
    self.onmessage = async ({ data: { base, runtime, file, index } }) => {
        try {
            const [name, size, sha, labels] = models[index];
            const status = (s) => postMessage({ status: s });
            if (!self.ort) {
                status('Loading ONNX Runtime…');
                importScripts(runtime + 'ort.wasm.min.js');
                ort.env.wasm.numThreads = 1;
                ort.env.wasm.proxy = false;
                ort.env.wasm.wasmPaths = runtime;
            }
            if (loaded !== index) {
                if (session) {
                    await session.release();
                    session = null;
                    loaded = null;
                }
                status('Loading ' + name + '…');
                const res = await fetch(base + 'vendor/' + name + '.onnx', {
                    credentials: 'omit',
                    cache: 'force-cache',
                });
                if (!res.ok) throw Error('Model file unavailable. Please retry.');
                const bytes = new Uint8Array(size);
                let pos = 0;
                const reader = res.body.getReader();
                while (true) {
                    const { value, done } = await reader.read();
                    if (done) break;
                    if (pos + value.length > size) throw Error('Unexpected model size.');
                    bytes.set(value, pos);
                    pos += value.length;
                    status(
                        'Loading model · ' + (pos / 1e6).toFixed(1) + ' / ' + (size / 1e6).toFixed(1) + ' MB',
                    );
                }
                if (
                    pos !== size ||
                    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (v) =>
                        v.toString(16).padStart(2, '0'),
                    ).join('') !== sha
                )
                    throw Error('Model integrity check failed.');
                status('Preparing model on this device…');
                session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
                loaded = index;
            }
            status('Analyzing image on this device…');
            const image = await createImageBitmap(file),
                s = index ? 224 : 384,
                canvas = new OffscreenCanvas(s, s),
                p = canvas.getContext('2d');
            p.fillStyle = 'white';
            p.fillRect(0, 0, s, s);
            p.imageSmoothingQuality = 'high';
            if (index) p.drawImage(image, 0, 0, s, s);
            else {
                const side = (Math.min(image.width, image.height) * 384) / 440;
                p.drawImage(
                    image,
                    (image.width - side) / 2,
                    (image.height - side) / 2,
                    side,
                    side,
                    0,
                    0,
                    s,
                    s,
                );
            }
            image.close();
            const d = p.getImageData(0, 0, s, s).data,
                t = new Float32Array(3 * s * s),
                mean = index ? [0.5, 0.5, 0.5] : [0.485, 0.456, 0.406],
                std = index ? [0.5, 0.5, 0.5] : [0.229, 0.224, 0.225];
            for (let k = 0; k < 3; k++)
                for (let i = 0; i < s * s; i++) t[k * s * s + i] = (d[4 * i + k] / 255 - mean[k]) / std[k];
            const y = await session.run({
                [session.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, s, s]),
            });
            const logits = Array.from(y[session.outputNames[0]].data);
            if (logits.length !== (index ? labels.length : 1) || !logits.every(Number.isFinite))
                throw Error('Unexpected model output.');
            if (!index) logits.unshift(0);
            const max = Math.max(...logits),
                weights = logits.map((x) => Math.exp(x - max)),
                total = weights.reduce((a, b) => a + b, 0);
            postMessage({ name, index, labels, scores: weights.map((x) => x / total), sha });
        } catch (e) {
            postMessage({ error: e.message || 'This device could not run the selected model.' });
        }
    };
}
