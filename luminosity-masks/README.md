# PhotoZone Luminosity Mask Studio

[Open editor](https://opensource.photozonegraphy.com/luminosity-masks/) · [Website edition](https://photozonegraphy.com/tools/luminosity-masks)

Build grayscale masks for an external editor or use them to develop a photograph in the browser.

![Moraine Lake in split view with the first highlights mask](preview.png)

## Try a foreground adjustment

1. Open a landscape or use the lake example. Choose **Shadows 2**. White shows the strongest adjustment, black protects a pixel and gray applies a fraction.
2. In **Refine** choose **Linear gradient**. Drag from the foreground toward the horizon. Check the overlay, reverse the gradient if necessary and erase any spill.
3. In **Develop** try **Lift**. Check **Split → Before / After**, especially along the horizon. Use the clipping estimate as a guide when brightening.
4. Add a layer for a second region. Adjustments run from top to bottom. Each mask samples the original photo so changing the exposure above it leaves the selection stable.
5. Export an edited photo or a full-size grayscale PNG to paste into a layer mask with the same pixel dimensions, crop and orientation. Save a JSON recipe to reuse the settings and relative brush positions on another photo. The recipe contains no source image.

Try clicking **Sample** and then the photograph, dragging a band on the histogram, or using **Custom range** for numeric control. For color isolation use **Whole frame** and **Pick from photo**, then tune tolerance. Paint and erase adjustments follow the color and gradient filters. Use the Layers panel to reorder, duplicate, rename or bypass edits. ZIP includes the individual masks even for bypassed layers.

With focus in the editor, M switches to the mask, O to overlay, B to paint and E to erase. Brackets change brush size, 0 fits the photo, and Ctrl/Cmd+Z undoes an edit. Double-click a slider to reset it.

## How it works

- For a source value `x` in [0, 1], highlights use `x^p`, shadows use `(1-x)^p` and midtones use `(4x(1-x))^p`. The thumbnail columns correspond to `p = 1…4`. The green graph shows the tone curve before spatial and color refinements.
- Source choices include weighted sRGB, linear relative luminance, the individual RGB channels, chroma, maximum and minimum channels. The color filter measures RGB distance. It cannot distinguish subjects of the same color.
- The worker renders adjustments in horizontal bands. Interactive rendering uses smaller previews, up to 740 pixels during a drag and 1,550 pixels when settled. A color or tone pick reads the original working pixel. Export recalculates at the selected resolution.
- Coverage is the mean active mask including source alpha. RGB clipping estimates the fraction of visible edited preview pixels with at least one channel at 255. Preview statistics can differ at full resolution, especially around thin edges.
- Export a single 8-bit or 16-bit grayscale PNG, a ZIP of masks, a PNG cutout of the original with masked alpha, or an edited PNG, JPEG or WebP. JPEG flattens transparency onto white. Metadata is omitted. Higher bit depth preserves intermediate mask gradations but cannot recover blown highlights or add source detail.

## Limits

Open JPEG, WebP, PNG (including non-interlaced 16-bit grayscale or RGB) or unsigned 16-bit monochrome FITS. Use sRGB files for predictable results. The 16-bit path assumes sRGB values and does not convert embedded color profiles. Develop camera RAW files before importing. Input is limited to 80 MB, 16–16,000 pixels per side and 24 megapixels in the editor. Some larger browser-decoded photos can be reduced on import. Full size then refers to the reduced image. Use a smaller export or individual masks for a large ZIP on memory-limited devices. Each recipe supports six layers and up to 250 strokes per layer.

## Hosting and privacy

Serve the repository root over HTTPS or localhost and open `/luminosity-masks/`. There is no build step. Use a current browser with Web Workers, blob workers, canvas and compression streams. Allow same-origin scripts, fonts, images and blob workers. Keep the sibling asset paths below when self-hosting.

The standalone editor fetches static files and the example image. Photo processing and recipe import run locally. There is no analytics script or upload endpoint in the standalone editor. The website edition includes the site navigation, analytics, cookie controls and an optional **Save to Cloud** action that sends the chosen export. Download your work before closing the tab.

## Testing

Run from this directory with Node.js. Browser tests require Chrome and `playwright-core` available to Node.

- `node engine.test.cjs` checks grayscale precision, tonal responses, brushing, gradients, recipes and exports.
- `node browser.cjs` exercises the standalone interface with local requests. Optionally set `LM_SITE` to the absolute path of the website HTML to exercise that entry point with a simulated Cloud save. Set `LM_OUTPUT` to an existing directory for screenshots.
- `node photos.test.cjs` uses a local image collection specified by `LM_PHOTOS` to compare preview and export calculations at matched test dimensions. Test photographs are not bundled.

## License and credits

The studio code is [MIT licensed](LICENSE). Shared assets retain their own licenses.

- [PNG and FITS codec](../focus-stacking/src/codec.js) from PhotoZone Focus Stacking.
- [Manrope](../focus-stacking/assets/manrope-latin-wght-normal.woff2) under the [SIL Open Font License](../focus-stacking/assets/manrope-LICENSE.txt).
- [JSZip](../film-negative-converter/vendor/jszip/jszip.min.js) by Stuart Knightley and contributors under the [MIT option](../film-negative-converter/vendor/jszip/LICENSE.markdown).
- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain. The [example](../saliency-map-generator/assets/lake.jpg) is also shown in the screenshot. See the [repository notices](../THIRD_PARTY_NOTICES.md).
