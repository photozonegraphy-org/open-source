# PhotoZone Invoice & Quote Maker

[Standalone editor](https://opensource.photozonegraphy.com/invoice-maker/) · [Website edition](https://photozonegraphy.com/tools/invoice-maker) · [MIT license](./LICENSE)

Build a quote, convert it to an invoice, record an amount already received and export a client PDF. The editor starts with fictional photography work. Choose New to start a blank invoice.

![Live invoice preview and business details](./preview.png)

## Workflow

1. Enter a unique document number, dates, business and client details. Use the date buttons to set a deadline relative to the issue date.
2. In Items choose a currency and add services with quantities and rates. Copy, remove or move lines up. Import a UTF-8 CSV or TSV using Description, Quantity and Rate columns. The confirmed import replaces up to 100 lines and keeps your other settings, including recorded payments.
3. Enter an optional discount and a tax percentage. Choose whether the tax is included or added. Record the amount paid for invoices. The editor never collects money or determines applicable tax rates.
4. In Design add a PNG, JPEG or WebP logo, select Studio, Classic or Monochrome, choose A4 or US Letter, and add notes and terms. Uploaded logos are converted to PNG at up to 900 × 500 pixels.
5. Review each page and download the PDF. Save project keeps the editable data in a JSON file. When converting a quote, review the new number, dates and payment terms. The conversion uses the device date and sets a 14-day payment window.

## Calculations

[engine.js](./engine.js) uses integer minor units and round-half-up calculations. Each line rounds separately after multiplying the rate by a quantity with up to three decimal places. Currency precision is zero, two or three decimal places. Currency selection does not convert amounts. Discounts apply to the document subtotal. Percentage discounts accept up to two decimal places. Tax rates accept three.

For a discounted amount A and a percentage r, added tax is A × r / 100. Included tax is A × r / (100 + r) and leaves the total unchanged. The recorded payment is deducted last. Negative inputs, overpayments and discounts above the subtotal are rejected. The editor supports one tax rate for the whole document. Check all settings before sending.

## Files and privacy

- The editor processes data in tab memory. No automatic draft, remote storage or email delivery. The website shell includes shared analytics. JSON projects include any logo, client information, prices and notes. Store these files privately.
- Use files up to 5 MiB. The limit is 100 items and 40 pages. Extremely long single rows are rejected. Amounts use a decimal point and no input grouping separators.
- [layout.js](./layout.js) builds a shared page layout for preview and PDF. Standard PDF fonts provide selectable text. Lines outside their character set use the browser's rendered glyphs as images. Font coverage and spacing depend on the device. Check the actual PDF before sharing.

## Running and testing

Serve the repository root over HTTP on localhost or HTTPS. Open /invoice-maker/. No build is needed. Keep [shared CSS](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-latin-wght-normal.woff2), [Papa Parse](../business-card-maker/vendor/papaparse.min.js) and [pdf-lib](../exif-photo-border/vendor/pdf-lib.min.js) at their relative paths. See the [CSV library license](../business-card-maker/vendor/papaparse-LICENSE) and [PDF library license](../exif-photo-border/vendor/pdf-lib-LICENSE.md).

- Run `node invoice-maker/test.cjs` for currency precision, adjustments, rounding, dates, validation and CSV import.
- Run `node invoice-maker/browser.cjs` with playwright-core and Chrome installed. Set CHROME_CHANNEL to msedge for Edge. PO_SITE can point to the local website HTML. PO_OUT can point to a temporary test output directory. Browser tests intercept requests and use synthetic data.
