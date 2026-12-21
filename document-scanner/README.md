# Document Scanner

[Standalone editor](https://opensource.photozonegraphy.com/document-scanner/) · [Website edition](https://photozonegraphy.com/tools/document-scanner)

![Angled workshop schedule and cleaned scan](preview.png)

Photograph flat notes, receipts or documents on a contrasting surface. Add files, drop images or paste screenshots. Take photo requests the rear camera through a file input on compatible devices. Other devices may show a file picker. The first import replaces the built-in example.

## Workflow

1. Inspect every detected outline. The page detector estimates the surrounding color from the border. If it cannot identify a large enough rectangle the full image stays selected. Photos with shadows, clutter, low contrast or cropped edges can need adjustment. Drag corners with the magnifier or focus the original canvas, press 1–4 and nudge with the arrow keys. Shift increases the step.
2. Try the five cleanup styles. The scanner estimates local paper brightness from the upper 13% of each tile and interpolates between tiles. Reduce the effect for photos or illustrations. Check light pencil strokes and colored marks against the original. Select Original color to turn off tone changes.
3. Rotate and trim each page individually. Apply cleanup to all pages copies the tone settings, keeping each page’s framing. Select a thumbnail to adjust its position in the PDF.
4. Download all pages as one image-based PDF or save just the current page as PNG or JPEG. A4 and US Letter fit the page inside your margin without stretching it. Fit to scan uses 200 pixels per inch with no margin. Output dimensions are capped, with no enlargement to reach the cap. The working preview is reduced so fine edges can differ at export. For searchable text try [PDF to Text](../pdf-to-text/).

## Limits and privacy

Up to 30 still JPEG, PNG or WebP files at a time. Each must be at most 40 MiB and 32 MP, 32–12,000 px per side. Very narrow strips may be rejected. Exports use up to 4,000 px on the long edge, with a combined 100 MiB limit on JPEG data in one PDF. Device memory can further limit large scans. Inspect page boundaries and text before sending. Perspective correction cannot flatten a curved book or restore clipped details.

The editor keeps pages in browser memory and makes no document uploads or persistent drafts. Downloaded files stay on your device. The website includes the standard PhotoZone site scripts.

## Development

Serve the repository root over localhost or HTTPS. Both editions load the same JavaScript. Export processes one original at a time in a blob worker with a main-thread fallback. No model downloads or build step. Retain the relative paths to [shared geometry](../shared/photo-geometry/), [image input](../shared/photo-input.js), [file header reader](../photo-delivery-checker/engine.js), [styles](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) and [pdf-lib](../passport-photo/vendor/pdf-lib.min.js) ([license](../passport-photo/vendor/pdf-lib-LICENSE.md)). Project code and built-in workshop schedule use the [MIT license](LICENSE).

Run `node engine.test.cjs` for geometry, filters and paper layout. Run `node browser.cjs` with Chrome and playwright-core installed. Set DS_SITE to the absolute website HTML path to test both hosts. Requests are intercepted locally and external site scripts stubbed. Tests use generated images and the [Moraine Lake photo](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain.
