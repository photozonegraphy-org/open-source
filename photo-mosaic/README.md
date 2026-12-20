# Photo Mosaic Studio

Make a photo from up to 300 other photos. The editor runs locally in the browser. The demo draws a balloon scene and 108 landscape illustrations on this device.

[Standalone editor](https://opensource.photozonegraphy.com/photo-mosaic/) · [Website edition](https://photozonegraphy.com/tools/photo-mosaic) · [MIT license](LICENSE)

## Workflow

1. Choose **Open photo** for the subject and **Add tiles** for the library. The first custom batch replaces the sample tiles. Later batches append. A multi-file drop adds tiles. A single file dropped on the Tiles tab also adds a tile.
2. Pick a grid and adjust color matching, the amount of original photo blended over the tiles and the reuse penalty. Set both blend and color matching to zero for untinted tiles. Compare with the source by dragging the divider.
3. Click a cell or focus the canvas and use the arrow keys. Pick a library thumbnail to pin it. Remix changes the seed and respects pins. Use the zoom buttons or Ctrl or Command with the mouse wheel and drag to pan.
4. Export PNG, JPEG or browser-supported WebP. The optional CSV lists each placement in row order, including file names. Keep it private if names contain sensitive information.

## Matching

The dependency-free engine samples each cell and tile as four quadrants. The score combines weighted squared RGB error, differences in quadrant luminance relative to the mean, a usage cost and seeded variation. A large penalty discourages repeating an adjacent tile, including diagonals. Matching is greedy. Repeats can occur with small libraries, similar images or manual pins. A tile is identified by its library index.

A grid uses 4 to 160 cells on its longer side, up to 25,600 cells. The shorter side rounds to a whole number of cells. Changing the grid clears manual placements. Undo restores them. Loading a new main image or changing the library resets the undo history.

## Limits and privacy

Use JPEG, PNG, WebP or browser-supported AVIF files up to 64 MiB, 32 MP, 16,384 pixels per edge and a 12 to 1 aspect ratio. Images are flattened against white. Library images are center-cropped to 192 pixels square. Avoid small grids at high print sizes if you need sharp individual tiles. Outputs are capped at 16 MP and 8192 pixels per side. Print size estimates do not change resolution metadata.

The standalone editor loads local scripts, [shared editor styles](../luminosity-masks/studio.css) and the shared [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) font. There are no model downloads, remote image requests or uploads in this edition. The website loads the PhotoZone site scripts and offers an explicit Save to Cloud action for the rendered image. Clear removes the project from the editor.

## Run and verify

Serve the repository root over HTTP and open /photo-mosaic/. Keep the shared asset folders alongside it. From this directory run `node engine.test.cjs` for deterministic engine tests. With Playwright Core and Chrome available, run `node browser.cjs`. Set MO_SITE to an absolute path to the website HTML to exercise the Cloud handoff with a stub. MO_OUT optionally selects an existing output directory for a preview screenshot and additional local test images named eso-*.jpg.

### Photo import compatibility

For self-hosting, include [the browser image loader](../shared/photo-input.js). It retries local image decoding with a browser image element if the bitmap decoder is unavailable or rejects a file. File support still depends on browser codecs. No image is sent to a server by the loader.
