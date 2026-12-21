# Photo Proof Gallery Maker

[Website](https://photozonegraphy.com/tools/photo-proof-gallery) · [Standalone editor](https://opensource.photozonegraphy.com/photo-proof-gallery/)

A photographer builds a portable HTML proof gallery. The client opens the file in a browser, chooses photos and sends a small JSON file back. No account or server for the review is required.

1. Add up to 100 JPEG, PNG or WebP files. Use the arrows or sort by name. Set the title, instructions, maximum picks (0 means unlimited), theme, framing, optional watermark, JPEG quality and long edge. The editor shows the original filenames. The client sees numbered labels by default.
2. Check **Preview as client**. Download the gallery and share it with the intended recipient using a trusted file transfer. Email services may block HTML attachments.
3. Open the downloaded file locally in a desktop browser with JavaScript enabled. Click a photo to zoom, rate or add feedback. Browse with the arrow keys and use P to pick. Download the shortlist before closing. Reopen it with **Resume** to continue. Send the JSON file back to the photographer.
4. In the editor, load the same set of original files, then import the shortlist. Export feedback as CSV or picked originals as a ZIP. Each archive name has a numerical prefix to avoid collisions.

## Limits and privacy

- The editor runs in memory. Closing or refreshing clears the editor. Keep the originals and the returned JSON. A SHA-256 digest of each file matches selections even after reordering or renaming. Editing metadata, recompressing or replacing a photo changes its fingerprint. Byte-identical duplicates are skipped.
- Inputs are limited to 40 MB each, 40 megapixels after decoding and 300 MB total. The HTML file limit is 80 MB. Large batches can exhaust memory, especially on phones. Split them into smaller galleries when needed.
- The gallery contains re-encoded JPEGs with transparency flattened onto white, optional watermarks, file fingerprints, gallery details and optional filenames. Animated files produce still proofs. The editor does not copy EXIF into the proof JPEG. Photos are never enlarged for export.
- Anyone with the gallery can view or copy the proofs. There is no access revocation, encryption or automatic synchronization. The pick limit guides the client interface. Returned JSON is editable. Check the selection and feedback before delivery. Original ZIP files retain all metadata.
- The standalone editor fetches local static dependencies and only fetches sample photos on request. Your photos and feedback are processed locally. The exported viewer embeds the images and scripts, runs offline and has no external dependencies.

## Development

Serve the repository root over HTTPS or localhost and open `/photo-proof-gallery/`. Use a current browser with Canvas, createImageBitmap and Web Crypto. The standalone page uses the shared [editor styles](../luminosity-masks/studio.css), [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt) and [JSZip](../exif-photo-border/vendor/jszip/jszip.min.js) ([license](../exif-photo-border/vendor/jszip/LICENSE.markdown)). Keep those relative paths and the demo images when self-hosting. The website edition also includes PhotoZone navigation, consent, analytics and footer scripts.

- `engine.js` provides sizing, watermark painting, selection validation and CSV/ZIP filename helpers.
- `review.js` builds the self-contained client document. The serialized viewer and validator must have no external references.
- `app.js` handles the editor, import, preview and export.
- Run `node engine.test.cjs`. With playwright-core and Chrome available, run `node browser.cjs`. Set PG_SITE to the absolute path of the website HTML to test both editions. Browser tests serve local assets through intercepted routes and open a downloaded gallery offline.

## Example image credits

- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain.
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain.
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0.

See [LICENSE](LICENSE) for the MIT license covering this tool. Third-party material retains its own terms.
