# Face & Plate Blur

[Website](https://photozonegraphy.com/tools/face-plate-blur) · [Standalone editor](https://opensource.photozonegraphy.com/face-plate-blur/)

![A pedestrian and a number plate covered in a fictional street scene](preview.png)

Open, drop or paste a still JPEG, PNG or WebP. One photo at a time, up to 40 MiB, 32 MP, 12,000 px per side and 200 masks. Device memory limits may be lower. The editor works in the current tab without an upload or saved project. Clear the image when finished. The website edition includes PhotoZone site scripts.

## Using the editor

1. Start with solid black. Use **Find faces** and **Find plate text** independently, or draw boxes, ovals and brush strokes. The text scanner can flag any text including signs. It does not read plate numbers. Detection can miss small, angled, obstructed or reflected details. Add generous margins by hand.
2. Select a mask to move or resize it. Use **New mask** to choose a new style without changing an existing cover. Use the mask list and coordinate fields for precise placement. On the canvas use arrows to nudge, Shift for ten pixels, Delete to remove and Ctrl or Command + Z to undo. Add Shift to redo.
3. Crop by dragging or entering pixel coordinates. Set the longest output edge to downsize proportionally. Rotation and mirroring are applied at export. Use **Review export** to inspect the decoded result at 100%. Confirm the checks before downloading.

## What the percentages mean

- Solid protection is the fraction of masks using opaque replacement, rounded down. All masks in the project count equally, even if they overlap or fall outside a crop. This gives no probability of anonymity or completeness.
- Preview detail reduction measures the drop in average absolute RGB differences between adjacent pixels inside the selected area, clamped at zero. It compares the source with the combined preview and samples up to 420 px along the long edge. Small or flat samples can lack a useful baseline. A high percentage can still leave a face recognizable or text legible.
- Blur density sets the scale of a reduced grid with three separable box passes. Pixelation uses nearest-neighbor blocks. Opacity mixes that effect with the underlying image. Use **Make all solid** for sensitive details.

## File handling

Preview resolution is bounded for interactive editing. The actual export uses source resolution inside the crop. Solid masks replace pixels before soft effects sample them and again after overlapping effects. Curved boundaries use binary coverage. Resizing follows masking. The browser encodes a new raster with a white matte, generic filename and no copied EXIF, thumbnail, masks or undo history. Keep the original private. A flattened image remains editable as an image. Blur and mosaic can preserve identifying information. See the [ICO guidance on image redaction, page 39](https://ico.org.uk/media2/pbwchh24/disclosing-documents-to-the-public-securely-all-1-0-0.pdf#page=39).

## Setup and tests

Serve the repository root on HTTPS or localhost. Keep the paths below, allow blob workers and serve JS, modules and WASM with correct MIME types. Cross-origin editions need CORS for assets. Only the optional scans download their model and runtime. Scans run in dedicated workers which terminate when finished. Browser caches can retain model files.

Run **node engine.test.cjs** for geometry and scoring. Run **node browser.cjs** with Chrome and playwright-core installed for local browser tests. PO_SITE can point to the local website HTML file. PO_OUT optionally names a screenshot directory. Tests intercept requests locally and stub website shell scripts. The test portrait and EXIF library are repository fixtures.

## Credits

[MIT license](LICENSE) for the studio and sample illustration. Adapted from [Photo Redactor](../photo-redactor/) using its shared [geometry](../photo-redactor/engine.js), [image header reader](../photo-delivery-checker/engine.js), [styles](../luminosity-masks/studio.css) and [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) under the SIL Open Font License.

- [Face worker](../passport-photo/src/face.js), [Ultra-Light-Fast-Generic-Face-Detector](../passport-photo/vendor/face.onnx) by linzai, 1.3 MB, [MIT](../passport-photo/vendor/face-LICENSE.txt). [ONNX Runtime Web](../bg-remover/vendor/ort-LICENSE.txt) and [notices](../bg-remover/vendor/ort-ThirdPartyNotices.txt).
- Detection stage adapted from the [shared document worker](../shared/ocr/document-worker.js). [PaddleOCR text detector](../shared/ocr/models/paddle/detect.onnx), 4.8 MB. See [model licenses and sources](../shared/ocr/THIRD_PARTY.md) and [ONNX Runtime Web license](../content-aware-fill/vendor/ort-LICENSE.txt). Each detector uses roughly 12 MB of runtime files.
