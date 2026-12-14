/*! PhotoZone Graphy | MIT. This function is serialized into a dedicated worker. */
window.photoZoneInference = function () {
    'use strict';
    let session, loaded;
    self.onmessage = async ({ data: { base, pixels, w, h, model } }) => {
        try {
            if (!self.ort) {
                self.postMessage({ status: 'Loading local AI runtime…' });
                importScripts(base + 'ort.wasm.min.js');
                ort.env.wasm.numThreads = 1;
                ort.env.wasm.proxy = false;
                ort.env.wasm.simd = true;
                ort.env.wasm.wasmPaths = base;
            }
            const portrait = model === 'modnet';
            if (!session || loaded !== model) {
                if (session) {
                    await session.release();
                    session = null;
                }
                self.postMessage({ status: portrait ? 'Loading portrait model…' : 'Loading general model…' });
                const response = await fetch(
                    new URL('../../bg-remover/vendor/' + model + '.onnx', base).href,
                    { credentials: 'omit' },
                );
                if (!response.ok) throw Error('Model download failed.');
                const file = await response.arrayBuffer();
                if (file.byteLength !== (portrait ? 6632188 : 4574861)) throw Error('Incomplete model file.');
                session = await ort.InferenceSession.create(new Uint8Array(file), {
                    executionProviders: ['wasm'],
                    graphOptimizationLevel: 'all',
                });
                loaded = model;
            }
            self.postMessage({ status: 'Finding the subject on this device…' });
            const n = w * h,
                input = new Float32Array(3 * n);
            const mean = portrait ? [0.5, 0.5, 0.5] : [0.485, 0.456, 0.406],
                std = portrait ? [0.5, 0.5, 0.5] : [0.229, 0.224, 0.225];
            let scale = 255;
            if (!portrait) {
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
            let lo = 1,
                hi = 0;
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
