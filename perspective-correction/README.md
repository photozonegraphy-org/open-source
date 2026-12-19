# PhotoZone Perspective Studio

[Open the standalone editor](https://opensource.photozonegraphy.com/perspective-correction/) · [Website edition](https://photozonegraphy.com/tools/perspective-correction) · [Technical summary](llms.txt)

Fix keystone distortion, level tilted photos and flatten angled documents with live four-point perspective correction. Export JPEG, PNG or WebP on your device.

![Original and processed views](preview.png)

## Workflow

1. Open a photo of a flat surface, artwork, building or page. The built-in example projects a lake print onto a tilted plane. Find page estimates the largest candidate against a plain background.
2. Place the handles in top-left, top-right, bottom-right and bottom-left order. Drag a midpoint to move a complete edge. Use Snap edges to look for nearby straight boundaries. Focus the source canvas and use arrow keys for single-pixel adjustments, or Shift for ten pixels.
3. For a horizon or vertical reference use Level line. This chooses the nearest horizontal or vertical axis, rotates the sampling rectangle and scales it to remain inside the original. Undo restores the previous crop.
4. Choose the true proportions if known. Estimated dimensions average the opposing edge lengths. Correct ratios matter for artwork and documents. The projection can stretch detail and cannot undo curved lens distortion, reconstruct hidden content or straighten a curved page.
5. Check the result at a larger zoom, use the Finish controls, then open Export. Black ink with an adjustable threshold is useful for dark lettering on light paper. Color mode retains illustrations.

## Files and privacy

The editor accepts one image at a time, up to 120 MB, 40 MP and 16,000 pixels per side. The minimum side is 12 pixels. Output is limited to 40 MP and 16,000 pixels per side. A maximum long edge of zero uses the calculated dimensions. The editor uses an interactive preview up to 1,100 px. Export samples the original and may show different fine detail. JPEG flattens transparency onto white. PNG and supported WebP exports keep transparency. Original metadata is omitted.

Save plan creates JSON containing the source dimensions, corners, trim, rotation, proportions and finish. Load plan scales those corners to the current image and replaces its layout. Images, file prefix, quality, export size and format stay separate. The editor keeps up to 60 undo steps in memory.

Run a static server at the repository root on localhost or HTTPS and open /perspective-correction/. Keep [the shared geometry library](../shared/photo-geometry/), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) and the demo files available. The standalone page loads repository assets without analytics or upload services. The website edition adds the main site's account and analytics scripts. Save to Cloud explicitly sends the corrected image to PhotoZone Cloud.

## Licensing and tests

PhotoZone code is [MIT licensed](LICENSE). The [shared documentation](../shared/photo-geometry/README.md) lists dependencies, sample credits, testing commands and benchmark limits.
