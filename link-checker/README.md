# PhotoZone Link & QR Checker

[Website](https://photozonegraphy.com/tools/link-checker) · [Standalone](https://opensource.photozonegraphy.com/link-checker/) · [License](LICENSE)

![Example hostname mismatch on a reserved test domain](preview.png)

## Inspect a message

Paste one HTTP or HTTPS URL, or choose, drop or paste a PNG, JPEG or WebP screenshot containing one QR code. The preview updates as you type. Use an independently known hostname for comparison. The checker compares complete, browser-normalized hostnames. Subdomains require explicit opt-in and a dot boundary. Avoid entering a public suffix as the expected hostname. The checker has no registry or domain ownership data.

The local parser reports the hostname, protocol, port, parameter count, common tracking tags and selected warning signs. Examples include user information before an @, IP literals, internationalized labels, short links, unusual ports and possible private parameters. No address is clickable in the panel. Press Escape or Clear to discard the current check.

## Interpretation and limits

- Reports describe the submitted address. No site is opened, resolved or checked against threat intelligence. No verdict certifies safety. Use [FTC guidance on phishing](https://consumer.ftc.gov/articles/how-recognize-avoid-phishing-scams) and [unexpected QR codes](https://consumer.ftc.gov/consumer-alerts/2023/12/scammers-hide-harmful-links-qr-codes-steal-your-information).
- Inputs have an 8,192-character limit. For a bare hostname, HTTPS is assumed only to parse the address. The protocol is shown as unknown. See [browser hostname normalization](https://developer.mozilla.org/en-US/docs/Web/API/URL/hostname).
- Inspection covers up to 100 query parameters, eight embedded addresses and three nesting levels. It checks values or fragments starting with a recognizable web address after limited decoding. Real redirects can be completely different. Tracking and private parameter names use a limited list of patterns.
- Use a single clear QR code with a margin. Images are limited to 12 MB and scaled to at most 1,600 pixels on the longest side for decoding. Multiple codes, damaged images, non-web payloads and unsupported formats may not decode reliably.

## Hosting and privacy

Serve the repository root over HTTPS or localhost and open `/link-checker/`. This static page depends on [jsQR](../qr-generator/vendor/jsQR.js) under its [Apache 2.0 license](../qr-generator/vendor/jsQR-LICENSE.txt), the [shared stylesheet](../luminosity-masks/studio.css) and [Manrope font](../focus-stacking/assets/manrope-latin-wght-normal.woff2). These files retain their licenses. The standalone page and [website panel](panel.html) load local static assets. No build or API service is required.

The website uses its normal navigation, analytics and footer. The checker runs on the separate open-source origin and communicates a numeric frame height to [the embed script](embed.js). Deploy the open-source directory before enabling the website page. The panel disallows network connections in its content security policy. The checker does not log inputs or store them in browser storage. The input displays the original address, which may contain private data. Browser history features, clipboard managers, extensions and screenshots are outside the tool's control.

## Tests

Run `node test.cjs` for local inspection checks. Run `node browser.cjs` with Playwright Core and Chrome installed for browser tests. The test creates QR fixtures with [the repository QR encoder](../qr-generator/vendor/qrcode.js), checks uploads, and fails on network requests after initial loading. Set `CHROME_CHANNEL=msedge` for Edge and `PO_SITE` to the absolute website HTML path for both editions. Website scripts are stubbed in that test. Static pages and dependencies are served from local files.
