# Photo Carousel Splitter

[Website](https://photozonegraphy.com/tools/photo-carousel-splitter) · [Standalone](https://opensource.photozonegraphy.com/photo-carousel-splitter/) · [MIT source](https://github.com/photozonegraphy-org/open-source/tree/main/photo-carousel-splitter)

Split a panorama into consecutive slides or one image into a rectangular puzzle grid. Try the built-in mountain lake or drop your own image. No account or upload is required.

![Three portrait tiles from a mountain lake photograph](preview.png)

## Workflow

1. Open a JPEG, PNG, WebP or browser-supported AVIF. For an animated input the browser decodes a still frame. Start with a single row for a swipe carousel or choose the nine-tile preset for a square grid.
2. Choose an aspect ratio, match the original proportions to the nearest pixel (width adjusts if needed) or enter both tile dimensions. **Suggest split** chooses the single row of 2–20 tiles whose combined aspect ratio comes closest to the photo on a logarithmic scale. It uses squares when starting in match-photo mode.
3. Drag to reframe. Arrow keys nudge the image, Shift increases the step and + or − changes zoom. Fill crops to the intended frame. Fit inside at 100% shows the whole image. At higher zoom, check the visible percentage. Transparent backgrounds require PNG or WebP.
4. Inspect the cuts, enable thirds or use **Swipe preview**. Swipe, use arrow keys or select a thumbnail. Multi-row layouts use row order, left to right from the top. Reverse numbering starts at the bottom right.
5. Download the selected tile or a ZIP. Guides and numbers are preview overlays only. Upload the files in numerical order and avoid cropping individual tiles. Social platforms may crop, add gutters, rearrange or recompress posts.

## Rendering and limits

All positions share one transform. Each tile translates the destination by integer multiples of its width and height. The preview uses a downscaled copy for responsiveness. Exports up to 16 megapixels with both sides at most 16,384 px use a single shared raster to keep resampling consistent. Larger exports render one tile at a time from the decoded source to save memory. Independent resampling can produce small rounding differences. PNG is lossless for the rendered pixels. JPEG and lossy WebP may introduce different artifacts at adjacent edges. The browser can convert color profiles or bit depth. Check the scale indicator for upsampling.

Files are limited to 50 MB and 60 megapixels after decoding. Use 2–20 tiles, at most 6 rows, 128–2,160 px per tile side and 60 megapixels total output. Browser memory can impose lower limits. The ZIP is assembled in memory. Cancel stops before the next tile or discards the ZIP after packaging.

## Self-hosting and tests

Serve the repository root on localhost or HTTPS and open `/photo-carousel-splitter/`. The editor loads the [shared styles](../luminosity-masks/studio.css), [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt), [JSZip](../exif-photo-border/vendor/jszip/jszip.min.js) ([license](../exif-photo-border/vendor/jszip/LICENSE.markdown)) and a [sample photo](../saliency-map-generator/assets/lake.jpg) on startup. The website edition also loads PhotoZone navigation, consent, analytics and footer scripts. Local photo processing and exports do not require a server API. Your edits are held in memory until you clear or leave the page.

- `engine.js` contains layout calculations, tile order, rendering and naming.
- `app.js` manages file handling, input controls, previews and exports.
- Run `node engine.test.cjs` to check geometry and validation.
- With Chrome and playwright-core available, run `node browser.cjs` to test image import, interactions and exports. Set SC_SITE to the absolute path of the website edition HTML to test it too. Tests use intercepted local assets and compare the pixels in nine reassembled PNG tiles against a generated coordinate pattern.

[Photo by Gorgo, Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg), public domain. Tool code is distributed under the [MIT license](LICENSE). Third-party assets retain their own terms.
