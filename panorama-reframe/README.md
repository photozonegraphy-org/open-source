# 360° Reframe Studio

Choose a new camera angle after the shoot. Extract a regular photograph, wrap a landscape into a tiny planet or export the six faces of a cube from a stitched spherical panorama.

[Open the studio](https://opensource.photozonegraphy.com/panorama-reframe/) · [Website edition](https://photozonegraphy.com/tools/panorama-reframe) · [Source](https://github.com/photozonegraphy-org/open-source/tree/main/panorama-reframe)

![A tiny planet and its panorama navigator](preview.png)

## Workflow

1. Choose **Open panorama** or drop a single stitched 360° × 180° equirectangular file. JPEG, PNG, WebP and browser-supported AVIF work. The frame should be 2:1, between 64 and 16,384 pixels wide and up to 64 megapixels. Dual-fisheye camera files require stitching first. An ordinary 2:1 crop will stretch at the poles.
2. Choose **Perspective** for straight lines. Drag the image, click the navigator, or use arrow keys with optional Shift for larger steps. Use the wheel or + and − for horizontal field of view. Roll rotates the frame. The navigator compresses the source vertically and outlines the coverage of a single view.
3. Try **Tiny planet** and **Rabbit hole** to look down or up through a stereographic lens. With **Fisheye**, distance from the center is proportional to angle. Directions beyond 180° from the center appear black. **Cylindrical** wraps the horizon up to 360°.
4. Under **Finish**, adjust exposure, contrast, saturation, warmth and vignette. If a stitched photo has an empty band at either pole, try **Detect black bands** and check the result. The fill extends an adjacent row and fades it toward its mean color. It cannot reconstruct missing scenery. Dark night skies can trigger false detections. Use manual sliders or Clear fill.
5. **Save this view** stores up to 12 compositions for the current panorama. Download a JSON settings file for reuse. The browser drops the view list when you clear or replace the photo or close the tab.
6. Choose **Export** for a PNG, JPEG or WebP still. Set dimensions independently from 32 to 8192 pixels per side and up to 16 MP total. Smooth edges averages four samples per output pixel and takes longer. Large inputs and outputs require sufficient browser memory. Transparent source pixels composite over black.

## Cube maps

Choose Cube map and export a 3 × 2 atlas, one square face, or a ZIP of six images. Each face spans 90° and has an edge length of 64–1536 pixels. Vignette is disabled to keep edges consistent. The camera is rightward along +X, up along +Y, forward along +Z before user rotation.

| Atlas row | Left | Middle | Right |
| --- | --- | --- | --- |
| 1 | Front (+Z) | Right (+X) | Back (−Z) |
| 2 | Left (−X) | Top (+Y) | Bottom (−Y) |

The upper edge of the top face points toward −Z and the upper edge of the bottom face toward +Z. Check your viewer's orientation convention. The projection engine samples pixel centers, wraps longitude and clamps latitude. The preview reduces resolution while dragging. Export uses the original decoded pixels. Output is a regular still without embedded 360° metadata.

## Running and testing

Serve the repository root over local HTTP and visit `/panorama-reframe/`. No build step is required. The standalone app reads static scripts, styles and local fonts. Input photos and adjustments stay in the tab. The website edition also offers Save to Cloud for the chosen export.

Run `node engine.test.cjs` in this folder for geometry, sampling and input validation. Run `node browser.cjs` with Playwright Core available to Node and Chrome installed for export and interaction checks. Set PR_SITE to the absolute website HTML path for website checks with a simulated Cloud service. PR_OUT can point to an existing directory for screenshots.

## Credits

[MIT license](LICENSE) · PhotoZone Graphy. Original procedural alpine panorama. Uses [shared studio styles](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) and the shared [JSZip library](../business-card-maker/vendor/jszip.min.js) under its [license](../business-card-maker/vendor/jszip-LICENSE.md).

### Photo import compatibility

For self-hosting, include [the browser image loader](../shared/photo-input.js). It retries local image decoding with a browser image element if the bitmap decoder is unavailable or rejects a file. File support still depends on browser codecs. No image is sent to a server by the loader.
