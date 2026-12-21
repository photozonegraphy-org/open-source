# Client Select Matcher

[Open the standalone matcher](https://opensource.photozonegraphy.com/client-select-matcher/) · [Use on PhotoZone Graphy](https://photozonegraphy.com/tools/client-select-matcher)

Collect original photos and sidecars from a client's list of favorites. The matcher creates copies in a ZIP and leaves the shoot folder untouched.

![Client Select Matcher reviewing duplicate, missing and repeated requests](preview.png)

## Find the originals

1. Add each camera folder separately, including the RAW files and sidecars. A single file picker selection or drop of loose files counts as one source. Use the folder picker for subdirectories. Adding another source recalculates matches and clears manual choices.
2. Paste names, import TXT, CSV or TSV, or click **Use returned photo names** to replace the list with filenames from the client's copies. This button reads names only. The normal Add files button adds originals to the search.
3. Select RAW only, rendered files only or both. Review each possible duplicate before exporting. Filters and search change the review view only.
4. Save a CSV report of all requests, a text list of matched stems, or the unresolved requests for another pass. Download every ZIP part. Each ready set has its own numbered folder. Repeated requests for that set are reported and exported once.

## Matching rules

The matcher compares the last filename component without a supported extension. It ignores case and normalizes Unicode. Ignore prefix and suffix apply once to the client's stem. An optional number mode tries the last run of digits in the source stem when a numeric request has no exact stem match. It ignores leading zeros. Do not use it for positions in a sequence of gallery thumbnails.

Same-stem photos in a single folder and import form a set. Sidecars include XMP, AAE, DOP, PP3, THM and COS, including compound names like IMG_0421.CR3.xmp. If more than one eligible set matches, select a source. Review all matches, especially if names repeat across cameras or a client renamed files. Filenames cannot verify image content. The engine groups sidecars by stem and does not inspect their contents.

## Photo Proof Gallery integration

- Import [Photo Proof Gallery](../photo-proof-gallery/README.md) feedback CSV directly. The Selected column controls inclusion. Stars and Feedback travel into the review and report. A general CSV may use a Filename column. Quote names containing commas.
- For a returned photo-shortlist.json, add the original JPEG, PNG or WebP files used to create the gallery. Choose **Check fingerprints** over HTTPS or localhost. The browser compares SHA-256 fingerprints of eligible images up to 40 MB with the picked entries. Changed bytes will prevent a match. Files can be renamed without changing the fingerprint.
- The default collection uses the folder containing the verified image. If your RAW files are in a separate folder, choose **RAW only**. When the verified folder has no RAW, a matching stem in other sources can supply a candidate. This is a filename lookup. Confirm the choice. The digest only verifies the gallery input.
- An unresolved JSON export is a subset for this matcher. Keep the complete client reply to resume the original gallery.

## Limits and privacy

Up to 10,000 source files, 1,000 requests and 250 MiB per file. A ZIP part contains up to 250 MiB of source bytes. Sets larger than that can span parts. Allow extra memory for previews and archive creation. Small JPEG, PNG and WebP files can provide thumbnails. RAW files are collected by extension without decoding. ZIP entries preserve file contents, including GPS and camera metadata. Paths are cleaned for portability. Catalogs, timestamps and file references inside sidecars are not updated.

Photos and lists are processed in memory on the device. No user files are sent to a server. The standalone page loads shared static dependencies. **Try example** requests three bundled photographs on demand. The website edition also loads site navigation, analytics and consent scripts.

## Development

Serve the repository root over localhost or HTTPS. Keep sibling paths intact. Open /client-select-matcher/. Run `node engine.test.cjs` for matching, parsing and archive tests. With playwright-core and Chrome installed, run `node browser.cjs`. Set CM_SITE to the absolute website HTML path to test both editions. Browser tests use local route interception, stub site scripts, [gallery helpers](../photo-proof-gallery/engine.js) and [JSZip](../exif-photo-border/vendor/jszip/jszip.min.js). The test RAW file uses synthetic bytes for binary integrity checks.

Project code uses the [MIT license](LICENSE). Shared resources include [styles](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) and [fflate](../pdf-compressor/vendor/fflate.min.js) ([license](../pdf-compressor/vendor/fflate-LICENSE.txt)).

## Example credits

- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain.
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain.
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0.
