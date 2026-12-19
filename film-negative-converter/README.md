# PhotoZone Film Negative Lab

A browser darkroom for converting digitized film into positive photographs. Use a backlit phone photo, a scanner image or a supported camera file. Conversion runs in a local worker. No account or AI model is required.

[Standalone editor](https://opensource.photozonegraphy.com/film-negative-converter/) · [Website edition](https://photozonegraphy.com/tools/film-negative-converter)

![Negative and positive views of an iris](preview.png)

## Process a roll

1. Use even, diffuse backlighting and keep the film flat and parallel to the camera. Focus on the grain, leave a little unexposed film visible and avoid clipping. Keep exposure and white balance consistent on one roll.
2. Open up to 36 scans. Choose **Color negative** or **Black & white negative**. For an image that is already positive, **Positive slide** preserves polarity and **Faded print** stretches the channels. **Simple invert** is a direct reversal for comparison.
3. If the negative has a clear film margin, choose **Pick clear film** and click between frames. Avoid sprocket holes and uncovered light. **Pick dense area** sets the print white from a dark patch in the negative. Both use channel medians from a neighborhood up to 7 × 7 pixels. **Pick neutral gray** balances a midtone and resets warmth and tint.
4. Choose **Crop**, rotate or mirror the scan and drag a box. To separate an evenly spaced strip, crop the full row, choose direction, number of frames and gap, and enable **Preview frame boundaries**. Split the strip into 2–12 editable entries. Undo rejoins them.
5. Inspect at **100%**. The clipping preview marks pixels with any high channel in red and any low channel in blue. At a zoomed view, the histogram and clipping statistics cover the visible preview. In **Dust**, set a radius and click individual spots. This interpolates from a surrounding ring. Use a small radius at edges and undo if texture smears.
6. **Lock levels** fixes the current endpoint estimates. **Apply to roll** copies the process, tone, color and calibration settings and leaves crop, orientation and repairs separate. Unlocked endpoints adapt to each frame. **Save settings** stores a local JSON profile without scans or filenames. It does not save a project.
7. Export the current positive or download a ZIP. Export reads full-size source samples regardless of zoom, preview mode and overlays. The long-side limit preserves aspect ratio. Custom dimensions can change it.

## Conversion method and limits

The automatic estimate discards a configurable edge margin and measures two robust percentiles per channel in the selected crop. For sample value T, clear base B and dense endpoint D in the range 0–1, the starting positive value is

```
clamp(log((B + 0.008) / (T + 0.008)) / log((B + 0.008) / (D + 0.008)), 0, 1)
```

The offset limits shadow amplification near zero. Per-channel lookup tables map input values through the response curve and balance gains. Further adjustments use floating-point values until output quantization. Previews can subsample the scan. Export downsizing uses area averaging and enlargement uses bilinear interpolation. Faded print blends 65% channel range correction with 35% original values.

This is a display RGB estimate. It cannot recover clipped channels, infer original film chemistry or replace an archival color target. Large uniform colors, dark frames and damaged dyes may need manual calibration. See the [darktable negadoctor guide](https://docs.darktable.org/usermanual/development/en/module-reference/processing-modules/negadoctor/) for practical scanning guidance and [RawPedia](https://rawpedia.rawtherapee.com/Film_Negative) for background on channel response.

- Each scan and export supports 16–16,000 pixels per side and a maximum of 24 megapixels. Scans are limited to 160 MB, or 120 MB for camera RAW. A roll holds up to 36 entries including split frames. The browser may run out of memory sooner on small devices.
- JPEG, PNG and WebP use browser codecs. High-depth input supports non-interlaced 16-bit grayscale or RGB PNG with optional alpha and upright uncompressed 8/16-bit grayscale or RGB TIFF strips without alpha. Only the first TIFF image is used. Camera compatibility depends on LibRaw.
- Exports include PNG 8 or 16, uncompressed RGB TIFF 16, JPEG and WebP. TIFF and JPEG flatten transparency onto black. Metadata and embedded profiles are omitted. A 16-bit file preserves available precision but cannot reconstruct missing input detail. ZIP export allows up to 192 MB of encoded images.
- The editor holds scans in memory and decodes one source at a time. Opening a new selection replaces the current roll. Download your work before clearing or closing.

## Self-hosting and privacy

From the open-source repository root, run `python -m http.server 8080 --bind 127.0.0.1` and open [the local editor](http://127.0.0.1:8080/film-negative-converter/). Use a modern browser with Web Workers, OffscreenCanvas, Compression Streams and createImageBitmap. Serve scripts and WASM with the correct content types, allow blob workers and configure CORS if using separate origins.

The standalone editor requests its local code, JSZip, styles, font and example asset. Camera files also load the shared [LibRaw worker and WASM](../image-converter/vendor/raw/) on demand. Preserve that sibling path for offline RAW support. The standalone edition has no analytics, file upload or remote processing service. The website edition loads standard PhotoZone site scripts, including analytics. **Save to Cloud** sends the selected rendered image to PhotoZone Cloud on request.

## Reuse

`src/engine.js` has no browser dependencies. A frame has integer `w` and `h` and a `src` array of interleaved RGBA samples in a Uint8ClampedArray or Uint16Array.

```js
const E = require("./src/engine.js")
function convert(frame) {
  const o = E.defaults()
  const g = { crop: [0, 0, frame.w, frame.h], turn: 0, flip: false, spots: [] }
  return E.render(frame, g, o, E.analyze(frame, g.crop, o), { wide: true })
}
```

## Reproduce the checks

- Use Node 22 or later for `node tests/engine.cjs`. It covers TIFF and PNG16 sample identity, inversion, all eight rotation and mirror combinations, strip splitting, profile validation, alpha-aware resizing and spot repair.
- With Chrome and `playwright-core` installed, run `node tests/browser.cjs`. Set `FILM_SITE` to the local website HTML path to test both editions. Browser checks use intercepted local assets, stubbed external site scripts and a mock Cloud handoff. A synthetic Bayer DNG exercises the optional RAW path when available.
- Run `node tests/archive.cjs` for the built-in iris comparison. Optional `FILM_TEST_DATA` points to a writable folder for screenshots. Supply an additional negative as `real.jpg` and positive scan previews as `scan-*.png` to exercise further imports.
- For the synthetic test put the 300 validation and test JPEGs from [BSDS500](https://github.com/BIDS/BSDS500/tree/master/BSDS500/data/images) together in DIRECTORY. Run `python tests/crops.py DIRECTORY` with Pillow, then `node tests/benchmark.cjs DIRECTORY`. The script generates orange-masked negatives from 160 × 160 center crops using the inverse of the editor's density model. This tests endpoint estimation under a matched model.

Development measurements use RGB root mean square error on a 0–255 scale. Lower is better.

| Input | Simple inversion | Automatic levels | Known endpoints |
| --- | ---: | ---: | ---: |
| 300 simulated negatives, mean per image | 92.62 | 23.33 | 0.93 |
| Iris example compared with the published positive | 61.36 | 26.22 | — |

Automatic levels improved 299 of 300 synthetic cases compared with simple inversion. The iris reference is one rendition of the photograph. The results do not establish color accuracy for other stocks. A further [scanned negative](https://oldgoodlight.blogspot.com/p/scanning-negatives-in-raw.html) and eight already-positive [BlueNeg previews](https://github.com/anonymous-iccv-authors/hdr-samples) were used for browser checks. External test sets are not distributed.

## Credits and licenses

Project code is [MIT licensed](LICENSE). The example uses the public-domain [Negative Positive-Picture.jpg](https://commons.wikimedia.org/wiki/File:Negative_Positive-Picture.jpg), attributed on Wikimedia Commons to Lozère. The bundled image contains three panels. The editor reads only the left panel. The comparison test also reads the right panel. Manrope uses the [SIL Open Font License](assets/manrope-LICENSE.txt). JSZip is included under its [MIT option](vendor/jszip/LICENSE.markdown). The shared RAW decoder retains its own notices and licenses.
