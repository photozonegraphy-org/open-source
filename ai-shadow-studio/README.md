# AI Shadow Studio

[Standalone editor](https://opensource.photozonegraphy.com/ai-shadow-studio/) · [Website edition](https://photozonegraphy.com/tools/ai-shadow-studio)

Build a product photo or portrait scene with a cast shadow, a softer contact shadow and a fading reflection. The included camera is an original canvas illustration drawn by the editor.

![AI Shadow Studio with a camera and a soft cast shadow](preview.png)

## Workflow

1. Drop, paste or open a still JPEG, PNG or WebP. A cutout with a transparent background works immediately. For an opaque photo use Cutout to run U²-NetP on an object or MODNet on a person. Alternatively import a matching grayscale mask or paint the subject by hand.
2. In Mask view white keeps the subject. Paint adds and Erase removes. If you start with Erase on an opaque image, the first selection covers the photo. Original transparency always applies. Reduce fringe suppresses faint residual edges. Review fine hair, glass, cropping and motion blur. Choose Finish to return to the scene.
3. Drag in Result view to aim the shadow. Floor anchors the silhouette to a horizontal contact line. Wall offsets the whole silhouette. A floor projection with zero vertical displacement is edge-on. Adjust the ground offset and contact spread to seat the subject on a surface.
4. Hold Shift while dragging or change Drag to Subject to move the object and its effects. Use the arrow keys for small steps. In Scene choose the canvas proportions, subject scale, background and reflection. A smaller Base height value moves the object upward. Uploaded backdrops are center-cropped to cover the canvas.
5. Compare toggles the effects across a movable divider. Original shows the input photo. The main download always renders the complete scene. Under Export, save aligned transparent PNGs. Stack the cutout over the shadow over the reflection, or use All effects beneath the cutout. The grayscale mask uses the original photo proportions.
6. Undo covers up to 20 settings and mask edits. A newly uploaded backdrop replaces the shared backdrop image across undo history. Opening another subject or refreshing clears the session. Download before leaving.

## Processing and limits

- The [inference worker](../depth-map-generator/src/ai.js) runs [U²-NetP](../bg-remover/vendor/u2netp.onnx) (about 4.6 MB) or [MODNet](../bg-remover/vendor/modnet.onnx) (about 6.6 MB) using the shared [ONNX Runtime Web files](../content-aware-fill/vendor/) (about 12 MB). Model files load only on request. The editor runs on the device. The website also includes PhotoZone navigation and analytics. Only Save to Cloud in the website edition sends a rendered photo to PhotoZone Cloud.
- The [engine](engine.js) projects the cutout onto a plane, adds an elliptical contact shadow, and reflects the visible pixels with a fade. It cannot infer hidden surfaces, correct baked-in shadows or match irregular ground automatically. Browser canvas filter support affects blur quality.
- Input limits are 40 MiB, 24 MP, 10,000 pixels per side and a 20:1 aspect ratio. The subject is drawn from the original during export. Analysis masks and previews use long edges of up to 1,024 and 1,280 pixels respectively. Shadow and reflection use the preview silhouette. Imported masks use the red channel with a 1.5% aspect ratio tolerance. Backdrops are limited to a 4,096 pixel working copy.
- PNG and WebP support transparency. JPEG uses white for transparent areas. Output dimensions depend on aspect ratio and long edge. A new ratio can enlarge the canvas and caps it at 24 MP. Large exports depend on browser memory. Use smaller dimensions if needed.

## Hosting and tests

Serve the repository root over HTTPS or localhost. Open /ai-shadow-studio/. Keep the model and runtime paths above, [decoder](../shared/photo-input.js), [base styles](../luminosity-masks/studio.css) and [UI font](../focus-stacking/assets/manrope-latin-wght-normal.woff2). Support blob workers, WebAssembly and cross-origin requests to static assets for the website edition.

Run `node engine.test.cjs` from this directory. With playwright-core and Chrome installed, run `node browser.cjs`. Set CHROME_CHANNEL to msedge for Edge. PO_PORTRAIT points to an optional local portrait. PO_SITE supplies the local website HTML with mock Cloud and site scripts. PO_OUT optionally selects an existing directory for test exports. Tests use the local checkout, including actual model weights.

[MIT editor license](LICENSE) · [Model credits](../bg-remover/THIRD_PARTY_NOTICES.md) · [ONNX Runtime notices](../content-aware-fill/THIRD_PARTY_NOTICES.md) · [Manrope license](../focus-stacking/assets/manrope-LICENSE.txt)
