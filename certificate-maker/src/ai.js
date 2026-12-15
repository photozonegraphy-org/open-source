'use strict';
function certificateAssistant() {
    self.onmessage = async ({ data: { root, prompt, groups, neighbors = false, engine = 'mini' } }) => {
        try {
            const runtime = new URL('../content-aware-fill/vendor/', root).href;
            postMessage({ status: 'Loading the design model…' });
            importScripts(runtime + 'ort.wasm.min.js');
            ort.env.wasm.numThreads = 1;
            ort.env.wasm.proxy = false;
            ort.env.wasm.wasmPaths = runtime;
            async function asset(file, hash) {
                const remote = file.startsWith('https:'),
                    url = remote ? file : root + 'vendor/' + file;
                let cache;
                try {
                    cache = await caches.open('pz-cert-weights-v1');
                } catch {}
                const cached = await cache?.match(url);
                const res =
                    cached || (await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }));
                if (!res.ok) throw Error('Could not load ' + file);
                let data;
                if (remote && !cached) {
                    const arr = new Uint8Array(spec[3]),
                        reader = res.body.getReader();
                    let offset = 0,
                        last = -1;
                    while (true) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        arr.set(value, offset);
                        offset += value.length;
                        if (offset >> 20 !== last) {
                            last = offset >> 20;
                            postMessage({
                                status:
                                    'Downloading ' +
                                    (offset / 1e6).toFixed(1) +
                                    ' / ' +
                                    (arr.length / 1e6).toFixed(1) +
                                    ' MB',
                            });
                        }
                    }
                    data = arr.buffer;
                } else data = await res.arrayBuffer();
                const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (v) =>
                    v.toString(16).padStart(2, '0'),
                ).join('');
                if (digest !== hash) {
                    await cache?.delete(url);
                    throw Error('Model integrity check failed. Retry to download a fresh copy.');
                }
                if (!cached && cache && file !== 'vocab.txt')
                    try {
                        await cache.put(url, new Response(data));
                    } catch {}
                return data;
            }
            const spec = {
                small: [
                    'ea104dacec62c0de699686887e3f920caeb4f3e3',
                    'model.onnx',
                    '828e1496d7fabb79cfa4dcd84fa38625c0d3d21da474a00f08db0f559940cf35',
                    133093490,
                ],
                base: [
                    '4d6cd88e18e51a5e020c2c305726d76ada9c03cf',
                    'model_quantized.onnx',
                    'c9729cc84cbd0e9fecc759505d2be65916c9fe05222d7ea26c65fcb3382af38d',
                    110083337,
                ],
                large: [
                    'dfeef6070b90658e1b391a6940efdb0925c1de6f',
                    'model_quantized.onnx',
                    '4842b56e233be1cc74770f57f63b1ebb6cf357cca3dd73fcdec35c019f8a5d6e',
                    336983162,
                ],
            }[engine];
            const vocab = new Map(
                new TextDecoder()
                    .decode(
                        await asset(
                            'vocab.txt',
                            '07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3',
                        ),
                    )
                    .split(/\r?\n/)
                    .map((w, i) => [w, i]),
            );
            function tokenize(str) {
                const out = [101];
                for (const word of str
                    .toLowerCase()
                    .normalize('NFD')
                    .replace(/\p{M}/gu, '')
                    .match(/[\p{L}\p{N}]+|[^\p{L}\p{N}\s]/gu) || []) {
                    let start = 0,
                        t = [];
                    while (start < word.length) {
                        let end = word.length,
                            id;
                        for (; end > start; end--) {
                            id = vocab.get((start ? '##' : '') + word.slice(start, end));
                            if (id !== undefined) break;
                        }
                        if (end === start) {
                            t = [100];
                            break;
                        }
                        t.push(id);
                        start = end;
                    }
                    out.push(...t);
                }
                return [...out.slice(0, 95), 102];
            }
            const model = await ort.InferenceSession.create(
                new Uint8Array(
                    spec
                        ? await asset(
                              'https://huggingface.co/Xenova/bge-' +
                                  engine +
                                  '-en-v1.5/resolve/' +
                                  spec[0] +
                                  '/onnx/' +
                                  spec[1],
                              spec[2],
                          )
                        : await asset(
                              'minilm.onnx',
                              '759c3cd2b7fe7e93933ad23c4c9181b7396442a2ed746ec7c1d46192c469c46e',
                          ),
                ),
                { executionProviders: ['wasm'] },
            );
            postMessage({ status: 'Matching the brief to layouts, typography and colors…' });
            async function embed(texts) {
                const tokens = texts.map(tokenize),
                    length = Math.max(...tokens.map((t) => t.length)),
                    shape = [tokens.length, length],
                    feeds = {};
                for (const name of model.inputNames) {
                    const data = new BigInt64Array(length * tokens.length);
                    tokens.forEach((ts, i) =>
                        ts.forEach(
                            (t, j) =>
                                (data[i * length + j] = BigInt(
                                    name === 'input_ids' ? t : name === 'attention_mask' ? 1 : 0,
                                )),
                        ),
                    );
                    feeds[name] = new ort.Tensor('int64', data, shape);
                }
                const result = (await model.run(feeds))[model.outputNames[0]],
                    dims = result.dims.at(-1);
                return tokens.map((ts, i) => {
                    let v = new Float32Array(dims);
                    for (let j = 0; j < (spec ? 1 : ts.length); j++)
                        for (let k = 0; k < dims; k++) v[k] += result.data[(i * length + j) * dims + k];
                    const len = Math.hypot(...v);
                    if (!len || !Number.isFinite(len)) throw Error('No usable embedding. Try another model.');
                    return v.map((x) => x / len);
                });
            }
            const [target] = await embed([prompt]),
                texts = groups.flat(),
                features = [];
            for (let i = 0; i < texts.length; i += 8) {
                postMessage({ status: 'Comparing design options · ' + i + ' / ' + texts.length });
                features.push(...(await embed(texts.slice(i, i + 8))));
            }
            let start = 0;
            const ranks = groups.map((g) => {
                const scores = g.map(() => features[start++].reduce((sum, x, k) => sum + x * target[k], 0));
                return scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
            });
            let graph;
            if (neighbors) {
                graph = features.map((v, i) =>
                    features
                        .map((u, k) => {
                            let dot = 0;
                            for (let a = 0; a < v.length; a++) dot += v[a] * u[a];
                            return { k, dot };
                        })
                        .filter((r) => r.k !== i)
                        .sort((a, b) => b.dot - a.dot)
                        .slice(0, 32)
                        .map((r) => r.k),
                );
            }
            postMessage({ graph, picks: ranks.map((r) => r[0]), ranks });
        } catch (e) {
            postMessage({ error: e.message || 'Design assistant could not start.' });
        }
    };
}

