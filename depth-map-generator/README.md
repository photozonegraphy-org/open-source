# PhotoZone Depth Studio

[Standalone editor](https://opensource.photozonegraphy.com/depth-map-generator/) · [Website edition](https://photozonegraphy.com/tools/depth-map-generator) · [Depth Motion Studio](https://opensource.photozonegraphy.com/depth-motion-studio/)

Make relative depth maps from one photo, paint corrections, inspect a textured height field, simulate depth of field and export a 16-bit height map, a printable relief or an animation project.

## Workflow

1. Start with the lake example. The included depth map was generated with V2 Float at 686 × 518. No model download is needed for the example.
2. Open a JPEG, PNG or WebP photo up to 50 MB and 64 MP. The working copy is capped at 1920 px on the long side and transparency is flattened on black. A new photo has a vertical placeholder map. Choose Generate depth or Import map. A matching grayscale PNG with 16-bit samples and no interlacing preserves the most precision. A map with different dimensions and matching proportions will be resampled. Shift-drop imports a map.
3. Choose V2 Quick for a first pass, V2 Float for unquantized weights, or V3 Base on a device with ample RAM. The detail control sets a target short edge. Inference dimensions round to multiples of 14 and cap the long edge at 770 px. Optional horizontal flip averaging doubles inference work. The two mask models can push a subject nearer or farther, or replace the whole map.
4. Near surfaces are white, distant ones black. The graph shows log pixel counts in 128 bins. Refine along photo edges runs a joint bilateral smoothing pass guided by source colors. Check the result against the original. A color change may come from a shadow or texture. Switch display palette to see subtle transitions. Sample the map with the brush, then paint on Overlay. Edge protection compares colors to the start of a stroke. History is limited by map size. Restore returns to the last imported or generated map.
5. In Effects, click to focus, try a focus sweep and freeze it. A disk or polygon sample pattern simulates defocus with depth rejection. Fog and directional light affect the scene. The graded range controls brightness, warmth, saturation, mask and cutout. Preview uses a smaller image and fewer samples than final rendering. The sweep is a preview, and the export uses one focus setting.
6. Drag the 3D view to rotate. The software renderer uses a depth buffer and a triangulated height field. The relief is a front-facing surface. For printing choose Relief STL, set the width, raised height and base in millimeters, then review the result in a slicer. STL has no embedded unit. Use millimeters. Surface orientation follows the image with the top at positive Y.
7. Export → Motion project can send an 8-bit working copy to Depth Motion Studio in another same-origin tab. This uses a short-lived BroadcastChannel. If popups are blocked or the sites differ, download the JSON and use Open project. Keep a separate 16-bit PNG for future depth editing. Projects include the photograph.

## Precision and limits

The editor stores normalized Float32 samples and interpolates depth to the working image. The grayscale PNG writer rounds each sample to the nearest of 65,536 levels and writes it most significant byte first. It does not pass through a browser canvas. The Map PNG option instead saves the 8-bit palette view. See the [PNG specification](https://www.w3.org/TR/png-3/).

Relative depth is an estimate, not a metric scan. Per-image normalization prevents direct distance comparisons across photographs. Thin objects, sky, reflections, hair and hidden surfaces can be incorrect. Model size and export precision do not guarantee accuracy. Processing large images, detailed meshes and full models can exhaust browser memory. Lower detail or try Quick on mobile.

## Running and testing

Run `node depth-map-generator/bin/serve.mjs` from the repository root. Open http://127.0.0.1:43827/. Use recent Chromium with WebAssembly SIMD, workers, Web Crypto and Compression Streams. The local server serves only the tool and required public sibling files.

- `node depth-map-generator/tests/files.cjs` checks all 65,536 sample codes, independent decompression, corruption handling, interpolation and mesh topology.
- With Chrome, playwright-core and the server available, run `node depth-map-generator/tests/browser.cjs`. DEPTH_AI=1 adds a mirrored V2 Quick run. DEPTH_SITE=1 also runs the sibling website page using stubbed site services.

Serve over HTTPS with cross-origin asset access for the website edition. Keep depth-motion-studio, bg-remover/vendor and content-aware-fill/vendor available. Support blob workers, WebAssembly, .mjs and .wasm. Photos are processed locally. On explicit generation the browser fetches the selected model and shared runtime. V3 requires network access to Hugging Face and its file CDN. All other inference assets are served from this repository. Models can remain cached by the browser. The website loads the normal site services and offers optional Cloud saving for rendered 8-bit PNGs.

[Sources, dependencies and licenses](THIRD_PARTY_NOTICES.md)
