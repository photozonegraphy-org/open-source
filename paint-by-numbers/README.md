# PhotoZone Paint by Numbers Studio

[Open the standalone editor](https://opensource.photozonegraphy.com/paint-by-numbers/) · [Website edition](https://photozonegraphy.com/tools/paint-by-numbers)

Make a numbered worksheet from a photo, paint it in your browser or download a printable kit.

![A butterfly with the worksheet on the left and matching colors on the right](preview.png)

## Start a painting

1. Open, paste or drop a JPEG, PNG or WebP. Choose a well-lit subject with a clear outline. The editor accepts one image up to 40 MiB, 24 megapixels, 10,000 pixels per side and 20:1 in either orientation. Transparency is composited over white.
2. Use **Split** to compare the numbered sheet and its reference. Choose Easy, Standard or Detailed. Control the palette limit, pattern resolution, minimum area and smoothing. Fewer colors and larger regions are easier to paint by hand.
3. In **Paint**, pick a swatch under the picture. Tap matching regions or use **Fill number**. **Next area** zooms to a missing region. Enable automatic color selection to paint without matching numbers. Use Eraser, Undo or Redo to correct a stroke.
4. Adjust the selected paint with the color picker. Each number keeps its identity even if you give two swatches the same color. Changes appear on the reference, painted regions and exported key.
5. Drag to pan and scroll or pinch to zoom. With the canvas focused, use the arrow keys, +, - and 0. Use **Fit** to restore the entire picture.

A new photo or pattern replaces your work. Save before closing the editor. The standalone activity download preserves the current painting and can be reopened in a browser with JavaScript enabled. Use **Save progress** there to create a new copy.

## Exports

| Format | Contents |
| --- | --- |
| PDF kit | Numbered worksheet, color reference and key with swatches, hex values, RGB, counts and estimated coverage. A4, Letter and A3. The first two pages follow the photo orientation and use high-resolution raster artwork. |
| SVG | Vector paths with text labels on the worksheet. |
| PNG | 1,600 to 6,000 pixels on the long side. Choose the reference, numbers, blank outlines or your current painting. |
| CSV | One row per color with channel values, region count and percentage of the pattern grid. |
| HTML | Self-contained interactive painting with local progress downloads. |

Check the preview before printing. Small or narrow regions can require a larger sheet. Screen colors are references for mixing physical paints. Coverage estimates omit the effect of smoothed edges and outlines.

## Processing and privacy

A weighted RGB histogram supplies the initial palette for iterative color clustering. Local voting reduces isolated pixels. The solver joins small four-connected regions to neighbors using boundary length and color distance, then traces closed paths including holes. It fits each number inside the largest square found in the region. The color limit is an upper bound. Simple pictures may use fewer swatches.

Processing runs on the device with a worker and a main-thread fallback. The standalone page loads its scripts, shared styles, font and example from this repository. Downloads contain the simplified design or its palette. The website loads its normal navigation, analytics and account features. Only an explicit Save to Cloud request sends a rendered PNG to PhotoZone Cloud.

## Run and test

Serve the repository root over HTTP and open `/paint-by-numbers/`. Keep the [shared photo input](../shared/photo-input.js), [styles](../luminosity-masks/studio.css), [example](../focus-stacking/assets/butterfly.jpg), [Manrope assets](../focus-stacking/assets/) and [PDF library](../exif-photo-border/vendor/pdf-lib.min.js) available at their relative paths.

Run `node engine.test.cjs` to verify region geometry, label placement and repeatability. Run `node browser.cjs` with Chrome and Playwright Core. Set `CHROME_CHANNEL=msedge` for Edge. Optional environment variables are `PO_SITE` for the website HTML path, `PO_PORTRAIT` for an additional local photo and `PO_OUT` for a private test directory. Test artifacts can contain the selected test photo's pattern. Browser tests intercept requests locally and mock cloud saving.

## Credits

[MIT license](LICENSE) for the editor. Third-party assets include [pdf-lib](../exif-photo-border/vendor/pdf-lib-LICENSE.md), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) and the CC0 example [Orange butterfly on violet flowers by Dominik Scythe](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg).
