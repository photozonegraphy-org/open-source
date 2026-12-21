# 3D Lithophane Studio

[Standalone editor](https://opensource.photozonegraphy.com/lithophane-studio/) · [Website edition](https://photozonegraphy.com/tools/lithophane-studio)

Turn a photo into a panel that reveals the picture when lit from behind. Light regions are thin by default. The editor includes English, Simplified Chinese and Spanish controls.

![Curved lithophane preview with simulated warm light](preview.png)

## First print

1. Open, drop or paste a photo. Use JPEG, PNG or WebP up to 32 MiB and 48 megapixels. The working image uses up to 1920 pixels along its long side. Transparency is flattened onto white.
2. Pick flat, curved or cylindrical. Enter the flat width, inner arc length or inner circumference in millimeters. The cylinder has open ends and a closed wall. Turn off the repeat option for one continuous image around the circumference.
3. Adjust the minimum and maximum wall thickness. A frame uses the maximum. In Photo, adjust contrast, brightness, smoothing and gamma. Rotate, mirror or invert the image as needed. The image aspect ratio is limited to 2:5 through 5:2. Use the crop and position controls to choose the visible part.
4. Drag or use the arrow keys to inspect the shape. The backlit view estimates transmission from thickness. Light color and intensity affect the preview only. Material, color, layer settings and lighting affect real prints.
5. Choose Print file, then set the target spacing and inspect the actual spacing, physical bounding dimensions and triangle count. Check the exported model in your slicer and print a small test before committing to a large panel.

## Output

- Binary STL contains the triangulated wall. Import it in millimeters.
- [3MF](https://github.com/3MFConsortium/spec_core/blob/master/3MF%20Core%20Specification.md) carries the same geometry as one model object with explicit millimeter units. The package includes no slicer profile or machine settings.
- Preview PNG renders the current angle at 2000 × 1400. Thickness PNG stores the unwrapped sample grid in grayscale. White represents the selected maximum thickness, black the minimum.

## Geometry and performance

[engine.js](engine.js) converts weighted RGB brightness into wall thickness. For an arc or cylinder, thickness runs along the radius. The cylinder joins the final column directly to the first. Photo edges can differ visibly at this seam. The top of the photo points along positive Z. The smooth side lies behind the relief. Printed details depend on the chosen sampling interval. The editor caps the grid for memory use, and rounds the column count to an even number.

[render.js](render.js) projects a lighter mesh with a depth buffer. The simulated backlight is a visual estimate without physical calibration. Review the full geometry in a slicer. Settings and photo data stay in browser memory, and reloading clears them. The editor does not upload photos. The website edition also loads the regular PhotoZone site scripts.

## Hosting and tests

Serve the repository root over localhost or HTTPS. Preserve the shared sample images, [styles](../luminosity-masks/studio.css), Manrope font and [fflate bundle](../pdf-compressor/vendor/fflate.min.js). Cross-origin hosting needs CORS for the sample pictures and font.

Run `node engine.test.cjs` in this folder. Run `node browser.cjs` with playwright-core and an installed Chrome. CHROME_CHANNEL can select another installed Chromium channel. PO_SITE can point to the website HTML. PO_OUT can specify a screenshot folder. Tests intercept requests locally, stub the website shell and compare downloaded STL and 3MF geometry. They do not operate a printer.

## Credits

[MIT license](LICENSE) for the editor. [fflate](../pdf-compressor/vendor/fflate-LICENSE.txt) is MIT licensed. [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) is distributed under the SIL Open Font License. [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo is public domain. [Chelsea](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea) by Stefan van der Walt is CC0.
