# PDF Compressor

[Standalone tool](https://opensource.photozonegraphy.com/pdf-compressor/) · [Website edition](https://photozonegraphy.com/tools/compress-pdf)

Compress files in a modern browser. The standalone edition includes its scripts, fonts, character maps and rendering assets. It has no upload endpoint. The website adds the PhotoZone site navigation and an optional Save to Cloud action.

## Run and test

From the repository root with a current Node.js installation, run `node pdf-compressor/bin/serve.mjs` and visit http://127.0.0.1:43812/ in a recent Chrome or Edge browser. This works offline after downloading the complete folder. Opening index.html directly from disk can block modules and workers.

Run `node --test pdf-compressor/tests/core.cjs` for page selection, byte units, target search and pixel tests. For browser checks, compare an image-heavy PDF, a form and a multi-page scan. Reopen downloads in another reader to inspect fine print, page geometry, links and field values. Check single-page subsets, unreachable targets, cancellation and mixed batches with locked files.

## Choose a method

- **Smart** preserves the page structure and re-encodes eligible images only when smaller. Start with Balanced. Increase JPEG quality and maximum edge length for fine detail. Small, masked, oversized or unsupported images may be skipped. Worker canvas support affects image optimization.
- **Lossless** rewrites the PDF structure without resampling images. This can help with redundant or uncompressed streams. Keep the original for archival use. Rewriting changes the bytes and can affect specialized features.
- **Rebuild pages** renders the selected pages to images. Use this for scan cleanup, grayscale, black and white, warm paper or negatives. Adjust DPI, threshold, brightness, contrast, sharpening and paper cleanup. A range such as `3, 1-2` changes output order. This loses searchable text, accessibility tags, interactive links and editable forms. The effects preview is approximate. Compare the finished file before sharing.

The optional size target uses decimal units and up to five attempts. It can lower resolution as well as JPEG quality. It reports a miss if no attempt fits. Without a target the selected settings run once. The original-size safeguard can retain the input in Smart and Lossless. It does not override explicit metadata removal or page rebuilding.

## Limits and privacy

Use unlocked, unsigned copies. Detection of signature fields is a precaution. Document Info and catalog XMP removal does not redact visible content, attachments, annotations or embedded photo metadata. Page checks use sampled rendering and extracted text where applicable. They cannot guarantee fidelity. Inspect important documents and keep originals. Large raster pages and ZIP batches can exhaust device memory.

## Implementation

- `src/core.js` implements page ranges, pixel operations and size search.
- `src/app.js` manages the queue, separate PDF.js readers, previews, output checks and downloads.
- `src/worker.js` handles object and stream optimization and output assembly in a worker.
- `assets/studio.css` styles both editions. Deploy the entire directory. Serve modules as JavaScript and WebAssembly as application/wasm. The website requires cross-origin access to public assets and support for blob workers.

References include [Adobe PDF Optimizer settings](https://helpx.adobe.com/acrobat/desktop/create-documents/optimize-pdfs/pdf-optimizer-settings.html), [qpdf file size optimization](https://qpdf.readthedocs.io/en/latest/cli.html#optimizing-file-size), [PDF.js examples](https://mozilla.github.io/pdf.js/examples/) and [pdf-lib](https://pdf-lib.js.org/docs/api/classes/pdfdocument).

## License

PhotoZone Graphy code is MIT licensed. See [third-party notices](THIRD_PARTY_NOTICES.md) for bundled dependencies.
