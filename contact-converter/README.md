# PhotoZone Contact Converter

[Standalone edition](https://opensource.photozonegraphy.com/contact-converter/) · [Website edition](https://photozonegraphy.com/tools/contact-converter) · [MIT license](./LICENSE)

Convert a spreadsheet to a phone contact file, combine address books, inspect possible duplicates or generate a QR code for a single person.

![Contact list with fictional sample data](./preview.png)

## Workflow

- Open one UTF-8 CSV or TSV with a header row, or drop up to 100 vCard files together. The first import replaces the untouched examples. Later imports ask before appending. Use Clear to start over.
- Match each spreadsheet column to a field or ignore it. Phone and email fields may repeat. A contact needs a name, company, email or phone number. Invalid batches leave the current list intact.
- Search, sort and edit directly in the list. Use one phone or email per line. A custom display name takes precedence over the structured name.
- Review possible duplicates. Matching uses case-insensitive emails and phone numbers with at least seven digits, ignoring common separators. It retains the leading plus sign and does not guess country codes. Shared numbers may represent different people. Nothing merges automatically.
- A merge keeps the selected values, fills empty fields and combines numbers and addresses. Other conflicting values are copied to Notes. Review free text before sharing. Undo retains up to 20 changes in the tab.
- Download all contacts or only the current matches. The two bulk controls include notes and postal address fields by default. Share uses separate controls, initially off. Its QR code embeds the same contact as the individual VCF download. Test the PNG with the intended phone before printing.

## Format and limits

Up to 5,000 contacts, 8 MiB per import and 100 spreadsheet columns. Supported fields include display and structured names, organization, job title, multiple email addresses and phone numbers, one HTTP(S) website, one postal address and notes. CSV export allows up to 40 emails and 40 phone numbers per person. Contact fields are limited to 2,000 characters each, with 8,000 for notes. Very large contacts may only fit in a file.

The reader handles common vCard 3.0 and 4.0 fields, continuations and some legacy quoted-printable values. Phone and email labels, departments, additional addresses, photos, groups, custom properties and unsupported fields are omitted. Keep originals for backup. The converter produces [vCard 3.0](https://www.rfc-editor.org/rfc/rfc2426.html) with CRLF line endings and UTF-8 folding. Some readers, including ical.js 2.2.1, display the required backslash before semicolons in notes.

CSV files include a UTF-8 BOM, quoted cells and separate phone and email columns. The exporter adds an apostrophe before formula-like prefixes except simple international phone numbers. Import untrusted data as text in spreadsheet apps and check leading zeros and plus signs.

## Local use and testing

Serve the repository root over HTTP on localhost or HTTPS and open /contact-converter/. No build or API key is needed. Keep the [shared styles](../luminosity-masks/studio.css), [font](../focus-stacking/assets/manrope-latin-wght-normal.woff2), [Papa Parse](../business-card-maker/vendor/papaparse.min.js) and [QR encoder](../business-card-maker/vendor/qrcode.js) at their relative paths. See the [CSV library license](../business-card-maker/vendor/papaparse-LICENSE) and [QR library license](../business-card-maker/vendor/qrcode-LICENSE.txt).

The editor holds contacts in tab memory. It does not sync, persist or upload the contact list. The standalone page loads static assets. The website edition includes PhotoZone navigation and site analytics. The Clear action removes the current list and undo history. Files and QR images already saved remain on your device.

- Run `node contact-converter/test.cjs` with Node 22 or later. Set CAL_ICAL to an absolute path to ical.js dist/ical.js to add an independent parser check.
- Run `node contact-converter/browser.cjs` with playwright-core and Chrome available. Set CHROME_CHANNEL to msedge for Edge. PO_SITE can point to the website HTML file. The browser tests intercept requests, exercise both import paths and decode the downloaded QR PNG with [jsQR](../business-card-maker/vendor/jsQR.js).
- The reusable [engine](./engine.js) exposes readVcf, table, convert, card, exportCsv, matches and merge. Pass Papa Parse as the parser to table and exportCsv.
