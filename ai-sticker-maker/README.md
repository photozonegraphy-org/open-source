# AI Photo Sticker Studio

[Standalone editor](https://opensource.photozonegraphy.com/ai-sticker-maker/) · [Website edition](https://photozonegraphy.com/tools/ai-sticker-maker)

Turn a photo into a transparent sticker, then combine different designs on a printable sheet. The opening example is an original camera illustration drawn with Canvas.

![Camera sticker with a white contour in the editor](preview.png)

## Create a sticker

1. Open, paste or drop a still JPEG, PNG or WebP. Photos with a transparent background can go directly to Style. Under Cutout, select U²-NetP for an object or MODNet for a person and run Isolate subject with AI.
2. Review the mask. Paint keeps an area, Erase excludes it. Starting with Erase on an opaque image begins with a full selection. Original transparency always applies. Use Keep largest area to discard disconnected pieces, then check that important details remain. Undo restores the previous mask. You can also import an aligned grayscale mask, white for the subject.
3. Try eight styles or set the width, gradient, outer line, shadow and padding by hand. Border measurements use the selected subject's longer side. Fill enclosed holes adds paper behind interior gaps. Compare shows the unstyled subject and sticker. The surface color only affects the preview.
4. For individual files, choose PNG or WebP, 320–3,072 px and optional square padding. Subject and paper downloads share the same layout without the drop shadow. Save the mask separately for the original photo.
5. Add to sheet freezes a copy of the current sticker. Change its style or open another photo without changing earlier copies. Select a thumbnail to remove it. A sheet holds up to 12 design copies, including duplicates. Mask and style edits have up to 20 undo steps. Undo does not cover sheet changes. Download before leaving the page.

## Print

Choose A4, A5, US Letter or 4 × 6 inches, plus orientation. The box size includes clear space and shadows. Set the minimum margin and space between boxes. The centered grid repeats designs in order when Repeat is enabled. Export is disabled if the sheet cannot hold every added design at the requested size.

Use the PDF at actual size, with printer scaling disabled. The PNG uses dimensions calculated at 300 pixels per inch. Set the intended paper size in your print application. Optional rectangular trimming guides are for hand cutting. There is no vector cutting path. A narrow outer line helps show white borders on white paper.

## Implementation and limits

- The [engine](engine.js) computes the squared Euclidean distance to the selected region with two one-dimensional passes. It caches the field for styling. Selection bounds and outlines use alpha of at least 32 out of 255. Keep largest area uses eight-neighbor connectivity. Paper hole filling floods the exterior from a padded corner.
- The [local worker](../depth-map-generator/src/ai.js) runs [U²-NetP](../bg-remover/vendor/u2netp.onnx) (about 4.6 MB) or [MODNet](../bg-remover/vendor/modnet.onnx) (about 6.6 MB) with [ONNX Runtime Web](../content-aware-fill/vendor/) (about 12 MB). Model files load on request. Check small details, reflections and fine hair before printing. The website edition includes standard site scripts and analytics. Save to Cloud explicitly sends the rendered individual sticker to PhotoZone Cloud.
- Input limits are 24 MP, 40 MiB, 10,000 px per side and a 20:1 aspect ratio. Preview photos use a working copy up to 1,280 px. Masks and outlines use a grid up to 1,024 px on its longer edge. Imported masks use the red channel and must match photo proportions within 1.5%. Color adjustments depend on canvas filter support.
- Individual exports draw from the original photo. Enlarging small sources cannot restore detail. Each sheet copy is rendered at 1,200 px on its long edge. A 120 mm box therefore has roughly 254 image pixels per inch before accounting for source limitations. PDF dimensions are in physical units and each distinct tray entry is embedded once.

## Hosting and tests

Serve the repository root via HTTPS or localhost. Keep the [decoder](../shared/photo-input.js), [styles](../luminosity-masks/studio.css), [UI font](../focus-stacking/assets/manrope-latin-wght-normal.woff2), [pdf-lib](../exif-photo-border/vendor/pdf-lib.min.js), worker, runtime and model paths. Allow WebAssembly, blob workers and cross-origin access to static files for the website edition.

Run `node engine.test.cjs` for distance and sheet layout tests. With playwright-core and Chrome installed run `node browser.cjs`. CHROME_CHANNEL can be msedge. PO_SITE points to the website HTML with mock Cloud and navigation scripts. PO_PORTRAIT enables an additional local portrait test. Set PO_OUT to an existing temporary directory for PDF, PNG and UI samples.

[MIT editor license](LICENSE) · [Model credits](../bg-remover/THIRD_PARTY_NOTICES.md) · [ONNX notices](../content-aware-fill/THIRD_PARTY_NOTICES.md) · [Manrope license](../focus-stacking/assets/manrope-LICENSE.txt) · [pdf-lib license](../exif-photo-border/vendor/pdf-lib-LICENSE.md)
