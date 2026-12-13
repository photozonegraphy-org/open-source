# PhotoZone Graphy QR Code Generator

[Standalone editor](https://opensource.photozonegraphy.com/qr-generator/) · [Website tool](https://photozonegraphy.com/tools/qr-generator) · [Issue tracker](https://github.com/photozonegraphy-org/open-source/issues)

Create and read static QR codes in a modern browser. Download the repository, extract it and open qr-generator/index.html. Keep assets, src and vendor together. No installation, account, API key or build step is required.

Run `node bin/serve.mjs` for a loopback preview at http://127.0.0.1:43795/. Run `node --test tests/engine.cjs` for the content and SVG tests.

## Choosing content

- Websites, plain text, hosted photos, tiny embedded photos, PDF and video links.
- WhatsApp chat and share, Telegram chat and share, Instagram, Signal, Viber and legacy Skype URIs.
- Email with optional CC, SMS, phone, vCard contact, Wi-Fi, map coordinates and calendar events with local times.

App links require compatible handlers. A message is a draft for the scanner to review. Anyone with the QR image can read its content, including Wi-Fi credentials. Review the encoded text and test external links from another device before publishing.

## Photos and styling

For full resolution, generate a code for an existing share link. No photo hosting is included. A tiny photo is a JPEG data URI of at most 1,650 characters. Choose the local QR reader to recover it from a raster export. Some phone cameras only display the encoded text. A high correction level can leave too little capacity for a thumbnail.

Local artwork can be placed in the center, clipped to the dark modules or used as an outer border. Each artwork input accepts PNG, JPEG and WebP up to 25 MiB and 40 megapixels. Assets are resized for embedding. SVG retains raster artwork including clipped portions. Use PNG if hidden parts must stay private.

Choose a dark solid, two or three linear or radial gradient colors, a module shape and corner color. A center logo forces high error correction. Keep a clear margin of at least four modules and check the design on its final surface. The local scan test uses a white background, samples at up to 1,250 pixels and compares decoded content with the intended payload. It cannot guarantee every scanner or validate link destinations.

## Export and privacy

Exports range from 128 to 4,096 pixels per side. SVG retains vector paths. PNG and WebP support transparency. JPG flattens onto white. Batch export accepts up to 50 links or text lines and 96 MiB of file data. Files are numbered in input order. Test scan applies to the individual preview.

Encoding, reading, artwork processing and ZIP creation use bundled browser code. The standalone editor makes no network requests during local editing. Entries and drafts stay in page memory. Opening links or sharing sends the selected content outside the editor. Browser clipboard, share and download support varies. The hosted page also loads PhotoZone site resources and offers optional Save to Cloud for the final raster file and filename.

## Browser API

Load vendor/qrcode.js followed by src/engine.js as classic scripts.

```js
const value = PhotoZoneQR.content('url', { url: 'example.org/gallery' });
const matrix = QRCode.create(value, { errorCorrectionLevel: 'M' });
const { svg, size, modules, version } = PhotoZoneQR.render(matrix, {
    size: 1024, margin: 4, shape: 'round', mode: 'linear',
    ink: '#102b38', end: '#056850', angle: 45, transparent: true
});
const blob = new Blob([svg], { type: 'image/svg+xml' });
```

Use a matrix from the bundled encoder. Options include middle, mid, stop, customEyes, eyes, paper, border, frameColor, frame, logo, logoSize, plate, plateColor, clip, texture and strength. Supply only raster data URLs for artwork. When calling the API directly, select H correction for designs with logos. The UI field definitions in src/app.js list the content keys.

See [LICENSE](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
