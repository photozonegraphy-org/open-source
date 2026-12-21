# AI Depth Type Studio

[Open the standalone editor](https://opensource.photozonegraphy.com/ai-depth-type/) · [Website edition](https://photozonegraphy.com/tools/ai-depth-type)

Place lettering between parts of a photograph. A title can sit behind a mountain ridge, inside a product silhouette or in front of the whole scene.

![Moraine Lake with a title behind the peaks](preview.png)

## Make a cover

1. Drop, paste or open a still JPEG, WebP or PNG. Edit the title and drag it into place. Click blank space to reposition the active layer. Arrow keys move one original pixel, Shift moves ten. Turn off Snap to center for free placement.
2. Pick a method under AI models. Estimate depth for scenery. For portraits or products, select a subject model and click Isolate subject. Model runs and imported depth maps switch the selected text to the corresponding placement. All layers that use the same map share later corrections.
3. Use Type to adjust the cut. A higher Back to front setting lets more letters through a foreground. Edge softness controls the transition. Inside subject shows the complementary region. Reorder text with Raise and Lower. The highest numbered layer draws last.
4. To adjust a depth edge by hand, choose Mask and copy the current depth cut to the shared subject mask. This replaces the previous subject mask. Paint foreground and erase background. Choose Finish to inspect the lettering. Undo restores earlier masks and text settings up to 24 steps.
5. Download the composite or use Export for just the lettering on a transparent PNG. Either export uses visible layers regardless of the current comparison or map view. Save a copy before opening another photo or leaving. There is no persistent project storage.

## Local processing

The [inference worker](../depth-map-generator/src/ai.js) uses ONNX Runtime Web on the device. Model downloads start on request. Approximate weights are [Depth Anything V2 Small Quick](../depth-motion-studio/vendor/depth.onnx) 27.3 MB, [Float](../depth-map-generator/vendor/full.onnx) 99.1 MB, [U²-NetP](../bg-remover/vendor/u2netp.onnx) 4.6 MB for objects and [MODNet](../bg-remover/vendor/modnet.onnx) 6.6 MB for people. The runtime is about 12 MB. Optional mirrored analysis averages two passes. The website includes standard site analytics and navigation. Only Save to Cloud sends the rendered poster to PhotoZone Cloud. The standalone page loads code, fonts and example assets from this repository.

## Rendering and limits

- Up to 8 text layers, each with 220 UTF-16 code units. Seven styles and 21 font choices. Type size is relative to the shorter photo edge. Script coverage depends on the font subset. Browsers can substitute system glyphs. Letter spacing needs canvas letterSpacing support.
- [The engine](engine.js) measures type in a fixed coordinate system, tests pointer hits in rotated layer bounds and computes per-pixel foreground coverage. It uses the depth distribution under the initial text box to suggest a cut. Dragging keeps the chosen plane fixed. Depth is relative and estimates may miss fine hair, transparent materials and small branches.
- PNG, JPEG and WebP inputs up to 40 MiB, 24 MP, 10,000 pixels per side and 20:1 aspect ratio. Browser memory can limit large exports. JPEG flattens transparency on white. The preview uses up to 1,280 pixels. Text is rendered again at export dimensions. Reduced exports never upscale the photo.
- Maps use a maximum long edge of 960 pixels. Downloaded maps are 8-bit grayscale PNG. Imported depth uses the browser-decoded red channel, white near, with a 1.5% aspect ratio tolerance. Feathering works in map values, not spatial pixels.

## Self-hosting and tests

Serve the repository root on localhost or HTTPS and open /ai-depth-type/. Keep the [decoder](../shared/photo-input.js), [styles](../luminosity-masks/studio.css), [UI font](../focus-stacking/assets/manrope-latin-wght-normal.woff2), [typefaces](../watermark/fonts/), [runtime](../content-aware-fill/vendor/), worker, model and example paths intact. Allow WebAssembly and blob workers. The website wrapper needs cross-origin access to these static assets.

Run `node engine.test.cjs` here. For browser tests provide playwright-core and Chrome, then run `node browser.cjs`. Set CHROME_CHANNEL to msedge for Edge. The test streams the largest model over loopback and serves remaining files from the checkout. PO_PORTRAIT enables a portrait test with a local photo. PO_SITE points to the website HTML to test its interface with mocked Cloud storage. PO_OUT optionally selects an existing folder for test exports.

## Credits

[Editor license](LICENSE) · [Model and runtime notices](../depth-map-generator/THIRD_PARTY_NOTICES.md) · [Subject model notices](../bg-remover/THIRD_PARTY_NOTICES.md) · [ONNX notices](../content-aware-fill/THIRD_PARTY_NOTICES.md) · [Manrope license](../focus-stacking/assets/manrope-LICENSE.txt) · [Font sources and license texts](../watermark/fonts/README.md).

The example uses [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain, with the repository's [photo](../depth-motion-studio/assets/lake.jpg) and [prepared depth map](../depth-map-generator/assets/lake-depth.png).
