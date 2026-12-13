# PhotoZone Graphy EXIF Extractor & Remover

[Standalone editor](https://opensource.photozonegraphy.com/exif-extractor/) · [Website tool](https://photozonegraphy.com/tools/exif-extractor)

Open index.html in a current browser with assets, src and vendor alongside it. No package installation or compilation is needed. Run `node bin/serve.mjs` for a local preview at http://127.0.0.1:43797/. Run `node --test tests/metadata.cjs` to exercise the binary cleaners, metadata model and reports.

## Inspect and report

Add one or more photos. Only the active photo is inspected for display. The reader uses full buffers, expanded sources, unknown tags, asynchronous decompression where available and computed values. The initial table contains populated entries. Show all fields adds placeholders from a reference catalog. It cannot recreate missing data. The Embedded blocks group exposes the offsets and downloadable bytes of additional application segments, ancillary chunks, comments and trailing data in supported containers.

Filter by source, sensitivity, camera settings, dates, identity or writable fields. Check one or more rows and use Extract information for JSON, CSV, plain text or a PDF. The report defaults to checked fields and excludes flagged entries. To deliberately include these, unmask values and disable report exclusion. A binary row has a summary rather than a full copy in reports. Raw XMP packets, previews and original blocks can include more information than individual fields suggest. Inspect them before sharing. CSV escapes potential formula prefixes. PDF reports render text with browser fonts and have an 80,000-character value limit.

## Image output

- Extract clean image creates a separate copy and rechecks the result for unexpected metadata blocks. Download the verified image or use optional Save to Cloud on the hosted website.
- Upright JPEG, PNG and WebP files use a structural allowlist by default. JPEG processing retains coding segments and scans, drops application data and comments, and ends at the image terminator. PNG retains required pixel chunks, transparency and animation. WebP keeps the image and animation chunks and updates RIFF sizes and feature flags. Removing profiles can change the way colors display.
- Keep shooting settings retains supported numeric camera settings. Keep checked or Remove checked rebuilds a JPEG EXIF tree from the writable subset. All other original metadata is dropped in these modes. Write new EXIF fields starts with an empty tree. Use ASCII text for JPEG text fields. Review intentionally written GPS or personal information before sharing.
- Rebuild from decoded pixels or convert to JPEG, PNG or WebP to avoid retaining the original compressed stream. Rotation correction, conversion and rendering can affect quality, transparency, color, animation and page count.
- Batch always removes metadata, even when editing individual tags. It uses neutral names, reports skipped items and limits encoded files to 200 MiB per ZIP.

## Formats and limitations

Input signatures include JPEG, TIFF, PNG, WebP, HEIC/HEIF, AVIF, GIF and JPEG XL. Inputs are limited to 80 MiB each. Browser support for decoding, codecs, decompression and memory varies. TIFF rendering uses the first supported page. Pixel rebuilding supports up to 40 megapixels and 16,384 pixels per side. Large, damaged or proprietary files may be only partially readable. EXIF does not prove authorship. A SHA-256 digest identifies the entire original byte sequence.

This tool removes supported container metadata. It cannot anonymize visible content or guarantee removal of information encoded within pixel or compression data. Check the final copy before publishing. Image dimensions and essential structure remain. File names and filesystem timestamps are separate from embedded metadata.

## Browser API

Load vendor/exif-reader.js, vendor/piexif.js, src/clean.js and src/metadata.js as classic scripts.

```js
async function cameraReport(file) {
    const buffer = await file.arrayBuffer();
    const info = await PhotoZoneMetadata.inspect(file, buffer);
    const rows = info.rows.filter(row => row.source === 'exif' && !row.risk);
    return PhotoZoneMetadata.report(rows);
}
```

PhotoZoneClean.type and inventory take a Uint8Array. PhotoZoneClean.strip returns a new Uint8Array for supported JPEG, PNG and WebP containers. Low-level stripping does not normalize orientation or verify decoded output on its own. The browser editor uses src/image.js for orientation handling, re-encoding and verification. PhotoZoneMetadata.csv accepts an array of report rows. Treat all metadata as untrusted text.

## Privacy and licensing

The standalone editor uses local bundled assets. The hosted editor loads scripts and styles from PhotoZone Graphy sites. Inspection and processing run on the device. Maps are opened only on request and send coordinates to Google Maps. Save to Cloud sends the current output file and its name on request. Clipboard, downloads and Cloud storage are independent of the in-memory queue.

Original project code is MIT licensed. See [LICENSE](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
