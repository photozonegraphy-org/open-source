# PhotoZone Name Mosaic

[Open the editor](https://opensource.photozonegraphy.com/name-mosaic/) · [Website edition](https://photozonegraphy.com/tools/name-mosaic)

Turn a photo into a typographic portrait using one name or a short phrase. The lettering carries the picture. Zoom in to read it, then choose **Fit** to see the whole composition.

![A butterfly composed of the word PhotoZone](preview.png)

## Make a portrait

1. Open, paste or drop a JPEG, PNG or WebP image. Choose a close-up with a distinct silhouette.
2. Enter up to 48 characters. Pick a heavy font and increase the target row count for finer detail. Reduce it to make names larger. Adjust row spacing and staggering.
3. Use **Read name**, double-click, pinch or scroll to inspect the letters. Drag or use arrow keys to move around. The focused canvas also accepts +, − and 0. Compare the mosaic with the original using the split slider.
4. Choose a palette or adjust ink, background, exposure, contrast, saturation, midtones and edge detail. **Reset style** preserves your wording.
5. Use **Export** to save the whole composition, regardless of zoom or comparison mode.

| Format | Best use |
| --- | --- |
| HTML | Interactive sharing. Download and open the file locally in a browser with JavaScript enabled. The viewer works offline and supports up to 256× zoom. |
| SVG | A vector portrait with complete text elements and color gradients. Dense layouts can be slow to open. Some design apps substitute fonts or ignore gradients. |
| PNG or WebP | Sharing an image or printing. Use the letter height estimate to avoid losing small letters. The website can also send a PNG to PhotoZone Cloud. |

## How the lettering works

The layout measures the shaped text and its ink bounds. It fits whole repetitions into rows, with an optional half-cell offset. Target density adjusts for very narrow photos and caps the workload near 85,000 words. The color sampler retains detail across a name by using multiple samples per row. A canvas text mask takes the sampled colors in one compositing pass. Zoom redraws visible cells. SVG uses a horizontal gradient per row.

Processing stays in the browser. Only the website's explicit cloud action uploads the generated PNG. SVG and HTML include the chosen font and license, the name and sampled color information. The original file is omitted. Anyone receiving the result can read the name and may recognize the subject or recover a low-resolution color map.

- Inputs up to 40 MiB, 24 megapixels, 10,000 pixels per side and 20:1 in either orientation.
- Raster downloads up to 8,192 pixels on the long edge and 34 megapixels. Choose a smaller output on low-memory devices.
- Ten font choices, with automatic Bengali and Arabic font selection. Mixed scripts and unsupported characters can depend on system fonts. Inspect the result before distribution.

## Development

Serve the repository root over HTTP and open `/name-mosaic/`. Keep the relative paths to `shared/photo-input.js`, `luminosity-masks/studio.css`, `focus-stacking/assets/` and `watermark/fonts/`. No build step or AI model is required.

Run `node engine.test.cjs` for deterministic layout and color tests. Run `node browser.cjs` with Playwright Core and Chrome installed. Set `CHROME_CHANNEL=msedge` to test Edge. The browser tests serve local assets through intercepted requests. Optionally set `PO_SITE` to the website HTML file, `PO_OUT` to an existing output directory and `PO_PORTRAIT` to an additional local test image. Cloud storage is mocked.

## Credits

The editor is [MIT licensed](LICENSE). See the [font sources and individual licenses](../watermark/fonts/README.md) and [Manrope license](../focus-stacking/assets/manrope-LICENSE.txt). The [example photo](../focus-stacking/assets/butterfly.jpg) is [Orange butterfly on violet flowers by Dominik Scythe](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg), CC0.

Further reading includes [Structure-based ASCII Art](https://ttwong12.github.io/papers/asciiart/asciiart.html), [text measurements](https://developer.mozilla.org/en-US/docs/Web/API/TextMetrics) and [SVG gradients](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/linearGradient).
