# PhotoZone Color Match & LUT Studio

Match photographs by color, estimate a global grade from a before and after pair or refine an existing 3D LUT in the browser.

[Open the standalone editor](https://opensource.photozonegraphy.com/color-match-lut/) · [Website edition](https://photozonegraphy.com/tools/color-match-lut)

![PhotoZone with a split preview of a butterfly photograph](preview.png)

## Choose a method

| Method | Input | Best use |
| --- | --- | --- |
| Reference by tone range | Two different photographs | Bring related colors to shadows, midtones and highlights separately |
| Overall palette | Two different photographs | Transfer the dominant cast and channel spread across the photograph |
| Learn from before & after | Two aligned versions of one photograph | Approximate an existing global edit as a reusable 3D LUT |
| Imported 3D LUT | Source photo and a .cube file | Preview, reduce the strength or add adjustments |
| Manual grading | One photograph | Create an original grade |

### Match a series

1. Open the source photograph and add a reference. For a paired estimate, choose the before and after method explicitly. Match dimensions and orientation exactly. Disable cropping, local retouching, grain and sharpening when preparing the pair.
2. In reference modes, drag sample boxes over comparable areas of the two images if unrelated backgrounds dominate the scenes. Paired mode uses the same sample box in both images. The effect applies globally.
3. Adjust color and tone transfer independently. Use protection to reduce the color shift near gray or in warm hues often associated with skin. These are hue and chroma controls. They also affect similar colors on other objects.
4. Use **Fine-tune** for exposure, contrast, tint, temperature, saturation, fade and strength by brightness. Compare the source and result with the divider. The **Changes** view multiplies absolute RGB differences by four. The histogram and tone swatches refer to the preview. Select a swatch to copy its hex value.
5. Pick a grid resolution in **Export**. Export a .cube, save one photo or choose up to 30 photographs for ZIP processing. The batch uses the same mapping for every image. For consistency, correct large exposure and white balance differences first.

The session runs in memory. Save the LUT before opening another pair or closing the page. A LUT contains the color mapping without source pixels, masks or editable slider values.

## Technical details

**Reference matching.** Convert display sRGB samples to Oklab. Estimate the lightness distribution using nine percentiles and regularize the curve with an affine lightness match. Estimate chromatic means and spreads with bounded gains. The tone range method interpolates seven local chromatic centers with a global prior in sparse bands. Protection and strength are evaluated at each input color. The output compresses out-of-gamut chroma where needed. See [Oklab by Björn Ottosson](https://bottosson.github.io/posts/oklab/).

**Paired estimation.** A 13 × 13 × 13 lattice accumulates RGB output offsets from corresponding pixels with trilinear weights. Sparse cells borrow a global estimate, then ten smoothing passes diffuse the offsets while retaining well-supported samples. A brightness correlation check catches some badly aligned pairs. It cannot prove alignment. A photo with a narrow palette provides little evidence about unused colors. Two different scenes should use reference matching.

**LUTs.** The editor accepts single 3D .cube grids from 2 to 65 points per axis with domain or input range headers. Maximum size is 20 MB. One-dimensional shapers and compound LUTs are unsupported. Values are resampled and limited to the display range. Export uses a full-range 17³, 33³ or 65³ grid in red-fastest order. The preview and image exports use the same grid with trilinear interpolation. Other software may use different interpolation or color management. Use display sRGB input and output. Convert log footage into the intended display space first. A global LUT cannot reproduce local lighting changes, retouching or subject masks.

**Image files.** Source, reference and batch inputs accept JPEG, PNG and WebP up to 80 MB and 24 MP per image, with a 16,000 pixel side limit. Analysis uses previews up to 1,440 pixels on the long edge. Samples with alpha below 50% are excluded. Export uses the original pixel dimensions and processes one image at a time in 8-bit display RGB. PNG and WebP retain alpha where supported. JPEG uses white behind transparency. Exports omit original metadata. ZIP contents are limited to 192 MB before archive overhead. Smaller batches may be necessary on memory-constrained devices.

## Run locally

Serve the open-source repository root with `python -m http.server 8080 --bind 127.0.0.1` and open [the local page](http://127.0.0.1:8080/color-match-lut/). Use a modern browser with Canvas, Web Workers, createImageBitmap and structuredClone. Allow blob workers. Cross-origin deployment requires CORS for the font and example. There is no build step.

The standalone app loads its code and the following shared assets from this repository. Keep the sibling paths when self-hosting.

- [Focus Stacking assets](../focus-stacking/assets/) include the [Manrope font license](../focus-stacking/assets/manrope-LICENSE.txt) and [Dominik Scythe’s butterfly photograph](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg), CC0. The editor generates a warm reference from this image locally.
- [JSZip](../film-negative-converter/vendor/jszip/) is used under its [MIT license option](../film-negative-converter/vendor/jszip/LICENSE.markdown).

Local processing requires no inference or upload service. The website edition additionally loads PhotoZone navigation, account, analytics and related site scripts. **Save to Cloud** sends the rendered photograph to the user's account on request. The standalone edition has no analytics or Cloud saving.

## Reuse

`src/engine.js` exports its JavaScript API in Node without dependencies. A frame has integer width and height and straight RGBA samples in a Uint8ClampedArray.

```js
const E = require("./src/engine.js")
function match(source, reference) {
  const model = { mode: "zones", from: E.stats(source), to: E.stats(reference) }
  const lut = E.compute(model, E.settings(), 33)
  return { frame: E.apply(source, lut), cube: E.serialize(lut) }
}
```

## Reproduce the tests

- Run `node tests/engine.cjs` for identity, channel order, alpha, domain mapping, malformed files, region sampling, flat colors and 100 simulated grades on held-out pixels.
- Run `node tests/browser.cjs` with Node 22 or later, Chrome and playwright-core. Set MATCH_SITE to the absolute local website HTML path to exercise that edition. Playwright intercepts file requests and stubs external site services and the Cloud handoff. MATCH_DATA optionally points at a writable screenshot directory. A subdirectory named enhance/bsds with at least 30 JPEGs enables the extended ZIP check.
- For photo tests, copy the 300 test and validation JPEGs from [BSDS500](https://github.com/BIDS/BSDS500/tree/master/BSDS500/data/images) into one directory. Prepare 160 × 160 RGBA center crops using `python tests/crops.py DIRECTORY` with Pillow. Run `node tests/photos.cjs DIRECTORY`. Benchmark images are not redistributed.

The photo benchmark applies a controlled family of global grades to real crops. Each LUT is estimated from one crop and tested on the next crop in filename order. RGB root mean square error against the known transformation decreased on 299 of 300 transfers. Mean error decreased from 19.82 to 2.82 on a 0–255 scale. A separate reference test reduced the distance between mean Oklab values on all 300 pairs, averaging 0.109 before and 0.037 after. These development measurements do not predict artistic quality or accuracy on arbitrary edits.

Project code is [MIT licensed](LICENSE).
