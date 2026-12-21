# AI Photo Relight Studio

[Standalone editor](https://opensource.photozonegraphy.com/ai-photo-relight/) · [Website edition](https://photozonegraphy.com/tools/ai-photo-relight)

Move three virtual lights around a single photograph. Local depth estimation guides how light falls across visible surfaces. A separate mask lets you adjust the subject and background independently.

![Studio showing three movable light controls over a lake](preview.png)

## Try it

1. The opening example uses a prepared depth map. Open, paste or drop a JPEG, PNG or WebP to edit your own photo. The initial softbox lighting works without downloading a model.
2. Choose **Estimate depth with AI** for a depth-aware preview. Under **AI models** choose Quick or Float, set the input detail and optionally average a second pass over the mirrored image. Higher detail and two passes cost more time. Inspect Depth and Normals to check surface boundaries.
3. Choose Key, Fill or Accent. Click the image to position the selected light or drag a numbered handle. Arrow keys move the selected light, Shift makes larger steps. Try a softbox for broad light, a spotlight for a local adjustment or a rim light for contours. Rim lighting needs depth variation.
4. For a portrait, try MODNet. For a distinct object, try U²-NetP. Isolate subject targets the active light to the new mask. Review Mask, then choose Scene to paint or erase. White indicates the subject. Creating a new mask by hand also targets the active light. Finish returns to the lit photo.
5. Adjust ambient exposure, surface relief and depth smoothing. Set subject and background exposure separately. Compare the result with the original using the divider. Neutral turns off all lights and resets the scene settings. The effect strength at zero reproduces the original pixels before encoding.
6. Download always renders the relit photo without editing guides, even when viewing a map or comparison. The Export panel offers JPEG, WebP and PNG, reduced dimensions, and grayscale map downloads. JPEG fills transparent areas with white.

## Models

The [shared depth worker](../depth-map-generator/src/ai.js) runs ONNX Runtime Web on the device using a single WebAssembly thread. The selected weights load only when requested. All four models are hosted in this repository. The shared runtime is about 12 MB. Browser caching determines whether a later run needs to fetch the bytes again.

| Choice | Approximate weight download | Location |
| --- | ---: | --- |
| Depth Anything V2 Small Quick | 27.3 MB | [Quantized ONNX](../depth-motion-studio/vendor/depth.onnx) |
| Depth Anything V2 Small Float | 99.1 MB | [Float ONNX](../depth-map-generator/vendor/full.onnx) |
| U²-NetP | 4.6 MB | [General subject model](../bg-remover/vendor/u2netp.onnx) |
| MODNet | 6.6 MB | [Portrait model](../bg-remover/vendor/modnet.onnx) |

## Rendering and limits

The [lighting engine](engine.js) smooths relative depth, computes surface directions from local gradients and reduces the influence of sharp depth discontinuities to limit edge halos. Each light contributes colored illumination with directional shading and distance falloff. Exposure and light adjustments operate in linear RGB with a soft highlight roll-off. A low-resolution light field is interpolated onto original pixels in strips during export. Moving lights and changing scene settings reuse the estimates without another model run.

This is a simulation of visible surfaces. It cannot see behind objects, remove baked-in shadows, recover clipped detail or infer real distances. Hair, glasses, reflective materials and thin edges may need manual adjustment. Use [Depth Studio](../depth-map-generator/) for depth corrections. An imported grayscale map must match the photo aspect ratio within 1.5%. Use white for near surfaces.

- Still images up to 40 MiB, 24 megapixels, 10,000 pixels per side and 20:1 aspect ratio. Full-resolution canvas export needs sufficient device memory.
- Depth analysis targets a 294, 392 or 518 pixel short edge, rounded to multiples of 14 and capped at 770 on the longer edge. The interactive lighting grid and 8-bit map downloads use a maximum long edge of 544 pixels. The photo preview uses up to 1,280 pixels. Map import uses the browser-decoded red channel.
- Up to 24 undo steps. Opening another photo or reloading clears the session. Local downloads do not upload user photos. The website edition includes the shared site navigation and analytics. Save to Cloud explicitly sends the rendered output to PhotoZone Cloud.

## Self-host and test

Serve the repository root via localhost or HTTPS. Open `/ai-photo-relight/`. Keep the adjacent [photo decoder](../shared/photo-input.js), [base styles](../luminosity-masks/studio.css), [font](../focus-stacking/assets/manrope-latin-wght-normal.woff2), [sample](../depth-motion-studio/assets/lake.jpg), [depth map](../depth-map-generator/assets/lake-depth.png), [runtime](../content-aware-fill/vendor/), worker and model paths available. Allow blob workers, WebAssembly and static model files. Cross-origin assets require appropriate CORS headers.

Run `node engine.test.cjs` here for lighting, geometry, RGB and alpha tests. Run `node browser.cjs` with playwright-core and Chrome installed. CHROME_CHANNEL can be msedge. The test streams the 99 MB weights over a temporary loopback server. Other static requests use the checkout. Set PO_PORTRAIT to a local portrait to exercise MODNet, PO_SITE to the website HTML for the second edition with simulated Cloud storage, and PO_OUT to an existing temporary directory to save test outputs.

## Credits

[Editor code](LICENSE) is MIT licensed. See the [depth model and runtime notices](../depth-map-generator/THIRD_PARTY_NOTICES.md), [mask model notices](../bg-remover/THIRD_PARTY_NOTICES.md), [ONNX Runtime notices](../content-aware-fill/THIRD_PARTY_NOTICES.md) and [Manrope license](../focus-stacking/assets/manrope-LICENSE.txt). The example uses [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain, and the existing PhotoZone Depth Studio estimate.
