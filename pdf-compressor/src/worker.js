/*! PhotoZone Graphy PDF Compressor | MIT */
window.pdfOptimizerWorker = function () {
    'use strict';
    let input, scan, lib;
    const name = (k) => lib.PDFName.of(k),
        key = (d, k) => d.lookup(name(k)),
        is = (x, k) => x === name(k);
    const progress = (text) => self.postMessage({ progress: text });
    async function load(data) {
        const doc = await lib.PDFDocument.load(data, { updateMetadata: false, throwOnInvalidObject: true });
        if (doc.isEncrypted || doc.context.trailerInfo.Encrypt)
            throw Error('Encrypted PDF. Open an unlocked copy instead.');
        if (!doc.getPageCount()) throw Error('This PDF has no pages.');
        return doc;
    }
    function inspect(doc) {
        const entries = doc.context.enumerateIndirectObjects();
        let images = 0,
            imageBytes = 0,
            forms = 0;
        for (const [, o] of entries) {
            const d = o instanceof lib.PDFDict ? o : o.dict;
            if (!d) continue;
            if (d.has(name('ByteRange')) || is(key(d, 'Type'), 'Sig') || is(key(d, 'FT'), 'Sig'))
                throw Error(
                    'Signature or signature field detected. Rewriting can invalidate a signature. Use an unsigned copy.',
                );
            if (is(key(d, 'Subtype'), 'Widget')) forms++;
            if (o instanceof lib.PDFRawStream && is(key(d, 'Subtype'), 'Image')) {
                images++;
                imageBytes += o.getContentsSize();
            }
        }
        return { images, imageBytes, forms, pages: doc.getPageCount() };
    }
    function filters(d) {
        const f = key(d, 'Filter');
        if (f instanceof lib.PDFArray)
            return Array.from({ length: f.size() }, (_, i) => String(f.lookup(i))).join(' ');
        return f ? String(f) : '';
    }
    async function inflate(bytes) {
        if (typeof DecompressionStream === 'undefined') return null;
        const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
        const chunks = [];
        let size = 0;
        try {
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                size += value.length;
                if (size > 48 * 1024 * 1024) {
                    await reader.cancel();
                    return null;
                }
                chunks.push(value);
            }
            const out = new Uint8Array(size);
            let offset = 0;
            for (const chunk of chunks) {
                out.set(chunk, offset);
                offset += chunk.length;
            }
            return out;
        } catch {
            return null;
        }
    }
    async function unpack(obj) {
        let bytes = obj.contents,
            filter = filters(obj.dict);
        if (filter.startsWith('/ASCII85Decode') && !obj.dict.has(name('DecodeParms'))) {
            const d = obj.dict.clone();
            d.set(name('Filter'), name('ASCII85Decode'));
            bytes = lib.decodePDFRawStream(lib.PDFRawStream.of(d, bytes)).decode();
            filter = filter.slice(14).trim();
        }
        if (filter === '/FlateDecode') return { bytes: await inflate(bytes), filter: '' };
        return { bytes, filter };
    }
    async function optimizeImage(stream, opts, payload) {
        const d = stream.dict;
        const width = Number(key(d, 'Width')),
            height = Number(key(d, 'Height')),
            space = String(key(d, 'ColorSpace'));
        if (
            !Number.isInteger(width) ||
            !Number.isInteger(height) ||
            width < 2 ||
            height < 2 ||
            width * height > 16000000 ||
            Math.max(width, height) > 16384 ||
            Math.max(width, height) < opts.minimum ||
            Number(key(d, 'BitsPerComponent')) !== 8 ||
            !['/DeviceRGB', '/DeviceGray'].includes(space)
        )
            return;
        if (
            ['Mask', 'SMask', 'ImageMask', 'Decode', 'DecodeParms', 'Alternates', 'SMaskInData', 'F'].some(
                (k) => d.has(name(k)),
            )
        )
            return;
        const { bytes, filter } = payload;
        if (!bytes || !['', '/DCTDecode'].includes(filter)) return;
        const scale = Math.min(1, opts.edge / Math.max(width, height));
        const w = Math.max(1, Math.round(width * scale)),
            h = Math.max(1, Math.round(height * scale));
        const canvas = new OffscreenCanvas(w, h),
            ctx = canvas.getContext('2d', { alpha: false });
        ctx.imageSmoothingQuality = 'high';
        if (filter === '/DCTDecode') {
            const image = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }), {
                imageOrientation: 'none',
                colorSpaceConversion: 'none',
            });
            try {
                if (image.width !== width || image.height !== height) return;
                ctx.drawImage(image, 0, 0, w, h);
            } finally {
                image.close();
            }
        } else {
            const channels = space === '/DeviceGray' ? 1 : 3;
            if (bytes.length !== width * height * channels) return;
            const full = scale < 1 ? new OffscreenCanvas(width, height) : canvas;
            const context = full.getContext('2d'),
                pixels = context.createImageData(width, height);
            for (let i = 0, p = 0; i < bytes.length; i += channels, p += 4) {
                pixels.data[p] = bytes[i];
                pixels.data[p + 1] = bytes[i + (channels === 3 ? 1 : 0)];
                pixels.data[p + 2] = bytes[i + channels - 1];
                pixels.data[p + 3] = 255;
            }
            context.putImageData(pixels, 0, 0);
            if (scale < 1) {
                ctx.drawImage(full, 0, 0, w, h);
                full.width = 1;
            }
        }
        const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality: opts.quality / 100 });
        canvas.width = 1;
        if (jpeg.type !== 'image/jpeg' || jpeg.size >= stream.getContentsSize()) return;
        const dict = d.clone();
        dict.set(name('Filter'), name('DCTDecode'));
        dict.set(name('ColorSpace'), name('DeviceRGB'));
        dict.set(name('Width'), lib.PDFNumber.of(w));
        dict.set(name('Height'), lib.PDFNumber.of(h));
        return lib.PDFRawStream.of(dict, new Uint8Array(await jpeg.arrayBuffer()));
    }
    // Keep every object referenced by the document catalog or trailer. Discard obsolete revisions.
    function prune(ctx) {
        const refs = new Set(),
            seen = new Set(),
            todo = Object.values(ctx.trailerInfo);
        while (todo.length) {
            const obj = todo.pop();
            if (!obj || seen.has(obj)) continue;
            seen.add(obj);
            if (obj instanceof lib.PDFRef) {
                refs.add(obj);
                todo.push(ctx.lookup(obj));
            } else if (obj instanceof lib.PDFDict) {
                for (const v of obj.values()) todo.push(v);
            } else if (obj instanceof lib.PDFArray) {
                for (let i = 0; i < obj.size(); i++) todo.push(obj.get(i));
            } else if (obj instanceof lib.PDFStream) todo.push(obj.dict);
        }
        for (const [ref] of ctx.enumerateIndirectObjects()) if (!refs.has(ref)) ctx.delete(ref);
    }
    async function compact(opts) {
        const pdf = await load(input),
            ctx = pdf.context;
        if (opts.strip) {
            ctx.trailerInfo.Info = undefined;
            pdf.catalog.delete(name('Metadata'));
        }
        prune(ctx);
        const entries = ctx.enumerateIndirectObjects();
        let changed = 0,
            packed = 0,
            skipped = 0;
        for (let i = 0; i < entries.length; i++) {
            const [ref, obj] = entries[i];
            if (!(obj instanceof lib.PDFRawStream)) continue;
            const d = obj.dict,
                isImage = is(key(d, 'Subtype'), 'Image');
            if (d.has(name('F')) || is(key(d, 'Type'), 'Metadata') || obj.contents.length < 64) continue;
            if (i % 12 === 0) progress('Optimizing object ' + (i + 1) + ' of ' + entries.length);
            try {
                const f = filters(d);
                if (
                    ![
                        '',
                        '/FlateDecode',
                        '/DCTDecode',
                        '/ASCII85Decode /DCTDecode',
                        '/ASCII85Decode /FlateDecode',
                        '/ASCII85Decode',
                    ].includes(f)
                )
                    continue;
                if (f === '/DCTDecode' && opts.mode === 'lossless') continue;
                const raw = await unpack(obj);
                if (!raw.bytes) continue;
                let best = obj;
                if (!raw.filter && opts.repack) {
                    const zipped = fflate.zlibSync(raw.bytes, { level: 9 });
                    if (zipped.length + 18 < best.contents.length) {
                        const dict = d.clone();
                        dict.set(name('Filter'), name('FlateDecode'));
                        best = lib.PDFRawStream.of(dict, zipped);
                    }
                } else if (
                    raw.filter === '/DCTDecode' &&
                    f !== raw.filter &&
                    raw.bytes.length < best.contents.length
                ) {
                    const dict = d.clone();
                    dict.set(name('Filter'), name('DCTDecode'));
                    best = lib.PDFRawStream.of(dict, raw.bytes);
                }
                if (isImage && opts.mode === 'smart') {
                    const image = await optimizeImage(obj, opts, raw);
                    if (image && image.contents.length < best.contents.length) {
                        best = image;
                        changed++;
                    } else skipped++;
                }
                if (best !== obj) {
                    ctx.assign(ref, best);
                    packed++;
                }
            } catch {
                if (isImage) skipped++;
            }
        }
        return { bytes: await save(pdf), changed, packed, skipped };
    }
    async function save(pdf) {
        const data = await pdf.save({
            useObjectStreams: true,
            addDefaultPage: false,
            updateFieldAppearances: false,
            objectsPerTick: 250,
        });
        const reopened = await load(data);
        if (reopened.getPageCount() !== pdf.getPageCount()) throw Error('Page count changed during export.');
        return data;
    }
    function monochrome(page, bytes, w, h, size) {
        const ctx = scan.context;
        const image = ctx.flateStream(bytes, {
            Type: 'XObject',
            Subtype: 'Image',
            Width: w,
            Height: h,
            ColorSpace: 'DeviceGray',
            BitsPerComponent: 1,
        });
        const imageRef = ctx.register(image);
        const tag = page.node.newXObject('Scan', imageRef);
        const stream = ctx.flateStream('q ' + size[0] + ' 0 0 ' + size[1] + ' 0 0 cm ' + tag + ' Do Q');
        page.node.addContentStream(ctx.register(stream));
    }
    async function run(msg) {
        if (msg.op === 'initialize') {
            importScripts(msg.base + 'pdf-lib.min.js', msg.base + 'fflate.min.js');
            lib = self.PDFLib;
            input = msg.input;
            return inspect(await load(input));
        }
        if (msg.op === 'compact') return compact(msg.options);
        if (msg.op === 'begin') {
            scan = await lib.PDFDocument.create({ updateMetadata: false });
            return {};
        }
        if (msg.op === 'page') {
            const { bytes, size, w, h, binary } = msg,
                page = scan.addPage(size);
            if (binary) monochrome(page, bytes, w, h, size);
            else page.drawImage(await scan.embedJpg(bytes), { x: 0, y: 0, width: size[0], height: size[1] });
            return {};
        }
        if (msg.op === 'finish') {
            const bytes = await save(scan);
            scan = null;
            return { bytes };
        }
        throw Error('Unknown PDF operation');
    }
    self.onmessage = async ({ data }) => {
        try {
            const result = await run(data);
            self.postMessage({ result }, result.bytes ? [result.bytes.buffer] : []);
        } catch (e) {
            self.postMessage({
                error: /encrypt|password/i.test(e.message)
                    ? 'Encrypted PDF. Choose an unlocked copy.'
                    : e.message,
            });
        }
    };
};
