# PhotoZone EML Viewer

[Open the standalone reader](https://opensource.photozonegraphy.com/eml-viewer/) · [Website edition](https://photozonegraphy.com/tools/eml-viewer) · [MIT license](./LICENSE)

Open one saved message or search a batch without connecting a mailbox. Try the fictional sample inbox, then drop .eml files into the reader. The first successful import replaces the examples. Later imports add messages to the same tab.

![Sample gallery correspondence in the reader](./preview.png)

## Reading and export

- Search words in different orders across filenames, subjects, addresses, message text and attachment names. Filter by files and sort by date, sender or import order.
- Reader reconstructs text and basic formatting from the HTML version when available. It omits links, images, styles and embedded content. Text prefers the plain part. Search and text exports use that text. Alternate parts can differ.
- Filter Headers for Received, Reply-To and other fields. Repeated fields stay separate. Headers are supplied by the file and cannot establish authenticity. Source shows up to 256 KiB decoded as UTF-8.
- Download individual files or a ZIP for the selected message. The reader cleans filenames, numbers duplicates and appends .bin to extensions outside a short list. It preserves decoded file bytes. Attachments may be malicious. Inspect them independently before opening.
- Copy or download the transcript. JSON also includes the header list and attachment details. Keep the EML if you need the original source, markup or attachments.

## Limits and data handling

Up to 50 messages in memory, 25 MiB each and 60 MiB combined. The parser limits MIME nesting to 35, parts to 350 and its header budget to 512 KiB. Preview text is limited to one million characters. HTML reconstruction also limits nesting and nodes. Exports use the complete plain part when available. HTML-only text can be shortened. MSG, PST, MBOX and decryption are outside the scope of this tool.

The reader uses no account, upload endpoint, browser database or third-party service. The standalone page loads its own code, shared CSS, font and ZIP library. The website edition also loads the shared website shell and analytics. Inbox buttons use a constant analytics label. Clear removes the in-page inbox. Downloads and clipboard contents persist independently.

## Run and verify

Serve the repository root as static files over HTTPS or localhost. Visit /eml-viewer/. Keep [shared CSS](../luminosity-masks/studio.css), the [Manrope font](../focus-stacking/assets/manrope-latin-wght-normal.woff2) and [JSZip](../business-card-maker/vendor/jszip.min.js) at their relative paths. No build step is required. MIME decoding prefers a worker with a 15-second timeout. Browsers blocking worker startup can use the main thread.

Run `node eml-viewer/test.cjs` with Node 20 or later. Run `node eml-viewer/browser.cjs` with playwright-core available and Chrome installed. Set CHROME_CHANNEL to msedge for Edge. PO_SITE may point at a local copy of the website HTML. Browser tests intercept requests and use generated mail fixtures.

[engine.js](./engine.js) exposes EML.parse for a string, ArrayBuffer or Uint8Array. [app.js](./app.js) handles local files, reading views and downloads. [PostalMime 4.3.0](https://github.com/postalsys/postal-mime) is bundled locally under its [upstream license](./vendor/postal-mime-LICENSE.txt). The vendored file is an esbuild 0.27.3 minified IIFE of the npm package's dist/esm/postal-mime.js with global name PostalLibrary and a guarded CommonJS export for tests. JSZip 3.10.2 retains its MIT/GPL notice in the shared bundle.
