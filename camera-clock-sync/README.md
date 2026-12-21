# Camera Clock Sync

- Website edition https://photozonegraphy.com/tools/camera-clock-sync
- Standalone edition https://opensource.photozonegraphy.com/camera-clock-sync/
- Source https://github.com/photozonegraphy-org/open-source/tree/main/camera-clock-sync

Free browser tool for photographers who need a single timeline from several cameras. Import each camera separately, enter a signed time shift, match a reference shot or use two readings to estimate linear clock drift. Check the recorded and corrected order. Save one JPEG or a chronological ZIP with a CSV report.

Supports up to six sets and 200 JPEGs with a standard EXIF DateTimeOriginal field. Limits are 60 MB per file and 300 MB per batch. Capture time corrections use whole seconds. Original image data stays intact. Files without a supported timestamp are skipped and listed for review.

Files stay in the browser. The tool preserves GPS, time-zone offsets, subsecond digits and XMP. It does not reconcile time zones or daylight saving changes. Review the results before using them in a photo archive. No account is required.

## Working with two cameras

Choose Try example for six original illustrated JPEGs generated locally. Camera B is 137 seconds ahead. Switch the order selector to see the effect of correcting that clock.

1. Add the first camera's JPEGs. Leave a trusted clock at zero.
2. Choose New camera and import the next set. Give it a clear name.
3. Choose Offset and enter a signed number of seconds. Alternatively, use Reference to select a photo of the same moment and copy the corrected time from another camera. Copied times are snapshots. They do not track later changes.
4. If drift accumulated over the event, select Drift and match the times of two distinct shots. The correction at a given time is the first offset plus the difference in offsets multiplied by the fraction of time elapsed between the two readings. This extrapolates outside the two readings. Check the results near both ends of the shoot.
5. Export the ZIP. The numeric filename prefix always follows corrected order, including when previewing recorded order. Subsecond digits break ties, followed by import order. Use a fresh folder for exports. Keep the originals.

## Scope

The engine reads classic little- and big-endian TIFF structures inside JPEG APP1 EXIF. It edits the fixed-width capture timestamp in a copy and verifies it by reading it back. Enable the linked setting to shift existing standard DateTimeDigitized and DateTime fields by the same amount. The [ExifTool tag list](https://exiftool.org/TagNames.pdf#page=12) describes these fields.

The tool does not insert missing metadata, fix filesystem times, change timezone tags or update XMP or maker notes. Some catalog software may use a different timestamp or cached metadata. Split a camera into separate sets if someone reset its clock during the shoot. A file with overlapping timestamp fields or multiple EXIF blocks is skipped. This tool is not a JPEG integrity checker. Avoid changing signed originals. Editing metadata can affect provenance verification.

## Run locally

Serve the repository root as a static site and open /camera-clock-sync/. Keep the [shared stylesheet](../luminosity-masks/studio.css), [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt) and [JSZip](../exif-photo-border/vendor/jszip/jszip.min.js) with its [license](../exif-photo-border/vendor/jszip/LICENSE.markdown) at their current paths. The website edition loads editor assets from the open-source domain and the usual navigation and analytics. The tool does not transmit photos. Camera sets are held in memory until cleared or the page closes. ZIP creation may use several times the batch size in memory. Use smaller batches on limited devices.

## Tests

Run `node engine.test.cjs` here. Run `node browser.cjs` with playwright-core and Chrome installed. Set CS_SITE to the absolute path of the website HTML to check both editions. The browser tests serve files with local route interception and use the repository's ExifReader for independent timestamp verification.

[MIT license](LICENSE)
