# Image to Text

Read screenshots, photographed pages and receipts with local OCR.

[Open the editor](https://opensource.photozonegraphy.com/image-to-text/) · [Website edition](https://photozonegraphy.com/tools/image-to-text) · [PDF to Text](../pdf-to-text/)

![Image to Text with the example open](preview.png)

## Getting started

1. Open, drop or paste JPEG, PNG, WebP or BMP images. Load up to 40 at once, up to 120 MB combined, 40 MP and 16,000 px per side per image. Use still photos with sharp, evenly lit text.
2. Choose a page from the list. Crop away distracting material with **Select area**. Use **Image** to straighten, rotate, enlarge or adjust contrast. Apply settings across the batch if the scans are similar. Rotation changes clear the affected crop.
3. Select the language, layout and pages, then press **Run OCR**. The sample ticket opens with a previously generated Fast English reading. Uploading your own pages never triggers a model download.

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

Serve the repository root over HTTP, for example with `python -m http.server 8080 --bind 127.0.0.1`, then visit `http://127.0.0.1:8080/image-to-text/`. Keep the [shared OCR directory](../shared/ocr/) and its documented dependencies in their existing locations. See the [engine guide](../shared/ocr/README.md) for model sizes, network requests, test commands and limitations.

PhotoZone code is available under the [MIT license](LICENSE). [Third-party licenses and credits](../shared/ocr/THIRD_PARTY.md) apply to the engine, weights and supporting assets.
