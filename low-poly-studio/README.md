# PhotoZone Low Poly Studio

[Standalone editor](https://opensource.photozonegraphy.com/low-poly-studio/) · [Website edition](https://photozonegraphy.com/tools/low-poly-studio) · [MIT license](LICENSE)

![Butterfly converted to a triangular illustration](preview.png)

## Make an illustration

Open a JPEG, PNG, WebP or browser-supported AVIF file. Drop and paste are supported. Pick one of four examples to practice. Increase edge emphasis for more points along contrasting shapes. Use a small point count to simplify the background, then click around important details to add points.

- In Result, drag vertices to change the shapes, or select one and use arrows, Shift + arrows and Delete. Edge vertices stay fixed. Use Remove point for repeated removal.
- Compare reveals the original on the left. View controls and markers are excluded from downloads.
- Generated points, Edge emphasis, Shuffle and Rebuild replace manual geometry. Undo and Redo retain up to 32 steps. Opening another image starts a fresh session.
- Eight styles update colors and outlines without changing geometry. For a drawing overlay, select Blueprint, then turn on Transparent canvas under Lines.
- Save a JSON settings file under Mesh for reuse. It stores normalized vertex coordinates and style, which can reveal outlines. It excludes image data and sampling results.
- Use SVG for editable paths, PNG or WebP for transparency and JPEG for a flattened copy. Preview rendering and vector viewers may differ slightly around seams and partial transparency.

## Implementation and limits

The generator scores seeded random candidates using local color and alpha differences plus distance to nearby points. The incremental Delaunay triangulation starts with the rectangular frame. Each triangle gets 25 alpha-weighted color samples from a working image up to 1,152 pixels on its longer side. Thin features can disappear. This effect approximates the original artwork.

The editor accepts files up to 40 MiB and 48 megapixels with aspect ratios up to 20 to 1. It generates 60–4,000 points, with room for manual additions up to 5,000 total. Raster output draws the paths again at up to 4,096 pixels on the long edge. SVG contains vector paths without an embedded bitmap. Processing runs in this tab. The website edition also includes analytics and optional Cloud export.

## Run and test

Serve the repository root over HTTP and open `/low-poly-studio/`. Keep [shared input decoding](../shared/photo-input.js), [shared styles](../luminosity-masks/studio.css), the [Manrope font](../focus-stacking/assets/manrope-latin-wght-normal.woff2) and the sample image folders in place. The app needs no package install.

Run `node engine.test.cjs` in this folder. For browser checks, make Playwright Core available to Node and run `node browser.cjs` with Chrome installed. Set `CHROME_CHANNEL=msedge` for Edge. Optional environment variables include `PO_SITE` for the path to the website HTML fixture, `PO_PORTRAIT` for a WebP upload fixture and `PO_OUT` for an existing screenshot directory. Browser tests intercept requests and stub Cloud save.

## Credits

Original editor code is MIT licensed. [Manrope license](../focus-stacking/assets/manrope-LICENSE.txt). The preview uses the butterfly example.

- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0.
- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain.
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain.
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0.
