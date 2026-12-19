# PhotoZone AI Image Enhancer

[Open the editor](https://opensource.photozonegraphy.com/ai-image-enhancer/) · [PhotoZone website edition](https://photozonegraphy.com/tools/ai-image-enhancer)

Enhance a single photograph with a compact, bundled neural network. Work locally and adjust the strength while comparing the original and the result. Try the included photo first. The example simulates noise and underexposure on a separate working copy.

![Split comparison in the AI Image Enhancer](preview.png)

## Editing

1. Open, drop or paste a photo. Drag the divider. Choose Denoise only to preserve the existing tone, Fine detail for mild softness or Low light for a dim scene. Double-click a slider to reset it.
2. Refine luminance restoration, chroma smoothing, sharpening, edge threshold, clarity and halo protection. Adjust contrast, shadows, highlights, black and white points, warmth, vibrance and tint. Save a preset in the browser to reuse the same adjustments.
3. Use Mask to isolate a subject or portrait. Invert to edit the background. Use Protect and Include to refine the teal area. Inverting an empty manual selection starts a blank mask. Brushes override the base. Mask resolution is capped at 2,048 pixels on the long side.
4. Rotate, reflect and crop. Resizing follows the crop by default. For neural enlargement set both output dimensions to exactly twice the crop size and enable Neural detail. The 2× shortcut does both. Other scales use pixel-area reduction or linear interpolation.
5. Inspect Difference for absolute changes magnified four times and Clipping for channel extremes. The histogram describes the current preview, before the teal mask overlay. Select 100% in Result or Compare and pan for a native output region. Fit and fast interaction previews may subsample the source and skip the subpixel model. The actual output always processes the full crop from the decoded source. JPEG and WebP preview encodings use the displayed region and can differ from the full file.
6. Export the result, difference or mask. Undo and redo support Ctrl or Command + Z and the same shortcut with Shift. Clear releases the current worker and photo. Keep the original file.

## Processing and limitations

The MIT-licensed [training script](training/train.py) generates synthetic edges, tones, textures, optical softness and noise from a fixed seed. It fits a 9-input, 24-hidden-unit ReLU network with five outputs on 120,000 generated patches and checks 8,000 separate patches. Run `python training/train.py` with NumPy to regenerate [model.js](src/model.js). This overwrites the bundled weights. No third-party photos are used for training.

The network sees eight neighboring luma differences and a noise estimate. The first output corrects center luma. Four others add bounded detail to a linear 2× baseline. The processor also estimates noise with a diagonal high-pass statistic, smooths chroma with luminance-dependent weights and derives a tone curve from percentiles. Strength blends with the original in source coordinates. The preview and export share the renderer. Reuse it in Node with `const E = require("./src/engine.js")`, then call `E.render(frame, null, E.estimate(frame), E.defaults, {save:true})` with a frame containing w, h and interleaved RGBA src in a Uint8ClampedArray or Uint16Array.

The approach draws on [RAISR](https://arxiv.org/abs/1606.01299) for learned enlargement, [Deep Bilateral Learning](https://arxiv.org/abs/1707.02880) for separating image analysis from rendering and [luminance sharpening](https://scikit-image.org/docs/stable/api/skimage.filters.html#skimage.filters.unsharp_mask). PhotoZone uses its own implementation and learned weights. Fine textures can resemble noise. Estimates cannot establish real identity, resolve illegible text, recreate lost information or recover blown highlights. Review results before printing.

- 8-bit JPEG, PNG and WebP use browser decoding. Non-interlaced 16-bit PNG and unsigned 16-bit monochrome FITS with BZERO 32768 and BSCALE 1 use the included codec. Camera files use the optional LibRaw decoder. Camera support varies. The editor works in display RGB and does not preserve embedded profiles or source metadata.
- Inputs must be at least 32 pixels per side. Maximum 80 MB, or 120 MB for RAW. Browser-decoded images over 24 MP up to 64 MP may be reduced on import. Inspect working dimensions in the toolbar. RAW, high-depth input and output are capped at 24 MP and 16,000 pixels per side. 2× output therefore needs a crop up to 6 MP and 8,000 pixels per side. Large photos require substantial memory.
- Export 8-bit or 16-bit RGBA PNG, JPEG or WebP. JPEG flattens transparency on black. Saving 16-bit PNG retains processing precision but cannot restore precision absent from the input.

## Running and network access

Serve the repository root, for example with `python -m http.server 8080 --bind 127.0.0.1`, then open [the local editor](http://127.0.0.1:8080/ai-image-enhancer/). Use current browsers with Web Workers, OffscreenCanvas, CompressionStream and WebAssembly. Allow blob workers, serve WASM with the correct MIME type and allow CORS for static resources when hosting the website edition on a separate origin.

The standalone version loads the editor code, weights, local Manrope font and example from this folder. It has no analytics, upload endpoint or external API. It only stores a named set of numerical settings and switches in localStorage when Save preset is used. Forget deletes it. Optional requests use sibling projects.

- Subject selection uses [bg-remover/vendor](../bg-remover/vendor/) for U²-Netp (4.6 MB) or MODNet (6.6 MB) and a shared ONNX Runtime Web distribution (about 11 MB). See [credits and licenses](../bg-remover/THIRD_PARTY_NOTICES.md). Detection starts on request and follows new images while enabled.
- RAW imports load the [Image Converter LibRaw worker, WASM and notices](../image-converter/vendor/raw/). Include these directories for a complete offline deployment.
- The PhotoZone website also uses site navigation, account, consent and analytics scripts. Only an explicit Save to Cloud request sends a rendered file to PhotoZone Cloud.
- [Manrope](assets/manrope-LICENSE.txt) is distributed under the SIL Open Font License. [Chelsea the cat](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea) by Stefan van der Walt is CC0. The bundled [photo](assets/chelsea.png) comes from scikit-image v0.24.0. PhotoZone code and weights use the [MIT license](LICENSE).

## Reproducible tests

Run `node tests/engine.cjs` with a modern Node release. It checks controls, every orientation, alpha, high-depth samples, bounds, masks and 240 deterministic viewport comparisons. With Chrome and playwright-core available, run `node tests/browser.cjs`. Set ENHANCE_SITE to the local website HTML to exercise that edition with a mock Cloud service. Set ENHANCE_TEST_DATA to a writable test directory to check both optional models and save test screenshots. Add canon.cr2 there for the optional RAW case. Browser tests route requests to local files.

For the image benchmark use the validation and test photographs from [Berkeley BSDS500](https://www2.eecs.berkeley.edu/Research/Projects/CS/vision/grouping/resources.html) available in the [BIDS mirror](https://github.com/BIDS/BSDS500/tree/master/BSDS500/data/images). No benchmark photographs are redistributed. Copy all 300 JPEGs to one test directory. Run `python tests/crops.py DIRECTORY` with Pillow, followed by `node tests/benchmark.cjs DIRECTORY`. To test JPEG decoding and previews in Chromium, set ENHANCE_TEST_DATA to the directory and run `node tests/archive.cjs`.

The benchmark uses 160 × 160 center crops, simulates each degradation and compares to the unmodified crop. Values are mean per-image RGB root mean squared error on a 0–255 scale. Lower is better.

| Experiment | Baseline | Processed | Lower error |
| --- | ---: | ---: | ---: |
| Independent channel noise, σ 10, denoise only | 9.85 | 6.81 | 297 of 300 |
| Independent channel noise, σ 20, denoise only | 19.42 | 11.46 | 300 of 300 |
| Area reduction to 80 × 80, bilinear vs 2× detail alone | 13.13 | 11.19 | 300 of 300 |
| Same reduction, 2× detail with denoising | 13.13 | 11.32 | 300 of 300 |
| RGB multiplied by 0.55, default enhancement | 54.67 | 28.44 | 299 of 300 |

These results cover controlled degradations and specific presets. The browser archive check verifies decoding, valid dimensions and changed pixels separately. Neither test establishes quality for every real-world camera, image or edit.
