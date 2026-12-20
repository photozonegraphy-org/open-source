# PhotoZone text extraction and OCR

The [PDF reader](../../pdf-to-text/) and [image reader](../../image-to-text/) use one local engine. [Licenses and credits](THIRD_PARTY.md) cover the bundled dependencies. See [Tesseract data files](https://tesseract-ocr.github.io/tessdoc/Data-Files.html) and [image preparation](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html) for background.

## How it works

1. PDF.js reads the existing text layer where available. The extractor groups runs by baseline, removes repeated runs in the same position, looks for a recurring column gutter and offers the original stream order. Diagrams, mixed writing directions and three or more columns can need manual arrangement. Rows with tabs are a reading aid, not a reconstructed spreadsheet.
2. Missing or damaged text and some short text layers over large images are flagged. Check mixed pages manually. Scanned illustrations and outlined lettering may only be visible in the source. Force recognition with **Current page** or a range. A selected region affects OCR, while embedded text remains page-wide.
3. Source previews use at most 3 MP. Recognition renders one page at a time, at most 12 MP or 6,500 px on the long side before cropping. Large pages may be below the requested DPI. Rotation resets the crop. **Reduce shadows** uses a moving local mean. It excludes rotation padding from the neighborhood to avoid reading diagonal page edges as symbols. Automatic leveling searches ±6° and needs enough horizontal text.
4. With Fast or Best the adapter starts one dedicated Tesseract.js worker on **Run OCR**. It transfers PNG bytes, requests word boxes and processes each language combination sequentially. Switching models disposes of the previous worker. **Cancel** retains completed readings. **Unload OCR model** releases the worker. Browser and OS memory reclamation can take time.
5. When both tiers read the same pixels, languages and layout, a bounded lookahead compares the original word sequences. Select an entry to inspect its location. A dash indicates unmatched text. Differences can reflect tokenization or spacing. The first 80 mismatches and first 80 low-confidence words are listed. Neither agreement nor confidence proves correctness. Verify names, amounts and identifiers against the original.
6. Changes to the text are separate from the original OCR data. JSON includes all saved reading versions, including original text, model settings and normalized word boxes relative to the processed crop. JSON is unsuitable for redaction. CSV prefixes potential spreadsheet formulas with a single quote. DOCX contains text paragraphs, tabs and page breaks. Inspect results before sharing, especially if the source had hidden layers or annotations.

## English Document AI

The default English path uses a dedicated worker with the PP-OCRv5 mobile detector and English reader. It groups connected regions on a text probability map, estimates the slope of each region, rectifies the crop and decodes character probabilities. If wide text regions share a substantial tilt, the detector runs a second time on a leveled image and maps results back to the source. The engine groups fields by corrected baselines. Table mode separates detected fields with tabs. Two-column mode reads left before right and retains headings that span the gutter. These are layout heuristics, so verify reading order and empty cells.

Frame filtering uses a reduced-resolution connected ink mask. Document AI reads original pixels and compares weak or repetitive detections against the mask. JSON records the excluded fragments. Tesseract applies the mask to the recognition copy. Either option can affect text touching a frame. Turn filtering off to retry. Visual boxes for Document AI are approximations from character positions. The word score is a recognition statistic. It cannot measure completeness or rule out errors. Check details against the original and select matching language models for mixed scripts.

Automatic PDF resolution uses the embedded scan dimensions for simple pages containing a single proportional bitmap, subject to the existing pixel limits. Other pages default to 300 dpi. Explicit DPI choices override automatic sizing.

## Downloads

The English reader loads a 4.83 MB detector, a 7.85 MB recognizer, its character table and about 11.29 MB of ONNX Runtime Web resources only after OCR is requested. All inference runs on the device. The worker requires WebAssembly SIMD and OffscreenCanvas. If unavailable, choose Fast or Best.

### Tesseract downloads

One worker and one compatible WebAssembly core add approximately 4.07 MB before HTTP compression. Model files are fetched only when requested. The manifest contains the sizes below in decimal MB. A second language or comparing tiers adds the corresponding downloads. Runtime memory can exceed the transfer size. Start with Fast and individual pages on low-memory devices.

| Language | Code | Fast (MB) | Best (MB) |
| --- | --- | ---: | ---: |
| English | eng | 1.99 | 12.84 |
| Bengali | ben | 0.55 | 10.34 |
| Hindi | hin | 0.92 | 11.32 |
| Urdu | urd | 1.04 | 7.42 |
| Arabic | ara | 0.73 | 11.47 |
| French | fra | 0.61 | 3.35 |
| German | deu | 0.86 | 7.70 |
| Spanish | spa | 1.14 | 11.99 |
| Portuguese | por | 1.01 | 6.96 |
| Russian | rus | 1.62 | 12.64 |
| Japanese | jpn | 1.54 | 12.99 |
| Chinese (Simplified) | chi_sim | 1.74 | 12.00 |

## Hosting

Serve the repository root over HTTPS or localhost. Preserve both editor directories, this complete directory, the ONNX Runtime files listed in [third-party notes](THIRD_PARTY.md) under `content-aware-fill/vendor/`, `pdf-to-image/vendor/jszip/`, `pdf-to-image/vendor/pdfjs/` with its support files, and the Manrope files in `focus-stacking/assets/`. Serve JavaScript modules with the correct MIME type, and deliver the gzip archives as static files. Serve each object under its original filename. Cross-origin clients need access to modules, PDF.js workers and support files, model weights, sample assets and fonts. Allow the necessary worker and WebAssembly operations in the hosting environment. The static editions need no build step.

The initial editor requests scripts, styles, a font, the size manifest and a fictional example. The image example includes a saved Fast reading. The PDF reader loads PDF.js and its worker, with font, CMap and codec requests as needed. The OCR worker, matching core and requested language files are served from this repository. No inference service receives the input. Browser HTTP caches may retain downloaded assets. The standalone editors keep working data in memory and do not persist files between sessions. The website editions also load PhotoZone site services and allow an explicit Cloud export.

## Verification

Use a recent Node.js, `playwright-core` resolvable by Node and a local Chrome installation. Set `CHROME_CHANNEL` if another supported Chromium channel is needed. Run these commands from the repository root.

```sh
node shared/ocr/engine.test.cjs
node shared/ocr/browser.cjs
node shared/ocr/complex-test.cjs
node shared/ocr/benchmark.cjs
node shared/ocr/language-test.cjs
node shared/ocr/scan-test.cjs
```

The complex suite creates synthetic decorated certificates with an outer footer, a seal, rules, a signature and an inner pattern. It varies scale, JPEG compression and rotation, and checks a ruled table, two columns, and a mixed PDF. It compares the full output after normalizing whitespace and case, checks tab positions, validates word box bounds, and verifies the original PDF text.

The browser harness intercepts requests with local files. Set `OCR_SITE` to the absolute website tools directory to include website checks with stubbed site scripts and a simulated Cloud callback. Set `OCR_DATA` to an existing directory to write screenshots. `demo.cjs` regenerates the fictional samples and overwrites those three files. The browser checks generate their own PDFs and also open optional business-card fixtures when present.

### Local Chrome observations

- All 180 generated text-layer pages matched the expected text. Engine checks cover 200 two-column arrangements, six angles, invalid ranges, duplicate runs, Unicode, cleanup and disagreements.
- Fast and Best each matched 120 of 120 English lines across five fonts after whitespace normalization. All 24 model files loaded. The multilingual smoke tests log results for review. Mixed scripts, Bengali numerals and proper names can be misread even with high confidence.
- On 60 synthetic four-line print tickets with different fonts, JPEG compression, gradients, blur and rotations, Fast matched 59 complete readings and Best matched 56. Both recovered 60 amounts after local thresholding and leveling. These results are fixture checks. Real photos, handwriting and complex layouts can behave differently.
- The interface suite checks each export, OCR retries, selection, edits, cancellation, password prompts, 40-image batches, malformed files, narrow screens and a deliberately simulated high-confidence disagreement.

Fonts, browser versions and rasterization can affect OCR output. Compare the logged readings on your target devices.
