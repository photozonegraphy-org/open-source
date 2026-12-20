# PhotoZone Lens Correction Studio

[Standalone editor](https://opensource.photozonegraphy.com/lens-correction/) · [Website edition](https://photozonegraphy.com/tools/lens-correction)

Straighten bowed lines, align color edges and adjust corner brightness. Save a correction as a small JSON profile and apply it to up to 16 photos in the browser.

![Split view of a station interior with simulated lens defects and corrections](preview.png)

## Try the editor

The example simulates distortion, color misregistration and vignetting on a photograph of Grand Central Terminal. Drag the divider to compare. Use **Reset** to start again with neutral settings. Selecting new files also starts neutral.

1. Choose **Open photos** or drop files together. Start with **Barrel** for edges bulging outward or **Pincushion** for edges bending inward. Toggle a reference grid to inspect the result.
2. For a measured fit, choose **Trace edge**. Mark one end, the middle and the other end of a long edge that should be straight, well away from the optical center. Drag a marked point to refine it. Add up to eight lines, then choose **Fit lines**. The status shows the change in root mean square bend over the usable guides in original image pixels. The fit changes only the primary radial term. The outer term and optical center remain manual.
3. Choose **Level** and mark two points on a line within 15 degrees of horizontal or vertical. Check **Auto crop empty edges**. This zooms the valid image into the original frame and preserves its aspect ratio. Turn it off to inspect empty edges. For converging lines use [Perspective Studio](../perspective-correction/) after lens correction.
4. In **Fringes** choose **Analyze color edges**. At 100%, compare several high-contrast edges near the corners. Manually refine the red and blue scale offsets. The Fringes view marks possible purple or green edge colors. Lower their saturation only where needed. A global setting can also mute real colored edges.
5. In **Light**, adjust exposure, corner lift, falloff and highlight protection. The Light map shows increases in amber and decreases in blue. Clipping is an estimate for the current preview region. Review bright windows carefully.
6. Switch between files to check the shared settings. **Profiles** downloads or imports the lens parameters. Files, guides and history are excluded. Each file switch clears guides and history. Batch work is most predictable with the same camera, focal length, orientation, aspect ratio and processing.
7. Choose **Export** to save the corrected photograph or the entire set as a ZIP. Display modes, guides and grids never appear in the output. **Clear** releases the current set. Download profiles and finished photos before closing the page.

With focus inside the editor, use 0 for fit, 1 for a pixel view, G for grid, S for split, arrow keys for divider position and Ctrl/Cmd+Z for undo. Double-click a slider to reset it. Use the wheel over the preview to zoom around the pointer. Escape leaves guide entry or exits the expanded workspace.

## Model and limitations

The renderer samples from the input for each output pixel. Distances are normalized by half the image diagonal. The radial relation is `r_source = r × (1 + k1 × r² + k2 × r⁴)`. Slider percentages are divided by 100. When a polynomial would fold back, a positive-slope continuation keeps sampling monotonic. The line fitter numerically inverts the model and minimizes middle-point distances to the corrected chords. This coordinate convention is specific to the editor. See the [OpenCV calibration reference](https://docs.opencv.org/4.13.0/d9/d0c/group__calib3d.html) for background on radial camera models.

The automatic color adjustment compares radial contrast samples in the source with the green channel. A weak or ambiguous improvement leaves that channel unchanged. Strong subject colors, noise, clipped edges and off-axis defects can produce poor estimates. This method addresses lateral channel offsets. It cannot recover optical blur or replace a full camera calibration. The tool includes no database of manufacturer profiles.

Vignette controls apply exposure in linearized sRGB. Corner light refers to the outer radius of the source. A crop may never reach that radius. The preview can use a reduced copy or a visible region. Exports always start with the decoded input and then reduce to the chosen longest side. Output omits source profiles and metadata. Use sRGB photos when possible.

### Files and limits

- 1–16 images, 16–16,000 pixels per side, up to 24 megapixels each.
- JPEG, WebP, PNG including supported non-interlaced 16-bit PNG, or unsigned 16-bit primary monochrome FITS with BZERO 32768 and BSCALE 1. The limit per file is 80 MB.
- The optional camera decoder handles selected CR2, CR3, NEF, ARW, RW2, ORF, RAF, DNG, PEF and SRW files up to 120 MB each. Support varies by camera. For unsupported files develop an sRGB PNG first.
- Output options are 8-bit or 16-bit PNG, JPEG and supported WebP. JPEG flattens transparency onto white. ZIP batches process files in sequence and limit combined encoded images to 200 MB. Allow additional RAM for decoding and archive generation.

## Local development and privacy

Serve the repository root on localhost or HTTPS and open `/lens-correction/`. No build is required. Keep the sibling asset paths below. Use a modern browser with canvas, compression streams, OffscreenCanvas and blob workers. The standalone editor requests static scripts, styles, a font and the example. RAW files trigger a local decoder download. It has no account, analytics or photo upload endpoint. The website version loads site services and analytics separately. Only an explicit **Save to Cloud** sends the chosen export to PhotoZone.

### Tests

Run these from this directory using Node.js. Browser checks require Chrome and Playwright Core on the Node module path.

- `node engine.test.cjs` checks 16-bit identity, 180 geometry configurations, inverse mapping, fitting, leveling, auto crop, channel estimation, transparency and viewport accuracy.
- `node browser.cjs` exercises the standalone editor using local files. Set `L_SITE` to the website HTML path for the website and simulated Cloud test. Optional `L_OUT` points to an existing screenshot directory.
- Set `LENS_PHOTOS` to a directory of JPEG photographs and run `node photos.test.cjs`. The harness compares neutral, preview and 16-bit output at 160 × 108 with varied settings. These checks measure consistency rather than optical ground truth.

## Credits

Studio code is [MIT licensed](LICENSE). The bundled [station photo](assets/station.jpg) is the 1280-pixel Wikimedia rendition of [Grand Central Terminal interior](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The demo simulates defects at runtime.

Shared components include the [Focus Stacking codec and resampler](../focus-stacking/src/), [Luminosity Mask Studio styles](../luminosity-masks/studio.css), [Manrope under the SIL OFL](../focus-stacking/assets/manrope-LICENSE.txt), [JSZip under its MIT option](../film-negative-converter/vendor/jszip/LICENSE.markdown) and the optional [LibRaw decoder and notices](../image-converter/vendor/raw/). Browser tests use the [synthetic DNG fixture](../focus-stacking/tests/dng.cjs).
