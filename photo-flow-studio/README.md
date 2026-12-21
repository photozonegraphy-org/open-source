# Photo Flow Studio

[Website editor](https://photozonegraphy.com/tools/photo-flow-studio) · [Standalone editor](https://opensource.photozonegraphy.com/photo-flow-studio/)

Draw a direction of travel over a still picture, protect the details that should stay put and export a short looping animation. Editor controls support English, Simplified Chinese and Spanish. The interface follows the browser language initially and offers a language selector. The documentation and site navigation are in English.

![Motion arrows on reflections in Moraine Lake](preview.png)

## Try it

1. Watch the lake example, or open, paste or drop a picture. Draw an arrow over water or clouds. The radius sets its reach. New arrows blend over the earlier ones.
2. Choose continuous flow for streams, water ripples for reflections or sway for back-and-forth movement. Adjust travel as a percentage of the shorter image side. Use the timeline to inspect a single frame. Reduced-motion users start paused.
3. Turn on Motion map. Teal indicates the displacement field and coral shows the freeze mask. Paint Freeze over a shoreline, Unfreeze to remove protection, or Erase motion to remove the underlying movement. Hide the guides for a clean preview. Quick presets replace strokes and style based on fixed regions.
4. Save a JSON preset to reuse the normalized brush paths, animation mode, travel, direction and duration on another image. It contains no picture. Review alignment on each photo. The editor keeps up to 40 undo states for brush and preset edits. Opening a new photo or refreshing discards the session.
5. Download a GIF for automatic looping or an MP4 or WebM for video players with repeat enabled. PNG saves the current animation frame. The original comparison and brush guides are preview controls only.

## Limits and processing

The editor processes images in memory without uploading them. The website also loads PhotoZone's usual navigation, analytics and site scripts. This tool uses no inference service or AI model. Static hosting serves the editor, fonts, example image and encoder assets.

- Use a browser-readable still image, preferably JPEG, PNG or WebP. Maximum 32 MiB and 64 MP, shortest side at least 16 px, aspect ratio up to 8:1. The working image has an even size up to 1920 px on the long edge. Alpha is composited onto white.
- Preview uses up to 840 px. Outputs are up to 1600 px with GIF limited to 640 px and 20 fps. Clips last 1 to 8 seconds. Video requires compatible browser encoders and HTTPS or localhost. GIF uses a single palette and can show banding. Large exports may be slow.
- The motion field uses up to 80 strokes. [The engine](engine.js) computes a feathered vector field at up to 340 px, then samples the original pixels at each frame. Flow crossfades two offsets, ripple uses a spatial wave and sway oscillates as a single movement. Freeze keeps protected destination pixels unchanged. Nearby pixels may still sample across a boundary. Reduce travel or increase the protected margin if you see stretching or double edges. The tool cannot recover hidden detail.
- For camera movement through a depth map, try [Depth Motion Studio](../depth-motion-studio/).

## Hosting and tests

Serve the repository root on localhost or HTTPS. Keep the relative paths to [shared styles](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) and the Depth Motion Studio assets, including assets/lake.jpg, src/export.js and vendor/encoder.mjs. For cross-origin use allow the site origin to fetch the image, fonts and module. Serve .mjs as JavaScript.

Run `node engine.test.cjs` here. The browser suite `node browser.cjs` needs playwright-core and an installed Chrome with GIF, AVC and WebM support. Set CHROME_CHANNEL to select a compatible browser. PO_SITE optionally points to the website HTML and PO_OUT to an existing screenshot folder. Browser tests intercept requests locally and stub the site shell.

## Credits

[MIT](LICENSE) for the original editor code. The Moraine Lake photograph by Gorgo is public domain. Mediabunny (MPL 2.0) and gifenc (MIT) are reused from the shared encoder. See the [third-party notices, corresponding sources and licenses](../depth-motion-studio/THIRD_PARTY_NOTICES.md).
