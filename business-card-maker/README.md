# PhotoZone Business Card Studio

Create a two-sided business card, add a contact QR or print a team from a CSV file.

[Open the standalone studio](https://opensource.photozonegraphy.com/business-card-maker/) · [Website edition](https://photozonegraphy.com/tools/business-card-maker) · [Third-party notices](THIRD_PARTY_NOTICES.md)

![Business Card Studio editing a double-sided design](preview.png)

## Run a local copy

Copy this directory with its assets, fonts, vendor and src folders. Serve it over HTTP from this directory with a local static server such as `python -m http.server 8000 --bind 127.0.0.1` and open [the local studio](http://127.0.0.1:8000/). Direct file URLs may block font and model requests. No build, API key or backend is required. A complete local copy works offline. For optional semantic search, also serve the two matching files from the sibling certificate-maker/vendor directory described below.

## Browse photo templates

The [gallery](https://opensource.photozonegraphy.com/business-card-maker/templates.html) shows up to 300 cards per page. The order changes on a fresh visit. The preview lets you switch sides, compare 40 related cards, star a design and copy an editor link. That link carries the public template ID and paper size only. Your edits stay in your project.

Design recipes combine a photo treatment, service, color and typeface. Enter a brief to rank matches on the device with MiniLM, or use the regular filters without a model. The editor shows up to 60 mixed cards per page. Choose With photos, Without photos or Typography to narrow the list. The Contact panel can switch between the two named samples. A different contact name hides sample portraits, including on imported team rows. Upload your own image using Replace photo. Roles and contact details are illustrative. Replace the sample portraits and contact details before printing. Photos do not imply employment or endorsement.

Use Images to add a background or upload up to 12 browser-readable images together. Backgrounds extend into bleed and lock automatically. Adjust their strength under Images. Select an image to replace it while keeping its position, move the focal point, change zoom or switch between a rectangle and an oval.

Shift-click layers, drag a box on the paper around the layer centers, or use Select multiple in Layers. Hold Ctrl or Command to start the box over an element. Group, lock, duplicate or delete the selection together. Choose a group member in the inspector or Alt-click to edit one layer. Select the whole group again to move it together. Align against the selection edges or distribute three or more items.

## Make a card

1. Choose a finished size or click the dimensions to enter millimeters or inches. Selecting a design replaces both sides and keeps your contacts. Undo restores the previous design.
2. Search by collection, industry, color, layout or a one-based design number such as `#146`. Star designs for a local shortlist. Contact fills both sides. Use Text to insert fields or choose a font.
3. Drag an element, use Shift-click for multiple items and group them in the inspector. The lower corner scales around the center of the active element. The upper handle rotates the selection. Hold Shift for 15° steps or Alt while dragging to bypass center snapping. Arrow keys move by 0.1 mm or by 1 mm with Shift. Use Layers to reach overlapping artwork. Ctrl or Command with the mouse wheel zooms the canvas.
4. Add graphics or import PNG, JPEG, WebP and SVG artwork. The browser rasterizes uploads, with a maximum long edge of 1,800 pixels. Review the image-resolution warning if enlarging a logo. Crop by percentage. Extract a color from an image or request local background removal. Use Undo to revert an imperfect mask.
5. QR accepts plain text, URLs or a generated vCard. Arrange back with QR reformats an intact template back, hides the original symbol and rule, and places the code beside or under your details. Add QR places a movable code anywhere. Check scan tests one code in the composited side at 300 dpi. Test the final printed proof on your phone.
6. For a team, import up to 100 CSV rows with a header. Supported fields are `company,name,role,email,phone,website,address,tagline`. Omitted columns inherit the default contact. A blank cell clears that field. Use the member picker to inspect rows. Text uses double braces such as `{{name}}`. Export all team members creates a multipage PDF or an image ZIP.

## Print and handoff

PDF embeds text as vector paths. Single-card pages include trim and bleed boxes. Set the bleed requested by your printer and extend edge artwork to cover it. The paper color fills the bleed. Optional marks need extra space. A4 and Letter repeat each contact on its own sheet with matching front and reverse positions. Use actual size and long-edge duplex on portrait sheets. Confirm printer margins and registration with one proof. The optional generic CMYK conversion covers vector fills and strokes. Imported images remain RGB. There is no ICC proof or PDF/X certification.

SVG retains outlined text and vector graphics. PNG and JPEG use the requested pixels per inch to calculate pixel dimensions. ZIP exports are capped at 160 MB of input. PDF passwords protect the downloaded document only. Use File to save an editable JSON project. Font subsets primarily cover Latin scripts. The print checker flags unsupported characters, small text, low contrast with the paper, dense QR codes, low image resolution and proximity to trim. It cannot assess every overlap, press condition or visual choice.

## Catalog and implementation

- `src/catalog.js` contains 20 front compositions, 25 motif collections, 40 color pairs and 25 sector variations. The first 500,000 template IDs are combinations generated from those dimensions. Each ID maps to a two-sided card. Variations share visual components. A sector influences the vector geometry and contact arrangement. The editor uses your own details for every industry.
- `src/collections.js` preserves the original IDs and adds 1,500,000 combinations of 20 photo compositions, 30 photo and font treatments, 100 color pairs and 25 sample service profiles. Four typography layouts add 300,000 more combinations. The catalog generates card layers on demand. Some layouts converge at portrait and square sizes.
- Graphics generates 10,000 parameter combinations in each of the 25 geometric collections, for 250,000 SVG path variations.
- `fonts/catalog.json` describes 4,000 distinct Latin WOFF faces across 1,470 families. Files load as needed.
- `src/render.js` shares drawing geometry between preview, raster, SVG and PDF. Positions are in millimeters. `src/app.js` handles editor state and interactions. `src/ai.js` runs inference in a dedicated worker.

## Privacy and hosting

The standalone editor loads its own static files, fonts and optional export libraries. It does not request remote inference, send card contents to a server or include analytics. The website edition also loads PhotoZone site services and offers explicit Cloud export. Optional AI search downloads MiniLM (90.4 MB) and its vocabulary from the sibling `../certificate-maker/vendor/minilm.onnx` and `../certificate-maker/vendor/vocab.txt`. A worker verifies SHA-256 and ranks local layout, color and service descriptions. It does not send the prompt. Both AI modes use ONNX Runtime Web. The first background removal operation loads ONNX Runtime Web with about 10.6 MB of WASM and the selected model, U²-Netp (4.6 MB) or MODNet (6.6 MB). Self-hosters serving assets across origins must allow GET access to fonts, scripts, model files and WASM and serve WASM as application/wasm.

A local draft includes contact and team data and images. Larger photo projects use IndexedDB with a pointer in local storage. The editor ignores drafts after 24 hours since the last save and removes expired data when reopened. Favorites are separate. Large projects can exceed browser storage. Save a project file and use Delete local draft on a shared computer. The website and standalone origins have separate browser storage.

## Tests

Run `node tests/catalog.cjs` for ID round trips, vector path hashes, font parsing and license presence, and text placement checks across preset sizes. Run `node tests/collections.cjs` for the 2.3 million ID traversal and 144,000 size and geometry checks. Run `node tests/editor.cjs` with Playwright Core available to Node and Chrome installed. This test intercepts requests locally and writes test outputs into the ignored dev directory.

PhotoZone code and original designs use the [MIT license](LICENSE). Fonts, models and libraries have separate [terms](THIRD_PARTY_NOTICES.md).
