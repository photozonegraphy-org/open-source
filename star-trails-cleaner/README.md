# PhotoZone Star Trails Cleaner

[Open the editor](https://opensource.photozonegraphy.com/star-trails-cleaner/) · [Website edition](https://photozonegraphy.com/tools/star-trails-cleaner) · [Source and tests](https://github.com/photozonegraphy-org/open-source/tree/main/star-trails-cleaner)

Remove a straight aircraft or satellite streak from one night photograph. Treat a frame before stacking or work on a finished composite. Scanning suggests lines and leaves them disabled for review. No account, model download or photo upload is required for the standalone editor.

- Load one JPEG, PNG, WebP or browser-supported AVIF up to 32 megapixels and 100 MB, with sides between 32 and 16,000 pixels. Develop RAW photos first.
- Scan all or part of the sky, review up to 16 suggestions per scan, mark lines manually and adjust endpoints. The editor supports up to 60 lines and 150 protection strokes.
- Blend both sides, borrow nearby texture or preserve bright peaks. Inspect a draggable split view, original, result and repair mask. Paint over any areas to keep their original pixels.
- Export a full-size PNG, JPEG, supported WebP, grayscale change mask or CSV line report. The website edition offers optional Save to Cloud for the chosen export.
- The tool cannot identify a satellite with certainty. Star trails, meteors, wires and other linear details can trigger suggestions. Estimates from neighboring pixels cannot recover hidden information.

![Comparison of two simulated streaks in a generated sky](preview.png)

## Getting started

Open the example and drag the divider. Two simulated streaks have known repairs. Choose Reset followed by Scan photo to test detection from scratch. Uploaded photos start without repairs.

1. Set Scan from top to exclude buildings or the horizon. Minimum length is a percentage of the longer side. Increase sensitivity for faint lines. Include broken aircraft tracks allows gaps. Rescanning replaces disabled scan suggestions and keeps manual and enabled lines.
2. Select the row for a proposed streak and check its box to enable it. In Edit, drag a handle to refine an endpoint or drag the middle of the line to move it. Alt-drag starts another line over an existing one. Mark a curved path using several short segments.
3. Set the width in original pixels. Use the smallest width that covers the glow. The sample gap moves the sampled sky beyond the repair strip. Strength, feather, sampling gap and method affect all enabled lines.
4. Use 1:1 for a source-pixel check. Scroll over a point to zoom, Shift-drag to pan and double-click to fit. With the canvas focused, nudge the selected line with arrows or Shift and arrows. Delete removes it. Ctrl or Command with Z undoes an edit and Shift adds redo.
5. Use Protect to restore original detail. Protection can also restore part of a streak if you brush directly over it. Export PNG for lossless output. JPEG uses a black matte. The 8-bit canvas export omits camera metadata. The mask reports changed pixels with grayscale strength. The CSV reports line geometry in pixels from the upper left, without protection strokes.

## Processing

The detector downsamples to at most 1,400 pixels on the long edge. It searches for bright ridges with darker flanks, casts angular votes in a Hough accumulator, fits candidates to supporting points and checks continuity. Scanning runs in a worker where available. Bright textured scenes, motion, very faint or broad streaks and dense fields can confuse it. Review candidates manually. A line can be removed even if detection missed it.

The repair samples across each enabled strip, rejects outlying side samples with a median and feathers the boundaries. The optional peak method compares samples along the streak to estimate bright local excess. Use a narrow strip and inspect the result at crossings. Export processes overlapping bands from the original image to bound temporary memory. The preview uses the visible region at the current zoom. Fit preview and full-resolution output can differ on very fine detail.

## Hosting and testing

Serve the repository root over HTTPS or localhost. The standalone page loads the shared styles and font below, its own scripts and no external services. The website edition also loads site navigation, footer, analytics, privacy, account and Cloud scripts. No edits persist across reloads.

Run `node engine.test.cjs` from this folder for 120 synthetic streak cases, negative controls and pixel preservation checks. Run `node browser.cjs` with Chrome and Playwright Core on the Node module path. Routes are intercepted locally. Optional `SC_SITE` points to the website HTML and `SC_OUT` to an existing screenshot directory. Cloud saving is simulated. The photos from Sensor Dust Remover, Lens Correction and Saliency Map Generator exercise file handling and detection of injected test streaks after JPEG compression. These tests do not establish real-world satellite detection rates.

## Credits

[MIT license](LICENSE). The night example is drawn in the browser from deterministic procedural shapes and noise. The editor shares [studio styles](../luminosity-masks/studio.css) and [Manrope under the SIL Open Font License](../focus-stacking/assets/manrope-LICENSE.txt).

### Photo import compatibility

For self-hosting, include [the browser image loader](../shared/photo-input.js). It retries local image decoding with a browser image element if the bitmap decoder is unavailable or rejects a file. File support still depends on browser codecs. No image is sent to a server by the loader.
