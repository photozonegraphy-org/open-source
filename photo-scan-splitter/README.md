# PhotoZone Photo Scan Splitter

[Open the standalone editor](https://opensource.photozonegraphy.com/photo-scan-splitter/) · [Website edition](https://photozonegraphy.com/tools/photo-scan-splitter) · [Technical summary](llms.txt)

Split a scan into up to 60 photos. Detect print edges, straighten each frame, restore faded colors and download separate images or a ZIP, all in your browser.

![Original and processed views](preview.png)

## Workflow

1. Scan several separated prints on a plain backing. Choose Open scan or drop a JPEG, PNG or WebP. The sample combines four public-domain photographs to demonstrate the workflow.
2. Check the numbered outlines. The editor samples the outer two pixels of the analysis preview for the background. If prints have pale edges, lower Color tolerance. Increase Minimum area to ignore small specks. Select a background color manually if a print reaches the edge.
3. Choose Allow perspective for angled pages. For a regular contact sheet, expand Split an even grid and set rows, columns, outside margin and gap in source pixels. For touching photos, remove unwanted frames and use Draw frame.
4. Click a frame or its thumbnail. Drag a corner, an edge or the whole selection. Snap edges looks for strong nearby boundaries. Live detection pauses after manual edits. Use Detect prints to replace the layout, then Undo to go back.
5. Automatic frames start with 0.5% edge trim to reduce thin scanner borders. Set trim to zero to retain the detected edges. Rotate, mirror, change proportions and adjust the finish independently. Apply trim or copy the finish across all prints when needed.
6. Reorder the frames and choose a file prefix and numbering under Export. Download the active print individually or all frames in a ZIP. ZIP contents are limited to 256 MB. Check for missed or joined photos before exporting.

## Files and privacy

The editor accepts one image at a time, up to 120 MB, 40 MP and 16,000 pixels per side. The minimum side is 12 pixels. Output is limited to 40 MP and 16,000 pixels per side. A maximum long edge of zero uses the calculated dimensions. The editor uses an interactive preview up to 1,100 px. Export samples the original and may show different fine detail. JPEG flattens transparency onto white. PNG and supported WebP exports keep transparency. Original metadata is omitted.

Save plan creates JSON containing the source dimensions, corners, trim, rotation, proportions and finish. Load plan scales those corners to the current image and replaces its layout. Images, file prefix, quality, export size and format stay separate. The editor keeps up to 60 undo steps in memory.

Run a static server at the repository root on localhost or HTTPS and open /photo-scan-splitter/. Keep [the shared geometry library](../shared/photo-geometry/), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) and the demo files available. The standalone page also requests [JSZip](../film-negative-converter/vendor/jszip/LICENSE.markdown) under its MIT option. The standalone page loads repository assets without analytics or upload services. The website edition adds the main site's account and analytics scripts. Save to Cloud explicitly sends the ZIP of all frames to PhotoZone Cloud.

## Licensing and tests

PhotoZone code is [MIT licensed](LICENSE). The [shared documentation](../shared/photo-geometry/README.md) lists dependencies, sample credits, testing commands and benchmark limits.
