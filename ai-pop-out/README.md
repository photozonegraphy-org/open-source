# AI Pop-Out Photo Studio

[Standalone editor](https://opensource.photozonegraphy.com/ai-pop-out/) · [Website edition](https://photozonegraphy.com/tools/ai-pop-out)

Create an out-of-bounds photo effect. A masked foreground sits over a framed copy of the same photograph. The border can pass behind a wing, a face or a product while the rest of the scene stays inside it.

![A butterfly extending over a picture frame](preview.png)

## Try it

1. Open, paste or drop a still JPEG, PNG or WebP. Use Cutout to isolate an object with U²-NetP or a person with MODNet. A transparent cutout, a matching grayscale mask or a hand-painted selection also works. The example uses a prepared mask.
2. In Frame, choose a shape and drag the border across the subject. Try Fit frame to subject for an initial placement. A first MODNet pass on an untouched photo starts with a top reveal. Select Top half and use Fit for the same portrait placement on a manual mask. Shift-drag or choose Photo to reposition the image and subject together. Arrow keys move the selected item. Compare reveals the framed photo and the pop-out side by side.
3. Choose which half of the rotated frame the subject crosses. To refine the foreground, paint to include and erase to exclude parts of the original photo. Starting with Erase on an opaque image begins with a full selection. Existing transparency remains in effect. Choose Finish to inspect the result.
4. Use Scene to change the canvas proportions, zoom, backdrop and framed photo color. If the subject is cut off by the canvas edge, decrease the photo zoom or move it inward. An edge missing from the original cannot be recreated.
5. Download the complete design as PNG, JPEG or WebP. For separate layers stack Foreground with shadow over Frame with photo over Backdrop. Use the grayscale mask on the original photo. Download before leaving or opening another subject. The editor has no persistent project storage.
6. Undo covers up to 20 mask and settings edits. An uploaded backdrop replaces the shared backdrop image across history. The website edition includes standard navigation and analytics. Only Save to Cloud sends the rendered design to PhotoZone Cloud.

## How it works

- The shared [inference worker](../depth-map-generator/src/ai.js) runs [U²-NetP](../bg-remover/vendor/u2netp.onnx) (about 4.6 MB) or [MODNet](../bg-remover/vendor/modnet.onnx) (about 6.6 MB) on the device using [ONNX Runtime Web](../content-aware-fill/vendor/) (about 12 MB). These files load on request. Inspect fine edges, hair and reflections before export.
- The [drawing engine](engine.js) uses a common photo transform for the frame and foreground, so the visible image stays aligned. It rotates the border independently and stacks silhouettes to simulate thickness. This effect does not estimate hidden geometry.
- Inputs are limited to 24 MP, 40 MiB, 10,000 pixels per side and a 20:1 aspect ratio. Preview long edge is at most 1,280 px. Masks and grayscale mask exports use at most 1,024 px on the long side. Imported masks use the red channel and accept a 1.5% aspect ratio tolerance. Uploaded backdrops use working copies up to 4,096 px.
- The subject and frame use the original photo for export. Custom ratios can enlarge the canvas up to 24 MP. JPEG flattens transparency onto white. Large designs depend on available browser memory. Framed photo saturation requires canvas filter support.

## Hosting and tests

Serve the repository root on localhost or HTTPS and open /ai-pop-out/. Keep the [decoder](../shared/photo-input.js), [base styles](../luminosity-masks/studio.css), [UI font](../focus-stacking/assets/manrope-latin-wght-normal.woff2), example and model paths available. Allow blob workers, WebAssembly and cross-origin static files for the website edition.

Run `node engine.test.cjs` here. With playwright-core and Chrome installed, run `node browser.cjs`. CHROME_CHANNEL can be msedge. The browser test serves the checkout locally. Set PO_SITE to the website HTML to cover the second edition with mock Cloud and site scripts. PO_PORTRAIT points to an optional local portrait. PO_OUT can name an existing directory for test exports.

## Credits

[MIT editor license](LICENSE) · [Model credits](../bg-remover/THIRD_PARTY_NOTICES.md) · [ONNX Runtime notices](../content-aware-fill/THIRD_PARTY_NOTICES.md) · [Manrope license](../focus-stacking/assets/manrope-LICENSE.txt).

The [example photograph](../focus-stacking/assets/butterfly.jpg) is a rendition of [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0. The [example mask](butterfly-mask.png) was generated locally with U²-NetP.
