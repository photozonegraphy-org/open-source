# Photo to GIF Maker

[Standalone editor](https://opensource.photozonegraphy.com/photo-to-gif/) · [Website edition](https://photozonegraphy.com/tools/photo-to-gif)

Make an animated GIF from 2 to 60 still photographs. Edit a burst, align a stop-motion sequence or build a looping slideshow.

![Editor with four photographs and playback settings](preview.png)

## Workflow

1. Drop, paste or choose JPEG, PNG or WebP files. The first import replaces the example. Later imports append. A failed batch leaves the existing set intact. Drag thumbnails to reorder them, use Earlier and Later on touchscreens, or sort by file name with numeric ordering.
2. Choose the direction, loop setting and default hold. Frame overrides take priority until you clear the individual value or choose Use default timing for all. Press Space on the preview to play or pause. Scrub to inspect a transition.
3. Select a photo, open Frame and adjust framing or add a caption. Use the arrow keys on the preview for precise adjustments and Shift for larger steps. The optional previous-photo overlay helps align a sequence. It compares adjacent source photos when paused and is excluded from exports.
4. Under Export choose a canvas, GIF palette and file name. Download GIF renders the entire sequence. Save frame exports the selected photo as a PNG with its crop, background and caption. A paused transition is not part of a saved still.

Undo and redo retain up to 40 recent edits. Importing a batch starts a new undo history. Clear removes all photos and edits. Reloading the page ends the session.

## Timing and rendering

[engine.js](engine.js) builds one timeline for the live preview and export. It quantizes holds to 10 ms steps from 40 to 10,000 ms. Transitions divide the selected hold between the original and intermediate frames without extending the sequence. Short holds reduce the number of intermediate steps. Continuous ping-pong skips duplicated endpoints. Play-once ping-pong returns to the first photo and stops. Some viewers override GIF timing or looping.

The preview uses small copies in full color. Export decodes originals as needed and keeps up to two originals open at a time. A worker performs GIF quantization and encoding. A shared palette samples the sequence including crossfades to reduce color changes between frames. Individual palettes can preserve more colors across different scenes. Dithering adds a fine pattern to smooth gradients and can increase file size. GIF output is opaque. Transparent areas use the selected paper color.

- Inputs are limited to 40 MiB, 32 megapixels and 12,000 pixels per side per file, 240 MiB combined. Animated sources are read as stills.
- Canvas dimensions range from 64 to 1,600 pixels per side, up to 1.6 megapixels. The sequence including transitions may contain up to 120 million pixels. Browser memory varies. Reduce dimensions or use fewer steps for large projects.

## Dependencies and privacy

Serve the repository root over HTTP or HTTPS and open `/photo-to-gif/`. Keep [shared styles](../luminosity-masks/studio.css), [image decoder](../shared/photo-input.js), the font, sample photographs and [encoder bundle](../depth-motion-studio/vendor/encoder.mjs) at their relative paths. Serve the module as JavaScript and allow blob workers. The encoder loads on demand. Cross-origin hosting needs CORS for modules, samples and fonts.

The standalone editor requests static assets and processes files locally. The website edition includes shared navigation, analytics and optional Save to Cloud. Only that explicit Cloud action sends the finished GIF to PhotoZone Cloud. No account is needed for local exports.

## Tests

Run `node engine.test.cjs` from this directory for timeline, endpoint, timing and geometry checks. With playwright-core and Chrome available, run `node browser.cjs`. Set CHROME_CHANNEL to msedge for Edge. Static requests are routed to the local checkout. PO_SITE may point to the local website HTML to test the website edition with a simulated Cloud handler. Set PO_OUT to an existing temporary directory to save exported test files. With Pillow installed, run `python verify_exports.py` using the same PO_OUT after testing both editions.

## Credits

- [Editor license](LICENSE) · [gifenc](../depth-motion-studio/vendor/gifenc-LICENSE.md) · [MediaBunny in the shared encoder bundle](../depth-motion-studio/vendor/mediabunny-LICENSE.txt) · [Manrope](../focus-stacking/assets/manrope-LICENSE.txt)
- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain. Local [photo](../saliency-map-generator/assets/lake.jpg).
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain. Local [photo](../sensor-dust-remover/assets/arch.jpg).
- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0. Local [photo](../focus-stacking/assets/butterfly.jpg).
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0. Local [photo](../lens-correction/assets/station.jpg).
