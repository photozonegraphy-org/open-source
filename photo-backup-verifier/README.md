# Photo Backup Verifier

[Website](https://photozonegraphy.com/tools/photo-backup-verifier) · [Standalone](https://opensource.photozonegraphy.com/photo-backup-verifier/) · [Source code](https://github.com/photozonegraphy-org/open-source/tree/main/photo-backup-verifier)

Compare files on a camera card with a backup folder. Check RAW files, JPEGs, videos, sidecars and other files without decoding or uploading them. This is a read-only comparison tool. It does not copy, repair or delete files.

![Sample comparison with moved, changed and missing files](preview.png)

## Check a backup

1. Choose the folder containing the originals and its corresponding backup folder. The selected root names are ignored. Subfolders and case are preserved. Use the folder picker to include nested folders. Alternatively select or drop loose files on either side. Their paths consist of filenames only.
2. Select **Check backup**. Each selected file is read sequentially in 16 MiB chunks. The browser computes a SHA-256 digest for each chunk using Web Crypto. For larger files the result is an ordered list of digests, not a single whole-file checksum.
3. Inspect the result counts. **Matched** means the same relative path, byte count and chunk digests. Exact paths are reserved first. **Moved / renamed** means equal content at another location. When several copies are identical the pairing can be ambiguous. Each backup entry counts once.
4. Review remaining same-path differences (**Changed**), originals without a remaining copy (**Missing**) and unmatched backup files (**Extra**). Empty or unreadable files are flagged separately and never counted as confirmed matches. Use **Details** to inspect paths, sizes and ordered checksums.
5. Filter by status, extension group, path or repeated content. The repeated-content filter finds files with identical copies within either selection. CSV includes every filtered row across pages, with spreadsheet formula prefixes escaped. The optional example uses simulated file contents.

## Recheck later

Choose just the originals and press **Index originals**, or save a source manifest after a comparison. Save it separately in a trusted location. Load the JSON manifest as the source for a later comparison. It records relative paths, sizes and chunk digests for the entire source regardless of filters. It cannot restore files. It is not signed and can be edited. No manifest is generated for unreadable originals.

- Check up to 20,000 files per side. The JSON manifest limit is 32 MiB. Split larger collections by subfolder. The browser must be able to read the selected files throughout the check. Avoid changing or unplugging either location during a scan.
- Only files exposed by the browser are checked. Filesystem permissions, dates, empty directories and links are not compared. The tool cannot prove the folders are on different physical drives. Verify the chosen locations, keep independent copies and test that important files open. Two copies of a damaged file can still match.
- In-memory selections and results are cleared on reload. Reports and manifests can reveal filenames and folder structure. Keep them private.

## Development

Serve the repository root over HTTPS or localhost and open `/photo-backup-verifier/`. Use a modern browser with Web Crypto. Individual file selection is available where directory selection is unsupported.

The standalone edition loads the [shared editor stylesheet](../luminosity-masks/studio.css) and [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt). The website edition also uses PhotoZone navigation, consent, analytics and footer scripts. All comparison work takes place on the device.

- `engine.js` contains file enumeration, chunk reading, matching, CSV generation and manifest validation. `app.js` provides the browser interface.
- Run `node engine.test.cjs` with Node 22 or newer. Tests include duplicate matching, a modified second chunk, interrupted reads, malformed manifests, cancellation and a 20,000-entry comparison.
- Run `node browser.cjs` with Chrome and playwright-core available. Set BV_SITE to the absolute path of the website HTML to test both editions. Tests use local asset interception and temporary folders with a [sample lake photo](../saliency-map-generator/assets/lake.jpg) and synthetic file contents.

[MIT license](LICENSE). Shared assets retain their own terms.
