# Lens Usage Analyzer

[Open the standalone tool](https://opensource.photozonegraphy.com/lens-usage-analyzer/) · [Website edition](https://photozonegraphy.com/tools/lens-usage-analyzer)

![Example analysis of a fictional set of 240 photos](preview.png)

Analyze a folder of keepers before packing a kit or choosing a new prime. Choose Add photos, drop files or use Add folder where available. The first import replaces the fictional example. Subsequent imports append to the list. Clear removes the working list.

## Reading the results

- Each file counts once. Duplicates, bursts and RAW + JPEG pairs can bias results. Choose a representative selection of images.
- Filter by reported camera, lens and inclusive capture dates. Dates and hours follow the original camera clock without time zone conversion. Unknown time stamps are excluded when a date filter is applied.
- Recorded mode reads the lens focal length. EXIF equivalent mode uses only the reported 35 mm equivalent. To estimate equivalent focal length manually, select a single camera and enter the crop factor for its sensor. This applies the same multiplier to every record in view.
- The chart shows up to 12 most frequent values in numerical order. Focal lengths and apertures are grouped to three decimal places. A tie in the most common focal length shows the smallest tied value and a tie count. The gear list shows up to 50 groups. Percentages use files that provide the relevant tag.
- Prime comparisons rank 17 standard targets and show up to five matches. Check a custom focal length or up to ten comma-separated values in Plan a lens kit. Tolerance is relative to each target, including the boundaries. A 50 mm target at 10% includes 45–55 mm. A frame in two ranges counts once in the combined kit. This is a comparison of recorded settings. It cannot predict whether changing lenses, moving or cropping would work for a particular scene.
- Select a chart bar or gear row to inspect the matching files. Reset log clears the detail filter. CSV follows the log, including all pages. The PNG summarizes the analysis and selected chart.

## Limits and privacy

Up to 5,000 files. Reads standard EXIF tags from the first 4 MiB of JPEG, TIFF, WebP or PNG files. JPEG uses a short first read when possible. DNG, CR2, NEF and ARW headers are attempted, with no guarantee of support for specific cameras or proprietary tags. Metadata further into the file, sidecars and XMP-only settings are outside the scan. Prefer original JPEGs with EXIF intact. A readable header does not verify image integrity.

The analyzer runs locally and retains only the selected fields and filenames in memory. It has no photo upload, persistent project storage or model downloads. CSV includes names, times and equipment information. Check before sharing. GPS fields, embedded images and serial-number tags are excluded. The website edition also runs normal PhotoZone site scripts.

## Setup and tests

Serve the repository root over HTTPS or localhost. Keep the shared [styles](../luminosity-masks/studio.css), [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt) and [ExifReader](../exif-extractor/vendor/exif-reader.js) ([license](../exif-extractor/vendor/exifreader-LICENSE.txt)) in their existing locations. Project code uses the [MIT license](LICENSE).

Run `node engine.test.cjs` for EXIF parsing, date handling, coverage math and CSV tests. Run `node browser.cjs` with playwright-core and Chrome installed. Set LU_SITE to the absolute website HTML path to test both editions. Tests intercept browser requests locally and stub the website services. They use piexif, generated files and the [Moraine Lake photograph](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain.
