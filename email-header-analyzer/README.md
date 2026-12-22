# PhotoZone Email Header Analyzer

[Standalone](https://opensource.photozonegraphy.com/email-header-analyzer/) · [Website](https://photozonegraphy.com/tools/email-header-analyzer) · [MIT license](LICENSE)

![A fictional studio invoice email with a reply domain mismatch](preview.png)

## Inspect a message

Open the original message source in a mail client. In Gmail, follow [Show original](https://support.google.com/mail/answer/29436?hl=en). Paste a raw header block starting with its first field or drop one EML or TXT file. The first blank line ends the header block. Enter a sender domain from a source you already trust to compare exact normalized domains. Use Clear before leaving a shared device.

- **Overview** groups reported SPF, DKIM, DMARC and ARC results by Authentication-Results field, in supplied order. Choose a reporting service with the Source selector. Multiple DKIM checks remain separate. Sender comparison covers From, Reply-To and Return-Path. Signature d= shows claimed signing domains.
- **Delivery** lists Received fields in reverse header order with recorded relay names, UTC times and differences between adjacent timestamps. Unknown times stay unknown. Negative intervals may indicate clock differences or unreliable fields.
- **Fields** filters the original names and unfolded values. These can contain private addresses, message IDs and infrastructure details.
- **Download summary** writes JSON with counts, predefined review labels and recognized outcome categories for each report. It leaves out raw values, hostnames, timestamps and addresses. Review reports before sharing.

## Scope

Authentication fields can be forged. Determine which service your mail provider trusts before relying on a result. A pass alone cannot establish that content is trustworthy. The analyzer performs no DNS lookups, signature validation, independent DMARC alignment evaluation or malware scanning. See [RFC 8601](https://www.rfc-editor.org/rfc/rfc8601.html) for interpreting authentication reports, [RFC 5321](https://www.rfc-editor.org/rfc/rfc5321.html#section-4.4) for trace fields and [RFC 5322](https://www.rfc-editor.org/rfc/rfc5322.html#section-3.6.2) for sender fields.

This is a best-effort parser for common internet email headers. It accepts UTF-8 header blocks up to 256 KiB, 1,500 fields and 6,000 lines. Each address field is limited to 4,096 characters for mailbox extraction. Unusual syntax, legacy encodings and unsupported authentication methods may require manual review. The report excludes ARC-Authentication-Results from direct Authentication-Results reports. Timestamp parsing uses the browser date parser with explicit numeric zones or UTC, GMT or UT. Exact comparisons do not group organizational domains.

## Hosting and privacy

Serve the repository root over HTTPS or localhost and open `/email-header-analyzer/`. No build step is needed. Retain the [PostalMime library](../eml-viewer/vendor/postal-mime.min.js) and its [license](../eml-viewer/vendor/postal-mime-LICENSE.txt), [shared CSS](../luminosity-masks/studio.css) and [Manrope font](../focus-stacking/assets/manrope-latin-wght-normal.woff2). These files retain their own licenses.

The standalone page and [embedded panel](panel.html) request static files only. A local file read takes at most the first 256 KiB plus four bytes. Only the header block is analyzed. The tool keeps no persistent message history. The website includes its own navigation and analytics. The analyzer runs on the open-source origin and sends a numeric height to [the embed script](embed.js). Publish the open-source directory first. Clipboard managers, extensions and browser features are outside the analyzer’s control.

## Tests

Run `node test.cjs` for parser and summary tests. Run `node browser.cjs` with Playwright Core and Chrome installed for file uploads, navigation, summary downloads and responsive layout. Set `CHROME_CHANNEL=msedge` for Edge and `PO_SITE` to the absolute website HTML path to include the website edition. These tests route local assets through Playwright and stub the website shell scripts.
