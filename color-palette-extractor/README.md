# Color Palette Extractor

[Standalone](https://opensource.photozonegraphy.com/color-palette-extractor/) · [PhotoZone website](https://photozonegraphy.com/tools/color-palette-extractor)

Open, paste or drop a photo. Use Select area to analyze a rectangle, Eyedropper for a single pixel or neighborhood, and Connected area to isolate touching colors. The sample drawing is generated locally.

## Offline use

From the repository root with a current Node.js release, run `node color-palette-extractor/bin/serve.mjs` and visit http://127.0.0.1:43815/. No install, API key, model or photo upload is required. Run `node --test color-palette-extractor/tests/core.cjs` for engine tests. Serve the full folder including assets and allow blob workers. The standalone app includes no analytics. The website edition loads site scripts and standalone resources, with an optional explicit Cloud save.

## How it works

- `src/core.js` provides analysis, color conversion, contrast and replacement functions. Require it directly in Node.js or call paletteEngine() in a browser. Supply row-major RGBA Uint8ClampedArray data, integer image width and an in-bounds rectangular selection. See tests for parameters.
- `src/app.js` manages the interface, worker, canvas and exports. RGB grouping uses 4, 5 or 6 high bits per channel. Opacity-weighted samples initialize and refine OKLab centers. Accent priority favors separated chromatic seeds. The displayed color is a sampled representative from each group. Coverage counts eligible pixels, independent of opacity weighting. Ties and RGB binning can change which representative appears.
- Exact mode ranks individual RGB triplets by pixel count and uses an additional 64 MiB counter array. Very colorful photographs can have many ties. Histograms use every eligible pixel in all modes. The luma histogram uses weighted encoded sRGB, distinct from linearized relative luminance used for text contrast.
- Connected replacement uses four neighbors, an OKLab distance threshold and optional falloff in color space. Global effects follow the replacements. Apply commits a replacement to history. Undo and redo operate on replacements. Natural resets effects. To capture only the edited palette, select Analyze edited image before export.
- Palettes export to JSON, CSV, CSS, Tailwind theme CSS, GIMP GPL, SVG and PNG. Histogram CSV contains bins and counts. The image download uses the current edits including the active draft, regardless of mask or original view.

## Limits

The browser decodes to 8-bit sRGB. Single-pixel readings describe decoded canvas data, including browser color management and alpha rounding. CSS keywords are approximate unless marked exact. CMYK values are rough conversions without a press profile. Contrast assumes opaque solid colors. Choose an unlocked, browser-decodable image up to 16 MP and 16,384 pixels per side. Animation uses one frame. The interactive preview is limited to 1,280 pixels on its long edge. Fine boundaries can differ at export when the algorithm runs at full size. Large images, high precision and multiple edits require extra time and memory. Use PNG for transparency. JPEG flattens against white.

## References

[CSS Color 4](https://www.w3.org/TR/css-color-4/) covers OKLab, sRGB and color difference. [WCAG contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) describes text thresholds. [Canvas pixel access](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/getImageData) describes pixel formats.

PhotoZone Graphy code is MIT licensed. See [third-party notices](THIRD_PARTY_NOTICES.md).
