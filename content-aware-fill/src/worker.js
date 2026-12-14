'use strict';
// Serialized with fillEngine into a classic worker for both hosting origins.
function fillWorker() {
    const E = fillEngine(),
        N = 512,
        P = N * N;
    let session;
    const step = (status, progress) => postMessage({ status, progress });
    async function load(base) {
        if (session) return;
        step('Starting the local inpainting engine', 0);
        importScripts(base + 'vendor/ort.wasm.min.js');
        ort.env.wasm.wasmPaths = base + 'vendor/';
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.proxy = false;
        const response = await fetch(base + 'vendor/lama_512_int8.onnx', {
            credentials: 'omit',
            cache: 'force-cache',
        });
        if (!response.ok) throw Error('Model unavailable. Try Texture or Smooth.');
        const size = 62074990;
        let bytes;
        if (response.body) {
            bytes = new Uint8Array(size);
            let cursor = 0;
            const reader = response.body.getReader();
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                if (cursor + value.length > size) throw Error('Unexpected model size.');
                bytes.set(value, cursor);
                cursor += value.length;
                step(
                    'Loading LaMa · ' + (cursor / 1e6).toFixed(1) + ' / 62.1 MB',
                    Math.round((cursor / size) * 100),
                );
            }
            if (cursor !== size) throw Error('Model download incomplete. Please retry.');
        } else bytes = new Uint8Array(await response.arrayBuffer());
        step('Preparing the model', 0);
        if (!crypto.subtle) throw Error('AI requires HTTPS or localhost.');
        const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (n) =>
            n.toString(16).padStart(2, '0'),
        ).join('');
        if (hash !== 'cab19978adc306622fe37ef60d4a52103b99c98141d499c2a2366a7ed1255dbe')
            throw Error('Inpainting model checksum mismatch.');
        session = await ort.InferenceSession.create(bytes, {
            executionProviders: ['wasm'],
            graphOptimizationLevel: 'all',
        });
    }
    function mirror(t, max) {
        const pos = ((t % (2 * max)) + 2 * max) % (2 * max);
        return pos < max ? pos : 2 * max - pos - 1;
    }
    async function inpaint(src, w, h, m, b, o, base) {
        await load(base);
        const side = Math.max(
            128,
            Math.ceil((Math.max(b.right - b.left + 1, b.bottom - b.top + 1) * o.context) / 100),
        );
        const origin = (a, z, max) =>
            Math.max(
                Math.min(0, max - side),
                Math.min(Math.max(0, max - side), Math.round((a + z + 1 - side) / 2)),
            );
        const left = origin(b.left, b.right, w),
            top = origin(b.top, b.bottom, h),
            stride = side / N;
        const tensor = new Float32Array(4 * P);
        step('Sampling the surrounding photo', 0);
        for (let y = 0; y < N; y++)
            for (let x = 0; x < N; x++) {
                const q = y * N + x;
                let count = 0,
                    masked = false;
                const y0 = Math.floor(y * stride),
                    y1 = Math.max(y0 + 1, Math.floor((y + 1) * stride));
                const x0 = Math.floor(x * stride),
                    x1 = Math.max(x0 + 1, Math.floor((x + 1) * stride));
                for (let j = y0; j < y1; j++)
                    for (let i = x0; i < x1; i++) {
                        const p = mirror(j + top, h) * w + mirror(i + left, w);
                        if (m[p] === 1) masked = true;
                        for (let k = 0; k < 3; k++) tensor[k * P + q] += src[p * 4 + k];
                        count++;
                    }
                if (masked) {
                    tensor[3 * P + q] = 1;
                    tensor[q] = tensor[q + P] = tensor[q + P * 2] = 0;
                } else for (let k = 0; k < 3; k++) tensor[k * P + q] /= 255 * count;
            }
        step('Reconstructing the selection on your device', 0);
        const output = await session.run({
            [session.inputNames[0]]: new ort.Tensor('float32', tensor, [1, 4, N, N]),
        });
        const pred = output[session.outputNames[0]].data;
        if (pred.length !== 3 * P) throw Error('Unexpected model output.');
        const out = src.slice();
        step('Blending at original resolution', 0);
        for (let y = b.top; y <= b.bottom; y++)
            for (let x = b.left; x <= b.right; x++) {
                const p = y * w + x;
                if (m[p] !== 1) continue;
                const ax = Math.max(0, Math.min(N - 1, (x - left + 0.5) / stride - 0.5)),
                    ay = Math.max(0, Math.min(N - 1, (y - top + 0.5) / stride - 0.5));
                const ix = Math.floor(ax),
                    iy = Math.floor(ay),
                    fx = ax - ix,
                    fy = ay - iy;
                const dx = ix < N - 1 ? 1 : 0,
                    dy = iy < N - 1 ? N : 0;
                for (let k = 0; k < 3; k++) {
                    const q = iy * N + ix + k * P;
                    const val =
                        (pred[q] * (1 - fx) + pred[q + dx] * fx) * (1 - fy) +
                        (pred[q + dy] * (1 - fx) + pred[q + dy + dx] * fx) * fy;
                    if (!Number.isFinite(val)) throw Error('Model returned invalid pixels.');
                    out[p * 4 + k] = val * 255;
                }
                out[p * 4 + 3] = 255;
            }
        return out;
    }
    self.onmessage = async ({ data: { src, w, h, m, o, base } }) => {
        try {
            step('Checking selection', 0);
            const box = E.check(m, w, h);
            let raw;
            if (o.method === 'AI') raw = await inpaint(src, w, h, m, box, o, base);
            else if (o.method === 'Texture') {
                step('Matching nearby texture', 0);
                raw = E.match(src, w, h, m, box, o.seed);
            } else if (o.method === 'Clone') raw = E.offset(src, w, h, m, box, o.dx, o.dy);
            else raw = E.smooth(src, w, h, m, box);
            const dist = E.distance(m, w, h, true);
            const matchMap = ['Texture', 'AI'].includes(o.method)
                ? E.harmonize(src, raw, m, w, h, box)
                : null;
            self.postMessage({ raw, dist, matchMap }, [raw.buffer, dist.buffer]);
        } catch (e) {
            self.postMessage({
                error: e.message || 'Inpainting failed. Try a smaller selection or another fill method.',
            });
        }
    };
}
