// PhotoZone Graphy · MIT
async function codecThread(base) {
    let kit;
    self.onmessage = async ({ data: { bytes, format, encode, quality } }) => {
        try {
            if (!kit) {
                const module = await import(base + 'magick.mjs');
                await module.initializeImageMagick(new URL(base + 'magick.wasm'));
                const limits = module.ResourceLimits;
                limits.width = 16384n;
                limits.height = 16384n;
                limits.memory = 650000000n;
                limits.listLength = 128n;
                limits.disk = 0n;
                kit = module;
            }
            const { MagickReadSettings, ImageMagick, ColorSpace } = kit;
            function read(buf, fmt, handler) {
                const opts = new MagickReadSettings();
                opts.format = fmt;
                opts.frameCount = 1;
                return ImageMagick.read(buf, opts, (img) => {
                    if (!img.width || !img.height || img.width * img.height > 40000000)
                        throw Error('Image exceeds 40 MP.');
                    return handler(img);
                });
            }
            const decode = (img) => {
                img.autoOrient();
                if (img.colorSpace === ColorSpace.CMYK) img.colorSpace = ColorSpace.sRGB;
                const w = img.width,
                    h = img.height;
                const rgba = img.getPixels((p) => p.toByteArray(0, 0, w, h, 'RGBA'));
                if (!rgba || rgba.length !== 4 * w * h) throw Error('Could not read all image pixels.');
                return { w, h, rgba };
            };
            if (encode) {
                const output = read(bytes, 'PNG', (img) => {
                    img.strip();
                    if (['BMP', 'PCX', 'GIF', 'PGM', 'PPM'].includes(format)) img.hasAlpha = false;
                    if (['AVIF', 'JXL', 'JP2'].includes(format)) img.quality = quality;
                    return img.write(format, (b) => b.slice());
                });
                const info = read(output, format, (img) => {
                    if (img.format !== format) throw Error('The encoder returned an unexpected format.');
                    const w = img.width,
                        h = img.height;
                    if (w > 1100 || h > 800) img.resize(1100, 800);
                    return { w, h, proof: decode(img) };
                });
                postMessage({ ...info, output }, [output.buffer, info.proof.rgba.buffer]);
            } else {
                const info = read(bytes, format, decode);
                postMessage(info, [info.rgba.buffer]);
            }
        } catch (e) {
            postMessage({ error: e.message || 'Unsupported codec or invalid image data.' });
        }
    };
}
