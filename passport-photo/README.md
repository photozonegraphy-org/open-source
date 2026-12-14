# Passport Photo Maker

[Standalone editor](https://opensource.photozonegraphy.com/passport-photo/) · [Website edition](https://photozonegraphy.com/tools/passport-photo)

Create a local passport, visa or ID photo crop, resize and compress it, and generate a PDF print sheet. This is an editor and reference directory. It cannot certify identity, eligibility or compliance. Consult the issuing authority each time. Follow the original submission instructions where home preparation, cropping or digital changes are prohibited.

## Run and test

Keep this directory alongside bg-remover with its src/ai.js and vendor runtime and portrait weights. From the repository root run `node passport-photo/bin/serve.mjs`. Open http://127.0.0.1:43817/passport-photo/ in a recent browser. Run `node --test passport-photo/tests/core.cjs` to test unit conversions, search, geometric constraints, compression, density metadata, catalog links and print layout.

The standalone app runs locally without a build. Serve JS, ONNX and WASM with appropriate MIME types and allow blob workers, WebAssembly and public asset CORS for the website edition. Opening the file directly may block model requests. The website includes PhotoZone analytics, navigation and footer scripts. Neither editor has a photo upload, account save, local storage archive or cloud export. The app loads models as static files, never posts photos to a model service, and releases working images on Clear. Browser cache can retain model files. Downloaded files remain on disk.

## How to use

- Search by destination name or two-letter code, enter a width and height, or type a pair such as 35 x 45 mm. The width comes first. Pixel lookup uses current DPI for print specifications. A digital-only rule has no universal physical size.
- The directory includes 250 country and territory labels. A country entry is not evidence of a size requirement. The default filter shows 54 route-specific records checked against authority pages on 14 December 2026. Some describe a minimum, a particular mission, an age group or a route that requires an uncropped original. Other catalog records are optional secondary references. Turn off the authority filter to view them. Unlisted routes use dimensions supplied by the user.
- Open or paste a portrait. A worker estimates the position of one face. Review the margins and adjust zoom, rotation and placement. Arrow keys move the photo. If detection fails the editor falls back to manual placement. Guides approximate head placement and are excluded from exports.
- Filters, enhancement and background masking are disabled by default. These can invalidate official photos. Use only for personal copies when an authority disallows edits. Subject masks and hair boundaries can be imperfect.
- Download a JPEG or PNG with density metadata. JPEG quality search keeps the requested dimensions and reports a miss below the quality floor. Inspect the encoded output. Print a PDF at 100% and check a physical test print. A studio stamp, date, digital capture code or in-person enrollment may still be required.

## Implementation and limits

The core module separates physical and pixel units, rotated crop limits, print layout, PNG/JFIF density and size search. The UI renders a responsive working canvas, then overlays the actual encoded file when ready. The CPU face model uses the shared ONNX runtime. Background editing uses the same on-device MODNet worker as Background Blur. No face recognition or persistent facial template is used.

Still JPEG, PNG, WebP, AVIF and BMP inputs depend on browser decoding. The editor accepts up to 60 MB and 50 MP per input. Output is limited to 20 MP, 8,000 px per edge, 72–1,200 DPI and 100 copies on one page. Very large photos may exceed a device's available memory. Metadata is regenerated without copying source EXIF. Output may differ from camera color, bit depth and orientation metadata.

## Maintaining the catalog

In src/catalog.js, c identifies the country, name describes the route, w and h are width and height in u units, and src points to the reference. Optional min and max represent decimal KB. The ratio is an approximate alignment guide. Only entries marked authority appear by default. Recheck each source and update the visible authority table on both pages when changing those entries. Review new data for route changes, ambiguous orientation, fabricated defaults, capture-only requirements and invalid dimensions. The directory is a dated snapshot and has no automatic rules update.

See [third-party notices and data credits](THIRD_PARTY_NOTICES.md). The MIT license covers PhotoZone application code. Model weights, data and third-party code retain their own licenses.