function certificateWriter() {
    let writer;
    self.onmessage = async ({ data: { prompt, root } }) => {
        try {
            const vendor = root + 'vendor/';
            const { pipeline, env } = await import(vendor + 'transformers.min.js');
            env.allowLocalModels = false;
            env.useBrowserCache = false;
            let store;
            try {
                store = await caches.open('pz-writer-v1');
            } catch {}
            if (store) {
                env.useCustomCache = true;
                env.customCache = {
                    match: (u) => store.match(u),
                    put: async (u, r) => {
                        try {
                            await store.put(u, r);
                        } catch {}
                    },
                };
            }
            env.backends.onnx.wasm.wasmPaths = vendor;
            env.backends.onnx.wasm.numThreads = 1;
            let last = -1;
            writer ??= await pipeline('text-generation', 'onnx-community/Qwen2.5-0.5B-Instruct', {
                revision: '22942cb7d7ba4cc81bb4673549ca4d4614469b5e',
                device: 'wasm',
                dtype: 'q8',
                progress_callback: (e) => {
                    if (e.status === 'progress' && e.total > 1e8 && Math.floor(e.progress) !== last) {
                        last = Math.floor(e.progress);
                        postMessage({ status: 'Downloading Qwen · ' + last + '%' });
                    }
                },
            });
            postMessage({ status: 'Planning your edits on this device…' });
            const answer = await writer(
                [
                    {
                        role: 'system',
                        content:
                            'Convert the user request into concise English certificate editor commands. Output only commands separated by semicolons. Do not invent missing details. Examples: "Put a crimson disk in the upper right and make the recipient Mei Lin" -> add red circle top right; change name to "Mei Lin". "I want a blue page and a gold winner cup at the bottom" -> set background to blue; add gold trophy bottom center. "Write Well done above everything" -> add text "Well done" top center. "Group the heading, recipient and border" -> select heading and main text and borders; group selection. "Remove the verification QR" -> remove the QR. "Keep my artwork but remove all text and write a new heading Day One" -> remove all text; change title to "Day One". Never delete, clear, hide or remove unless explicitly requested. Preserve quoted wording and names exactly. Other valid commands: make all text except name navy; move heading down 3 mm; change issuer to "North Hall"; change title to "Award"; change course to "Math"; rotate it 20 degrees; set opacity to 60%; add QR bottom right; move it to top left; apply shadow; make it bigger. Use short commands, no explanation.',
                    },
                    { role: 'user', content: prompt },
                ],
                { max_new_tokens: 110, do_sample: false, return_full_text: false },
            );
            const result = answer[0].generated_text;
            postMessage({ plan: typeof result === 'string' ? result : result.at(-1).content });
        } catch (e) {
            postMessage({ error: e.message || 'Cannot load text model.' });
        }
    };
}

function certificateSpeech() {
    let asr;
    self.onmessage = async ({ data: { root, model, samples } }) => {
        try {
            const vendor = root + 'vendor/';
            const { pipeline, env } = await import(vendor + 'transformers.min.js');
            env.allowLocalModels = false;
            env.backends.onnx.wasm.wasmPaths = vendor;
            env.backends.onnx.wasm.numThreads = 1;
            env.useBrowserCache = false;
            try {
                const cache = await caches.open('pz-speech-v1');
                env.useCustomCache = true;
                env.customCache = {
                    match: (u) => cache.match(u),
                    put: async (u, r) => {
                        try {
                            await cache.put(u, r);
                        } catch {}
                    },
                };
            } catch {}
            const revision =
                model === 'tiny'
                    ? '794207fec2761281fe63a23a94b7e9f53a4efbc1'
                    : '51eefc0af78b103839eda9e7e4f4186acc6517fe';
            asr ??= await pipeline(
                'automatic-speech-recognition',
                'onnx-community/whisper-' + model + '.en',
                {
                    revision,
                    device: 'wasm',
                    dtype: 'q8',
                    progress_callback: (e) => {
                        if (e.status === 'progress' && e.total > 1e6)
                            postMessage({
                                status: 'Loading English speech model · ' + Math.floor(e.progress) + '%',
                            });
                    },
                },
            );
            if (!samples) {
                postMessage({ ready: true });
                return;
            }
            const result = await asr(samples, { max_new_tokens: 100, do_sample: false });
            postMessage({ text: result.text.trim() });
        } catch (e) {
            postMessage({ error: e.message || 'Voice recognition failed.' });
        }
    };
}
