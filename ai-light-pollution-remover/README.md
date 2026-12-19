# PhotoZone AI Light Pollution Remover

[Standalone editor](https://opensource.photozonegraphy.com/ai-light-pollution-remover/) · [Website edition](https://photozonegraphy.com/tools/ai-light-pollution-remover)

Estimate and subtract smooth skyglow from one photograph. The example is a generated night landscape with an amber gradient, stars, a diffuse band and a known mountain outline. User photos start with the entire frame selected. Review the mask on landscapes.

## Workflow

1. Open, paste or drop an image. Compare both sides and inspect Removed glow for real structures. If there is little sky background to estimate, try a gentle correction or leave the original unchanged.
2. Adjust Glow removal, Color cast correction, Uniform glow and Highlight protection. Try Plane for one-sided light, Quadratic for a dome and Local for mixed light sources. The default estimator uses a small neural network. Adaptive protection reduces the strength on complex backgrounds.
3. In Sky, use the horizon or the optional AI detector. Paint Protect to preserve a region and Add sky to include it. Exclude samples removes regions from the fit while allowing correction there. Anchor gives extra weight to a clean patch. Clicking an existing anchor removes it. Check the dots in Samples. Anchors require enough unmasked area.
4. In Develop, adjust exposure, contrast, black point, asinh stretch, saturation, warmth and tint. Turn off sky-only adjustments to grade protected areas too.
5. Crop by dragging corners and reposition the crop by dragging inside it. Alternatively enter pixel values. The full frame determines the background even when the output is cropped. Use Export to resize, choose a format or save the mask, the estimated subtraction or the sample table. The main download always saves the corrected image. Use Undo and Redo for edits.

## Model and algorithm

The small network in src/model.js uses nine inputs from the lower quartile, median and upper quartile of RGB samples. Two tanh layers with 24 and 16 units predict a local RGB glow estimate and a reliability weight. It runs by default on this device. Run `python training/train.py` with NumPy to regenerate the weights. A seeded training set contains 60,000 simulated patches with synthetic lamps, scattered stars, noise, varying sky levels and diffuse objects. The separate 6,000-patch synthetic check produced mean absolute errors of about 6.0, 5.8 and 5.6 in 8-bit red, green and blue levels. No third-party photographs were used for model training.

In src/engine.js, a robust polynomial fit iteratively reweights patch estimates. AI and Local add Gaussian-weighted residuals to the fit. The engine samples a 49 × 49 surface, applies the sky and highlight masks, and subtracts an adjustable mixture of luminance and per-channel glow. A continuous shadow roll-off limits clipping. The grade follows correction. Preview, exports and diagnostics use the same estimator. Interaction previews can use fewer samples. Output resampling uses area integration for reductions and linear interpolation for enlargements with alpha weighting.

The implementation draws on the background modeling and source-masking principles described by [Siril](https://siril.readthedocs.io/en/stable/processing/background.html) and [Photutils](https://photutils.readthedocs.io/en/stable/user_guide/background.html). This implementation uses original code. The output is a photographic interpretation. Gradients from nebulosity, airglow, the Moon, vignetting or light pollution can look alike. An already clean image can be changed. Clipped highlights and obscured details cannot be recovered. The model uses display-level statistics and is not calibrated for scientific measurements.

## Input, output and dependencies

- Use modern browsers with Web Workers, OffscreenCanvas, compression streams and WebAssembly. Serve the open-source repository root from HTTPS or localhost, for example with `python -m http.server 8000`. Open /ai-light-pollution-remover/. The processing engine is usable in Node via `require("./src/engine.js")`.
- JPEG, PNG and WebP use browser decoding for 8-bit images. Inputs up to 80 MB. Browser images over 24 MP and up to 64 MP may be reduced to 24 MP for editing. Check the source dimensions shown in the toolbar. PNG16 supports non-interlaced RGB or grayscale with optional alpha. FITS is limited to 16-bit unsigned monochrome primary arrays, BZERO 32768, BSCALE 1, no Bayer or blank pixels. These high-depth formats are limited to 24 MP. Each side must be at least 32 pixels. Camera files up to 120 MB and 24 MP are decoded through the optional [LibRaw worker](../image-converter/THIRD_PARTY_NOTICES.md). Camera compatibility varies.
- Output is limited to 24 MP and 16,000 pixels per side. Download 16-bit PNG, 8-bit PNG, JPEG or WebP when supported. Source metadata and embedded profiles are omitted. Transparency is preserved in PNG and flattened onto black for JPEG. Browser memory may limit very large jobs.
- The static standalone page loads only local scripts, weights, styles and Manrope. Processing stays in the browser. Optional sky detection requests the sibling [sky segmentation model](../star-trail-stacking/THIRD_PARTY_NOTICES.md) and [ONNX Runtime Web assets](../bg-remover/THIRD_PARTY_NOTICES.md), approximately 55 MB initially. It checks the model hash before use. Camera decoding requests the sibling image-converter/vendor/raw files. Keep these sibling paths for self-hosting. There is no standalone telemetry or cloud upload. The website version includes PhotoZone navigation, analytics, consent and cloud integration. Save to Cloud sends the selected photo export.
- PhotoZone code and trained model are distributed under the [MIT license](LICENSE). The [Manrope license](assets/manrope-LICENSE.txt) and notices for reused project dependencies remain applicable.

## Tests

From this directory run `node tests/engine.cjs` with modern Node. The suite covers 320 varied renders, crop identity, 16-bit samples, protected areas, monochrome, transparency, size limits and malformed files. For browser tests install playwright-core and Chrome and run `node tests/browser.cjs`. GLOW_SITE may point to the absolute website HTML file. Network requests are intercepted to serve local files. CDN scripts and Cloud are stubbed.

The optional archive tests use the same 175 ESA/Hubble and 25 ESO images as the PhotoZone noise benchmark. See the [archive preparation script](../astrophotography-noise-reducer/tests/prepare.py) and [ESO](https://www.eso.org/public/images/) and [ESA/Hubble](https://esahubble.org/images/) archives. No external images are bundled. To reproduce, install Pillow and run the following with an empty scratch folder outside the repository.

```sh
python tests/prepare.py /tmp/glow-data
node tests/benchmark.cjs /tmp/glow-data
GLOW_TEST_DATA=/tmp/glow-data node tests/archive.cjs
GLOW_TEST_DATA=/tmp/glow-data node tests/browser.cjs
```

The archive test decodes 200 distinct published JPEGs and generates small previews with the browser worker. The benchmark adds a warm slope, a cool slope and a localized glow to each 160 × 160 archive crop. The error measure is RGB root mean squared error against the unmodified crop, in 8-bit levels. These images were used to evaluate and tune protection. They are neither an independent blind test nor calibrated clean sky references. Original unmodified images are run separately to quantify unwanted changes. Results are dataset specific.

An optional local canon.cr2 in the scratch folder exercises the camera path. No model, original camera photo or benchmark data is uploaded by the tests.

### Local benchmark results

| Added light | Hubble mean error before → after | ESO mean error before → after | Lower error |
| --- | --- | --- | --- |
| Warm slope | 39.13 → 24.74 | 41.32 → 18.11 | 200 / 200 |
| Cool slope | 41.40 → 26.48 | 43.19 → 18.33 | 200 / 200 |
| Localized glow | 34.51 → 21.54 | 36.65 → 17.46 | 199 / 200 |
| No addition | 0 → 17.53 | 0 → 21.29 | 0 / 200 |

The localized case on heic0304e got slightly worse, from 27.71 to 28.37. Applying correction to the unchanged controls introduced differences. On already edited or naturally bright skies, compare against the original, lower the strength or skip correction. The adaptive setting deliberately leaves more light in bright scenes to reduce the risk of removing real signal. Numerical improvement on simulated gradients does not establish recovery of the underlying astronomical signal.
