# PhotoZone Password Generator

[Website](https://photozonegraphy.com/tools/password-generator) · [Standalone](https://opensource.photozonegraphy.com/password-generator/) · [MIT code license](LICENSE) · [Word list credits](THIRD_PARTY_NOTICES.md)

![Password settings before generation](preview.png)

## Use

Choose Password for a random string of 8–128 characters. The initial settings use 24 characters and require each of the four selected character groups. Adjust the symbol set, exclude characters or require a leading letter for a particular service.

Choose Passphrase for 4–12 independent word draws. Six words are selected by default. Repeated words are possible. The hyphen separator omits four hyphenated words so the boundaries stay clear. Optional capitalization is deterministic. Appending two independent decimal digits adds 100 possibilities.

PIN generates 4–12 digits with an optional nonzero first digit. Reserve short PINs for services or devices that limit attempts. Choose unique credentials for each account and save them in a trusted password manager. For guidance see [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html) and [EFF passphrases](https://www.eff.org/dice).

## Random selection

The engine uses [Web Crypto getRandomValues](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues) to choose an integer rank below the count of valid outputs. It masks unused bits and rejects ranks outside the valid range. Generation fails if the random source is unavailable. For passwords a dynamic programming table counts the possible continuations for each set of remaining required groups. Each rank maps to one allowed output. The bits display is the integer part of log2 of the valid count. It describes randomness only for a new, unmodified result.

## Hosting and privacy

Serve the repository root over HTTPS or a localhost development server and open `/password-generator/`. Use a browser with BigInt, Web Crypto and modern JavaScript. No package installation or build is needed for the tool. Keep [the shared stylesheet](../luminosity-masks/studio.css) and [Manrope font](../focus-stacking/assets/manrope-latin-wght-normal.woff2) available. They retain their existing licenses. The EFF list is served as a bundled data file. No runtime requests to EFF or remote password services are made.

The standalone page and [generator frame](generator.html) request local static files. They use a restrictive content security policy including connect-src 'none'. The website shell includes site navigation, analytics and the footer. [The embed script](embed.js) loads the generator from the separate open-source origin and accepts a numeric panel height from this frame. No generated value is passed to the parent. Deploy the open-source folder first. If a host blocks embedding or clipboard permissions, use the standalone link.

The generator keeps no result history or persistent storage. Result text is masked until revealed. Clear, Escape, changing settings, page hiding or the timeout removes the page result. A suspended tab may delay timer callbacks. Clearing does not guarantee erasure from process memory, clipboard history, extensions, screenshots or other software. Clipboard access is requested only on Copy. Never include real credentials in an issue.

## Tests

Run `node test.cjs` with Node 22 or newer for generation checks. Run `node browser.cjs` with Playwright Core and Chrome installed. Set `CHROME_CHANNEL=msedge` to exercise Edge. Set `PO_SITE` to the website HTML file path to also exercise the website frame. The test intercepts static requests locally, stubs shared website scripts, simulates visibility changes and clipboard behavior, and checks for unexpected requests during generation.
