# 3D Photo Cube Studio

[Standalone editor](https://opensource.photozonegraphy.com/photo-cube-studio/) · [Website editor](https://photozonegraphy.com/tools/photo-cube-studio)

Build a cube from one to six pictures. Rotate it in your browser, share an interactive copy, import the textured model into another application, or print a paper cube. Editor controls support English, Simplified Chinese and Spanish.

![3D Photo Cube Studio showing three faces and a six-photo editor](preview.png)

## Build a cube

- Open, drop or paste pictures. The order is front, right, back, left, top and base. A short selection repeats from the first photo. Opening a new set or the example starts a new undo history.
- Choose a thumbnail to reframe or replace that face. Drag the square crop or use its arrow keys. Increase photo zoom for more room to move the crop. Use Swap with or drag a thumbnail to another face to exchange photos.
- Drag the large view or focus it and use the arrow keys. Scroll to zoom. Face forward shows the selected face head-on. Reset view returns to the starting camera.
- Adjust the frame, background, light, shadow and perspective. Preview a turntable, vertical spin, tumble or rocking motion. Pause and scrub to choose a frame.

## What each download contains

| Format | Contents |
| --- | --- |
| PNG | Square image of the current view up to 1920 px. Transparent output omits the background and ground shadow. |
| GLB | A static, one-unit cube with six outward-facing primitives and embedded 768 px PNG textures. Viewer lighting and camera settings apply. |
| HTML | An offline player with six embedded 512 px textures. Open in a browser allowing local JavaScript. Supports dragging, keyboard rotation, play, pause and reduced motion. Some services block HTML attachments. Open files from trusted sources only. |
| Cut and fold | A 3408 × 2640 PNG. Print landscape, cut solid outlines, fold dashed lines and glue the seven tabs inside. |
| GIF | Loop up to 640 px and 20 fps. The palette samples 12 points around the animation. Colors are approximate. |
| MP4 / WebM | One silent cycle, up to 1280 px and 30 fps. Requires compatible WebCodecs encoders over HTTPS or localhost. Set the player to repeat. |

Processing is local. The tool keeps images and edits in memory and has no upload or autosave step. Several downloads include **all six cropped pictures**, even faces hidden in the preview. Check every face before sharing. The website edition also loads normal PhotoZone site scripts.

Use browser-decodable raster files, preferably JPEG, PNG or WebP. Limits are 24 MiB and 48 megapixels per image. Inputs become still images with transparency flattened onto white and a working long edge of at most 1536 px. Small sources and deep crops can look soft when enlarged. Use a smaller video size on devices with limited memory.

## Rendering and hosting

[engine.js](engine.js) projects a cube in 3D, culls hidden faces and uses ray-plane intersections and bilinear texture sampling. Its right-handed coordinate system uses positive Y up and positive Z toward the viewer. The GLB writer and the preview share the same face bases. [render.js](render.js) composes the preview, offline player and printable net. [app.js](app.js) handles editing and downloads.

Serve the repository root on localhost or HTTPS. Keep [shared styles](../luminosity-masks/studio.css), the Manrope font, sample images and Depth Motion Studio's [encoder wrapper](../depth-motion-studio/src/export.js) and [encoder bundle](../depth-motion-studio/vendor/encoder.mjs) at their relative paths. Serve .mjs as JavaScript. Allow CORS for images, modules and fonts when the website loads assets from a separate origin.

Run `node engine.test.cjs` in this directory to verify projection, loop boundaries, visible faces and GLB geometry. Run `node browser.cjs` with playwright-core available and a Chrome installation that supports WebCodecs and ImageDecoder. CHROME_CHANNEL selects the installed browser channel. PO_SITE can point to the website HTML. PO_OUT can point to an existing directory for screenshots and a test HTML download. The browser suite serves local files via request interception and stubs the website shell.

## Credits

The editor is [MIT licensed](LICENSE). [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) uses the SIL Open Font License. The [shared notices](../depth-motion-studio/THIRD_PARTY_NOTICES.md) cover Mediabunny (MPL 2.0), gifenc (MIT), their sources and the two photographs supplied by Depth Motion Studio.

Sample images are cropped for the cube.

- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain.
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain.
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0.
- [Chelsea](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea) by Stefan van der Walt, CC0.
- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0.
- [Earthrise](https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg) by William Anders / NASA, public domain in the United States.
