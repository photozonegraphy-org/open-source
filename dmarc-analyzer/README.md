# PhotoZone DMARC Report Analyzer

[Standalone workspace](https://opensource.photozonegraphy.com/dmarc-analyzer/) · [Website edition](https://photozonegraphy.com/tools/dmarc-analyzer) · [MIT license](LICENSE)

![Example alignment dashboard](preview.png)

## Read reports

Open a DMARC aggregate XML attachment, a GZIP containing one XML or a ZIP of XML files. You can also drop attachments or paste XML. The first valid report replaces the fictional example. Subsequent imports add to this tab. The Reports tab always lists all loaded reports. Use View for policy metadata and receiver errors, or Remove to exclude a report.

Choose a policy domain, reporter, alignment result, disposition or UTC start date. Search matches IPs, domains, reporter names, report IDs and DKIM selectors. Open Records on a sending IP or start day to drill into its exact matching records. Inspect shows raw authentication outcomes, alignment, identifiers and overrides.

The selected filters apply to CSV records, JSON details and the text summary. JSON includes report identifiers and joined metadata. The CSV prefixes formula-like cells with an apostrophe. Treat all report content and exports as untrusted. Open spreadsheet data as text. Downloads may include source IPs and sensitive identifiers.

## Interpretation

- Counts weight each record by its message volume. DMARC passes if either reported aligned method passes. Both methods must explicitly fail for a failure. Otherwise the outcome is unknown. Pass-rate denominators include unknown messages.
- Authentication results for unrelated signing or envelope domains may pass without alignment. Use the Raw pass, DMARC fail filter to review examples. Results are those reported by the receiver. This reader does not independently verify signatures, run SPF, query DNS, attribute IPs, validate every schema field or establish inbox placement.
- The first report for a case-normalized reporter name, policy domain and report ID is retained. Overlaps from different IDs for the same reporter and policy domain can double-count mail. Overlap detection compares time ranges and cannot distinguish individual messages. The day view uses the UTC start day of each whole report.
- See [RFC 9990, DMARC aggregate reporting](https://www.rfc-editor.org/rfc/rfc9990.html). The reader accepts common legacy XML and namespace-qualified reports. It ignores unsupported extensions and does not read whole email messages or individual failure samples.

## Privacy and limits

The browser reads UTF-8 XML in memory. The analyzer has no network lookup or storage API for report data. The standalone page loads styles, scripts and fonts. The website also includes shared navigation and analytics. Use a self-hosted standalone copy for sensitive reports. Clear removes the workspace data. It cannot remove previously downloaded files.

Import up to 100 files per batch, each at most 8 MiB, 32 MiB combined. Expanded content is limited to 4 MiB per XML and 24 MiB per batch. Each report may contain up to 10,000 rows and 160,000 XML tag delimiters. A session holds 100 reports and 25,000 records. Only single-disk unencrypted ZIP archives using Store or Deflate are supported. Extract mixed archives first. Corrupt, unsafe or unsupported entries are reported. Earlier successful entries may remain in the workspace.

## Development

Serve the repository root over HTTP and open /dmarc-analyzer/. Keep [base CSS](../luminosity-masks/studio.css) and [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) available. Browser-native DOMParser and DecompressionStream handle decoding. No runtime package installation is required.

Run `node test.cjs` and `node browser.cjs` inside this folder using Node 24 and Playwright Core with Chrome installed. The tests use [JSZip](../business-card-maker/vendor/jszip-LICENSE.md) only to build fixtures. Set CHROME_CHANNEL to msedge for Edge. PO_SITE optionally points to the local website wrapper. PO_OUT selects an existing screenshot folder. Tests intercept requests, use fictional records and verify filtered counts, data exports, file handling and responsive layouts.
