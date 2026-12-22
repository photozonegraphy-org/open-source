# PhotoZone Label Maker

[Standalone editor](https://opensource.photozonegraphy.com/label-maker/) · [Website edition](https://photozonegraphy.com/tools/label-maker) · [MIT license](./LICENSE)

Turn a spreadsheet or vCard address book into printable labels. Try the fictional name badges, address list or camera equipment examples.

![Name badge sheet and source data](./preview.png)

## Make a sheet

1. Open a UTF-8 CSV, TSV or VCF file up to 2 MiB, or paste a table into Data. The first spreadsheet row must contain unique headers. CSV supports comma, semicolon and tab separation. Up to 50 columns and 500 records are accepted.
2. Insert fields at the cursor. For example, use `{{Name}}` on one line and `{{City}} {{Postal code}}` on the next. Use `{{#}}` for the row number. Field matching ignores case and empty lines collapse. Confirm your layout before printing.
3. Set type size, alignment, colors, padding and borders in Design. Optional QR codes encode the value or link directly. Check one with a phone before printing the batch.
4. Choose one of eight presets or adjust the sheet in millimetres. The grid is centered. Positive shifts move right and down. Adjust gaps to match the distance between labels. Copies repeat each record consecutively.
5. To reuse a sheet, switch on Skip positions and click used slots, or enter their numbers in Sheet. Count from 1 across each row. Later sheets use every slot. Turn off Skip positions to browse all pages.
6. Download an alignment proof and print it on plain paper at actual size or 100%. Compare it with your stock. A PDF includes the entire run. PNG saves the current page only.

## Format and limits

- A4, US Letter and 4 × 6 inch pages. Sample layouts include [21 labels on A4](https://townstix.com/shop/a4-white-labels-sheets-21-per-page/) and [30 on Letter](https://www.packzon.com/products/1-x-2-265). Check all measurements against the packaging. Physical print alignment depends on your printer settings and feed.
- Maximum 500 labels including copies and 40 sheets per PDF. Artwork uses approximately 300 pixels per inch. Text is rasterized using installed browser fonts and cannot be selected in PDF. Export stops for layouts that would shrink text below 6 pt or produce a QR module under four pixels. Check your device's font coverage.
- The VCF importer uses [Contact Converter](../contact-converter/README.md) for common contact fields. Only the first postal address, email and number are included. Notes and photos are omitted. Keep the original file.
- Lists remain in tab memory. The editor does not upload user files, follow QR links or store a local draft. The main website includes shared analytics. Saved artwork and QR codes may reveal private data.

## Run and test

Serve the repository root on localhost or HTTPS and open /label-maker/. No build step is required. Keep the [shared styles](../luminosity-masks/studio.css), [font](../focus-stacking/assets/manrope-latin-wght-normal.woff2), [contact engine](../contact-converter/engine.js), [Papa Parse](../business-card-maker/vendor/papaparse.min.js), [QR encoder](../business-card-maker/vendor/qrcode.js) and [pdf-lib](../exif-photo-border/vendor/pdf-lib.min.js) at their relative paths. See the [CSV](../business-card-maker/vendor/papaparse-LICENSE), [QR](../business-card-maker/vendor/qrcode-LICENSE.txt) and [PDF](../exif-photo-border/vendor/pdf-lib-LICENSE.md) license notices.

- Run `node label-maker/test.cjs` for sheet geometry, field substitution, pagination, limits and data conversion.
- Run `node label-maker/browser.cjs` with playwright-core and Chrome installed. Set CHROME_CHANNEL to msedge for Edge. PO_SITE optionally points to the website HTML. PO_OUT optionally points to a temporary directory for test exports. The tests intercept network requests and use [jsQR](../business-card-maker/vendor/jsQR.js) to decode a generated PNG.
- [engine.js](./engine.js) handles imports and layout planning. [app.js](./app.js) renders the preview and downloads.
