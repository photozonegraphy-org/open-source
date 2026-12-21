# PDF Redactor

[Open the editor](https://opensource.photozonegraphy.com/pdf-redactor/) · [Website edition](https://photozonegraphy.com/tools/pdf-redactor)

![Sample expense report with solid covers](preview.png)

Open or drop one PDF in a modern browser. The editor keeps the working document in this tab. Clear it when finished. The website shell loads standard PhotoZone navigation and analytics separately. No document upload, remote conversion or saved project is required.

## Workflow

1. Drag over sensitive content. Select a cover to move it, drag a corner to resize or use Add box and the percentage fields. Use arrow keys to move the active cover, Shift for larger steps, and Ctrl or Command + Z to undo. Use Repeat on all for a recurring header or footer. Check placement on pages with different shapes.
2. Use Cover matches on one page or across the entire PDF. Search handles common email, phone, number and web address patterns and a case-insensitive phrase. Matches cover text runs and can include surrounding words. All form fields covers detected PDF widgets, including blank ones. Search can miss text or locate it incorrectly, especially with unusual fonts, right-to-left layouts, scans and text that crosses lines. There is no OCR. Mark scans and signatures by hand.
3. Choose 96, 144, 200 or 300 dpi, with lossless PNG or smaller JPEG page images. Use Review export, inspect every rebuilt page and confirm each check. Returning to editing discards that output. Only share the reviewed redacted.pdf copy.

## Privacy and limits

PDF.js renders the visible page on white. Normalized masks are rounded outward to whole pixels and filled with an opaque color before image encoding. A new pdf-lib document contains those images, with no imported source pages, fields, attachments, original metadata or searchable layer. The editor reopens the new file and checks the page count, embedded text, annotations, attachments and form fields. The checks cannot establish whether all private information was covered. Inspect reflections, barcodes and any form values that are still visible. Keep the original private.

The result loses selectable text, accessibility structure, links and signature validation. It is unsuitable as a replacement for a signed original. For background on rendering redacted copies, see [The National Archives redaction toolkit](https://cdn.nationalarchives.gov.uk/documents/information-management/redaction_toolkit.pdf#page=12).

Limits are one 40 MiB file, 80 pages and 2,000 covers. Password prompts and pure XFA forms are unsupported. Each rendered page is limited to 10,000 pixels per side and 12 megapixels. Export supports up to 120 megapixels total and 100 MiB of encoded page images. Devices with limited memory may need a lower resolution or fewer pages.

## Setup and tests

Serve the repository root over HTTPS or localhost. Keep the sibling paths below. Serve JavaScript modules and WebAssembly with correct MIME types, and permit cross-origin asset requests and worker loading for separate domains. No build step.

Run **node engine.test.cjs** in this folder. Run **node browser.cjs** with Chrome and playwright-core installed. CHROME_CHANNEL selects an alternate installed Chromium channel. PO_SITE optionally points to the local website HTML file. PO_OUT optionally points to an existing directory for the screenshot and synthetic test PDFs. Browser tests intercept requests locally and stub external site scripts. Tests include a rotated crop box, source metadata, attachment, form, drawings, output inspection and a comparison between two documents differing only under an opaque cover.

## Credits

[MIT license](LICENSE) for the studio and fictional sample. Shared [PhotoZone styles](../luminosity-masks/studio.css) and [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt). [PDF.js](../pdf-compressor/vendor/pdfjs/LICENSE) including the worker, CMaps, standard fonts and WASM assets, and [pdf-lib](../pdf-compressor/vendor/pdf-lib-LICENSE.md) retain their own licenses. See [third-party notices](../pdf-compressor/THIRD_PARTY_NOTICES.md).
