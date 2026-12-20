# CSV Cleaner and Merger

[Standalone editor](https://opensource.photozonegraphy.com/csv-cleaner/) · [Website edition](https://photozonegraphy.com/tools/csv-cleaner) · [MIT license](LICENSE)

Combine contact lists, spreadsheet exports or application data in a browser. Open files together, append later files, paste tabular text or drop a replacement batch onto the editor. The illustrated workflow uses two fictional contact lists.

## Workflow

1. Check **Files** for the separator and input encoding. The automatic setting counts commas, semicolons, tabs and vertical bars outside quotes. For ambiguous input, choose the delimiter explicitly. By default the decoder accepts UTF-8 and byte-order-marked UTF-16. Windows-1252 and explicit UTF-16 are available. For workbooks, export each sheet to CSV first.
2. Headers are trimmed and matched case-insensitively. Repeated names match by occurrence. Blank headers and headerless input use column positions. Order is determined by first appearance. Extra fields are retained and shorter rows padded. This app appends records vertically. It does not perform a relational join.
3. Opened data starts with trimming and blank row removal enabled. The example additionally demonstrates email matching. Check **Original** and **Removed**. Select individual columns to compare a combined key, or leave all unchecked to compare all included fields. Cleanup and column transformations run before duplicate matching. Missing selected identifiers stay separate even if a fill is applied. Keep last preserves the order of surviving rows.
4. Rename, reorder, exclude and transform fields under **Columns**. Repeated output names get numeric suffixes. Changing the input options or the file list resets column edits and cleanup preferences. Search only changes the visible preview. Cell previews show up to 350 characters.
5. Export all kept rows to CSV, TSV or a JSON array of string-valued objects. Optional provenance adds the file name and starting line of each record. A separate removed rows CSV includes original fields, source and removal reason. Review this report before sharing. Formula prefixing is enabled by default for delimited output. It adds an apostrophe to formula-like strings and preserves ordinary negative numbers. Spreadsheet software may reinterpret IDs and dates. Import these columns as text.

## Limits and privacy

Up to 20 files, 8 MiB combined, 100,000 data rows, 250 columns and 600,000 cells. A header can contain at most 4096 characters. Cleaned values have a combined 16 million character limit. Encoded output is limited to 24 million characters. Quoted delimiters, embedded newlines and doubled quotes are supported. Malformed quoting stops the import and leaves the previous table intact.

The tool uses local memory and does not persist or upload the source table. Downloads and clipboard copies remain on the device. The hosted edition includes the site's navigation and analytics. The standalone version uses local files only. Serve the repository root with [shared styles](../luminosity-masks/studio.css) and [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) in their original locations.

## Verify

From this directory, run `node engine.test.cjs`. For UI checks, install Playwright Core and Chrome, then run `node browser.cjs`. Set CC_SITE to an absolute path to the website HTML to run the same workflow there with external site scripts stubbed. CC_OUT optionally points to an existing folder for a preview screenshot.
