'use strict';
function certificateAssistant() {
    self.onmessage = async ({ data: { root, prompt, groups } }) => {
        try {
            const runtime = new URL('../content-aware-fill/vendor/', root).href;
            postMessage({ status: 'Loading the design model…' });
            importScripts(runtime + 'ort.wasm.min.js');
            ort.env.wasm.numThreads = 1;
            ort.env.wasm.proxy = false;
            ort.env.wasm.wasmPaths = runtime;
            async function asset(file, hash) {
                const res = await fetch(root + 'vendor/' + file);
                if (!res.ok) throw Error('Could not load ' + file);
                const data = await res.arrayBuffer();
                const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (v) =>
                    v.toString(16).padStart(2, '0'),
                ).join('');
                if (digest !== hash) throw Error('Model integrity check failed.');
                return data;
            }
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
                    await asset(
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
                    for (let j = 0; j < ts.length; j++)
                        for (let k = 0; k < dims; k++) v[k] += result.data[(i * length + j) * dims + k];
                    const len = Math.hypot(...v);
                    return v.map((x) => x / len);
                });
            }
            const [target] = await embed([prompt]),
                texts = groups.flat(),
                features = [];
            for (let i = 0; i < texts.length; i += 12)
                features.push(...(await embed(texts.slice(i, i + 12))));
            let start = 0;
            const picks = groups.map((g) => {
                const scores = g.map(() => features[start++].reduce((sum, x, k) => sum + x * target[k], 0));
                return scores.indexOf(Math.max(...scores));
            });
            postMessage({ picks });
        } catch (e) {
            postMessage({ error: e.message || 'Design assistant could not start.' });
        }
    };
}
