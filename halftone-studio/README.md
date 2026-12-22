# PhotoZone Halftone Studio

[Standalone editor](https://opensource.photozonegraphy.com/halftone-studio/) · [Website edition](https://photozonegraphy.com/tools/halftone-studio) · [MIT license](LICENSE)

![Butterfly in the four-ink Comic preset](preview.png)

## Make a print

Open, drop or paste a photo, or use one of four examples. Select Newsprint for a traditional single screen, Indigo for two spot colors or Comic for a simulated four-color print. Etched, Pop, Offset, Blueprint and Carbon explore other screen and ink combinations.

- **Screen** controls the number of cells across the long edge. Fewer cells make larger dots. Sampling width changes how much of the neighborhood contributes to the tone. Positive gain increases coverage most in the midtones.
- **Inks** sets paper, overprint blending, transparency, colors, screen angles and plate offsets. Select zero offset for aligned output. Switch off Multiply to use a light ink on dark paper.
- **Tone** adjusts exposure, contrast, gamma, inversion and coverage limits. In CMYK mode, black generation controls how much common darkness moves to the black plate.
- **Preview** offers individual plates, split comparison and up to 8× magnification. Drag or use arrow keys to pan a magnified result. Compare uses the same framing. Fine screens can show interference patterns at some preview scales.
- **Save style** downloads JSON containing settings only. Load it on another photo to reuse the look. Undo and redo retain 40 edits in memory. Replacing the photo starts a new session.
- **Export** draws the composite or the selected black plate without the comparison divider or preview zoom. PNG, WebP and SVG can preserve transparency. JPEG uses a background. ZIP contains the composite SVG, aligned black SVG plates and the reusable JSON style.

## Print and color limits

The four-color mode is an RGB simulation. It has no printer profile, trapping or press calibration. Plate files share an artboard and the chosen registration offsets. Some SVG applications ignore multiply blending or handle transparent backgrounds differently. Use PNG for a flattened proof and check separations with your printer. For a 10-inch long edge, a 100-cell pattern corresponds to 10 cells per inch. Set the physical size in your print software.

The engine uses summed-area tables for alpha-weighted RGB neighborhood samples, then generates rotated grids of circles, squares, diamonds or line segments. An inverse area lookup accounts for round dots extending beyond the cell boundary. Coverage readouts estimate mean tone targets. Actual ink use varies. Very small details may disappear.

## Files and privacy

Input supports browser-decodable JPEG, PNG, WebP and AVIF up to 40 MiB, 48 megapixels and a 20 to 1 aspect ratio. Sampling uses a long edge up to 1,152 pixels. Raster export draws the geometry at up to 4,096 pixels. Vector exports contain shapes without an embedded original. Large four-color layouts can be slow in SVG viewers.

The standalone tool loads scripts, styles, fonts and examples from the same repository. Photos are processed in this tab. The website edition also uses the shared website navigation, analytics and optional Cloud save. Save to Cloud sends the chosen output.

## Development

Serve the repository root over HTTP and open `/halftone-studio/`. Keep [input decoding](../shared/photo-input.js), [base styling](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-latin-wght-normal.woff2), [JSZip](../business-card-maker/vendor/jszip.min.js) and the example folders accessible.

Run `node engine.test.cjs` here. For browser tests, install Playwright Core in your test environment and run `node browser.cjs` with Chrome available. Set `CHROME_CHANNEL=msedge` for Edge. Optional variables include `PO_SITE` for the website HTML fixture, `PO_OUT` for a screenshot directory and `PO_PORTRAIT` for a WebP test file. Browser tests intercept network requests and stub Cloud save.

## Credits

Original editor code is MIT licensed. See [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) and [JSZip](../business-card-maker/vendor/jszip-LICENSE.md) for third-party licenses. The preview uses the butterfly example.

- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0.
- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain.
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain.
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0.
