# Photo Redactor

[Standalone editor](https://opensource.photozonegraphy.com/photo-redactor/) · [PhotoZone website](https://photozonegraphy.com/tools/photo-redactor)

![Example train ticket with a name and a code covered](preview.png)

Open a still JPEG, PNG or WebP, drop a file or paste a screenshot. The sample ticket uses fictional details. Opening another image or clearing the editor discards the current edit. One image at a time, up to 40 MiB, 32 MP, 12,000 pixels per side and 200 masks. Device memory limits may be lower.

- Draw boxes, ovals and solid brush strokes. Select a mask to move it, change its color or duplicate it. Drag the corners of boxes and ovals to resize or type exact pixel values.
- Use Add box and the mask list for keyboard editing. Focus the canvas and use the arrows to move, Shift for ten pixels and Delete to remove. Ctrl or Command + Z undoes a change. Add Shift to redo. Ctrl or Command + wheel zooms around the pointer. Use Pan for close inspection.
- Find faces uses a local detector on the whole frame and optionally four overlapping tiles. The margin applies to new detections. Detection can miss faces or cover the wrong area. Check every result. Cover other identifying features and any text manually.
- Review export decodes the actual file for inspection. PNG is lossless. JPEG and WebP use the browser encoder and may introduce artifacts. Transparent areas are composited over white. Check each edge at full size before sharing.

## Processing and limits

The editor draws a full-size raster copy. Boxes use solid integer pixel bounds. Curves are rendered in separate tiles and fractional coverage becomes opaque before compositing. Previews while editing can differ at edges. The new file omits original EXIF and uses a generic name. Check what remains visible, including reflections or identifying surroundings. Keep the original private.

The editor has no upload or persistent project storage. The website includes normal PhotoZone site scripts. Local originals, clipboard contents and downloads remain on your device.

## Setup and tests

Serve the repository root over HTTPS or localhost. Use the normal JavaScript and WASM MIME types. For cross-origin hosting, allow public asset CORS and blob workers. Keep the sibling paths below. Run `node engine.test.cjs` to test geometry. Run `node browser.cjs` with Chrome and playwright-core installed. Set RR_SITE to the absolute website HTML path to include that edition. Browser tests intercept requests locally, stub external site scripts and use piexif and the repository's development portrait as fixtures.

## Code and dependencies

- PhotoZone editor code and the fictional sample use the [MIT license](LICENSE). Shared [styles](../luminosity-masks/studio.css), [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt), [image header reader](../photo-delivery-checker/engine.js) and [face worker](../passport-photo/src/face.js) load alongside the editor.
- Only Find faces requests the [Ultra-Light-Fast-Generic-Face-Detector](../passport-photo/vendor/face.onnx) by linzai, about 1.3 MB ([MIT](../passport-photo/vendor/face-LICENSE.txt)), and ONNX Runtime Web from bg-remover/vendor, about 11 MB ([MIT](../bg-remover/vendor/ort-LICENSE.txt), [notices](../bg-remover/vendor/ort-ThirdPartyNotices.txt)). Browser caching may retain these assets.
