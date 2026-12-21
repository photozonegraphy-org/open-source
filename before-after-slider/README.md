# Before and After Slider Maker

[Website edition](https://photozonegraphy.com/tools/before-after-slider) · [Standalone editor](https://opensource.photozonegraphy.com/before-after-slider/) · [Technical summary](llms.txt)

![Moraine Lake split comparison](preview.png)

## Prepare a pair

Choose **Open two photos** or drop a pair of JPEG, PNG or WebP files into the editor. Drop a single file on a side to replace it. The example compares a monochrome rendering with the original photo. Use **Swap sides** to reverse the photographs. Caption positions stay fixed.

Set the frame ratio before matching. In **Align photos**, choose the image to move. Drag to position it, or use the scale, offset and rotation controls. Cover fills the frame. Contain shows the entire image against the matte at the default scale.

For two-point alignment, tap two widely separated landmarks in Before, then the same landmarks in After in the same order. This fits a similarity transform on top of the current After placement. Overlay and Difference help check alignment. Changes in color or light also appear in Difference. A single transform cannot compensate for parallax, perspective changes or a moving subject.

## Export

- Drag the divider or use the range input. Choose a vertical or horizontal wipe, dissolve or circular spotlight. Labels, divider and credit are optional.
- Interactive HTML includes a local viewer and both framed JPEGs. The viewer opens without network requests. Anyone who has the file can extract both photographs. Share it only when both frames are suitable for the audience.
- PNG, JPEG and WebP export the current comparison position. The website edition can send an exported still to PhotoZone Cloud on request.
- GIF exports a loop at 12 fps. MP4 and WebM export one complete cycle using the selected frame rate. Browser video encoder support varies. Use the hosted page or localhost.
- Motion outputs use even dimensions and a maximum long edge of 720 px for GIF or 1,920 px for video. HTML is capped at 2,560 px. Stills allow up to 6,000 px and 24 MP. Input limits per photo are 40 MiB, 10,000 px per side and 24 MP. The canvas uses 8-bit color and flattens transparency onto the matte. Exports do not preserve original metadata.

## Development

Serve the repository root over HTTP and visit `/before-after-slider/`. [engine.js](engine.js) handles framing, point matching, rendering and the standalone HTML viewer. [app.js](app.js) handles the interface, file decoding and exports. The editor does not upload photos unless you explicitly choose Save to Cloud. The website includes the normal PhotoZone navigation and analytics. No automatic draft storage is provided.

Run `node engine.test.cjs` for timing, sizing and alignment tests. With Chrome and Playwright Core installed, run `node browser.cjs` for local browser and export checks. The browser tests expect MP4 and WebM encoding support. Set `CHROME_CHANNEL=msedge` for Edge, `PO_SITE` to the local website HTML path for both editions and optionally `PO_OUT` to an existing directory for output samples. Requests are intercepted and website shell services are stubbed.

## Credits

Project code uses the [MIT license](LICENSE). The editor reuses the [shared image decoder](../shared/photo-input.js), [base interface styles](../luminosity-masks/studio.css), local Manrope font and [Depth Motion Studio export helper](../depth-motion-studio/src/export.js). The [encoder bundle](../depth-motion-studio/vendor/encoder.mjs) loads on demand and contains [gifenc](../depth-motion-studio/vendor/gifenc-LICENSE.md) and [Mediabunny](../depth-motion-studio/vendor/mediabunny-LICENSE.txt). See [dependency notices](../depth-motion-studio/THIRD_PARTY_NOTICES.md). Serve modules as JavaScript and allow cross-origin reads from the website.

[Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain, is reused from the Saliency Map Generator.
