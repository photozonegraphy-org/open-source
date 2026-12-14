'use strict';
function forensicWorker() {
    const E = forensicEngine(),
        C = (w, h) => new OffscreenCanvas(w, h),
        ctx = (c) => c.getContext('2d', { willReadFrequently: true });
    const status = (message) => postMessage({ status: message });
    function heat(d, i, v, palette) {
        const x = E.clamp(v);
        if (palette === 'Heat') {
            d[i] = E.clamp(x * 3 - 85);
            d[i + 1] = E.clamp(x * 3 - 310);
            d[i + 2] = E.clamp(255 - Math.abs(x * 3 - 190)) + E.clamp(x * 3 - 575);
        } else if (palette === 'Cyan') {
            d[i] = x * 0.24;
            d[i + 1] = x;
            d[i + 2] = x;
        } else d[i] = d[i + 1] = d[i + 2] = x;
        d[i + 3] = 255;
    }
    function hashes(image) {
        const sample = (w, h) => {
            const c = C(w, h),
                p = ctx(c);
            p.fillStyle = 'white';
            p.fillRect(0, 0, w, h);
            p.imageSmoothingQuality = 'high';
            p.drawImage(image, 0, 0, w, h);
            const data = p.getImageData(0, 0, w, h).data;
            return Array.from({ length: w * h }, (_, i) => E.gray(data, 4 * i));
        };
        return E.hashes(sample(32, 32), sample(8, 8), sample(9, 8));
    }
    async function info(file) {
        const bytes = await file.arrayBuffer(),
            d = new Uint8Array(bytes),
            jpeg = E.jpeg(d);
        const hash = async (b) =>
            Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (x) =>
                x.toString(16).padStart(2, '0'),
            ).join('');
        const sha = await hash(bytes);
        if (jpeg) {
            jpeg.quality = E.quality(jpeg.tables.find((t) => t.id === 0)?.values || []);
            if (jpeg.tables.length)
                jpeg.quantHash = await hash(new TextEncoder().encode(JSON.stringify(jpeg.tables)));
            if (jpeg.huffman.length)
                jpeg.huffmanHash = await hash(
                    await new Blob(
                        jpeg.huffman.map((b) => d.subarray(b.offset, b.offset + b.length)),
                    ).arrayBuffer(),
                );
        }
        let tags = {},
            warning = '';
        try {
            tags = await self.ExifReader.load(bytes, {
                expanded: true,
                includeUnknown: true,
                computed: true,
                async: true,
            });
        } catch {
            warning = 'Metadata was absent or unreadable. The parser cannot decode every vendor tag.';
        }
        const rows = [];
        function display(v) {
            if (v == null) return '';
            if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return '[' + v.byteLength + ' bytes]';
            if (Array.isArray(v) && v.length > 512) return '[' + v.length + ' values]';
            try {
                return (typeof v === 'object' ? JSON.stringify(v) : String(v)).slice(0, 32768);
            } catch {
                return '[Complex field]';
            }
        }
        for (const [group, fields] of Object.entries(tags)) {
            if (!fields || typeof fields !== 'object') continue;
            for (const [key, t] of Object.entries(fields)) {
                if (
                    (group === 'thumbnail' && ['image', 'base64'].includes(key)) ||
                    (!t && t !== 0 && t !== false)
                )
                    continue;
                const raw = display(t?.value ?? t),
                    value = display(t?.description) || raw;
                if (value.trim()) rows.push({ group, key, value, raw });
            }
        }
        const thumb = tags.thumbnail?.image;
        const photo = await createImageBitmap(file);
        try {
            return {
                file: file.name,
                bytes: file.size,
                type: file.type,
                w: photo.width,
                h: photo.height,
                sha,
                jpeg,
                rows,
                warning,
                thumb: thumb ? new Blob([thumb], { type: 'image/jpeg' }) : null,
                hashes: hashes(photo),
            };
        } finally {
            photo.close();
        }
    }
    self.onmessage = async ({ data: { file, reference, mode, o, r, base, previousSweep } }) => {
        try {
            if (mode === 'info') {
                importScripts(base + 'vendor/exif-reader.js');
                postMessage({ info: await info(file) });
                return;
            }
            let image = await createImageBitmap(file);
            const w = image.width,
                h = image.height,
                N = w * h,
                c = C(w, h),
                p = ctx(c);
            p.drawImage(image, 0, 0);
            image.close();
            if (mode === 'ELA' || mode === 'Ghosts') {
                p.globalCompositeOperation = 'destination-over';
                p.fillStyle = 'white';
                p.fillRect(0, 0, w, h);
                p.globalCompositeOperation = 'source-over';
            }
            const src = p.getImageData(0, 0, w, h).data,
                output = p.createImageData(w, h),
                out = output.data,
                metrics = {},
                details = {};
            const luminance = () => {
                const d = new Float32Array(N);
                for (let i = 0; i < N; i++) d[i] = E.gray(src, 4 * i);
                return d;
            };
            async function recompress(q) {
                const blob = await c.convertToBlob({ type: 'image/jpeg', quality: q / 100 });
                if (blob.type !== 'image/jpeg') throw Error('JPEG encoding is unavailable in this browser.');
                const decoded = await createImageBitmap(blob),
                    t = C(w, h),
                    tc = ctx(t);
                tc.drawImage(decoded, 0, 0);
                decoded.close();
                const pixels = tc.getImageData(0, 0, w, h).data;
                t.width = t.height = 1;
                return pixels;
            }
            if (['ELA', 'Difference', 'Ghosts'].includes(mode)) {
                let b;
                if (mode === 'Difference') {
                    if (!reference) throw Error('Open a reference photograph to compare pixels.');
                    const ref = await createImageBitmap(reference);
                    if ((ref.width !== w || ref.height !== h) && !o.fit) {
                        ref.close();
                        throw Error('Dimensions differ. Enable rescaling for a visual comparison.');
                    }
                    metrics['Reference geometry'] =
                        ref.width === w && ref.height === h ? 'Native dimensions' : 'Rescaled to match';
                    const t = C(w, h),
                        tc = ctx(t);
                    tc.drawImage(ref, 0, 0, w, h);
                    ref.close();
                    b = tc.getImageData(0, 0, w, h).data;
                } else if (mode === 'Ghosts') {
                    const sweep = previousSweep || [];
                    let best = Infinity;
                    if (!previousSweep)
                        for (let q = o.low; q <= o.high; q += o.step) {
                            status('Testing JPEG quality ' + q + ' / ' + o.high);
                            const pixels = await recompress(q),
                                local = E.diff(src, pixels, w, r, 0, false),
                                global = E.diff(src, pixels, w, { x: 0, y: 0, w, h }, 0, false);
                            sweep.push({ quality: q, region: local.mse, whole: global.mse });
                        }
                    for (const item of sweep) {
                        if (item.region < best) {
                            best = item.region;
                            details.best = item.quality;
                        }
                    }
                    if (sweep.length < 3) throw Error('Choose a range with at least three quality levels.');
                    details.sweep = sweep;
                    const chosen = o.pick || details.best;
                    metrics['Lowest tested error'] = 'Q ' + details.best;
                    metrics['Displayed map'] = 'Q ' + chosen;
                    details.minima = sweep
                        .filter(
                            (s, i) =>
                                i &&
                                i < sweep.length - 1 &&
                                s.region < sweep[i - 1].region &&
                                s.region < sweep[i + 1].region,
                        )
                        .map((s) => s.quality);
                    metrics['Interior minima'] = details.minima.join(', ') || 'None';
                    b = await recompress(chosen);
                } else {
                    b = await recompress(o.quality);
                    metrics['JPEG re-encode'] = 'Q ' + o.quality;
                }
                const diff = E.diff(src, b, w, r, o.threshold, mode === 'Difference');
                details.diff = diff;
                metrics['RGB mean error'] = diff.mae.toFixed(3);
                metrics['RGB PSNR'] = diff.psnr === null ? 'Identical RGB' : diff.psnr.toFixed(2) + ' dB';
                metrics['Pixels over threshold'] =
                    diff.changed.toLocaleString() + ' / ' + diff.total.toLocaleString();
                metrics['Largest difference'] = diff.max;
                const values = mode === 'Ghosts' ? new Float32Array(N) : null;
                for (let i = 0; i < N; i++) {
                    const j = i * 4,
                        dr = Math.abs(src[j] - b[j]),
                        dg = Math.abs(src[j + 1] - b[j + 1]),
                        db = Math.abs(src[j + 2] - b[j + 2]),
                        da = Math.abs(src[j + 3] - b[j + 3]);
                    if (values) values[i] = (dr * dr + dg * dg + db * db) / 3;
                    else if (o.palette === 'RGB') {
                        out[j] = Math.max(dr, da) > o.threshold ? Math.max(dr, da) * o.gain : 0;
                        out[j + 1] = Math.max(dg, da) > o.threshold ? Math.max(dg, da) * o.gain : 0;
                        out[j + 2] = Math.max(db, da) > o.threshold ? Math.max(db, da) * o.gain : 0;
                        out[j + 3] = 255;
                    } else {
                        const delta = Math.max(dr, dg, db, da);
                        heat(out, j, delta > o.threshold ? delta * o.gain : 0, o.palette);
                    }
                }
                if (values) {
                    const blur = E.meanBox(values, w, h, o.radius);
                    for (let i = 0; i < N; i++) heat(out, i * 4, Math.sqrt(blur[i]) * o.gain, o.palette);
                }
            } else if (mode === 'Clones') {
                status('Matching textured blocks…');
                const result = E.clones(src, w, h, r, o);
                details.clones = result;
                metrics['Candidate shifts'] = result.hits.length;
                metrics['Anchor spacing'] = result.step + ' px';
                metrics['Search caps reached'] = result.capped ? 'Yes · refine region' : 'No';
                p.fillStyle = 'rgba(6,14,28,.27)';
                p.fillRect(0, 0, w, h);
                result.hits.forEach(({ dx, dy, blocks }, i) => {
                    p.fillStyle = i % 2 ? '#fe6f6a88' : '#00e6c577';
                    for (const [x, y] of blocks) {
                        p.fillRect(x, y, o.block, o.block);
                        p.fillRect(x + dx, y + dy, o.block, o.block);
                    }
                    const [x, y] = blocks[blocks.length >> 1];
                    p.strokeStyle = '#fff69e';
                    p.lineWidth = Math.max(1, w / 1100);
                    p.beginPath();
                    p.moveTo(x, y);
                    p.lineTo(x + dx, y + dy);
                    p.stroke();
                });
            } else {
                const lum = luminance();
                if (mode === 'Noise' || mode === 'Resampling' || mode === 'Edges') {
                    const residual = new Float32Array(N);
                    for (let y = 1; y < h - 1; y++)
                        for (let x = 1; x < w - 1; x++) {
                            const i = y * w + x;
                            const v =
                                mode === 'Edges'
                                    ? Math.hypot(lum[i + 1] - lum[i - 1], lum[i + w] - lum[i - w]) / 2
                                    : lum[i] - (lum[i - 1] + lum[i + 1] + lum[i - w] + lum[i + w]) / 4;
                            residual[i] = v * v;
                        }
                    const local = E.meanBox(residual, w, h, o.radius);
                    let sum = 0;
                    for (let i = 0; i < N; i++) {
                        const v = Math.sqrt(local[i]);
                        heat(out, i * 4, v * o.gain, o.palette);
                        if (i % w >= r.x && i % w < r.x + r.w && i >= r.y * w && i < (r.y + r.h) * w)
                            sum += residual[i];
                    }
                    metrics['Regional RMS'] = Math.sqrt(sum / (r.w * r.h)).toFixed(3);
                    if (mode === 'Resampling') {
                        const a = (details.periods = E.resample(lum, w, h, r));
                        for (const k of ['rows', 'columns'])
                            metrics['Strongest ' + k] = a[k].length
                                ? a[k][0].lag + ' px · r ' + a[k][0].score.toFixed(3)
                                : 'No measurable period';
                    }
                } else if (mode === 'Lighting') {
                    const smooth = E.meanBox(lum, w, h, o.radius);
                    let gl = 0,
                        min = 255,
                        max = 0;
                    for (let i = 0; i < N; i++) {
                        const x = i % w,
                            y = (i / w) | 0;
                        const t = smooth[i];
                        if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) {
                            gl += t;
                            min = Math.min(min, t);
                            max = Math.max(max, t);
                        }
                        if (o.relief) {
                            const dx =
                                    smooth[Math.min(w - 1, x + 1) + y * w] -
                                    smooth[Math.max(0, x - 1) + y * w],
                                dy =
                                    smooth[x + Math.min(h - 1, y + 1) * w] -
                                    smooth[x + Math.max(0, y - 1) * w];
                            heat(
                                out,
                                4 * i,
                                128 +
                                    o.gain *
                                        (dx * Math.cos((o.angle * Math.PI) / 180) +
                                            dy * Math.sin((o.angle * Math.PI) / 180)),
                                o.palette,
                            );
                        } else heat(out, i * 4, t, o.palette);
                    }
                    metrics['Mean luminance'] = (gl / (r.w * r.h)).toFixed(2);
                    metrics['Range'] = min.toFixed(1) + ' – ' + max.toFixed(1);
                } else if (mode === 'Channels') {
                    for (let i = 0; i < N; i++) {
                        const j = i * 4,
                            v = {
                                Red: src[j],
                                Green: src[j + 1],
                                Blue: src[j + 2],
                                Alpha: src[j + 3],
                                Luma: lum[i],
                                Cb: 128 + (src[j + 2] - lum[i]) * 0.54,
                                Cr: 128 + (src[j] - lum[i]) * 0.635,
                            }[o.channel];
                        heat(out, j, o.plane === 8 ? v : ((Math.round(v) >> o.plane) & 1) * 255, o.palette);
                    }
                    metrics.Channel = o.channel;
                    metrics['Bit plane'] = o.plane === 8 ? 'All' : o.plane;
                } else if (mode === 'Blocks') {
                    let grid = 0,
                        rest = 0,
                        g = 0,
                        b = 0;
                    for (let i = 0; i < N; i++) {
                        const x = i % w,
                            y = (i / w) | 0,
                            dx = x ? Math.abs(lum[i] - lum[i - 1]) : 0,
                            dy = y ? Math.abs(lum[i] - lum[i - w]) : 0;
                        const vx = x > 0 && x % 8 === o.phase,
                            vy = y > 0 && y % 8 === o.phase;
                        if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) {
                            if (x) {
                                if (vx) {
                                    grid += dx;
                                    g++;
                                } else {
                                    rest += dx;
                                    b++;
                                }
                            }
                            if (y) {
                                if (vy) {
                                    grid += dy;
                                    g++;
                                } else {
                                    rest += dy;
                                    b++;
                                }
                            }
                        }
                        heat(out, 4 * i, Math.max(vx ? dx : 0, vy ? dy : 0) * o.gain, o.palette);
                    }
                    metrics['Grid edge mean'] = g ? (grid / g).toFixed(2) : '—';
                    metrics['Other edges'] = b ? (rest / b).toFixed(2) : '—';
                }
            }
            if (mode !== 'Clones') p.putImageData(output, 0, 0);
            const bitmap = c.transferToImageBitmap();
            postMessage({ bitmap, metrics, details }, [bitmap]);
        } catch (e) {
            postMessage({ error: e.message || 'Could not analyze this file.' });
        }
    };
}
