# Bill Splitter

[Try the standalone calculator](https://opensource.photozonegraphy.com/bill-splitter/) · [PhotoZone website](https://photozonegraphy.com/tools/bill-splitter) · [Technical notes](llms.txt)

![Dinner split with three suggested payments](preview.png)

Start with **New split** or explore dinner, weekend trip and household examples. Enter 2–30 people and up to 100 expenses. Select one of 56 currencies for the whole group. Changing currency preserves the numbers you entered. No exchange rates are applied.

1. Give each person a distinct name. Enter a subtotal and select who paid. For multiple payers, enter their contributions as separate expenses.
2. Split equally among selected people, enter relative weights or set exact amounts adding up to the original subtotal. Use zero to exclude someone. When adding people, check existing expenses. The calculator includes them automatically on equal splits that included everyone.
3. If needed, apply a discount, tax or tip as an amount or percentage. Leave charges already included in the amount blank.
4. Check each balance, expand **Itemized breakdown** and share a summary, print or download the CSV. Suggested transfers settle the group. The tool does not move money or promise the fewest payments.

**Save project** downloads a JSON file. Open it again to continue. Names and amounts stay in tab memory until you save or share them. Closing the tab discards unsaved changes. Files contain readable names and amounts. Only share them with intended recipients.

## Arithmetic and files

[engine.js](engine.js) uses integer minor units based on the currency fraction digits reported by Intl. Input accepts a dot or comma as the decimal separator without grouping. Each percentage adjustment rounds half up to the nearest minor unit. Tax and tip use the discounted subtotal independently. All participants share the final cost in the original proportions.

Integer division uses BigInt. Leftover units go to the largest remainders, with equal remainders resolved cyclically starting at the expense index. Settlement pairs the largest initial debtors with the largest initial creditors, exhausting one balance per step.

CSV sections contain item totals with shares, individual balances, then suggested payments. The UTF-8 file uses comma delimiters and a decimal point. The version 1 JSON project stores names, currency and original inputs. Opening a project validates the inputs and recomputes all results.

## Development

Serve the repository root over HTTP and open `/bill-splitter/`. The page uses the shared [studio base styles](../luminosity-masks/studio.css). The calculator has no server or runtime package dependency.

Run `node engine.test.cjs` for deterministic arithmetic, validation and randomized tests. Run `node browser.cjs` with Playwright Core available and Chrome installed. Set `CHROME_CHANNEL=msedge` for Edge. Optionally point `PO_SITE` to the local website HTML file to exercise both pages. The browser harness serves local files and stubs the website shell. Set `PO_OUT` to an existing folder to capture sample files.

[MIT license](LICENSE)
