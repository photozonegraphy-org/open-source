# Photo Collage Maker

[Standalone editor](https://opensource.photozonegraphy.com/photo-collage-maker/) · [Website edition](https://photozonegraphy.com/tools/photo-collage-maker)

Combine up to 20 still photographs into one JPEG, PNG or WebP image. The editor runs in your browser and needs no account for local downloads.

![Example collage with a lake, sandstone arch, butterfly and railway station](preview.png)

## Make a collage

1. Drop photos, choose files or paste images. The first import replaces the example. Later imports append to the current set. If one file fails the whole import is skipped, leaving the existing set intact.
2. Choose Auto, Grid, Lead left, Lead top, Side by side or Stack. Change the number of grid columns or the lead frame's share. Set the canvas dimensions, spacing, corner radius and paper color. Spacing is limited in dense layouts to keep every frame usable.
3. Select a frame or thumbnail. Drag the photo inside its frame or use the arrow keys on the canvas. Hold Shift for larger steps. Use Fit whole photo to prevent cropping. Zoom, mirror or rotate individual photos. Apply Fit all or Fill all to change every frame.
4. In Swap mode tap two frames or drag one onto another. Earlier and Later also work from the keyboard. Add individual captions or label all photos by file name or sequence number. Long captions are shortened to fit.
5. Preview hides the selection outline. Download renders from the original files. Choose PNG or WebP for transparent spacing. JPEG uses the paper color. Verify the final image before sending it to print.

Undo and Redo cover up to 50 recent edits. Use Ctrl or Command + Z and add Shift to redo while focused in the editor outside text and form controls. Adding or replacing photos starts a new undo history. Clear discards the set and its history. Reloading the page discards the project.

## How it works

[engine.js](engine.js) evaluates regular grids and variable-width rows in both orientations. Dynamic programming finds row breaks for each candidate row count. The final score penalizes area lost to cropping and extreme differences between frame areas. Auto preserves input order. It considers image dimensions and orientation, so reposition portraits and other important subjects by hand. It does not detect faces.

The editor retains the source files and small previews. Export decodes each original in sequence into a full-size canvas. Re-encoding renders pixels and does not copy source EXIF tags. The preview can differ slightly in sharpness. The A4 preset specifies pixel dimensions only. Set the physical size in your printing application.

- Input limits per image are 40 MiB, 32 megapixels and 12,000 pixels per side. Up to 200 MiB combined. Animated images yield a still.
- Outputs support 320 through 8,000 whole pixels per side up to 24 megapixels. Large canvases may exceed device or browser memory. Try smaller photos and dimensions if necessary.

## Self-hosting and privacy

Serve the repository root over HTTP or HTTPS, then open `/photo-collage-maker/`. Keep the [shared image decoder](../shared/photo-input.js), [base stylesheet](../luminosity-masks/studio.css), Manrope font and four sample images at their relative paths. Static files and demo photos are requested from the same host on startup. The standalone editor sends no user images to a server. The website edition includes site navigation and analytics. Its optional Save to Cloud action sends the finished collage to PhotoZone Cloud.

## Tests

From this folder run `node engine.test.cjs` to check layout geometry and aspect ratios. Run `node browser.cjs` with playwright-core available and Chrome installed. Set CHROME_CHANNEL to msedge for Edge. Browser tests intercept static requests locally. Set PO_SITE to the website HTML path to test that edition with a simulated Cloud handler. Set PO_OUT to an existing temporary folder to retain test downloads and a screenshot.

## Credits

Editor code uses the [MIT license](LICENSE). [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) uses the SIL Open Font License.

- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain. Local [photo](../saliency-map-generator/assets/lake.jpg).
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain. Local [photo](../sensor-dust-remover/assets/arch.jpg).
- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0. Local [photo](../focus-stacking/assets/butterfly.jpg).
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0. Local [photo](../lens-correction/assets/station.jpg).
