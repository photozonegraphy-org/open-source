# Photo Kaleidoscope Studio

[Open the standalone studio](https://opensource.photozonegraphy.com/photo-kaleidoscope/) · [Use on PhotoZone Graphy](https://photozonegraphy.com/tools/photo-kaleidoscope)

Turn a small part of a photo into a radial pattern. Try the edge of a wing, a skyline or the boundary between two colors. Move the point just a few pixels to change every reflection.

![A butterfly and flower transformed into a mirrored rosette](preview.png)

## Quick start

1. Drag over the butterfly sample or open, drop or paste your own photo. Click the source to place the marker. Drag the result to move it relatively. With either canvas focused, use arrow keys or Shift and arrows.
2. Choose one of eight live patterns or use **Surprise me**. Mirror pairs set rotational symmetry. Sample angle changes which patch appears in each slice. Spiral bends the slices as they move outward. Rings fold the sample back toward the center.
3. Choose a square, portrait or landscape ratio. Use Play and scrub the timeline. In Motion, tune the steps, drift, pulse, duration and frame rate. For pure rotation, use zero drift and pulse. One step rotates through one complete mirror pair.
4. Download the current frame or export a full animation cycle starting at the current playhead. GIF includes an infinite loop instruction. Enable repeat in a video player for MP4 or WebM.
5. Save a JSON recipe to reproduce the settings, sample point, ratio, frame rate and playhead on another photo. Bring the original image separately. The recipe omits image bytes, filenames, export format and long-edge size.

## Rendering and limits

The WebGL 2 renderer folds polar angles into equal mirror pairs and samples a reflected texture with bilinear filtering. The CPU fallback implements the same coordinate mapping. Color controls are applied to the sampled pixels. Drift and pulse are periodic. Animation steps are integers so the end of the path aligns with the starting reflection. Exports omit the duplicate closing frame.

- Inputs are still JPEG, PNG, WebP and browser-supported AVIF photos up to 40 MiB and 48 megapixels. The working photo has a maximum long edge of 3,072 px. Transparent pixels are composited over dark blue. Animation and source metadata are not preserved.
- PNG, JPEG and WebP stills export up to 4,096 px. Dimensions round to even pixels. Larger outputs cannot restore missing source detail.
- GIF exports up to 640 px and 20 fps with a palette of up to 256 colors per frame. Video exports up to 1,920 px and 30 fps using browser-supported AVC for MP4 or VP9/VP8 for WebM. All loops last 2–12 seconds. Video encoder support varies by browser and device.
- Preview resolution and frame rate are reduced during playback. Large exports can take time or exceed memory on mobile. Reduce size or duration if necessary.

## Running locally

Serve the repository root over localhost or HTTPS and open /photo-kaleidoscope/. Keep the sibling paths intact. No build step or image upload is required. The standalone page loads shared styles, the font and the initial butterfly example. Other examples load on selection. The [animation encoder](../depth-motion-studio/vendor/encoder.mjs) loads on the first GIF or video export. Serve .mjs as JavaScript and allow module and example access from the website origin when hosting editions on different domains. The website edition includes the site's navigation, consent and analytics scripts.

Run `node engine.test.cjs` for geometry, symmetry, loop continuity and recipe checks. Run `node browser.cjs` with playwright-core and Chrome with video codecs available. Requests are intercepted locally and site scripts stubbed. Set KL_SITE to the absolute path of the website HTML to exercise that edition too.

## Credits

Original project code uses the [MIT license](LICENSE). Shared assets include [editor styles](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt), [gifenc 1.0.3](../depth-motion-studio/vendor/gifenc-LICENSE.md) and [Mediabunny 1.66.7](../depth-motion-studio/vendor/mediabunny-LICENSE.txt). See the [encoder source links and build notes](../depth-motion-studio/THIRD_PARTY_NOTICES.md).

- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0. The default example and preview use this photograph.
- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain.
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain.
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0.
