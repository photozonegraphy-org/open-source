# Photo Exposure Scopes

[Standalone editor](https://opensource.photozonegraphy.com/photo-exposure-scopes/) · [Website edition](https://photozonegraphy.com/tools/photo-exposure-scopes)

![Exposure warnings, histogram and luma waveform over a lake photograph](preview.png)

Open one still JPEG, PNG or WebP up to 40 MiB, 32 MP and 12,000 pixels per side. Drop or paste a photo, or select an example. The browser decodes the image with its orientation applied. Analysis is local. No photo upload or saved project is involved. Downloaded files remain on your device. The website edition includes the usual PhotoZone site scripts.

## Inspecting a photo

- Select Original to check the original image and readings at 0 EV. Click again to restore the adjustment. Moving the exposure slider leaves Original mode. The slider scales linearized sRGB channels by 2 raised to the EV adjustment, then re-encodes to 8 bits. It cannot restore detail from clipped data.
- Choose Only 0 / 255 to inspect exact endpoints, or move the warning limits inward for a margin. All channels tests black or white. Any channel also includes saturated colors. Blue marks lows, red marks highs and magenta marks pixels meeting both conditions. A saturated primary can contribute to both percentages.
- The histogram counts 256 levels with an optional logarithmic count scale. Hover over it or use the level slider to inspect counts. Luma uses rounded 0.2126 R + 0.7152 G + 0.0722 B on encoded values. The waveform uses 320 horizontal bins. Parade draws the three channels in sequence. Density is displayed logarithmically. P5, median and P95 use nearest-rank percentiles.
- Drag an area to limit the measurements. Click to lock a sample and move it with arrow keys. Hold Shift for ten-pixel steps. Escape clears the sample and area. The sample reports the pixel before overlay colors.
- Preview images use up to 1,440 pixels on the long edge. Full-resolution statistics count nontransparent pixels once, including partial alpha. Tiny details and the apparent width of zebras can differ at preview size. Inspect the exported overlay for full detail. The analysis describes decoded display values and cannot measure sensor headroom.
- The CSV includes the complete histogram and active thresholds, area and counts. The PNG report includes a preview of the entire image even when a region is selected. Current view exports the full-resolution display including any diagnostic overlay. Adjusted PNG or JPEG exports the current exposure without the overlay. JPEG flattens transparency onto white.

## Setup and tests

Serve the repository root on localhost or HTTPS. Keep the sibling [styles](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt), [header reader](../photo-delivery-checker/engine.js), [image decoder](../shared/photo-input.js) and example files in place. The lake is requested on launch. Additional examples load on request.

Run `node engine.test.cjs` for calculations. Run `node browser.cjs` with Chrome and playwright-core installed. Set ES_SITE to the absolute website HTML path to test both hosts. Tests serve local files through intercepted browser requests and stub external site scripts.

## Credits

Project code uses the [MIT license](LICENSE).

- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain. The preview uses this example.
- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0.
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain.
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0.
