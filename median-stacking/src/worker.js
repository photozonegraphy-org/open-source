'use strict';
function stackWorker() {
    const E = stackEngine(),
        canvas = (w, h) => new OffscreenCanvas(w, h),
        ctx = (c) => c.getContext('2d', { willReadFrequently: true });
    function place(p, f, w, h, top) {
        p.setTransform(1, 0, 0, 1, 0, 0);
        p.translate(w * (0.5 + f.x), h * (0.5 + f.y) - top);
        p.rotate((f.angle * Math.PI) / 180);
        p.scale(f.zoom / 100, f.zoom / 100);
        p.translate(-w / 2, -h / 2);
    }
    function stroke(p, s, w, h, top) {
        p.setTransform(1, 0, 0, 1, 0, -top);
        p.lineWidth = Math.max(1, s.size * Math.min(w, h));
        p.lineCap = 'round';
        p.lineJoin = 'round';
        p.beginPath();
        for (const [x, y] of s.points) p.lineTo(x * w, y * h);
        if (s.points.length === 1) p.lineTo(s.points[0][0] * w + 0.01, s.points[0][1] * h);
        p.stroke();
    }
    self.onmessage = async ({ data: { frames, w, h, job, o, strokes } }) => {
        const full = job === 'export',
            images = [];
        try {
            for (const f of frames) {
                const img = await createImageBitmap(f.file);
                images.push(img);
                if (f.ai) {
                    const c = canvas(f.ai.w, f.ai.h),
                        p = ctx(c),
                        m = p.createImageData(c.width, c.height);
                    for (let i = 0; i < f.ai.mask.length; i++) {
                        m.data[4 * i] = f.ai.mask[i];
                        m.data[4 * i + 3] = 255;
                    }
                    p.putImageData(m, 0, 0);
                    f.ai = c;
                }
            }
            if (job === 'align') {
                const c = canvas(w, h),
                    p = ctx(c);
                let ref;
                const shifts = [];
                for (let i = 0; i < images.length; i++) {
                    p.clearRect(0, 0, w, h);
                    p.drawImage(images[i], 0, 0, w, h);
                    const a = E.gray(p.getImageData(0, 0, w, h).data, w, h);
                    if (!i) ref = a;
                    else shifts.push(E.align(ref, a, o.search / 100));
                    postMessage({ progress: (i + 1) / images.length });
                }
                postMessage({ shifts });
                return;
            }
            const result = canvas(w, h),
                rp = ctx(result),
                step = Math.min(h, Math.max(8, Math.floor(6000000 / (w * images.length)))),
                tile = canvas(w, step),
                p = ctx(tile);
            const info = full ? null : new Uint8ClampedArray(w * h * 4),
                summary = {
                    unstable: 0,
                    empty: 0,
                    changed: 0,
                    excluded: 0,
                    histogram: Array(images.length + 1).fill(0),
                };
            for (let top = 0; top < h; top += step) {
                const rows = Math.min(h - top, step);
                const parts = frames.map((f, i) => {
                    p.resetTransform();
                    p.clearRect(0, 0, w, step);
                    place(p, f, w, h, top);
                    p.drawImage(images[i], 0, 0, w, h);
                    const pixels = p.getImageData(0, 0, w, rows).data;
                    let mask;
                    if (f.ai || strokes.length) {
                        mask = new Uint8Array(w * rows);
                        if (f.ai) {
                            p.resetTransform();
                            p.clearRect(0, 0, w, step);
                            place(p, f, w, h, top);
                            p.drawImage(f.ai, 0, 0, w, h);
                            const d = p.getImageData(0, 0, w, rows).data;
                            for (let j = 0; j < mask.length; j++)
                                if (d[4 * j] >= o.threshold * 2.55) mask[j] = 3;
                        }
                        if (strokes.length) {
                            p.resetTransform();
                            p.clearRect(0, 0, w, step);
                            for (const s of strokes) {
                                if (s.id !== f.id && s.type !== 'Use' && s.type !== 'Erase') continue;
                                p.strokeStyle =
                                    s.type === 'Erase'
                                        ? '#0000ff'
                                        : s.type === 'Use'
                                          ? s.id === f.id
                                              ? '#00ff00'
                                              : '#0000ff'
                                          : '#ff0000';
                                stroke(p, s, w, h, top);
                            }
                            const d = p.getImageData(0, 0, w, rows).data;
                            for (let j = 0; j < mask.length; j++)
                                if (d[j * 4 + 3] >= 128) {
                                    if (d[j * 4] > 127) mask[j] = 1;
                                    else if (d[j * 4 + 1] > 127) mask[j] = 2;
                                }
                        }
                    }
                    return { pixels, mask, light: f.light };
                });
                const r = E.combine(parts, o, !full);
                rp.putImageData(new ImageData(r.out, w, rows), 0, top);
                if (info) info.set(r.info, top * w * 4);
                for (const k of ['unstable', 'empty', 'changed', 'excluded']) summary[k] += r[k];
                r.histogram.forEach((v, i) => (summary.histogram[i] += v));
                postMessage({ progress: (top + rows) / h });
            }
            const bitmap = result.transferToImageBitmap();
            postMessage({ bitmap, info, summary }, info ? [bitmap, info.buffer] : [bitmap]);
        } catch (e) {
            postMessage({ error: e.message || 'Unable to process the stack. Try fewer or smaller photos.' });
        } finally {
            images.forEach((i) => i.close());
        }
    };
}
