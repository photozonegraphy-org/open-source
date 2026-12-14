/*! PhotoZone Graphy | MIT. This function is serialized into a dedicated worker. */
window.depthWorker = function () {
    'use strict';
    let session, loaded;
    self.onmessage = async ({ data: { base, root, pixels, w, h, model } }) => {
        try {
            if (!self.ort) {
                self.postMessage({ status: 'Loading local AI runtime…' });
                importScripts(base + 'ort.wasm.min.js');
                ort.env.wasm.numThreads = 1;
                ort.env.wasm.proxy = false;
                ort.env.wasm.simd = true;
                ort.env.wasm.wasmPaths = base;
            }
            const depth = model === 'depth';
            const portrait = model === 'modnet';
            if (!session || loaded !== model) {
                if (session) {
                    await session.release();
                    session = null;
                }
                self.postMessage({
                    status: depth
                        ? 'Loading depth model…'
                        : portrait
                          ? 'Loading portrait model…'
                          : 'Loading general model…',
                });
                const response = await fetch(
                    (depth ? root + 'vendor/' : root + '../bg-remover/vendor/') + model + '.onnx',
                    { credentials: 'omit' },
                );
                if (!response.ok) throw Error('Model download failed.');
                const file = await response.arrayBuffer();
                if (file.byteLength !== (depth ? 27258801 : portrait ? 6632188 : 4574861))
                    throw Error('Incomplete model file.');
                const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', file)), (x) =>
                    x.toString(16).padStart(2, '0'),
                ).join('');
                if (
                    digest !==
                    {
                        depth: 'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d',
                        modnet: '92e49898c3e05a6d7a944fc67a8cb87c4aad754ffb6ebd949528c7d1105fee3a',
                        u2netp: '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8',
                    }[model]
                )
                    throw Error('Model integrity check failed.');
                session = await ort.InferenceSession.create(new Uint8Array(file), {
                    executionProviders: ['wasm'],
                    graphOptimizationLevel: 'all',
                });
                loaded = model;
            }
            self.postMessage({ status: 'Analyzing the photograph on this device…' });
            const n = w * h,
                input = new Float32Array(3 * n);
            const mean = portrait ? [0.5, 0.5, 0.5] : [0.485, 0.456, 0.406],
                std = portrait ? [0.5, 0.5, 0.5] : [0.229, 0.224, 0.225];
            let scale = 255;
            if (!portrait && !depth) {
                scale = 1;
                for (let p = 0; p < pixels.length; p += 4)
                    scale = Math.max(scale, pixels[p], pixels[p + 1], pixels[p + 2]);
            }
            for (let i = 0; i < n; i++)
                for (let c = 0; c < 3; c++) input[c * n + i] = (pixels[4 * i + c] / scale - mean[c]) / std[c];
            const outputs = await session.run(
                { [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, h, w]) },
                [session.outputNames[0]],
            );
            const tensor = outputs[session.outputNames[0]],
                raw = tensor.data;
            let lo = Infinity,
                hi = -Infinity;
            for (const v of raw) {
                lo = Math.min(lo, v);
                hi = Math.max(hi, v);
            }
            if (!Number.isFinite(hi) || hi - lo < 0.001)
                throw Error('No distinct subject found. Try the other model or manual selection.');
            if (portrait) {
                lo = 0;
                hi = 1;
            }
            const mask = new Uint8ClampedArray(raw.length);
            for (let i = 0; i < raw.length; i++) mask[i] = (255 * (raw[i] - lo)) / (hi - lo);
            self.postMessage({ mask, w: tensor.dims.at(-1), h: tensor.dims.at(-2) }, [mask.buffer]);
        } catch (e) {
            self.postMessage({ error: e.message || 'The model could not run.' });
        }
    };
};
