# AI Background Remover

[Open editor](https://opensource.photozonegraphy.com/bg-remover/) · [PhotoZone website](https://photozonegraphy.com/tools/bg-remover)

Separate people and objects from a photo on your own device. Start with an AI mask or edit by hand. Keep the original file and download the result as a new image.

## Run locally

Download the entire bg-remover directory including vendor. With Node.js installed, run `node bin/serve.mjs` from this directory. Visit http://127.0.0.1:43798/ and press Ctrl+C in the terminal when finished. No build, package install, API key or Internet connection is required after download. Use HTTP on localhost or HTTPS for AI. Direct file URLs cannot fetch the model.

Use a recent browser with Canvas 2D, Web Workers, WebAssembly SIMD, createImageBitmap and CSS nesting. Canvas filters and clipboard writes depend on browser support. Test with `node --test tests/mask.cjs`.

## Editing

1. Open, drop or paste a photo. Use General for distinct objects and Portrait for people. Each AI run replaces the mask for the full original frame. Undo to recover the previous selection.
2. Paint to erase, hold Alt to restore, or choose Restore area. The wand finds connected colors. By color includes separate regions. Adjust tolerance before sampling. Use rectangles, ellipses, lasso or polygons to keep or remove regions. Enter applies a polygon and Escape cancels it.
3. Inspect a red overlay, black and white mask or split comparison. Refine soft edges with expansion, feathering and contrast. Export and reimport a grayscale mask with the same source frame. White keeps pixels. Alpha imports use opacity instead.
4. Adjust colors, add a shadow, outline or glow, replace the backdrop and crop. Shift-drag pans. Scroll or pinch to zoom. Animated glow previews export as stills.
5. Download the composition, a transparent cutout without the backdrop or rim, or a working-resolution mask. JPG fills transparent areas with white.

## Architecture and limits

- src/ai.js runs inference in a worker. The first AI request loads the selected model, ONNX Runtime and WASM from vendor (roughly 15–18 MB combined). General predicts a 320 × 320 mask. Portrait uses multiples of 32 up to 768 on its longest side. Subjects with translucent edges, hair or complex backgrounds may need manual fixes.
- src/mask.js exports colorMask, spread, smooth and bounds as window.PZMask or CommonJS. Color sampling uses RGBA bytes and a root mean square RGB distance. Other operations take a single-channel byte array, width and height. Bounds returns [x,y,width,height] or null.
- src/render.js composites the original photo at export. The editable mask uses at most 1,440 px on its longest edge and replacement photos use at most 2,400 px. Zoom cannot recover detail absent from the mask. Inputs are limited to 64 MiB, 32 MP and 16,384 px per side. Large exports can pause the interface or exceed available device memory. Reduce output size on smaller devices.
- src/app.js coordinates preview caching, pointer input, up to 30 undo steps and six recent AI masks with their source files in memory. Clear or reload to discard them. No server inference, analytics or persistent photo store in this standalone edition. The browser may cache software and weights. The website loads shared site services and offers a separate Save to Cloud action for the rendered file.

## Hosting

Serve the whole folder unchanged. Use application/wasm for .wasm and serve .onnx as binary data. Cross-origin website integration requires CORS on static assets including models, WASM and fonts. Allow the worker blob, runtime script, model fetch and WebAssembly in any content security policy. Publish the static files before switching the website HTML.

Editor code is [MIT licensed](LICENSE). Keep [third-party notices](THIRD_PARTY_NOTICES.md) and bundled licenses when redistributing.
