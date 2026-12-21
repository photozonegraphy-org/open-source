# Batch Photo Renamer

[Open the editor](https://opensource.photozonegraphy.com/batch-photo-renamer/) · [Website edition](https://photozonegraphy.com/tools/batch-photo-renamer)

Rename copies of a shoot locally and export the mapping. The editor never writes into the original directory.

![Filename preview with a JPEG and its matching XMP file](preview.png)

## Workflow

1. Use **Add folder** for each camera card, especially if filenames repeat. Separate folder imports stay distinct. Loose files from the picker or drag and drop share one pool.
2. Choose a preset or enter a pattern such as `{date}_{job}_{seq}`. With grouping enabled, IMG_0421.CR3, IMG_0421.JPG and IMG_0421.CR3.xmp can become 20260403_Studio_0001.CR3, 20260403_Studio_0001.JPG and 20260403_Studio_0001.CR3.xmp.
3. Check the date source and any conflicts. Set the starting number, interval, padding and order. Search and filters only affect the preview. **Reuse naming settings** optionally saves one configuration in local storage for this origin, including text fields, date and sequence settings. Choose **Forget** on shared machines.
4. Export the CSV for a record of the whole batch. Download each ZIP part and extract into a fresh folder. Verify the results before delivery. The ZIP stores unchanged file bytes, including GPS and other embedded information. It does not preserve filesystem attributes, rewrite sidecar contents or reconnect catalog links.

## Rules and limits

- Up to 2,000 files, each up to 250 MiB. Each independent ZIP includes up to 250 MiB of input data. Sets larger than the limit can span parts. Allow extra memory for archive overhead and previews.
- Selection is by extension. RAW files can be renamed without decoding them. Small JPEG, PNG, WebP and AVIF files get thumbnails where the browser supports them. Unsupported, unreadable, oversized and empty files are reported during import.
- Matching stems in one folder share a number across distinct extensions. A repeated extension starts a new set. Check ambiguous matches, especially loose files from different shoots. Supported companion extensions include XMP, AAE, DOP, PP3, THM and COS.
- The first 512 KiB of each photo are checked for camera, lens and EXIF DateTimeOriginal. Support varies by format. The first available group timestamp is used as recorded, without timezone correction. Missing dates sort last unless replaced with local file modification time or a manual shoot date. A manual date supplies no capture time.
- Fields are `{job}`, `{author}`, `{seq}`, `{date}`, `{time}`, `{year}`, `{month}`, `{day}`, `{camera}`, `{lens}`, `{folder}`, `{original}` and `{num}` (last run of digits). Find and replace affects only `{original}`. The extension is automatic.
- Names are normalized, cleaned for common Windows restrictions, shortened to a 110-byte stem before suffixes and checked case-insensitively. Collisions receive numbered suffixes. Spreadsheet formula prefixes are escaped in CSV.

## Run and test

Serve the repository root with a static HTTP server and open `/batch-photo-renamer/`. Keep sibling paths intact. Processing needs no server API. The example button requests four bundled files on demand.

Run `node engine.test.cjs` with Node 20 or later. Run `node browser.cjs` with playwright-core available and Chrome installed. The browser test intercepts requests locally and reads ZIPs using the repository's [JSZip](../exif-photo-border/vendor/jszip/jszip.min.js). Optionally set RN_SITE to the absolute path of the website HTML to exercise that edition too. Its external site scripts are stubbed during this test.

## Credits

Project code uses the [MIT license](LICENSE). Shared resources include [editor styles](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt), [ExifReader](../exif-extractor/vendor/exif-reader.js) ([license](../exif-extractor/vendor/exifreader-LICENSE.txt)) and [fflate](../pdf-compressor/vendor/fflate.min.js) ([license](../pdf-compressor/vendor/fflate-LICENSE.txt)).

Example photographs from the repository

- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0
- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0
