# Private Text Redactor

[Standalone editor](https://opensource.photozonegraphy.com/text-redactor/) · [Website edition](https://photozonegraphy.com/tools/text-redactor)

![Redacting a fictional support ticket](preview.png)

Paste a message, support ticket or log, or open a UTF-8 file. Select a name or phrase in the original and choose **Hide selected text everywhere**. Add one custom term per line. Choose a replacement style, inspect the redacted copy and confirm your review before using the copy and download buttons.

## How matches work

The local rules flag email addresses, phone numbers, long numbers, IP addresses, web links, handles, numeric dates, UUIDs, secret fields and custom terms. Some fields, including authorization, token and password assignments, cover the whole line. The scanner does not identify arbitrary secrets or understand the meaning of text. Include names, addresses, private organizations and uncommon formats in your own list. There is no guarantee of anonymity. Inspect the surrounding context.

Overlapping matches are combined into one region before replacement. Counts refer to the resulting regions. Clicking a highlighted region selects the corresponding original when visible. **Keep this match** restores one occurrence only. Editing the input or rules clears exceptions. Identical original values receive the same numbered label within a result. Uniform tags or blocks avoid indicating which values recur. Deletion can join adjacent text. Review the result again after every change.

The tool treats all input as plain text. Original markup is never rendered as HTML. A redacted log, CSV or JSON file may no longer parse. The TXT download has a generic name, uses UTF-8 and contains only the reviewed output. Line endings may be normalized. Input limits are 1 MiB per file, 250,000 UTF-16 code units, 60 custom terms of up to 256 code units each, 30,000 candidate matches and 5,000 merged regions.

## Privacy and hosting

The website and open-source index pages load a single generated editor bundle. The editor runs inside a sandboxed iframe without same-origin privileges. Its content policy blocks network connections. It sends a layout height to the host and has no document upload, text storage, analytics or external model calls. The website shell separately loads the usual PhotoZone site scripts. This design assumes a trustworthy host and browser. **Hide original** conceals the working text and terms on screen. Kept matches stay visible. Clear all to discard the working text and terms. Clipboard managers, browser extensions and saved downloads are outside the editor's control.

Serve the repository root over HTTPS or localhost. No package installation is needed for use. Keep the sibling stylesheet and font paths. When changing [editor markup](editor.html), [styles](studio.css), [host](host.js), [app](app.js), [rules](engine.js) or shared styles, run **node build.cjs** from this directory to regenerate editor.js. The two public pages load that same file.

## Tests

Run **node engine.test.cjs**. Run **node browser.cjs** with Chrome and playwright-core installed. CHROME_CHANNEL selects a Chromium channel. Set PO_SITE to a local website HTML path to include the website edition and PO_OUT to an existing folder for the screenshot. Browser tests intercept requests using local files and stub the external website shell. Tests use fictional data.

## Credits

[MIT license](LICENSE) for the editor and the PhotoZone [shared styles](../luminosity-masks/studio.css). The outer page uses [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) under the SIL Open Font License.
