'use strict';
function depthInference() {
    self.onmessage = async ({ data: { root, model, w, h, pixels, mirror } }) => {
        try {
            const status = (status) => postMessage({ status }),
                v3 = model === 'base',
                v2 = model === 'fast' || model === 'full',
                portrait = model === 'portrait',
                runtime = new URL('../content-aware-fill/vendor/', root).href;
            status('Starting CPU runtime…');
            importScripts(runtime + 'ort.wasm.min.js');
            ort.env.wasm.numThreads = 1;
            ort.env.wasm.proxy = false;
            ort.env.wasm.wasmPaths = runtime;
            const source =
                'https://huggingface.co/onnx-community/depth-anything-v3-base/resolve/c56b234c94b459a116d5dc782edf4f2db5889276/onnx/model.onnx';
            async function fetchFile([path, size, hash]) {
                const r = await fetch(new URL(path, root), {
                    credentials: 'omit',
                    referrerPolicy: 'no-referrer',
                });
                if (!r.ok) throw Error('Could not download model (' + r.status + '). Try another model.');
                const bytes = new Uint8Array(size),
                    reader = r.body.getReader();
                let n = 0,
                    last = -1;
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    bytes.set(value, n);
                    n += value.length;
                    if (n >> 20 !== last) {
                        last = n >> 20;
                        status('Loading ' + (n / 1e6).toFixed(1) + ' / ' + (size / 1e6).toFixed(1) + ' MB');
                    }
                }
                status('Checking model integrity…');
                if (
                    n !== size ||
                    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) =>
                        x.toString(16).padStart(2, '0'),
                    ).join('') !== hash
                )
                    throw Error('Incomplete or damaged model. Please try again.');
                return bytes;
            }
            let file = await fetchFile(
                {
                    fast: [
                        '../depth-motion-studio/vendor/depth.onnx',
                        27258801,
                        'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d',
                    ],
                    full: [
                        'vendor/full.onnx',
                        99060839,
                        'afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c',
                    ],
                    base: [
                        source,
                        646912,
                        'd9e7775d8b0340ce9416cfdb4356651ef72abab75eb1485f0aeefa352d78255c',
                    ],
                    portrait: [
                        '../bg-remover/vendor/modnet.onnx',
                        6632188,
                        '92e49898c3e05a6d7a944fc67a8cb87c4aad754ffb6ebd949528c7d1105fee3a',
                    ],
                    subject: [
                        '../bg-remover/vendor/u2netp.onnx',
                        4574861,
                        '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8',
                    ],
                }[model],
            );
            const opts = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
            if (v3)
                opts.externalData = [
                    {
                        path: 'model.onnx_data',
                        data: await fetchFile([
                            source + '_data',
                            412068352,
                            '09de4dcff3fefe48b04fedbf146151f3339e6115416a72bf9b36dee3aafd03bd',
                        ]),
                    },
                ];
            status('Preparing the network…');
            const session = await ort.InferenceSession.create(file, opts);
            file = null;
            delete opts.externalData;
            let scale = 255;
            if (model === 'subject') {
                scale = 1;
                for (let i = 0; i < pixels.length; i += 4)
                    scale = Math.max(scale, pixels[i], pixels[i + 1], pixels[i + 2]);
            }
            const n = w * h,
                input = new Float32Array(n * 3),
                mean = portrait ? [0.5, 0.5, 0.5] : [0.485, 0.456, 0.406],
                std = portrait ? [0.5, 0.5, 0.5] : [0.229, 0.224, 0.225],
                passes = (v2 || v3) && mirror ? 2 : 1,
                d = new Float32Array(n);
            for (let pass = 0; pass < passes; pass++) {
                status('Estimating on device · pass ' + (pass + 1) + ' of ' + passes);
                for (let i = 0; i < n; i++)
                    for (let c = 0; c < 3; c++)
                        input[c * n + i] =
                            (pixels[4 * (pass ? i + w - 1 - 2 * (i % w) : i) + c] / scale - mean[c]) / std[c];
                const name = session.outputNames[0],
                    o = (
                        await session.run(
                            {
                                [session.inputNames[0]]: new ort.Tensor(
                                    'float32',
                                    input,
                                    v3 ? [1, 1, 3, h, w] : [1, 3, h, w],
                                ),
                            },
                            [name],
                        )
                    )[name];
                if (o.data.length !== n) throw Error('Unexpected depth dimensions.');
                let lo = Infinity,
                    hi = -Infinity;
                const a = o.data;
                for (let i = 0; i < n; i++) {
                    if (v3) a[i] = 1 / Math.max(1e-5, a[i]);
                    lo = Math.min(lo, a[i]);
                    hi = Math.max(hi, a[i]);
                }
                if (!Number.isFinite(hi - lo) || hi - lo < 1e-7)
                    throw Error('No distinct depth found. Try a different model.');
                if (portrait) {
                    lo = 0;
                    hi = 1;
                }
                for (let i = 0; i < n; i++)
                    d[pass ? i + w - 1 - 2 * (i % w) : i] +=
                        Math.min(1, Math.max(0, (a[i] - lo) / (hi - lo))) / passes;
            }
            postMessage({ d, w, h }, [d.buffer]);
        } catch (e) {
            postMessage({ error: String(e.message || e).slice(0, 190) });
        }
    };
}
