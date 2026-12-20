# PDF to Text

Extract selectable text and read scanned pages in the same document.

[Open the editor](https://opensource.photozonegraphy.com/pdf-to-text/) · [Website edition](https://photozonegraphy.com/tools/pdf-to-text) · [Image to Text](../image-to-text/)

![PDF to Text with the example open](preview.png)

## Getting started

1. Choose **Open PDF**. For a long document, set Pages first, for example `1, 3-7, last`, `odd` or `even`. Open one PDF up to 120 MB and 10,000 pages, with at most 250 selected per session. Use the document's opening password when required.
2. Selectable text appears directly. Try **Rows & tabs** for tables, **Two columns** for facing text blocks or **File order** for rotated and complex layouts. Compare against the page. Graphic outlines, broken character maps and scans may require OCR.
3. Check **Next unread** and **Next to review**. Mixed pages can contain a selectable header over a scan. Choose **Current page** to recognize them even if they were missed by automatic checks. The sample includes a text page, a scanned print ticket and a two-column page.

## Printed forms and certificates

Document AI is the default for English. It uses two local PP-OCRv5 models to locate printed regions and read them separately. The first run fetches about 24 MB including the ONNX runtime. Other languages and mixed-language selections use Tesseract. Choose the correct language before starting.

- Use **Certificates, forms and pages** for headings, stamps and labeled fields. Use **Table** for tab-separated regions or **Two columns** for left-then-right reading. A table can still have missing cells or split labels.
- Leave **Ignore decorative frames** checked on ornate scans. Review the outside of the frame and small legal text. Clear that checkbox and run the current page again to check a second version. **Show all boxes** draws approximate locations of recognized words. Compare unmarked areas against the original.
- Select a region and use Tesseract Best with **Single line** for a troublesome field. Compare versions before exporting. Never assume an identification number, name or date is correct based on the score alone. The score cannot account for missing text.

## Review and export

- Choose Fast for the smaller download, Best to try a larger model or compare both. Select up to two languages. Check the displayed download size before starting. The browser can cache the model files.
- Use the source and text panes together. Change the confidence threshold in **Edit**, then pick a flagged word to zoom in. Confidence measures the original OCR reading, even after you edit it. Always verify names, dates and amounts. After running both models, use the disagreement row to check words where the original readings differ, even when confidence is high. A dash means one model skipped a word.
- Image adjustments update the preview. Press **Run OCR** to read changed pixels. Review the current reading selector before exporting. You can switch readings, undo edits, remove line-end hyphenation or replace literal text across pages.
- Download selected pages as TXT, DOCX, Markdown, CSV, JSON or a ZIP of individual TXT files. DOCX gives editable paragraphs and page breaks. JSON contains original readings, corrections, settings and word boxes, so deleting text in the editor does not redact this file. Inspect it before sharing.
- Save a copy before clearing or closing the page. Documents and corrections are held in memory. The standalone edition has no upload step. The website edition can save an export to PhotoZone Cloud when requested.

## Run locally

Serve the repository root over HTTP, for example with `python -m http.server 8080 --bind 127.0.0.1`, then visit `http://127.0.0.1:8080/pdf-to-text/`. Keep the [shared OCR directory](../shared/ocr/) and its documented dependencies in their existing locations. See the [engine guide](../shared/ocr/README.md) for model sizes, network requests, test commands and limitations.

PhotoZone code is available under the [MIT license](LICENSE). [Third-party licenses and credits](../shared/ocr/THIRD_PARTY.md) apply to the engine, weights and supporting assets.
