# PhotoZone Astro Star Reduction

[Standalone editor](https://opensource.photozonegraphy.com/astro-star-reduction/) · [Website edition](https://photozonegraphy.com/tools/astro-star-reduction) · [Source and tests](https://github.com/photozonegraphy-org/open-source/tree/main/astro-star-reduction)

Reduce the apparent size, brightness and halos of stars in a single night photograph or a developed stack. All image processing happens in the browser. No account or model download is required.

- Open one JPEG, PNG, WebP or browser-supported AVIF up to 32 megapixels and 100 MB. Each side must be between 32 and 16,000 pixels. Develop RAW or FITS files first.
- Inspect up to 20,000 detected candidates. Filter by estimated diameter, sensitivity, roundness, brightness and sky boundary. Brush over stars to protect or release them. Manually add up to 300 missed points.
- Choose Subtle, Balanced, Deep sky or Halo control. Fine-tune size reduction, core dimming, halo suppression and overall mix. Review a draggable comparison, 1:1 detail, selection overlay and mask. Undo and redo edits.
- Save an original-size PNG, JPEG, supported WebP, grayscale reduction mask or CSV star catalog. The website edition offers optional Save to Cloud for the chosen export. The standalone editor uses local files and shared visual styles.
- Designed for photographic editing. Width and brightness estimates are in image pixels and 8-bit display values. Crowded stars, saturation, city lights, noise and elongated stars can affect selection. Review results before exporting.

![A simulated night sky before and after reduction](preview.png)

## First edit

1. Open a photo or explore the generated example. The detector runs once when a photo opens. Moving a filter reuses the detected peaks and updates the selection immediately.
2. Check Stars to see the original with selection marks. Cyan indicates selected stars. Gold shows protection. Set Sky from top to exclude foreground lights below a horizontal boundary. Use Protect for individual star centers. Manual points ignore automatic filters. Click an added point again to remove it.
3. Start with Subtle. Move the comparison divider, scroll over the photo to zoom, or Shift-drag to pan. Choose Inspect largest selected star to check a bright feature. Use Fit to return to the whole image. Ctrl or Command with Z undoes the last edit while the editor has focus. Add Shift to redo.
4. Check the result at 1:1. An aggressive setting can make sharp stars disappear. Use the star size range to exclude very small points and large saturated cores. The reduction mask shows the strength applied where pixels changed. Overall mix at zero preserves the input pixels in the lossless output.

## Method and limits

The detector searches luminance peaks at source resolution in a web worker where available. It examines a bounded pool of local maxima, estimates the center and local background, and samples radial profiles in 16 directions. Opposite half-height crossings give a width estimate. The roundness filter compares the shorter and longer diameters. Dense fields can exceed the candidate limit. Crop to the region of interest to look for missed stars.

Size reduction applies a circular gain to the signal above the local background. The size control targets an ideal Gaussian profile. Actual reductions depend on the source shape, pixel sampling and other controls. Core dimming adjusts the peak while halo suppression emphasizes the wings. The renderer softens the influence near the edge and processes the full resolution in horizontal bands. Protected cores are excluded even where another footprint overlaps. This is an artistic adjustment to an 8-bit browser image. Use dedicated scientific software for photometry or calibrated measurements.

The CSV includes zero-based pixel coordinates measured from the upper left, width in pixels, peak brightness, roundness, detection source and selection flags. Manual entries have a user-set diameter and no measured roundness. The editor does not copy camera metadata to the exported image. JPEG flattens transparency onto black. Keep the original separately. Reloading the page discards the session.

## Hosting and testing

Serve the repository root on localhost or HTTPS, keeping sibling asset paths intact. Detection uses a worker created from the local engine. Permit blob workers for this feature. The website edition also loads site services including navigation, footer, account controls, analytics and optional Cloud saving.

Run `node engine.test.cjs` from this directory to check artificial star profiles and pixel behavior. Run `node browser.cjs` with Chrome and Playwright Core available on the Node module path. The browser tests use local intercepted routes, generated images and a simulated Cloud save. Optional environment variables `AR_SITE` and `AR_OUT` point to the website HTML and an existing screenshot directory.

## Credits

[MIT license](LICENSE). The editor draws a repeatable mountain landscape and artificial star field locally. It uses [shared studio styles](../luminosity-masks/studio.css) and [Manrope under the SIL Open Font License](../focus-stacking/assets/manrope-LICENSE.txt).

### Photo import compatibility

For self-hosting, include [the browser image loader](../shared/photo-input.js). It retries local image decoding with a browser image element if the bitmap decoder is unavailable or rejects a file. File support still depends on browser codecs. No image is sent to a server by the loader.
