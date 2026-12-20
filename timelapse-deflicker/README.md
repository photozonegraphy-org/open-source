# PhotoZone Time-Lapse Deflicker

[Standalone editor](https://opensource.photozonegraphy.com/timelapse-deflicker/) · [Website edition](https://photozonegraphy.com/tools/timelapse-deflicker) · [Source and tests](https://github.com/photozonegraphy-org/open-source/tree/main/timelapse-deflicker)

Reduce frame-to-frame changes in exposure in a still-photo sequence. Open 3 to 300 JPEG, PNG, WebP or browser-supported AVIF photos. Process RAW images first. The example simulates a camera move and exposure changes from a single photograph.

- Draw a metering rectangle on a stable surface. Choose a trimmed log average, median brightness or mean luminance. Compare the measured and predicted EV curves. Drag the split view to inspect the correction.
- Follow a gradual change in lighting, match the scene median or lock exposure to a reference frame. Set manual exposure keyframes, define separate scenes, exclude transient flashes from the trend and control the maximum correction and highlight roll-off.
- Save numbered JPEG or PNG frames with an exposure report in a ZIP, one current frame, a CSV or a silent video. MP4 and WebM need a compatible browser encoder and matching output dimensions.
- Photos are processed locally. The website edition offers optional Save to Cloud for the chosen export. Filenames are included in the CSV. Changes last only for the session.

![Time-lapse editor with the example sequence](preview.png)

## Working with a sequence

Check numeric filename order under Frames before editing. File modification time may differ from capture time. Scrub the chart, use the filmstrip or press the arrow keys while the preview has focus. Space toggles playback. Ctrl or Command with Z restores the preceding edit. Shift adds redo.

Use the Natural preset for a first pass. For a sunset, keep the target on Follow gradual changes. A wider radius can reduce slowly varying flicker but may smooth real lighting changes. Studio matches a constant median. Match this frame uses a reference in the current scene and defaults to the first included frame in other scenes. Mark cuts before setting references. Excluded frames still receive corrections. The offset of the nearest keyframe holds outside the keyed range within each scene. Use a zero keyframe to end a manual correction.

## How it works

The reusable engine converts the sampled sRGB channels to linear light and measures relative luminance using the [W3C sRGB coefficients](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance). The meter samples a preview up to 224 pixels on the long edge. It stores brightness in stops relative to display white. These values do not represent capture metadata or absolute scene EV.

The default estimator drops 15% of each end of a log-luminance histogram. Median mode averages the central 2%. The trend follows a locally weighted line with two residual-based reweighting passes. Short neighborhoods with fewer than three usable samples fall back to the local median or the closest included frame. Automatic delta equals target minus measured exposure, scaled by strength and limited before adding keyframes and overall bias. The combined gain is bounded to ±5 EV. A channel lookup table applies the gain in linear light with an optional highlight shoulder. The green curve predicts gain before clipping and roll-off. The editor uses 8-bit canvas output, flattens transparency on black and does not copy camera metadata.

This corrects global brightness changes. It cannot restore clipped detail, fix rolling bands, match white balance or stabilize motion. Inspect footage containing mixed light, moving subjects and large areas near black or white.

## Limits and hosting

- Each source image can contain up to 32 MP with sides between 16 and 16,000 pixels. Memory limits vary by browser. ZIP generation holds encoded files in memory and limits their combined size to 256 MB. Use smaller dimensions or JPEG for longer sets.
- Video output uses the browser's H.264, VP9 or VP8 encoder. It caps the long edge at 1,920 pixels and rounds dimensions down to even values. The preview uses smaller proxies and an independent playback speed. Export uses the chosen frame rate and decodes the files again.
- Serve the open-source repository root over HTTPS or localhost, keeping the relative paths below. The editor loads JSZip, styles, a font and the example photo from the same repository. Video export loads the shared encoder on demand. The integrated page also loads site navigation, footer, analytics, privacy and account services.
- Run `node engine.test.cjs` in this folder. Run `node browser.cjs` with Chrome and Playwright Core installed and H.264 and WebM support. Browser tests intercept requests locally. Optional environment variables `TL_SITE` and `TL_OUT` specify the website HTML and an existing screenshot directory. The Cloud test uses a simulated destination.

## Credits

[MIT license](LICENSE). The demo and preview use the [Moraine Lake photo](../saliency-map-generator/assets/lake.jpg) by [Gorgo](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg), released into the public domain.

Shared assets include [studio styles](../luminosity-masks/studio.css), [Manrope under the SIL OFL](../focus-stacking/assets/manrope-LICENSE.txt), [JSZip under its MIT option](../film-negative-converter/vendor/jszip/LICENSE.markdown) and the [video bundle](../depth-motion-studio/vendor/encoder.mjs). See the [source and build notices](../depth-motion-studio/THIRD_PARTY_NOTICES.md) for Mediabunny under MPL 2.0 and gifenc under MIT. Browser tests reference the existing example photos in Sensor Dust Remover, Lens Correction, Saliency Map Generator, Focus Stacking and Film Negative Converter.

### Photo import compatibility

For self-hosting, include [the browser image loader](../shared/photo-input.js). It retries local image decoding with a browser image element if the bitmap decoder is unavailable or rejects a file. File support still depends on browser codecs. No image is sent to a server by the loader.
