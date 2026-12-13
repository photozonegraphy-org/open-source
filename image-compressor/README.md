# PhotoZone Graphy Image Compressor

[Open the standalone tool](https://opensource.photozonegraphy.com/image-compressor/) · [Use on PhotoZone Graphy](https://photozonegraphy.com/tools/imagecompressor)

Open index.html from a complete copy of this folder. No installation or build is required. For a loopback preview, run `node bin/serve.mjs` and visit http://127.0.0.1:43794/. Stop with Ctrl+C. Run `node --test tests/engine.cjs tests/metadata.cjs` to check the sizing and encoding logic with a deterministic test encoder.

## Workflow

1. Drop, paste or choose JPEG, PNG, WebP, BMP or GIF images. Animated sources produce a still frame.
2. Choose a preset or set JPEG, WebP or PNG output. Set quality or a per-file size ceiling in decimal KB, MB or percentage reduction. JPEG flattens transparency onto the selected background.
3. Crop each source individually. Rotation, flips, resize, color adjustments, sharpness and naming settings are shared. Fit within bounds preserves aspect ratio. Stretch explicitly overrides the supplied dimensions.
4. Choose Before, After or Split. Drag the comparison divider to inspect the result. Use Alt-drag to pan, scroll to zoom, or pinch and pan with two fingers. Compare formats encodes actual samples at the current output dimensions and configured quality. Selecting a sample switches to quality mode and releases the previous byte limit.
5. Download one result or generate a ZIP. Use {name} for the filename stem and {n} for a three-digit sequence. Duplicate ZIP names receive numeric suffixes. Check the status for skipped files.

Use Crop to drag corner handles or enter source-pixel coordinates. Custom ratios use width and height as proportions. Apply or cancel before switching tabs. Undo and Redo cover settings and applied crops for the active editing session and reset on file changes. Pan and zoom persist while changing quality or effects. Double-click an adjustment slider to reset it.

The encoder tests quality values up to your chosen ceiling. PNG has no quality slider. Allow smaller dimensions enables up to eight additional render passes. Unreachable targets produce an error. Re-encoding can increase file size. Browser codec support, filters and memory limits vary. Inputs and outputs are capped at 40 megapixels, output edges at 16,384 pixels and ZIP payloads at 256 MiB.

## Browser API

Load src/engine.js as a classic script in a browser with Canvas and createImageBitmap support.

```js
async function compressedPhoto(file) {
    const image = await createImageBitmap(file);
    try {
        const result = await PhotoZoneCompressor.compress(image, {
            format: 'webp', quality: 86, target: 200000, shrink: true,
            width: 1600, height: 1600, look: 'vivid'
        });
        return result.blob;
    } finally {
        image.close();
    }
}
```

compress accepts a decoded bitmap or canvas and returns a promise for {blob, width, height, quality, reduced}. Target is in bytes. Quality runs from 1 to 100 and is reported as null for PNG. Use signal for cancellation between passes. Pass crop as normalized [left, top, width, height] before rotation in degrees (0, 90, 180, 270). Other options include fit, upscale, flipX, flipY, background, brightness, contrast, saturation, hue, temperature, tint, exposure (tenths of an EV), fade and sharpness. The engine also exposes dimensions, render, looks and outputName.

## Privacy and licensing

The standalone app loads bundled files locally and has no telemetry. The hosted page loads resources from PhotoZone Graphy, including site navigation and account components. The compressor processes images in the browser. Saved custom presets use local storage where available. The Info panel reads supported JPEG, PNG and WebP EXIF fields in the first 256 KiB locally, including GPS when available. The compressor does not persist these tags. On the hosted site, Save to Cloud sends the compressed image and filename to PhotoZone Cloud on request. Canvas exports do not copy the original EXIF block. Original downloads retain source metadata. Review filenames and visible image content before sharing.

MIT. See [LICENSE](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
