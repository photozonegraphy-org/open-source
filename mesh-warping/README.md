# Mesh Warping

[Standalone editor](https://opensource.photozonegraphy.com/mesh-warping/) · [Website edition](https://photozonegraphy.com/tools/mesh-warping) · [Source](https://github.com/photozonegraphy-org/open-source/tree/main/mesh-warping)

Manually reshape a photo, straighten curved details, align artwork with a product, or explore 15 distortion presets. The editor runs locally in a browser. The standalone page loads its code, font and example from this folder. The website includes shared site services and can upload a finished image when you choose Save to Cloud. No photo is sent to a rendering service.

## Workflows

- **Portraits** · Use a dense grid, pin the features you want to keep and move a nearby point with influence enabled. Try a short Push stroke. Small brushes need enough points inside their radius.
- **Architecture** · Turn on straight guides. Corners fits a projective transform to a convex quadrilateral. It recomputes unlocked handles and rejects corner crossings. For curved lines, select a row and use Align Y. The first selected handle defines the alignment. Use several pins around a region to limit motion.
- **Mockups** · Open a background and add a transparent logo in Layers. Move the selection, set corners, try Cylinder and adjust opacity or blend mode. Adding more artwork merges the previous result into the background. Undo can restore the preceding layer while it remains in memory.
- **Artistic effects** · Choose a preset and adjust intensity. Keep it to stack another. Compare uses a draggable divider. Animate plays the current deformation in the editor. Downloads are still images.
- **Retouching** · Shift-click handles or box-select. Use arrows for one-pixel movement or Shift with arrows for ten pixels. Hold Space to pan when zoomed. Add point inserts grid lines at an inverse-mapped position up to 50 handles per axis. Rebuilding density samples the previous surface and clears pins.
- **Reuse** · Mesh JSON stores normalized positions, pins and interpolation. It does not contain pixels, layers or history. Save your output before opening another photo. Mesh reset preserves the current layer placement at insertion. Undo is limited to 60 entries with a memory budget for retained images.

## Rendering and limits

The engine interpolates displacements using nonuniform cubic Hermite or linear interpolation. It subdivides the surface into triangles and inverse-maps destination pixel centers with barycentric coordinates. Bilinear sampling accounts for alpha. Nearest sampling suits pixel art. Preview resolution adapts during interaction. A local worker renders the output from original pixels using the same geometry. Very fine textures may alias under strong compression. Dense meshes and large images need additional memory.

Pins constrain handles. The surrounding surface may still move between handles. Red patches indicate locally inverted or collapsed triangles. Overlapping distant regions can also obscure one another. Use Undo or relax a deformation before export. A perspective warp is sampled on the control grid, so increase density for extreme angles.

Input up to 50 MB, 24 MP and 8192 pixels per side. PNG, JPEG, WebP and browser-decodable AVIF are supported as stills. Export keeps the canvas dimensions and crops outlying geometry. JPEG flattens transparency. Canvas export may discard metadata, color profiles and high bit depth. Browser support for WebP encoding varies.

## Local use and testing

From the repository root run `node mesh-warping/bin/serve.mjs` and open [localhost](http://127.0.0.1:43822/). No build step is required. A static server must permit blob workers. Cross-origin hosting needs CORS for the example and font.

Run `node --test mesh-warping/tests/engine.cjs` for pixel and geometry tests. With the server running, Chrome installed and playwright-core available to Node, run `node mesh-warping/tests/browser.cjs`. Maintainers with the sibling PhotoZone_Live workspace can set MW_SITE=1 for a second run against the website HTML with stubbed shared services.

## References

- [Adobe Transform Warp](https://helpx.adobe.com/uk/photoshop/desktop/effects-filters/artistic-stylize-filters/reshape-and-distort-images-with-transform-warp.html) and [Split Warp](https://helpx.adobe.com/photoshop/desktop/effects-filters/artistic-stylize-filters/get-precise-distortions-with-split-warp.html) informed handle interactions.
- [OpenCV image remapping](https://docs.opencv.org/4.2.0/db/d29/group__cudawarping.html) describes inverse sampling. This project implements its own JavaScript renderer.

See [MIT license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
