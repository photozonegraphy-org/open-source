# Slit-Scan Studio

Build a still photograph out of time. For example, put a camera beside a railway line, hold it still and record a passing train. A single column at the platform edge can reveal the whole train as it passes. Try the built-in light ribbons to explore the technique without a file.

[Open the standalone studio](https://opensource.photozonegraphy.com/slit-scan-studio/) · [Website edition](https://photozonegraphy.com/tools/slit-scan-studio) · [Source](https://github.com/photozonegraphy-org/open-source/tree/main/slit-scan-studio)

![Studio showing a light ribbon scan and its source frames](preview.png)

## Start a scan

1. Choose **Open media** or drop one seekable video or 2–300 equally sized JPEG, PNG, WebP or browser-supported AVIF photos. For a burst, check numeric filename order in **Time**. File modification date and import order are also available.
2. Choose vertical strips for a left-to-right output, horizontal strips for top-to-bottom. **Photo finish** samples one location. In **Source**, drag the green line across the subject's path. Adjust output width or height to change the apparent speed and proportions.
3. Try **Time slice** to move across the scene, **Wave** for an oscillating scan or **Draw path** for a custom trajectory. The graph runs from the first output line to the last. Its top edge is the first source column or row. Focus the graph and use the arrow keys to select and adjust its 65 control points.
4. Scrub the filmstrip and set the in and out points. Reverse, ease or repeat time. Bounce reverses every second pass. Turn off blending for hard frame boundaries. The time map shows earlier moments in blue and later moments in gold. Drag on the composite to inspect a moment. With the canvas focused, use Left and Right to step or Space to play. Compare has a draggable divider.
5. Adjust exposure, saturation and contrast under **Finish**. Export PNG, JPEG or WebP, or download the CSV map. Transparent pixels composite over black. The default output fits inside 1920 × 1920. Choose source size or set each dimension independently, 32–8192 pixels per side and at most 16 MP.

## Timing and limits

- Each source frame must be 32–16,000 pixels per side and at most 32 MP. Large files may exceed browser memory. The live preview uses reduced copies and can miss thin details. Export reads originals one at a time and groups strips by frame.
- Video samples use the midpoint of each equal interval. Under **Time**, choose a narrower interval and 2–300 samples to control the density. Resampling starts a fresh scan. Where available, the studio checks presentation timestamps and retries seeks that land ahead. Codecs, keyframes and variable frame rates can still produce duplicate or approximate samples. For exact ordering use numbered stills. This creative effect is unsuitable for timing races.
- CSV line and sample numbers start at 1. Axis x means columns and y means rows. Weight B is the fraction contributed by sample B. Video seconds give requested times, with separate decoded timestamps where the browser exposes them.
- Save and load a JSON preset to reuse the scan, timing, output size and finish. The trim adapts to the sample count. Media, file order, video import interval, encoder and quality stay separate. Undo and redo cover scan edits. Replacing media or clearing ends the session.
- Source files stay in the tab. Only the website edition includes an optional Save to Cloud action for the chosen export.

## Run and test

Serve the repository root over local HTTP and visit `/slit-scan-studio/`. No application build or server-side media processing is needed. Keep the shared stylesheet and font assets at their relative paths.

From this folder run `node engine.test.cjs` for sampling and validation tests. Run `node browser.cjs` with Playwright Core available to Node and Chrome installed with VP8 and H.264 encoding support. Set SS_SITE to an absolute website HTML path for the additional website and mock Cloud checks. Set SS_OUT to an existing directory to save a screenshot. The browser tests generate a numbered burst and two videos locally.

## Credits

PhotoZone Graphy · [MIT license](LICENSE). Original procedural light ribbon demo. Uses the [shared editor styles](../luminosity-masks/studio.css) and [Manrope license](../focus-stacking/assets/manrope-LICENSE.txt). Browser tests generate video fixtures with the [Depth Motion encoder](../depth-motion-studio/vendor/encoder.mjs) under its [third-party notices](../depth-motion-studio/THIRD_PARTY_NOTICES.md).

### Photo import compatibility

For self-hosting, include [the browser image loader](../shared/photo-input.js). It retries local image decoding with a browser image element if the bitmap decoder is unavailable or rejects a file. File support still depends on browser codecs. No image is sent to a server by the loader.
