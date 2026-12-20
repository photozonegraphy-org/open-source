# Text Diff and Merge

[Standalone tool](https://opensource.photozonegraphy.com/text-diff/) · [Website edition](https://photozonegraphy.com/tools/text-diff) · [MIT license](LICENSE)

Compare two versions of code, configuration files or plain text in a browser. The standalone edition has no upload endpoint or saved history. The website edition also includes the usual PhotoZone site scripts.

## Review and merge

1. Open a pair of files in selection order, drop one onto either file header, or paste into Edit inputs. A is the original and B is the revision.
2. Select a colored change block or use the change arrows. The result includes B by default. Use A restores that block, Use B accepts the revision, and Keep both inserts A followed by B for replacements. A check mark shows which side is included. Undo and redo track up to 60 merge choices. Editing a source or changing the comparison rules resets those choices.
3. Options can show whitespace, hide unchanged lines, switch to a unified view, or disable line wrapping. Narrow screens use a unified layout. Word highlights compare paired lines within a block. Line numbers refer to each source.
4. Check Merged text to inspect the assembled output. Download saves UTF-8 text without a BOM. Use Patch to produce a unified diff from A to that output. The patch contains source text. Review it before sharing or applying it.

## Matching and limits

Input supports UTF-8 plain text up to 2 MiB and 50,000 lines per side. Uploaded files with null bytes are rejected. File names in patch headers are simple ASCII basenames or document.txt. The tool does not apply patches or preserve binary data, file modes or rename metadata.

CRLF and CR are normalized to LF for comparison. The default merged file uses CRLF if the original upload contained CRLF, otherwise LF. You can force either convention. Patch output is always LF. Missing final newlines are significant. Ignored case and whitespace differences retain the original lines. Choices are made per contiguous edit block.

The matching engine trims shared prefixes and suffixes, uses a bounded longest common subsequence table, and partitions larger sections using unique ordered lines. Very repetitive or oversized sections can be grouped into a single replacement. Merges remain reconstructible even when the displayed diff is coarse. The preview paginates in sets of 150 display rows. Downloads include all changes.

## Run and test

Serve the repository root and open /text-diff/. Keep the [shared styles](../luminosity-masks/studio.css) and [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt) in place.

Run `node engine.test.cjs` in this directory. With Playwright Core and Chrome available, run `node browser.cjs`. DM_SITE can point to the website edition HTML for a second pass with external website scripts stubbed. Set DM_OUT to an existing directory for a preview screenshot.
