# Content-Aware Fill

[Open the editor](https://opensource.photozonegraphy.com/content-aware-fill/) · [Website edition](https://photozonegraphy.com/tools/content-aware-fill) · [Source](https://github.com/photozonegraphy-org/open-source/tree/main/content-aware-fill)

Remove a distraction, repair a gap or sample an intact section of a photo. The standalone editor processes images in your browser, without accounts, analytics or automatic photo uploads. The website edition offers an explicit Save to Cloud action. Keep a copy of the original. Reloading clears the editing session.

## Try a repair

1. Drag the divider in Istiak’s dog example or open a photo. Paint over the object and its shadow. Use the lasso, rectangle, ellipse or color wand for larger regions. Optional subject detection uses the sibling [Background Remover](../bg-remover/) project. Inspect and correct its selection before filling.
2. Paint green to protect details such as a nearby face or a thin railing. Adjust expansion to cover color fringes. Feathering blends **inside** the expanded selection. Mask PNGs use white for removal, green for protection and black for untouched areas.
3. Pick a method and generate a preview. Use Split and Original at high zoom to inspect the join. Fine-tune edge color, opacity, warmth, exposure, contrast, saturation and grain. Apply a repair before working on a second area. Undo history is memory-limited to roughly 96 MB and up to 24 steps.
4. Download PNG for lossless output. JPEG and WebP compression can change pixels across the image. Exports are canvas renders, so original metadata and hidden RGB under transparency may be lost.

## Picking a method

- **AI** runs LaMa in a worker. The first run requests roughly 74 MB of model and runtime files and can take a minute or longer on CPU. The editor verifies the model SHA-256 before inference. The context crop uses reflected edges and a 512 × 512 model input. The repair maps back onto the original pixel grid. Work on separate small regions for finer detail. More context can improve structural continuity but reduces local resolution. AI estimates plausible content and can miss lettering, faces and straight edges.
- **Texture** scores translated donor regions by similarity along the boundary. It uses one intact sample per repair. Try it on grass, fabric and repeating patterns. This is a simpler approach than the [exemplar-based method of Criminisi et al.](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/criminisi_cvpr2003.pdf)
- **Smooth** interpolates from nearby edges for gradients and plain backgrounds.
- **Clone** aligns a chosen source point with the center of the selection. Use this for precise repeats and architectural details. The source must fit within the photo.

AI and Texture can correct low-frequency color differences using measurements at the boundary. Set edge color match to zero to see the uncorrected fill. All four methods composite only inside the effective removal mask.

## Run locally

From the repository root with Node.js installed, run `node content-aware-fill/bin/serve.mjs` and open [the local editor](http://127.0.0.1:43821/). Keep the sibling bg-remover folder for optional subject detection. The editor itself needs no build step. For offline use, download all required files before starting the local server.

Use HTTPS or localhost. Serve .mjs as JavaScript and .wasm as application/wasm. Permit blob workers and WebAssembly in the site policy. Cross-origin hosting requires CORS for public assets including fonts, runtime modules, model and WASM. Keep model bytes unchanged.

The editor accepts browser-decodable PNG, JPEG, WebP, BMP, GIF and AVIF still frames up to 40 MB and 12 megapixels with each side between 8 and 8192 pixels. Leave at least 25% of the photo available. Large photos and inference require additional memory.

## Verify

Run `node --test content-aware-fill/tests/engine.cjs`. For the integration test, keep the local server running at its default port, make playwright-core available to Node and install Chrome. Run `node content-aware-fill/tests/browser.cjs` to check the real example inference, exported PNG pixels outside the effective mask, undo, redo and narrow layout.

Original editor code is MIT licensed. The demo photos are credited to Istiak and excluded from the code license. See [third-party notices](THIRD_PARTY_NOTICES.md) for model, runtime, font and example terms.
