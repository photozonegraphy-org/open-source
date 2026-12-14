# CSV to PDF Converter

[Standalone editor](https://opensource.photozonegraphy.com/csv-to-pdf/) · [Website edition](https://photozonegraphy.com/tools/csv-to-pdf)

Use a CSV or TSV file, or paste spreadsheet cells, to create a branded PDF with selectable text. The example data is fictional. Check the output before sharing it, particularly page splits, fonts, totals from the source file and date or number conventions.

## Local use

Run `node csv-to-pdf/bin/serve.mjs` from the repository root and open http://127.0.0.1:43818/ in a current browser. No package install or internet connection is required after downloading this directory. The loopback server serves static resources only. Use HTTP, since file URLs can block font, worker and module loading. For deployment, serve .mjs as JavaScript and permit cross-origin reads from the website edition. Workers need blob URLs. Keep the directory structure intact.

## Report workflow

1. Open a CSV or paste data. Choose the delimiter, encoding and whether the first row supplies headings. Quoted fields can include commas, escaped quotes and line breaks. Formulas stay literal. Data starts as strings, including leading zeroes.
2. Filter visible columns by substring or sort by one column. Rename, move or hide columns, change weights, align values or emphasize a column. The width setting allocates extra space after a minimum width for each column. Zero estimates a weight using the heading and first 80 visible rows.
3. Original formatting preserves identifiers. Optional number formats use US separators, two decimal places and JavaScript numeric precision. Choose Original for long IDs or values that must stay exact. Percent treats 0.25 as 25%. Non-numeric fields are left as entered.
4. Add a transparent PNG logo or signature, contact details, a reference, title, introduction and footer. First-page settings refer to the first physical page of the whole document. A signature is a visible image, not a digital certificate. Last-page sign-off reserves space throughout to stabilize pagination. New imports retain custom branding. Reset design clears it. Example replaces your data and layout.
5. Choose paper, orientation, margins, spacing, typography and colors. Six palettes are starting points. Check contrast when overriding colors. Dimensions use points (72 per inch). Wide tables continue in column groups with an optional repeated key. Oversized rows can span pages. Reduce the introduction or choose larger paper when the header leaves too little space.
6. Preview any page at different zoom levels. Download locally. Only the website edition offers an explicit Save to Cloud action.

## Templates and temporary files

Open **Templates & saved files** above the report editor. Both editions use IndexedDB in the current browser profile. No local save is sent to Cloud. Website and standalone copies use different origins, as do different local server ports.

- **Save template** stores a named design, including report text and logo, until deleted or browser data is cleared or evicted. Saving with the same name asks before replacing it. Template files can contain personal information. Column headings and formats are optional. Signature images require explicit inclusion. Templates omit CSV rows, filters and sorting.
- **Download template** exports the current design to a JSON file. Keep it private. **Open template** validates and applies a backup. Save it again to keep it in the other browser. Import your CSV first for the most predictable result. Column settings apply only when the original headings match in order.
- **Save file for 12 hours** creates a manual snapshot of the complete original data (including filtered or hidden content), design, images, column controls, import settings, page and zoom. Restore replaces the current report after confirmation. Saving again creates a separate copy. Restoring never extends the deadline. Expired entries cannot be restored from the library. Cleanup runs while active and on reopening, since a closed tab cannot run timers. Already open reports and downloaded files remain available.
- Local data is accessible to others using the same browser profile. Avoid shared devices and use Delete to remove individual copies. Keep your original file separately.

For the optional browser regression test, start the local server on the default port and run `node csv-to-pdf/tests/library.browser.cjs` with Chrome and the development dependency `playwright-core` available. The test uses a fresh browser profile and simulates expiry by advancing the page clock.

## Implementation and limits

- [Papa Parse](https://www.papaparse.com/docs) reads delimited data with support for [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180) quoting conventions. Input limits are 5 MB per file, 10,000 rows, 100 columns, 60,000 data cells, 1.2 million parsed characters and 12,000 characters per field. Each uploaded graphic can be up to 10 MB and is rasterized at up to 1,400 pixels on the long side.
- `src/layout.js` measures wrapped lines, places table bands and builds reusable page drawing commands. `src/worker.js` uses [PDFKit](https://pdfkit.org/docs/text.html) to generate the selected page or all pages from those commands. [PDF.js](https://mozilla.github.io/pdf.js/examples/) renders the preview. Output is limited to 300 pages. Browser memory may impose lower limits.
- The standalone editor requests only its own static assets, including font files as needed. It has no analytics or upload service. The website edition also loads PhotoZone navigation, analytics and account integrations. Downloaded PDFs may include author and title metadata.
- Fonts cover basic Latin with automatic Noto Sans Bengali and Devanagari runs. Coverage varies. Missing glyphs can block export. Check mixed-script shaping. No general right-to-left or emoji support.
- Run `node --test csv-to-pdf/tests/report.cjs`. For manual checks, load the sample, import multiline fields and long rows, verify the last page at high zoom and compare the downloaded PDF with the preview.

MIT for original code. See [third-party notices](THIRD_PARTY_NOTICES.md) for bundled dependencies and font licenses.
