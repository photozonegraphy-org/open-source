# PhotoZone Sensor Dust Remover

[Standalone editor](https://opensource.photozonegraphy.com/sensor-dust-remover/) · [Website edition](https://photozonegraphy.com/tools/sensor-dust-remover)

Inspect dark spots on skies and other even backgrounds. Compare fixed positions across a shoot, mark repairs manually, or use a separate reference photo. Export a clean copy and keep the original.

![Comparison with simulated dust on Delicate Arch](preview.png)

## First repair

The example adds six synthetic shadows to a real photograph in memory and starts with six known repairs. Drag the divider across the sky to see them. **Reset** clears repairs so you can test detection. Uploaded photographs always start unedited.

1. Open or drop a photograph. **Inspect spots** brightens local dark detail on the original. The contrast slider changes only this view. The match score ranks circular shadows. Lower the threshold to include weaker candidates.
2. Choose **Locate** to zoom in. Tap a gold ring, step through the close-ups or click **Add spot** on a missed mark. A cloud, bird, rock texture or printed dot can also look circular. Choose **Ignore** to skip it. **Repair listed** accepts every remaining suggestion at the chosen score.
3. In **Repair**, drag the green pin to reposition a spot. Adjust radius to include the soft edges, then tune strength and feather. The four methods use different assumptions.

| Method | How it works | Where to try it |
| --- | --- | --- |
| Lift | Estimates lost light in concentric rings, limiting brightening against the local background slope | Soft dark spots on even light |
| Heal | Searches nearby patches and matches the color along the rim | Lightly textured surfaces |
| Smooth | Interpolates from opposite sides of the circle | Plain skies |
| Clone | Copies a patch directly into the circle | Repeating patterns or edges with a known good source |

For Heal and Clone, **Pick source** selects the center of a clean patch. The blue ring shows the source. **Auto source** returns to a local search. All methods sample the original. Later strokes blend over earlier repairs. Watch for halos and repeated patterns around fine details.

4. Check **Split** and **Changes** at 100%. The change preview amplifies absolute RGB differences five times. **Mask** shows peak feathered strength at each pixel. Download this as a full-size PNG from **Review**. Overlays never appear in a normal photo export.
5. **Export** saves a new file. Closing or clearing the editor discards the current session. Save a map if you need the positions later.

## Sets and reusable maps

- Open up to 16 photos at once with identical pixel dimensions, crop and orientation. Use frames from the same camera with varied compositions. **Scan set** looks for candidate locations repeated in at least two frames. A fixed tripod scene may also repeat.
- **Open reference** accepts a separate matching photo of a plain, defocused surface. Use similar aperture and processing. The reference contributes candidate positions only.
- Approving suggestions from a reference or repeated scan adds shared repairs. Single-photo approvals are local. In **Repair**, **Use across matching photos** switches the selected repair between shared and local. Check each frame before exporting the set.
- The `photozone.dust.1` JSON map holds dimensions, positions, radii, methods, feather, strength and optional sample positions. Saving includes all repairs visible on the active frame. Loading converts these to shared edits, replaces the shared map and merges matching local repairs. Review earlier maps if the camera was cleaned or the crop changed.
- Up to 160 repairs across the session and 50 undo steps. New files replace the open set. Batch ZIP export checks dimensions and processes one file at a time. Combined encoded images are limited to 200 MB before wrapping in ZIP.

## Technical notes

The quick scan works on a copy with a maximum long edge of 1,550 pixels. A summed-area luminance table supports multi-scale center and surrounding comparisons. Opposite samples and a local slope estimate help distinguish round shadows from lighting gradients. Shape, texture and contrast determine the score. Nearby maxima are merged and the strongest 140 are retained. Scores are heuristic, with no probability calibration. **Scan fine detail** examines larger originals in overlapping native-resolution tiles on the current frame. It takes longer and can find additional small details.

Quick scans can miss small marks, spots near the frame edge and dust over texture. The scan does not identify physical sensor defects. Matched pixel dimensions cannot guarantee alignment. Work before cropping, perspective adjustment or other geometric edits. Check every repair before printing or publishing. Keep original photographs for archival or evidentiary use.

- Inputs include JPEG, WebP, PNG including supported 16-bit layouts, unsigned 16-bit monochrome FITS and compatible RAW formats through LibRaw. Compatibility varies by camera. Limits are 24 megapixels, 16,000 pixels on either axis and 80 MB per file or 120 MB for RAW. Small files below 16 pixels per side are rejected. Very small images may only support manual repairs.
- Repaired photos export at original dimensions or a smaller long edge as PNG, 16-bit PNG, JPEG or WebP. JPEG flattens transparency onto white. PNG preserves alpha. Metadata and embedded profiles are omitted. An 8-bit input retains its original precision when saved as 16-bit. RAW decoding produces developed RGB pixels.
- With the editor focused, **A** adds a spot, **D** inspects dust, **G** toggles pins, **S** compares, **0** fits, **1** sets actual size, **[** and **]** change radius, and **Escape** returns to pan or exits the expanded workspace. Use Ctrl or Command with Z to undo and Shift with Z to redo.

## Local development and privacy

Serve the repository root over HTTPS or localhost and open `/sensor-dust-remover/`. No build is required. Keep the sibling paths below. The editor requires a modern browser with canvas, OffscreenCanvas, compression streams and blob workers. The standalone page loads static JavaScript, CSS, a font and the example. Opening RAW files requests the shared decoder on demand. There are no analytics or upload endpoints in the standalone edition. The website includes separate account services and analytics. Only explicit **Save to Cloud** sends the selected export to PhotoZone.

## Tests

Run from this directory with Node.js. The browser tests use Chrome with Playwright Core available on the Node module path.

- `node engine.test.cjs` covers 144 combinations of bit depth, background slope, spot size, attenuation and repair method, plus transparency, overlap, crop parity, map validation, shared detection and tile seams.
- `node browser.cjs` exercises the standalone editor, download formats, batch scope, reference scanning, fine scans, RAW import, error recovery, zoom and responsive layouts using intercepted local routes. Set `DUST_SITE` to the website HTML path for the website and simulated Cloud check. Optional `DUST_OUT` names an existing screenshot directory.
- Set `DUST_PHOTOS` to a local directory of JPEGs and run `node photos.cjs`. The harness scales images to 320 × 216, looks for a relatively even patch and inserts one synthetic dark spot per frame. A match falls within one injected radius. Repair improvement means the total absolute channel error relative to the original decreases. The separate clean scan counts other suggestions. This measures simulated marks on the chosen images. Results will vary with real dust and scene content.

For visual checks with real artifacts, try [Dustspots on CMOS sensor by Coyau](https://commons.wikimedia.org/wiki/File:Dustspots_on_CMOS_sensor.jpg) and [Sensor dust and moisture by Øyvind Holmstad](https://commons.wikimedia.org/wiki/File:Sensor_dust_and_moisture.jpg). These optional photographs are hosted separately on Wikimedia Commons and are excluded from this distribution. Irregular moisture marks may need manual Heal or Clone.

## Credits

The editor is [MIT licensed](LICENSE). The included [JPEG](assets/arch.jpg) is the 1,280-pixel rendition of [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, released into the public domain by the author.

Background reading includes [Removal of Image Artifacts Due to Sensor Dust](https://www.microsoft.com/en-us/research/publication/removal-of-image-artifacts-due-to-sensor-dust/) and [Adobe’s dust removal guide](https://helpx.adobe.com/lightroom/desktop/edit-photos/remove-dust.html). The detector and repair routines here are independent implementations.

Shared components include the [Focus Stacking codec and resampler](../focus-stacking/src/), [Luminosity Mask Studio styles](../luminosity-masks/studio.css), [Manrope under the SIL OFL](../focus-stacking/assets/manrope-LICENSE.txt), [JSZip under its MIT option](../film-negative-converter/vendor/jszip/LICENSE.markdown) and the optional [LibRaw decoder and notices](../image-converter/vendor/raw/). Browser tests use the [synthetic DNG fixture](../focus-stacking/tests/dng.cjs).
