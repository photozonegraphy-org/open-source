# Selective Color Studio

[Website editor](https://photozonegraphy.com/tools/selective-color) · [Standalone editor](https://opensource.photozonegraphy.com/selective-color/) · [Technical summary](llms.txt)

![Butterfly with a split color preview](preview.png)

## Change one part of a photo

1. Open, drop or paste a still JPEG, PNG or WebP. The examples start with edits. Your own photos start unchanged. Export before opening another image or leaving the page.
2. Choose one of eight color circles or use **Sample color** and click a colored pixel. The square holds one sample range. Sampling again moves that range with its existing adjustments. The eyedropper always reads the original preview. Dots mark adjusted bands.
3. Use **Mask** to check the selected hue, chroma and tone coverage. White means full selection and gray indicates a partial selection. Narrow the half-width or increase feathering for softer transitions. Double-click a slider to reset it.
4. Adjust hue, saturation and lightness. **Keep only this color** fades other colors to monochrome. Protect paints areas that retain the original photo across all edits. Restore erases protection. Brush diameter is a percentage of the shorter image dimension.
5. Inspect the result with Split, the comparison slider and zoom. Pan drags the enlarged preview. Save a JSON preset to reuse the color settings. It excludes the source and strokes. Export always renders the full result, including protection, without comparison or mask overlays.

## Processing

[engine.js](engine.js) uses continuous HSL adjustments on 8-bit sRGB pixels. A 0.1 degree lookup table combines the nine ranges based on the original hue. Overlapping adjustments add. Saturation and lightness adjustments interpolate toward their upper or lower bounds. A smooth low-chroma cutoff reduces changes near gray. Tone targeting uses HSL lightness. This is a creative photo editor with no RAW processing, color profile preservation or metadata copying.

[app.js](app.js) limits input to 40 MiB, 32 MP and 12,000 pixels per side. It scales the preview to at most 1,320 pixels on the long edge. Fine details can differ at full resolution. Export uses the original decoded dimensions and processes 192 rows per pass. Canvas size and available memory still limit large files. PNG preserves transparency. JPEG uses a white background. WebP depends on browser encoding support.

## Development and credits

Serve the repository root over HTTP and visit `/selective-color/`. The editor loads a [shared decoder](../shared/photo-input.js), [shared styles](../luminosity-masks/studio.css), the shared font, and example images. Photos selected by the user are processed on the device. The website edition includes PhotoZone navigation, analytics, consent and footer scripts.

Run `node engine.test.cjs` for pixel, mask, preset and strip tests. Use `node browser.cjs` with Playwright Core available and Chrome installed. Set `CHROME_CHANNEL=msedge` to use Edge. Set `PO_SITE` to the website HTML file path to include that edition. The harness serves local assets and stubs the website shell. Set `PO_OUT` to an existing folder for screenshots and sample exports.

Code is [MIT licensed](LICENSE). Example photographs retain their original terms.

- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain.
- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0.
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain.
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0.
