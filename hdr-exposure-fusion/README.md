# PhotoZone HDR Exposure Fusion

[Open the standalone tool](https://opensource.photozonegraphy.com/hdr-exposure-fusion/) · [Website edition](https://photozonegraphy.com/tools/hdr-exposure-fusion)

Blend 2–12 photos of a high-contrast scene. Use a shorter exposure for window detail, a longer one for the room and an intermediate exposure for the transition. The output is a standard-range photograph for editing or sharing. It contains no physical radiance, gain map or HDR display metadata.

![A short exposure and the fused night scene](preview.png)

Example photography by Kevin McCoy, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). [Individual sources, attribution and changes](assets/CREDITS.md).

## First merge

1. Hold framing, focus, white balance, aperture and ISO constant. Vary shutter speed. Keep a frame with detail in the brightest area and one with clean shadows.
2. Select the files together or drop them on the studio. The editor chooses a middle frame by thumbnail brightness. Inspect the split comparison and choose another thumbnail to change the left image. The example uses three real photographs of St. Louis.
3. In **Frames**, use shift for small translations, similarity alignment for slight rotation and scale changes, or turn alignment off on a tripod. Positive sample offsets read farther right and down in a source. Inspect at **100%** and adjust or exclude mismatched frames. Set a new reference before painting if needed.
4. In **Blend**, start with Natural, Interior, Landscape, Night, Motion or Subtle. Adjust the target brightness and blend weights. Increase **Tone stability** to reduce halos. Set **Motion protection** above zero to favor the reference in areas with large brightness-rank differences.
5. Use **Brush** to copy an aligned exposure over movement, reflections or small halos. Erase returns the area to the blend. Brush strokes are stored relative to the full frame. Check your strokes again after changing registration.
6. In **Crop**, trim to the shared center, drag the corners, use a preset ratio or enter pixel bounds. In **Export**, change dimensions and format. The main Download button always saves the edited photo. Use separate buttons to export maps or a JSON report of filenames and settings.

Double-click a slider to reset it. Use Ctrl/Cmd+Z for undo and Shift with the same shortcut for redo. Wheel over the photo to zoom. With the canvas focused, use the arrow keys to pan, plus or minus to zoom and Escape to leave the expanded editor.

## Rendering and interpretation

- The multiscale method draws on [Mertens, Kautz and Van Reeth, Exposure Fusion](https://www.cs.princeton.edu/courses/archive/spr14/cos426/papers/Mertens07.pdf). It weights luminance proximity to a target, clipping, local contrast and color. A five-tap Gaussian pyramid smooths the weights. Laplacian image bands blend independently. Tone stability moves coarse weights toward equal contributions. Overlapping, grid-aligned tiles keep crop boundaries consistent.
- **Weighted pixels** omits the pyramid. **Best exposure** takes one local winner. **Average frames** uses opacity weights. Motion protection and manual strokes can override any method. The default motion protection is zero. The motion preview remains available at zero.
- **Blend map** and colored percentages show local winners before multiscale reconstruction. **Motion** shows a rank-based estimate, not a semantic subject mask. Brightness changes, repeated patterns, large clipped areas or camera movement can mislead it. Review the chosen reference. **Clipping** marks any channel at maximum in red and all channels at most 1/255 in blue.
- The fit preview uses reduced images for speed. The 100% view uses native samples before final resizing and compression. Statistics apply to the displayed region. Exports use the full input images and requested crop. JPEG flattens transparent borders onto black. Camera metadata and color profiles are omitted.
- Exposure controls approximate stops in display RGB with gamma 2.2. Start from consistent sRGB inputs. This workflow cannot recover information missing from every frame, correct major perspective changes or reliably register moving scenes.

## Formats and limits

Input dimensions must match, from 32 to 16,000 pixels per side, up to 24 MP per frame. The decoded stack is limited to 384 MB (4 bytes per 8-bit RGBA pixel, 8 per 16-bit RGBA pixel). Additional working memory is required. Try smaller sets on mobile.

Open JPEG, WebP, PNG (including non-interlaced 16-bit grayscale or RGB) and unsigned 16-bit monochrome primary FITS files up to 80 MB each. The optional LibRaw importer handles selected camera formats up to 120 MB each. Support varies by camera and compression. For unsupported RAW, develop matching PNGs first. Output options include 8-bit and 16-bit PNG, JPEG, WebP and diagnostic PNGs.

## Run locally

Serve the repository root over localhost or HTTPS and open `/hdr-exposure-fusion/`. No build step is required. Use a recent browser with Web Workers, OffscreenCanvas, Compression Streams and createImageBitmap. Permit blob workers. Keep the sibling paths listed below.

The standalone page requests the studio scripts, styles, font and three bundled example images. Opening a RAW file also requests the local LibRaw module and WASM. The editor sends no photos to a server and includes no analytics. The website edition loads PhotoZone site services and analytics separately. Choosing Save to Cloud sends the rendered export to your account. Closing the tab or clearing the stack discards the session.

## Tests

Run from this directory. Browser checks require Chrome and Playwright Core available to Node.

- `node tests/engine.cjs` checks all 65,536 grayscale levels, blend modes, tile and crop consistency, alignment, moving pixels, brush priority and frame exclusion.
- `node tests/example.cjs` registers the three bundled photographs, measures clipped and dark pixels, and compares the 8-bit blend to the 16-bit render. Results depend on browser JPEG decoding.
- `node tests/browser.cjs` opens local assets with requests intercepted. Set `HDR_SITE` to the website HTML path to include the integrated editor with a simulated Cloud save. Optional `HDR_TEST_DATA` is an existing screenshot folder. If it contains the full St. Louis set named `StLouisArchMultExpEV*.JPG`, the suite also imports and exports the 2816 × 2112 series.
- Set `HDR_PHOTOS` to a folder of JPEG files and run `node tests/photos.cjs` for simulated three-exposure regression tests at 160 × 108. These check coverage and 8-bit preview versus 16-bit export on matching pixels. They do not measure real-world alignment accuracy.

## Dependencies and licenses

[MIT](LICENSE) covers the studio code. The editor adapts PhotoZone’s [Focus Stacking Studio](../focus-stacking/) and reuses its codec, registration, resampling, styles, [Manrope font under the OFL](../focus-stacking/assets/manrope-LICENSE.txt) and test DNG generator. The [LibRaw distribution](../image-converter/vendor/raw/) carries its own licensing and source notices. The sample photos and preview have [separate terms](assets/CREDITS.md).
