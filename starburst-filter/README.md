# Starburst Filter Studio

Shape diffraction-style spikes around bright points in a photograph. Start with the harbor or night-sky example, or bring your own photo. This is a creative filter. The rays do not measure optical properties or recover real detail.

[Website editor](https://photozonegraphy.com/tools/starburst-filter) · [Standalone studio](https://opensource.photozonegraphy.com/starburst-filter/) · [Code and tests](https://github.com/photozonegraphy-org/open-source/tree/main/starburst-filter)

![Starburst Filter Studio comparing harbor lights before and after the filter](preview.png)

## Using the editor

- Open one JPEG, PNG, WebP or browser-supported AVIF up to 100 MB and 32 megapixels, with sides between 32 and 16,000 pixels. Develop RAW or FITS files first.
- Drag the comparison divider. Scroll to zoom and Shift-drag to pan. Double-click for Fit. Use 1:1 to inspect a full-resolution preview. Zoom stays in place when the effect changes.
- Try Cross screen, Prism, Night city, Soft glow, Streak or Frost. Adjust 2–16 rays in opposing pairs, rotation, length, width, falloff, alternate pair length and strength. Length and width are relative to a photo with a 1,100 px short edge, with bounded scaling for extreme sizes.
- Under **Lights**, set a limit of 0–120 automatic centers and filter by brightness, width, roundness, local contrast and vertical position. A limit of zero lets you place all the lights yourself. The detector looks for compact local peaks and can miss large lamps or mistake reflections and textured areas for stars.
- Use Protect to exclude a center and Unprotect to restore it. Other rays may still pass over the area. Add light places up to 80 manual points. Click a manual point again to remove it. Manual lights override nearby automatic centers. Adjust new light width before placing a point.
- Under **Color**, sample individual highlights or choose white or a custom tint. Vary the spectrum, bloom and response to the strength of each light. Save JSON to reuse the filter. The file excludes photos, light coordinates and detection settings.

## Exports and privacy

Download a full-size PNG, JPEG or WebP. For editing elsewhere, save a PNG of the rays on black and use Screen blending, or choose transparent PNG. The CSV lists detected and manual candidates with zero-based source coordinates, estimated widths, brightness, roundness where available, and selection and protection flags. The detector retains up to 20,000 candidates. Guides are excluded from the exports.

The standalone editor uses static scripts, styles and local fonts. Processing happens in the current tab. Opening another photo or clearing the editor drops current edits. The website edition offers optional Save to Cloud for the chosen export. Keep original files separately. Large images can require substantial browser memory.

## Run and test

Serve the repository root over local HTTP and open `/starburst-filter/`. No build step or model download is needed. Automatic detection runs in a local Web Worker created from a blob URL where supported.

Run `node engine.test.cjs` in this folder to check detection, symmetry, angles, zero intensity and transparent layers. Run `node browser.cjs` with Playwright Core installed and Chrome available to test editing and exports. Set SB_SITE to the absolute website HTML path to exercise the website edition with a mock Cloud service. Set SB_OUT to an existing directory for a screenshot.

## Credits

[MIT license](LICENSE) · PhotoZone Graphy. The editor and compact highlight detector adapt [Astro Star Reduction](../astro-star-reduction/README.md). Both demo scenes are procedural. Uses the [shared editor stylesheet](../luminosity-masks/studio.css) and [Manrope font license](../focus-stacking/assets/manrope-LICENSE.txt).

### Photo import compatibility

For self-hosting, include [the browser image loader](../shared/photo-input.js). It retries local image decoding with a browser image element if the bitmap decoder is unavailable or rejects a file. File support still depends on browser codecs. No image is sent to a server by the loader.
