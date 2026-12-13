# PhotoZone Graphy API Key Generator

[Standalone generator](https://opensource.photozonegraphy.com/api-key-generator/) · [Website edition](https://photozonegraphy.com/tools/api-key-generator)

Generate random strings for systems you administer. A generated value is inert until your service registers it. Third-party providers issue their own credentials.

## Getting started

Open index.html with its assets and src folders intact. There are no package dependencies, sign-in steps or remote services. For a local preview, run `node bin/serve.mjs` and visit http://127.0.0.1:43796/. Use a modern browser with Web Crypto. Run `node --test tests/engine.cjs` with Node 22 or later.

Choose 1 to 4,096 random characters and 1 to 1,000 distinct keys per batch, up to 500,000 total output characters. Choose character groups or an explicit visible ASCII alphabet. Repeated alphabet entries are normalized. Require every selected group applies to the random body. No-repeat draws without replacement. Exclusions do not change a fixed prefix, suffix or separator.

The format preview only shows placeholders. Generate opens one result dialog. Closing it, hiding the tab, leaving the page, starting a print preview or reaching the selected timeout removes the displayed values. Copy, Copy all and Copy JSON act on the current result. Copy and clear closes the view after a successful copy. A blocked clipboard leaves the view available until it is dismissed or times out.

## Randomness and limits

The engine uses Crypto.getRandomValues and rejection sampling for unbiased indices. The generator rejects whole candidates that miss a required group and duplicates within a batch. It fails if Web Crypto is missing or if bounded retries are exhausted. No history is kept between batches. Register tokens with uniqueness checks in the consuming system.

The bit estimate is the floor of log2 of the individual search space, computed from exact integer counts. When group coverage is mandatory, inclusion-exclusion counts the eligible strings. UUID v4 reserves six bits for the version and variant and uses 122 random bits. URL-safe and Base32 presets sample individual characters, without encoding any input bytes. Short strings and public identifiers should not be used as long-lived secrets.

## Browser and Node API

Load src/engine.js as a classic script for window.PhotoZoneKeys or use CommonJS in a runtime with global Web Crypto.

```js
const { describe, generate } = require('./src/engine.js');
const options = {
    length: 64, count: 3, prefix: 'app_',
    lower: true, upper: true, digits: true, symbols: true,
    symbolSet: '-_', required: true
};
const spec = describe(options);
const keys = generate(options);
```

describe returns the alphabet, final length (total), exact count (space as BigInt) and estimated bits. generate returns a string array. Other options include custom, readable, exclude, noRepeat, group, separator, suffix and uuid. Applications using the engine directly are responsible for handling returned values. The one-time dialog belongs to the browser UI.

## Privacy and deployment

The generator does not transmit or persist generated values. No analytics, local or session storage, server cache, Cloud integration, key downloads or history are included. Clearing the dialog cannot guarantee immediate erasure of browser memory, screenshots, clipboard copies or copies made by extensions. Work on a trusted device and use an appropriate secret manager. The timer only controls display. Revoke credentials through the system that accepts them.

The hosted HTML is built from the same source with inline scripts, styles and an embedded font. Run `node bin/build-hosted.mjs ./api-key-generator.html` to produce a self-contained website file. Its content security policy uses hashes for scripts and styles. Deploy the generated file unchanged. Rebuild after editing source files. Avoid server-side script injection or HTML minification.

References include [Web Crypto](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues), [UUID v4](https://www.rfc-editor.org/rfc/rfc9562.html#section-5.4) and [OWASP secrets management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html).

MIT. See [LICENSE](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
