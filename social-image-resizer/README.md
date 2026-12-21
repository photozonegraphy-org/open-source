# Social Media Image Resizer

[Standalone editor](https://opensource.photozonegraphy.com/social-image-resizer/) · [Website edition](https://photozonegraphy.com/tools/social-image-resizer)

Drop one photo and see eight social crops together. Download one image or a ZIP organized by platform.

![Editor showing eight versions of a butterfly photograph](preview.png)

## One photo, several compositions

1. Open, paste or drop a JPEG, PNG or WebP. The built-in example opens automatically. A new photo resets framing and keeps your chosen sizes.
2. Choose Everyday, Feed posts, Stories, Profiles, Covers or All sizes. Mix individual presets and up to eight custom sizes under Choose sizes. Save set locally stores only your size choices in this browser. Load set and then Use sizes to recall them.
3. Click or drag on the original to set a shared focal point. Drag an output to override just that size. Use the arrow keys for small adjustments and Shift with an arrow for larger steps. Edit opens a larger view with its own zoom and fit options. Relink returns that version to shared framing.
4. Review the enlargement warnings. The percentage kept describes source area. Choose a solid or blurred fill to preserve the whole frame. Transparent margins require PNG or WebP. JPEG uses the chosen matte. Profile circles and composition lines are guides and never export.
5. Choose quality, an optional file name and a per-file target in KiB. The editor tests encoded JPEG or WebP sizes by adjusting quality. If a file cannot meet the target, the batch stops and identifies the version. PNG uses lossless encoding. Export uses the decoded original, even when previews have been scaled down. Identical frames share a single encoding step. A link lets you download the last export again for two minutes or until you open another photo or replace the export.

## Dimensions and limits

The 32 presets cover Instagram, Facebook, X, LinkedIn, Pinterest, YouTube, TikTok and Bluesky. See [engine.js](engine.js) for the exact sizes. Presets are practical output choices. Check the destination app for current limits, cropping and interface overlays. Reference guides include [Instagram resolution](https://www.facebook.com/help/instagram/1631821640426723/), [YouTube thumbnails](https://support.google.com/youtube/answer/72431?hl=en), [X profiles](https://help.x.com/en/managing-your-account/how-to-customize-your-profile) and [Hootsuite's cross-platform guide](https://blog.hootsuite.com/social-media-image-sizes-guide/).

- One still image per run, up to 40 MiB, 32 megapixels and 12,000 pixels per side. Animated input produces a still.
- Custom dimensions from 64 through 6,000 whole pixels per side, up to 12 megapixels each.
- Outputs render sequentially. A set can contain up to 200 MiB of encoded images before ZIP packaging. On low-memory devices use smaller sets.
- Upscaling cannot recover missing detail. Canvas exports re-encode pixels and do not copy source EXIF data.

## Local processing and dependencies

Serve the repository root over HTTP or HTTPS and open `/social-image-resizer/`. The standalone tool requests its scripts, style sheets, font and sample from the same host. Keep the sibling directories available. The website edition additionally uses the site's shared navigation, analytics and optional Save to Cloud integration. That action passes the rendered files to PhotoZone Cloud. Local export does not upload the input.

Find subject with AI loads U²-NetP and ONNX Runtime on demand in a worker. A summed-area table scores the amount of predicted subject inside candidate windows at each ratio, with a preference for centering the subject. Check groups, low-contrast scenes and very wide banners manually. Selecting a point on the original switches back to manual focus.

- [Editor license](LICENSE) · [shared photo decoder](../shared/photo-input.js) · [shared styles](../luminosity-masks/studio.css)
- [JSZip license](../business-card-maker/vendor/jszip-LICENSE.md) · [AI model and runtime notices](../bg-remover/THIRD_PARTY_NOTICES.md)
- [Manrope license](../focus-stacking/assets/manrope-LICENSE.txt) · [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0

## Tests

From this folder, run `node engine.test.cjs` for deterministic geometry, focal placement, naming and size checks. Run `node browser.cjs` with playwright-core available and Chrome installed. Set CHROME_CHANNEL to msedge to use Edge. The browser test routes static requests to the local checkout, runs real inference and validates generated archives. Set PO_SITE to the local website HTML path to include that edition with Cloud mocked. Set PO_OUT to an existing scratch folder to save test artifacts.
