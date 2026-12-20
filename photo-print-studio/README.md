# PhotoZone Photo Print Studio

[Standalone editor](https://opensource.photozonegraphy.com/photo-print-studio/) · [Website edition](https://photozonegraphy.com/tools/photo-print-studio)

Size photographs for a print lab or home printer. Place repeats on one sheet, proof a collection with filenames, or split a poster across smaller pages. Layout and file generation run in the browser.

![Moraine Lake in the print preview](preview.png)

## Quick start

Open photos to replace the example. Choose a layout and select a preset or enter physical dimensions in inches, millimeters or centimeters. Swap dimensions to change the orientation. **Finish** uses millimeters for the border, inner rule and caption band in all unit modes.

| Layout | Output |
| --- | --- |
| Print | One finished print per page. Bleed adds image or paper outside the trim. PDF pages include TrimBox and BleedBox. |
| Copies | Repeats each photo on its own sheet. Zero copies fills the available grid. Set the print and sheet orientations separately. Leave gaps and margins for cut marks. |
| Contact sheet | One cell per photo in the chosen grid, flowing to additional pages. Starts with the whole image visible. Select a cell to crop it. Fit collection to one sheet tries both paper orientations and picks a grid for these photos. Use Photos to change order and Finish to choose captions. |
| Poster | One poster per photo. The overview shows overlap bands. Sheet preview shows the numbered pieces, optional marks and a 50 mm check line on paper at least 90 mm wide. Export all pages for assembly. |

Drag inside a frame, scroll over it to zoom, or use Crop sliders. With the canvas focused, arrow keys change placement. Shift makes larger steps. Ctrl or Command with Z undoes an edit and Shift with Z redoes it. Choose Fit inside at 100% to keep the whole photograph. The green safe area is an on-screen 4 mm inset. Red indicates the trim when bleed is active. Thirds, safe area and selection outlines never print.

The four modes retain separate settings and framing for the current session. Editing the photo list clears undo history. A saved JSON layout contains physical settings, adjustments and caption style. It stores shared frame styling and logo placement. It excludes photos, logos, per-frame overrides, crops, filenames and custom text. Watch for private information in filename captions on exported sheets. Review long titles for truncation.

## Design a set of prints

Open **Templates** to preview the photos in your project. The library combines 24 original frame designs, 16 palettes and 20 print formats into 7,680 variations. Search by size, style or color, then open a card for a larger preview and related designs. Choose **Use this template** to set the layout and finish or **Use finish only** to keep your dimensions. Favorites save design numbers in local browser storage.

Click a cell in Copies or Contact sheet, or choose a frame from the list. **Enlarge frame** makes small details easier to edit. The download still includes the complete sheet. Each copy can have a different crop, shape, border, color treatment, caption and logo. Choose **All frames** to share finish and logo changes across the current layout. Poster tiles share one continuous design.

Under **Logo**, upload up to 12 PNG, JPEG, WebP or SVG files per session, each up to 12 MB. Choose a position or drag the logo directly on the preview while the Logo tab is open. Adjust the width, opacity and backing for contrast. Transparent areas stay clear over the print. Logos are rasterized at up to 2,400 pixels on the longest side and 3.2 megapixels. Check detail at your intended print size. Use Clear to remove the photos and logo library.

## Resolution and output

- Available detail is the original pixel count per inch at the chosen crop. Export PPI sets the sampling density of the finished page. Enlarging an image cannot recover missing detail. For example, 6 × 4 inches at 300 PPI is 1,800 × 1,200 pixels.
- PDF pages use 72 points per inch and a flattened JPEG image at the selected quality. JPEG uses JFIF density in pixels per inch. PNG uses an integer pixels-per-meter pHYs chunk. Some viewers ignore these tags. Use PDF for physical page sizing.
- Print at Actual size or 100%. Select matching paper and disable automatic fitting or borderless expansion. Confirm margins against your printer. A proof on the intended paper is the best check of physical size and color.
- Poster sheets have equal tile dimensions. Adjacent tiles share the specified overlap. Check the scale line with a ruler, trim white margins to the marks and align the repeated image areas in row and column order. The overview displays the whole poster. Current sheet exports only the numbered page.
- Inputs are JPEG, PNG, WebP, supported AVIF and compatible camera RAW files. Camera support depends on LibRaw. Up to 32 sources at 120 MB each, 64 MP for browser-decoded files or 40 MP for RAW, and 16,000 pixels per side. Memory limitations can require smaller files.
- Export at 72 to 600 PPI with up to 120 pages. Each sheet is limited to 32 MP and 16,000 pixels per axis. The combined encoded page images are limited to 200 MB. Multipage JPEG and PNG exports use ZIP.
- Preview copies use a maximum long edge of 1,200 pixels. Export reopens the original files sequentially. Output is flattened onto the chosen paper color in 8-bit RGB. The tool omits metadata from the source, embedded profiles and RAW development controls. It does not perform printer-specific ICC soft proofing or CMYK conversion.

## Run locally

Serve the repository root via localhost or HTTPS and visit `/photo-print-studio/`. No build or package installation is required for the editor. Preserve the sibling assets listed below. Use a modern browser with Canvas 2D filters, createImageBitmap and module workers. The standalone edition requests scripts, style sheets, a font and the example photograph, plus a decoder on RAW import. It has no account, upload or analytics endpoint. The website edition loads site services and analytics separately. Save to Cloud explicitly sends the selected export.

Run `node engine.test.cjs` in this directory to test layout geometry, cropping, density and limits. Run `node browser.cjs` with Chrome and Playwright Core installed on the Node module path. The test uses intercepted local routes. Optional `PRINT_SITE` points to the website HTML to test the integration and simulated Cloud save. Set `PRINT_OUT` to a temporary folder for a screenshot, exported files and first-page PDF.js proofs.

## Credits

The editor is [MIT licensed](LICENSE). Its [sample photograph](../saliency-map-generator/assets/lake.jpg) is [Moraine Lake by Gorgo](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg), released into the public domain.

Shared assets include [Luminosity Mask Studio styles](../luminosity-masks/studio.css), [Manrope under the SIL OFL](../focus-stacking/assets/manrope-LICENSE.txt), [pdf-lib under MIT](../pdf-compressor/vendor/pdf-lib-LICENSE.md), [JSZip under its MIT option](../film-negative-converter/vendor/jszip/LICENSE.markdown) and [LibRaw and associated notices](../image-converter/vendor/raw/). Tests also use [PDF.js](../pdf-compressor/vendor/pdfjs/), the [DNG fixture](../focus-stacking/tests/dng.cjs) and sample photographs from the other editors. See [third-party notices](../THIRD_PARTY_NOTICES.md).

Implementation references include the [PNG physical pixel dimensions specification](https://www.w3.org/TR/png-3/#11pHYs), [JPEG File Interchange Format](https://www.w3.org/Graphics/JPEG/jfif3.pdf), [PDF page geometry](https://pdf-lib.js.org/docs/api/classes/pdfpage) and [Adobe’s guide to print resolution](https://helpx.adobe.com/photoshop/desktop/crop-resize-transform/resize-adjust-resolution/printed-image-resolution.html).
