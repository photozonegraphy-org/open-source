# JSON Workbench

[Standalone editor](https://opensource.photozonegraphy.com/json-workbench/) · [Website edition](https://photozonegraphy.com/tools/json-workbench) · [MIT license](LICENSE)

Inspect data files and compare API responses in a browser. The workbench has no server component. It does not fetch URLs, upload documents, save drafts or store a history. Clear both inputs when finished. The website edition includes the normal PhotoZone site scripts. For local use, serve the standalone folder together with the [shared styles](../luminosity-masks/studio.css) and [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt).

## Workflow

- Open one or two UTF-8 files or paste text into either input. JSON Lines accepts one value per nonblank line. For a pasted log, select JSON Lines manually.
- Choose an indentation width or Compact, optionally sort object keys, and inspect the live result. Duplicate property names are errors. The parser preserves number spellings even outside the JavaScript safe integer range.
- Explore walks one level at a time. Enter a JSON Pointer directly or open a child and copy its path. An empty pointer selects the whole document. Use ~1 for a slash and ~0 for a tilde.
- Diff A → B always runs in that direction. Object order and alternate string escapes are ignored. Different numeric spellings count as changes. Arrays compare by position. The downloaded patch uses add, remove and replace operations. A selected pointer makes the patch relative to that subtree. Redaction makes the patch relative to masked inputs. Review a patch before applying it.
- Redact fields replaces matching values recursively. The field names ignore case, spaces, hyphens and underscores. This is a name filter. It does not scan free text, property names or unlisted fields for personal information. Original inputs remain visible. Avoid pasting live secrets.
- CSV uses the union of top-level fields in a record or record array. Nested data becomes compact JSON. Missing and null cells are blank. Formula-like text and headers receive an apostrophe. Spreadsheet software may reinterpret large numbers.
- JSONL emits one line per array entry or one line for a single value. TypeScript generates a sample-based type, with unions for different array members. It cannot infer every future value or optional property from an example.

## Limits and tests

Each input accepts up to 2 MiB, 75,000 values and 100 levels of nesting. The formatted output has a 12 million character guard. The compare view limits changes to 10,000 with a combined path budget of two million characters. CSV allows up to 200,000 cells. The text preview clips after 150,000 characters. Copy and Download include the full generated output.

Run `node engine.test.cjs` in this folder. With Playwright Core and Chrome available, run `node browser.cjs` for standalone import and export tests. Set JW_SITE to the absolute path of the website HTML to exercise both editions. Set JW_OUT to an existing folder to capture a screenshot. External website scripts are stubbed in those browser tests.
