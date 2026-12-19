# PhotoZone AI Motion Blur Remover

[Open the standalone editor](https://opensource.photozonegraphy.com/ai-motion-blur-remover/) · [Website edition](https://photozonegraphy.com/tools/ai-motion-blur-remover)

Estimate camera motion, trace a streak and inspect recovered detail in the browser. The included example simulates a 12-pixel exposure at 17° on a working copy of Chelsea the cat.

![Original and restored motion-blurred example](preview.png)

## Workflow

1. Open, drop or paste a photograph. Auto looks for a consistent straight trail, switches to local detail recovery on soft images without a clear direction, and can leave a photo unchanged when confidence is low.
2. Use Compare and 100% to inspect the eyes, lettering or edges. Pan away from the divider. Choose **Trace streak** and drag from one end of an isolated streak to the other. A trace sets a manual line in source pixels. For precise keyboard control use the direction and distance sliders. Angles increase clockwise from horizontal, modulo 180°. Manual distance is 1–40 pixels. Automatic detection searches up to 32 pixels.
3. Choose **Manual** to change the path to Curved shake or Double image. Try **Local AI** if the motion differs across the frame. Lower Motion recovery if detail looks harsh. Raise Stabilization to suppress noise amplification. Ringing control limits bright and dark overshoot. AI refinement blends a learned correction into the filtered result, or controls the local model in Local AI mode.
4. For a moving subject, crop to the relevant region and check Estimate motion inside the crop. A crop changes export bounds. Select Mask to limit adjustments without changing the bounds. Optional subject masks, inversion and manual brushes control the teal selection. The mask is capped at 2,048 pixels on its longest side. Pixels outside the mask still inform the estimate and nearby reconstruction.
5. Adjust color, use presets, rotate, flip, crop or resize. A saved browser preset remembers correction strengths and color settings. Each image keeps its own path and geometry. Choose Difference for absolute channel changes magnified four times. Clipping shows channel extremes. Ctrl or Command + Z undoes an edit. Add Shift to redo.
6. Download the result, selection or difference map. Fit and fast previews can use reduced working images. For output detail, select 100% in Compare or Result. JPEG and WebP previews encode the displayed region, so compression can differ from the full export. Files are processed again from the decoded source at export size.

## How it works

[Motion analysis and restoration](src/motion.js) run in a worker. The editor averages windowed log spectra of native-scale patches and searches the real cepstrum for the motion vector. A second check measures the spectral trough expected from a straight exposure. The reported evidence is a heuristic. It is not a calibrated probability. Repeating patterns and compression artifacts can mimic a trail.

The renderer rasterizes a subpixel point spread function for the selected path and performs regularized Wiener deconvolution in overlapping 256 × 256 luminance tiles. It pads by reflection, tapers the outer boundaries and limits correction near image edges. Automatic stabilization accounts for a noise estimate. The [OpenCV motion deblurring tutorial](https://docs.opencv.org/3.4.14/d1/dfd/tutorial_motion_deblur_filter.html) describes the underlying straight-line model and edge artifacts. PhotoZone implements the transforms, estimator and filters in JavaScript.

Three small neural networks ship with the project. Reproduce their weights by running the scripts with Python and NumPy. Each script overwrites its corresponding model file. Training uses procedural edges, textures and simulated degradations.

- [Path refinement](training/train.py) uses 12 neighborhood features and 24 hidden units to correct residuals after deconvolution. Each batch of scenes includes imperfect motion estimates. The script trains on 192,000 samples and evaluates 9,600 held-out samples.
- [Local detail](training/train_local.py) uses 16 contrast features at radii 1, 2, 4 and 7 pixels. It learns on simulated curved paths and clean inputs. It handles mixed blur without assuming a common trajectory or estimating separate motion vectors.
- [Image detail](training/train_detail.py) supports optional luminance denoising and exactly 2× detail reconstruction. Other resize factors use area reduction or linear enlargement.

For a programmatic render, load `const E = require("./src/engine.js")`. Supply a frame with w, h and interleaved RGBA src in a Uint8ClampedArray or Uint16Array. Call `E.render(frame, null, E.estimate(frame), E.defaults, {save:true})`. For a known path, pass `{...E.defaults, manual:true, angle:17, length:12}` as the fourth argument. Recompute estimates when the underlying frame changes.

## Limitations

Recovery is an estimate of luminance detail. Check for halos and false texture. Highly compressed images, defocus, large rotations, transparency edges and spatially varying motion can still look blurred or distorted. Keep the original. Avoid treating reconstructed faces, numbers or lettering as verified information.

- 8-bit JPEG, PNG and WebP use browser decoding. Non-interlaced 16-bit PNG and unsigned 16-bit monochrome FITS with BZERO 32768 and BSCALE 1 use the included codec. Camera files use the optional LibRaw decoder. Camera support varies. The editor works in display RGB and does not preserve embedded profiles or source metadata.
- Inputs must be at least 32 pixels per side. Maximum 80 MB, or 120 MB for RAW. Browser-decoded images over 24 MP up to 64 MP may be reduced on import. Inspect working dimensions in the toolbar. RAW, high-depth input and output are capped at 24 MP and 16,000 pixels per side. 2× output therefore needs a crop up to 6 MP and 8,000 pixels per side. Large photos require substantial memory.
- Export 8-bit or 16-bit RGBA PNG, JPEG or WebP. JPEG flattens transparency on black. Saving 16-bit PNG retains processing precision but cannot restore precision absent from the input.

## Running and network access

Serve the repository root, for example with `python -m http.server 8080 --bind 127.0.0.1`, then open [the local editor](http://127.0.0.1:8080/ai-motion-blur-remover/). Use current browsers with Web Workers, OffscreenCanvas, CompressionStream and WebAssembly. Allow blob workers, serve WASM with the correct MIME type and allow CORS for static resources when hosting the website edition on a separate origin.

The standalone version loads the editor code, weights, local Manrope font and example from this folder. It has no analytics, upload endpoint or external API. It only stores one set of numerical settings and switches in localStorage when Save preset is used. Forget deletes it. Optional requests use sibling projects.

- Subject selection uses [bg-remover/vendor](../bg-remover/vendor/) for U²-Netp (4.6 MB) or MODNet (6.6 MB) and a shared ONNX Runtime Web distribution (about 11 MB). See [credits and licenses](../bg-remover/THIRD_PARTY_NOTICES.md). Detection starts on request and follows new images while enabled.
- RAW imports load the [Image Converter LibRaw worker, WASM and notices](../image-converter/vendor/raw/). Include these directories for a complete offline deployment.
- The PhotoZone website also uses site navigation, account, consent and analytics scripts. Only an explicit Save to Cloud request sends a rendered file to PhotoZone Cloud.
- [Manrope](assets/manrope-LICENSE.txt) is distributed under the SIL Open Font License. [Chelsea the cat](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea) by Stefan van der Walt is CC0. The bundled [photo](assets/chelsea.png) comes from scikit-image v0.24.0. PhotoZone code and weights use the [MIT license](LICENSE).

## Reproducible tests

Run `node tests/engine.cjs` with a modern Node release. It checks controls, every orientation, alpha, high-depth samples, bounds, masks and 240 deterministic viewport comparisons. With Chrome and playwright-core available, run `node tests/browser.cjs`. Set MOTION_SITE to the local website HTML to exercise that edition with a mock Cloud service. Set MOTION_TEST_DATA to a writable test directory to check both optional models and save test screenshots. Add canon.cr2 there for the optional RAW case. Browser tests route requests to local files.

For the image benchmark use the validation and test photographs from [Berkeley BSDS500](https://www2.eecs.berkeley.edu/Research/Projects/CS/vision/grouping/resources.html) available in the [BIDS mirror](https://github.com/BIDS/BSDS500/tree/master/BSDS500/data/images). No benchmark photographs are redistributed. Copy all 300 JPEGs to one test directory. Run `python tests/crops.py DIRECTORY` with Pillow, then `python tests/simulate.py DIRECTORY` with NumPy and SciPy, followed by `node tests/benchmark.cjs DIRECTORY`. To test JPEG decoding and previews in Chromium, set MOTION_TEST_DATA to the directory and run `node tests/archive.cjs`.

The test uses the same 300 validation and test center crops in both conditions. SciPy independently integrates a straight exposure at 4, 6, 8, 11, 15, 20 or 27 pixels, with angles varying across photos. The second condition adds Gaussian noise and JPEG encoding at quality 90. The editor receives no path parameters. Values are mean per-image RGB root mean square error on an 8-bit scale. Lower is better.

| Condition | Before | Auto | Lower error | Unchanged | Higher error |
| --- | ---: | ---: | ---: | ---: | ---: |
| Simulated straight motion | 19.83 | 15.61 | 299 | 1 | 0 |
| Same motion plus noise and JPEG | 19.98 | 16.43 | 283 | 15 | 2 |

The detector found a candidate within 1.5 pixels and 6° in 293 and 272 cases respectively, including low-confidence candidates. The confidence check was tuned with this collection. These are development results, not independent estimates of real-camera performance. The 300-photo browser archive test checks decoding and manual correction. The browser suite also exercises the simulated example, interactive controls, optional segmentation and exports. External benchmark photos are not distributed.
