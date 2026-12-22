# PhotoZone Reflection Studio

[Open the studio](https://opensource.photozonegraphy.com/reflection-studio/) · [Website edition](https://photozonegraphy.com/tools/reflection-studio) · [MIT license](LICENSE)

![Moraine Lake and a simulated rippling reflection](preview.png)

## Try it

- **Water** — Open, drop or paste a photo. Place the guide on the shoreline with the mouse, touch or arrow keys. Shift takes larger steps. Try Alpine, Still lake, Open sea, Sunset or Moonlit. Use Water to tune wave density, direction, detail, strength and highlights. Play the cycle or scrub to select a still.
- **Foreground protection** — In inside mode, choose Protect and paint over details that should stay in front of the reflection. Show mask reveals painted areas in pink. Erase mask removes protection. The brush diameter is a percentage of the shorter edge. Mask strokes stay in photo coordinates. Changing direction or the reflection line keeps them in place. Extend mode ignores them.
- **Product reflection** — Use Trim transparent padding to remove empty edges from a transparent PNG. Trimming clears protection strokes. Undo restores both the previous canvas and mask. Recipes omit this crop. Soft glass and Black glass extend the canvas below the image by default. Change the direction, added space, reflection height, opacity, contact shadow and fade. Enable transparency in Color to save an overlay.
- **Mirror** — Use Mirror to create a symmetrical composition. For a full duplicate, select Extend and set Extra canvas to 100%. Choose left, right, top or bottom. Adjust the reflection line in inside mode to use only part of the photo.

Original temporarily hides the reflection. Guides and brush overlays are preview controls only. Presets and manual edits can be undone. Opening another image keeps your surface settings and starts fresh history and mask strokes. Save a settings recipe to reuse the look, timing and playhead. Recipes exclude the image, brush mask, export format, quality and output size.

## Rendering and export

The renderer uses a Canvas 2D surface, a projected wave field and bilinear sampling of reflected pixels. Wave components complete whole cycles over the timeline. The animation encodes one cycle without repeating its first frame at the end. This is a photographic effect. It cannot infer unseen geometry. The flat mirror preset turns off ripples and color treatment. Preview size is reduced while scrubbing controls and playing a loop. Edge smoothing and fine ripples vary slightly with resolution.

- JPEG, PNG, WebP and browser-supported AVIF still images up to 40 MiB and 48 megapixels. Source metadata and existing animation are not carried through. The working copy and still output have a 4,096 px long-edge limit. The working dimensions option includes added canvas within this limit. Upscaling cannot restore detail.
- PNG and WebP can preserve transparency. JPEG and animation flatten onto the surface color. PNG, JPEG and WebP save the current playhead. Use the quality control for JPEG and WebP.
- GIF has a 640 px limit, up to 20 fps and 256 colors per frame. GIF includes an infinite loop instruction. MP4 and WebM support up to 1,920 px and 30 fps where the browser has a compatible encoder. Enable repeat in a video player for continuous playback. Motion requires nonzero ripple strength and opacity. Loops last 2–12 seconds.
- History holds 40 edits. Masks use up to 120 strokes and a 1,600 px working mask. Memory use can be substantial for large photos and long loops. Use a smaller size or shorter duration on constrained devices.

## Privacy and development

The editor processes photos locally. The website edition uses the shared navigation, analytics and an optional Save to Cloud action. Only that action sends an export to PhotoZone Cloud. The example photos and shared libraries load from the repository. The standalone edition skips the website scripts and Cloud integration.

Serve the repository root over HTTP on localhost or HTTPS. Open /reflection-studio/. Keep the shared [photo decoder](../shared/photo-input.js), [styles](../luminosity-masks/studio.css), sample images, fonts and [animation encoder](../depth-motion-studio/vendor/encoder.mjs) at their repository paths. Allow access from the website origin and serve the encoder as a JavaScript module. The animation encoder loads on demand. The import, timeline and export code adapts [Photo Kaleidoscope Studio](../photo-kaleidoscope/README.md).

Run `node engine.test.cjs` for reflection geometry, mirror pixels, recipe validation and loop checks. With playwright-core and Chrome installed run `node browser.cjs`. Set CHROME_CHANNEL to msedge for Edge. Set PO_SITE to the absolute path of the local website HTML file for both editions. PO_OUT optionally points to a screenshot directory. Browser tests use the local project files and a simulated Cloud handoff. No site publication or Cloud account is required.

## Credits

Original project code uses the MIT license. Shared assets include [Manrope](../focus-stacking/assets/manrope-LICENSE.txt), [gifenc](../depth-motion-studio/vendor/gifenc-LICENSE.md) and [Mediabunny](../depth-motion-studio/vendor/mediabunny-LICENSE.txt). See the [encoder source and build notes](../depth-motion-studio/THIRD_PARTY_NOTICES.md).

- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0.
- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain.
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain.
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0.

The example and preview use Moraine Lake.
