# PhotoZone Culling Studio

[Standalone studio](https://opensource.photozonegraphy.com/photo-culling/) · [Website edition](https://photozonegraphy.com/tools/photo-culling) · [Technical summary](./llms.txt)

Review 1–500 photographs, compare bursts and deliver a shortlist. The sample shoot uses three photos to create ten frames with controlled softness, exposure changes, framing changes and one identical copy. Open photos replaces the shoot after a successful import. Add photos or drop additional files to extend your own shoot. Folder selection depends on browser support.

![Two frames from a sample burst with detail scores and rating controls](preview.png)

## Review a shoot

1. Choose photos, a folder or the sample. Choose the grouping sensitivity and optional EXIF time window in Groups.
2. Pin a reference, then use the arrows to review other frames. Both panes share the zoom and pan center. Double-click to zoom, drag to pan, and use the wheel to inspect local detail. Press S to swap, C to compare, G for the grid, F for fit and Z for a pixel view of the decoded preview.
3. Check strong edges in green with Focus peaking. Clipping marks near-black pixels blue and near-white pixels red. Use Faces to check a group or the whole shoot, then click a face to inspect the same area in each frame.
4. Press P to pick, X to reject, U to clear a decision and 0–5 to rate. Add a color label or note. Ctrl or Cmd Z undoes a decision. Add Shift to redo. The workspace retains up to 100 undo steps. Adding or replacing files clears undo history.
5. Preview a target-size shortlist, then accept the additions or leave preview. Shortlists retain existing picks, skip rejected frames and repeated fingerprints, and favor groups with fewer picks before stars and computed rank. They may contain fewer new files than requested.
6. In Export choose Picks only, Current filter or All. A filter includes all pages. A saved review always includes all files. Reload it after reopening the original files.

## Processing and limits

- Local Web Workers scan images sequentially. The filmstrip pages through 48 thumbnails at a time. The viewer retains up to two decoded previews. Each file can be up to 120 MB. Large images and ZIPs require extra browser memory.
- JPEG, WebP and PNG up to 48 MP and 16,000 pixels per side use browser decoding. The viewer caps decoded previews at 24 MP. CR2, CR3, NEF, ARW, DNG, RAF, RW2, ORF, PEF and SRW use optional LibRaw half-size 8-bit RGB output up to 24 MP. Support depends on the camera, compression and browser. The displayed RAW dimensions describe that output. Check the original when the decoder reports damaged data. The app labels these previews, includes a warning in the CSV and skips them in automatic suggestions.
- A SHA-256 fingerprint of the full file identifies identical copies. Re-encoding or changing metadata changes the fingerprint. Visual matching compares normalized 16 × 16 luminance grids, nearby translations, color and aspect ratio against each group's first frame. A capture window uses camera times to the second from metadata found in the first MiB. Dates use camera clock time. Photos missing that field can only join a time-limited group through an exact match.
- The ranking measures local gradients, fine versus coarse structure, texture and clipping on a preview up to 768 px along the long edge. The score is relative and may favor high contrast, hair, grain or background detail. See [Pertuz et al., Analysis of focus measure operators](https://isp-utb.github.io/seminario/papers/Pattern_Recognition_Pertuz_2013.pdf) for background. Our implementation is a custom heuristic.
- Optional face detection uses a 320 × 240 letterboxed thumbnail. The ranking can blend 58% average face-region detail with 42% frame detail before brightness penalties. Face detection can miss small or turned faces. It estimates locations only. The photographer decides on expressions, lighting, subject and final selection.

## Outputs and privacy

No tool command deletes, overwrites or edits a source file. Marks and face detections stay in memory. The JSON review contains filenames, fingerprints, labels, notes and ratings. Reload matches the filename and full-file fingerprint. It omits photo bytes, model results, viewing options and grouping settings.

- Originals ZIP preserves the exact bytes, including sensitive metadata such as GPS. JPEG proofs are newly encoded at up to 1,920 px, without copying original metadata. ZIP inputs are capped at 256 MB. Repeated output names are placed in numbered folders.
- A4 PDF contact sheets use thumbnail previews and filenames with optional marks, ratings and labels. Choose 12, 20 or 30 photos per page. Notes stay private to the CSV and review project.
- The CSV includes review notes and camera fields. Plain text lists filenames. Folder paths are omitted.
- XMP files for supported proprietary camera originals include star ratings and optional color labels. A rejected image gets −1 and an unrated pick gets 1. DNG, JPEG, WebP and PNG are excluded. See [Adobe XMP Basic](https://developer.adobe.com/xmp/docs/xmp-namespaces/xmp/) and [Lightroom Classic metadata](https://helpx.adobe.com/lightroom-classic/desktop/organize-photos-in-lightroom-classic/metadata-basics-actions.html). Back up existing sidecars and test your workflow on copies. There is no automatic merge with existing edits.

## Hosting, network requests and credits

Serve the repository root over HTTPS or localhost and open /photo-culling/. Keep sibling directories and their licenses available. The app needs Web Crypto, Blob workers, createImageBitmap and OffscreenCanvas. The website edition loads these files from the open-source origin. Serve WASM with the correct MIME type and allow cross-origin asset requests for that edition.

The standalone tool requests its scripts, styles, Manrope, JSZip, the face worker wrapper and three demo photos at startup. It has no analytics or upload service. Metadata parsing, RAW development, PDF creation and face detection load the corresponding local repository assets when used. The website edition also includes site navigation, analytics, account services and a user-triggered Cloud upload of the selected JPEG proof ZIP.

Original application code is [MIT licensed](./LICENSE). Sibling dependencies retain their own terms.

- [Manrope](../focus-stacking/assets/manrope-LICENSE.txt), SIL Open Font License. [Butterfly photograph](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0. [Moraine Lake by Gorgo and Earthrise by NASA](../THIRD_PARTY_NOTICES.md) from the Saliency Map Generator.
- [ExifReader](../exif-extractor/vendor/exifreader-LICENSE.txt), [LibRaw worker and codecs](../image-converter/vendor/raw/), [JSZip](../film-negative-converter/vendor/jszip/LICENSE.markdown) and [pdf-lib](../passport-photo/vendor/pdf-lib-LICENSE.md).
- [Ultra-Light face detector](../passport-photo/THIRD_PARTY_NOTICES.md) and [ONNX Runtime Web](../bg-remover/vendor/ort-LICENSE.txt). The first face check loads the model (1.27 MB) and runtime (about 10.7 MB).

## Tests

Run from this directory with Node.js. Browser checks use playwright-core and an installed Chrome. They intercept the public origins and serve files from disk. Site services are stubbed. Set CULL_SITE to the local absolute path of the website HTML to include both editions. Set CULL_RAW to a platform-delimited list of proprietary RAW samples, CULL_BATCH to a folder of up to 500 JPEGs and CULL_DATA to an existing temporary screenshot directory if desired.

```sh
node tests/engine.cjs
node tests/browser.cjs
python tests/crops.py /path/to/benchmark-jpegs
node tests/benchmark.cjs /path/to/benchmark-jpegs
```

The last two commands use Pillow and write 160 × 160 RGBA crops next to the input JPEGs. Use a dedicated test directory. A local run on 300 BSDS photographs ranked the base crop above a simulated 5 × 5 box blur in 300 cases. Balanced grouping matched 300 softened and 298 shifted and dimmed copies. No pair among 44,850 cross-image comparisons reached that threshold. These measurements cover the specific image set and transforms only. The photographs are not bundled.
