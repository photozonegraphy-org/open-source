// PhotoZone Graphy | MIT
window.photoFaceWorker = function () {
    let session;
    self.onmessage = async ({ data: { runtime, url, pixels } }) => {
        try {
            if (!session) {
                importScripts(runtime + 'ort.wasm.min.js');
                ort.env.logLevel = 'error';
                ort.env.wasm.numThreads = 1;
                ort.env.wasm.proxy = false;
                ort.env.wasm.wasmPaths = runtime;
                const res = await fetch(url, { credentials: 'omit' });
                if (!res.ok) throw Error('Face model download failed.');
                session = await ort.InferenceSession.create(new Uint8Array(await res.arrayBuffer()), {
                    executionProviders: ['wasm'],
                    logSeverityLevel: 3,
                });
            }
            const n = 320 * 240,
                channels = new Float32Array(n * 3);
            for (let i = 0; i < n; i++)
                for (let c = 0; c < 3; c++) channels[i + c * n] = (pixels[i * 4 + c] - 127) / 128;
            const out = await session.run({
                [session.inputNames[0]]: new ort.Tensor('float32', channels, [1, 3, 240, 320]),
            });
            const boxes = out.boxes.data,
                scores = out.scores.data,
                found = [];
            for (let i = 0; i < scores.length / 2; i++) {
                const score = scores[i * 2 + 1];
                if (score < 0.78) continue;
                const [l, t, r, b] = boxes.subarray(4 * i, 4 * i + 4);
                if (b > t && r > l)
                    found.push({
                        x: (l + r) * 160,
                        y: (t + b) * 120,
                        w: (r - l) * 320,
                        h: (b - t) * 240,
                        score,
                    });
            }
            const faces = [];
            for (const a of found.sort((a, b) => b.score - a.score)) {
                if (
                    !faces.some(
                        (b) =>
                            Math.abs(b.x - a.x) < Math.max(a.w, b.w) * 0.55 &&
                            Math.abs(b.y - a.y) < Math.max(a.h, b.h) * 0.55,
                    )
                )
                    faces.push(a);
            }
            postMessage({ faces });
        } catch (e) {
            postMessage({ error: e.message || 'Face detection unavailable.' });
        }
    };
};
