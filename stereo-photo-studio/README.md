# Stereo Photo Studio

Take two photographs of the same scene from slightly different horizontal positions. Combine them into a stereo print, a 3D glasses image or a looping GIF that alternates between the two viewpoints.

[Website edition](https://photozonegraphy.com/tools/stereo-photo-studio) · [Standalone editor](https://opensource.photozonegraphy.com/stereo-photo-studio/) · [Source and tests](https://github.com/photozonegraphy-org/open-source/tree/main/stereo-photo-studio)

![Balloon scene in the red and cyan stereo editor](preview.png)

## Start a pair

- Use **Open pair** to choose two equal-size files together, or drop them onto the editor. The browser's file order determines the initial left and right views. Check the thumbnails. Swap resets alignment. Click a thumbnail to replace one photograph and start a new edit.
- Use **Split image** for an existing pair with equal halves. Select the left/right or top/bottom order first. Use full-width or full-height views. The tool does not stretch squeezed pairs or parse MPO containers.
- Open a JPEG, PNG, WebP or browser-supported AVIF up to 120 MB per file. Each eye must be 64–12,000 pixels per side and at most 24 MP. Transparency is flattened over black. Large pairs may require substantial memory.
- Try the procedural balloon example without importing files. Its two viewpoints use different horizontal offsets for each depth layer.

## Set depth and alignment

**Auto align vertically** estimates vertical displacement while preserving the current horizontal shift. **Auto center** estimates both translations. Both use the original eye images and reset scale and rotation on success. A local patch matcher checks several areas at a reduced resolution, rejects ambiguous votes and takes the median of consistent matches. It works best on sharp, still scenes with modest offsets. Low texture, different focal lengths, moving objects and strong perspective changes can cause failed or incorrect estimates.

Choose **Match a point**, then click the same feature in each eye. This places it at the screen plane. Escape cancels point matching. Use Overlay, Difference or the grid to refine vertical position, scale and rotation. Drag to move the right image or use arrow keys on the focused preview. Hold Shift for ten-pixel steps. A horizontal difference between foreground and background produces depth.

The shared crop stays inside both views. Changing the per-eye ratio or adding a trim affects both eyes. JSON settings include the eye order, composition, alignment and format controls. They omit photographs, viewing guides and export quality.

## Viewing and export

- Match the glasses to the chosen channel pair. The red and cyan options use red over the left eye. Monochrome uses brightness for both views. Half color uses left brightness and right green and blue. Green and magenta assigns green to the left eye. Amber and blue assigns red and green to the left eye.
- Side by side places the left view first. Cross-eye reverses the order. Top / bottom places the left eye above the right. Row and column interlacing begin with the left eye. Use a compatible viewer at exact pixel size. Scaling interlaced images can destroy the pattern.
- Export the result or a single aligned eye as PNG, JPEG or WebP up to 16 MP and 8192 pixels on the longest side, without upscaling. Diagnostic overlays and guides are excluded. Wiggle GIF alternates two frames, up to 1200 pixels on the longest side. Choose a delay from 120 to 1200 ms per eye. The preview respects reduced-motion preferences.
- Processing stays in the browser. The website edition offers optional Save to Cloud for the requested export. Local downloads do not require an account. Clear the pair before leaving a shared device.

## Run and test

Serve the repository root over HTTP and open `/stereo-photo-studio/`. No build step is needed. Keep the shared styles and local fonts in their original locations. GIF export loads the existing [encoder module](../depth-motion-studio/vendor/encoder.mjs) on demand. Automatic matching uses a local blob worker where supported.

From this folder run `node engine.test.cjs` for crop bounds, channel and alignment tests. Run `node browser.cjs` with Playwright Core available to Node and Chrome installed for browser checks. ST_SITE can point to the absolute website HTML path to include the website with a mock Cloud service. ST_OUT can point to an existing folder for screenshots.

## Credits

[MIT license](LICENSE) · PhotoZone Graphy. Original layered balloon scene. Uses the [shared editor styles](../luminosity-masks/studio.css), [Manrope license](../focus-stacking/assets/manrope-LICENSE.txt) and [gifenc](../depth-motion-studio/vendor/gifenc-LICENSE.md) from the existing Depth Motion bundle. See the [third-party notices](../depth-motion-studio/THIRD_PARTY_NOTICES.md).

### Photo import compatibility

For self-hosting, include [the browser image loader](../shared/photo-input.js). It retries local image decoding with a browser image element if the bitmap decoder is unavailable or rejects a file. File support still depends on browser codecs. No image is sent to a server by the loader.
