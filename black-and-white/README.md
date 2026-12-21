# Black and White Darkroom

[Website edition](https://photozonegraphy.com/tools/black-and-white) · [Standalone editor](https://opensource.photozonegraphy.com/black-and-white/) · [Source code](https://github.com/photozonegraphy-org/open-source/tree/main/black-and-white)

Convert a color photograph to monochrome, mix the source channels, and paint light or shadow onto individual areas. Use the same print look on up to 20 photos with independent brush edits on each.

![Moraine Lake split comparison with the Silver look](preview.png)

## Make a print

1. Open one or more photos together, or drop them on the editor. Opening a new set replaces the previous session. The example starts with Silver. Your files start with Neutral.
2. Browse the 12 looks in the horizontal strip. The thumbnails use the current photo and show each preset before local edits. Choosing a look replaces the shared sliders and retains brush work.
3. Change the relative weights of red, green and blue in the source. More red can lighten warm subjects relative to a blue sky. All three sliders at zero give equal weights. The color filter buttons change only the mix.
4. Adjust exposure and contrast, shape shadows and highlights, raise the black floor or add grain, edge darkening and cool or warm toning. Set tone to zero for neutral grays. Compare the result against the original by dragging the divider or moving its slider.
5. Choose **Dodge** to brighten, **Burn** to darken or **Erase** to return the painted area toward the global look. Adjust diameter and strength, then paint. Successive dabs build up the effect. Keyboard users can focus the preview, position the brush with arrow keys and apply it with Enter or Space. Shift increases the step. Escape exits brush mode.
6. Brush undo, redo and clear affect only the current frame. Reset look restores Neutral and keeps local edits. Select a frame for individual export or save the batch as a numbered ZIP. View modes, clipping warnings and the cursor are never printed.

## Processing

- Source RGB values are converted to linear light. The normalized channel mix is multiplied by exposure and the local brush map, encoded to sRGB, then processed through a tone curve. Edge darkening, position-based grain and toning finish the print.
- The histogram measures preview tones before the optional tint. Red highlights indicate an output channel at 255. Blue indicates black. The preview and local brush maps use a maximum long edge of 1,280 pixels. Export uses the decoded original at the chosen dimensions and scales the brush map to match. Grain is evaluated at the output resolution. Fine detail and compression may differ from the preview.
- Input supports JPEG, PNG, WebP and browser-supported AVIF. Animated images yield a still frame. Use a RAW developer before importing camera originals. Canvas processing uses 8-bit sRGB. Exports are JPEG with white behind transparency, or PNG and WebP with alpha. The editor does not copy source EXIF.
- Limits per file are 40 MB, 40 megapixels and 16,384 pixels per side. Select up to 20 files totaling 300 MB. The ZIP accepts up to 300 MB of encoded pictures. Large images may still exceed device memory. Cancel stops between strips or discards an in-progress encoding or archive when it completes.
- Photos and adjustments stay in browser memory. Reloading or clearing the editor discards them. No account or upload is required.

## Development

Serve the repository root on localhost or HTTPS and open `/black-and-white/`. Preserve the relative paths to the [shared styles](../luminosity-masks/studio.css), [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt), [JSZip](../exif-photo-border/vendor/jszip/jszip.min.js) ([license](../exif-photo-border/vendor/jszip/LICENSE.markdown)) and [example photo](../saliency-map-generator/assets/lake.jpg). The example loads on startup. The website edition also includes PhotoZone navigation, consent, analytics and footer scripts.

- `engine.js` contains reusable pixel processing, presets, histogram and export helpers. `app.js` manages the browser interface, brush maps, file handling and ZIP output.
- Run `node engine.test.cjs` for channel mixing, grayscale accuracy, transparency, warnings and strip rendering checks.
- Run `node browser.cjs` with Chrome and playwright-core available. The tests use intercepted local assets. Set DK_SITE to the absolute website HTML path to exercise both editions.

[Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain. This tool's code is [MIT licensed](LICENSE). Third-party assets retain their original terms.
