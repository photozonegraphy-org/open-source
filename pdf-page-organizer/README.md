# PDF Page Organizer

[Open the standalone tool](https://opensource.photozonegraphy.com/pdf-page-organizer/) · [PhotoZone website](https://photozonegraphy.com/tools/pdf-page-organizer)

Combine documents, reorder scans and split one file into separate PDFs in a browser. The sample is generated locally. Add PDFs or drop your own files to replace it. Additional imports append pages and start a new undo history.

![Preview of the sample PDFs and organizer](preview.png)

## Using the organizer

- Click a page to toggle it. Shift-click extends a selection. The colored filename selects a source. The magnifier opens a larger preview with left and right arrow navigation.
- Drag selected pages before or after another page, or choose the first position for the moved block. Rotate individual copies independently. Undo keeps up to 50 layout changes.
- **Select** highlights positions in the current layout. **Keep in order** rebuilds it. For example, `6, 3-1, 3` produces five pages with position 3 repeated.
- **Interleave stacks** treats the first source in the layout as fronts. It accepts an equal number of backs or one less. Turn off reverse if the backs are already in reading order.
- Download the whole layout or the selected pages in layout order. Split by page count or use groups like `1-3; 4,6; 5` for three PDFs in a ZIP.

## Limits and privacy

Up to 20 ordinary PDFs, 80 MiB combined, 300 source pages, 300 layout or export pages, 100 files per ZIP and 120 MiB of generated PDF data. Memory use can exceed file sizes. Start with smaller batches on mobile. Cancellation is checked between files.

The organizer processes file contents in memory and has no upload or autosave step. Clear or reload to discard the project. The website edition also loads PhotoZone's normal site scripts. Page previews are rasterized. Exports copy PDF pages, so original images, selectable text and vector objects can survive without re-rendering the pages.

Use static, unencrypted PDFs. The importer checks for forms, signatures and certification flags. It cannot guarantee detection of every unsupported document feature. Bookmarks, links, metadata, attachments, accessibility structure and annotations may change or be lost. Review the output before sharing. Page removal does not sanitize hidden data or securely redact a document.

## Hosting and dependencies

Serve the repository root over HTTP on localhost or HTTPS and open `/pdf-page-organizer/`. Keep these sibling assets available. No build step or remote processing service is needed.

- [Shared styles](../luminosity-masks/studio.css) and [Manrope license](../focus-stacking/assets/manrope-LICENSE.txt).
- [PDF.js](../pdf-compressor/vendor/pdfjs/LICENSE) for previews, including its worker, CMaps, standard fonts and WebAssembly assets.
- [pdf-lib](../pdf-compressor/vendor/pdf-lib-LICENSE.md) for parsing and writing, and [fflate](../pdf-compressor/vendor/fflate-LICENSE.txt) for ZIP archives. See [third-party notices](../pdf-compressor/THIRD_PARTY_NOTICES.md).

Serve .mjs as JavaScript and .wasm as application/wasm. Cross-origin hosting needs CORS for modules, worker assets and fonts. Recheck mixed-length previews when upgrading PDF.js. The bundled version shares a page counter across readers.

## Testing

Run `node engine.test.cjs` in this folder. Run `node browser.cjs` with playwright-core available and Chrome installed. Set CHROME_CHANNEL to select a different installed Chromium channel. PO_SITE optionally points to a local copy of the website HTML. The browser tests intercept asset requests, stub the site shell and reopen exported PDFs to verify order, text and rotation. PO_OUT optionally points to an existing folder for test screenshots.

[MIT license](LICENSE) for the organizer code. Dependencies keep their own licenses.
