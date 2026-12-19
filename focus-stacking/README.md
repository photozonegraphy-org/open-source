# PhotoZone Focus Stacking Studio

Combine 2–24 equal-size photographs of a stationary scene taken at different focus distances. The editor runs in the browser. The included butterfly example simulates three focus bands from one image.

[Standalone editor](https://opensource.photozonegraphy.com/focus-stacking/) · [Website edition](https://photozonegraphy.com/tools/focus-stacking)

![Split preview of the simulated butterfly stack](preview.png)

## Make a stack

1. Keep the camera still and use consistent lighting, white balance, aperture and framing. Shoot overlapping focus planes from near to far. Open the photographs together.
2. Choose a preset in **Stack**. Adjust the focus radius for the size of the detail, reduce sharpness priority for softer transitions, or use **Strongest frame** with zero feather for a single source at each pixel.
3. Inspect a comparison at **100%**. Use **Frames** to choose a reference, exclude blurred shots, match exposure or fine-tune the alignment. Offsets change sampling coordinates. A positive X offset samples farther right in the source.
4. The **Focus map** colors each pixel by the frame with the highest weight. **Confidence** shows how far the runner-up trails the winner. Dark patches can mean similar sharpness or little texture. These maps describe relative weights in the merge. They do not measure physical depth. Use **Brush** to paint from an enabled frame over an unwanted halo or moving detail. Erasing returns to the automatic blend.
5. Crop to the shared area, inspect the edges, then choose a size and format. Export JPEG, WebP, PNG or 16-bit PNG. Save either map as PNG or download a JSON report with filenames and settings. The report contains no source images.

## How the editor works

The worker builds grayscale pyramids, searches for small shifts and refines the match by correlation and robust weighted least squares. Similarity alignment also estimates rotation and scale to handle modest focus breathing. It cannot account for large perspective changes, parallax, moving subjects or a missing focus plane. Flat areas and repetitive patterns can give unreliable matches. Check fine hairs, reflections and edges in particular.

The fusion engine measures gradients and modified Laplacian responses, averages local scores, adjusts the weights for noise and reference preference, then blends in overlapping tiles. Brush overrides act on aligned sources. No inference service or model download is required. Fit previews may use reduced copies. The 100% view uses native pixels before final resizing and compression. Exports start from full-size frames.

For a headless merge, use Node.js and supply same-size frames with integer `w`, `h` and interleaved RGBA `src` arrays (Uint8ClampedArray or Uint16Array).

```js
const E = require("./src/engine.js")
function merge(frames) {
  const o = E.setup(frames.length, frames[0].w, frames[0].h)
  const reference = E.pyramid(frames[o.ref])
  const matches = frames.map((f, i) =>
    i === o.ref ? E.identity() : E.align(reference, E.pyramid(f), o.align)
  )
  return E.fuse(frames, E.transforms(o, matches), o, { wide: true })
}
```

## File and memory limits

- Inputs must be 32–16,000 pixels per side, up to 24 MP each and 384 MB total decoded RGBA. An 8-bit frame needs 4 bytes per pixel and a 16-bit frame needs 8. Allow additional memory for decoding, alignment, output and browser overhead. Smaller stacks are advisable on mobile.
- JPEG, WebP and standard PNG use browser decoding. The included codec supports non-interlaced 16-bit grayscale and RGB PNG with or without alpha, and unsigned 16-bit monochrome primary FITS images with BZERO 32768 and BSCALE 1. The FITS reader assumes bottom row first. These inputs have an 80 MB per-file limit.
- Selected RAW extensions use LibRaw and have a 120 MB per-file limit. Support depends on the camera and compression. Develop unsupported files to same-size PNGs first.
- Output is limited to 24 MP and 16,000 pixels per side. Processing uses display RGB. Original metadata and embedded profiles are not copied. JPEG flattens transparency onto black. Exporting 8-bit originals at 16 bits cannot restore missing source precision.

## Run locally and privacy

Serve the repository root with `python -m http.server 8080 --bind 127.0.0.1` and open [the local editor](http://127.0.0.1:8080/focus-stacking/). Use a current browser with Web Workers, OffscreenCanvas, createImageBitmap and Compression Streams. The standalone page loads its own code, styles, local font and example photograph. RAW files additionally load [the shared LibRaw worker, WASM and notices](../image-converter/vendor/raw/). Keep the same folder structure for offline use and allow blob workers. Cross-origin hosting requires CORS for these resources and the correct MIME types for scripts and WASM.

The standalone editor sends no photographs or analytics and keeps edits in memory while the page is open. The website edition includes site navigation, account and analytics scripts. **Save to Cloud** sends the chosen rendered output to PhotoZone Cloud on request.

## Tests

- Run `node tests/engine.cjs` with Node 22 or later for 16-bit round trips, transparency, source overrides, frame exclusion, overlap cropping, hard selection, map resizing and 48 tile comparisons.
- With Chrome and `playwright-core` available, run `node tests/browser.cjs`. Set `FOCUS_SITE` to the local website HTML file to exercise both editions. The test serves local files through Playwright, stubs external website scripts and checks the Cloud handoff. Optionally set `FOCUS_TEST_DATA` to a writable folder for screenshots and a local LytroDataset subfolder. With the shared RAW decoder present, the browser suite also decodes a synthetic Bayer DNG. Set `FOCUS_RAW` to a small supported camera file to import two copies.
- Put the 300 validation and test JPEGs from [Berkeley BSDS500](https://www2.eecs.berkeley.edu/Research/Projects/CS/vision/grouping/resources.html) ([mirror](https://github.com/BIDS/BSDS500/tree/master/BSDS500/data/images)) in a single DIRECTORY. Run `python tests/crops.py DIRECTORY` with Pillow, then `node tests/benchmark.cjs DIRECTORY` and `node tests/alignment.cjs DIRECTORY`.
- For real multi-focus images, keep the [Lytro pairs and triples](https://github.com/mnnejati/LytroDataset) in separate directories to avoid filename collisions. Run `python tests/prepare_lytro.py DIRECTORY` with Pillow, then `node tests/lytro.cjs DIRECTORY` and `node tests/lytro.cjs "DIRECTORY/Triple Series"`. The preparation scripts write RGBA copies beside the test inputs. No benchmark photos are bundled.

### Development results

| Test | Result |
| --- | --- |
| 300 aligned 160 × 160 crops with three simulated focus bands | All 300 improved over the best single input. Mean RGB RMSE fell from 9.605 to 0.233 on an 8-bit scale. |
| 60 controlled shift, rotation and scale tests | All below 0.5 px combined transform error. Worst was 0.053 px with the scale and rotation terms evaluated at radius 80 px. |
| 20 real pairs and 4 real triples | At least two frames contributed to each merge. Interior mean absolute Laplacian increased over the strongest input for 16 pairs and all 4 triples. |

The synthetic benchmark has a known sharp original and complementary focus bands. The real-image test measures edge response, which noise and artifacts can also increase. Inspect actual output at full size.

## Credits

The project code is [MIT licensed](LICENSE). Manrope is distributed under the [SIL Open Font License](assets/manrope-LICENSE.txt). The example uses a 1280 px rendition of [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0. The optional RAW decoder has separate licenses in its vendor directory.

For background on local sharpness and the challenges of real focus stacks, see [Pertuz et al. on focus measures](https://isp-utb.github.io/seminario/papers/Pattern_Recognition_Pertuz_2013.pdf) and [work on real-world focus stacking](https://arxiv.org/abs/2311.17846).
