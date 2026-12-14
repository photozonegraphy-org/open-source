# Image Forensics Studio

[Standalone](https://opensource.photozonegraphy.com/image-forensics/) · [Website](https://photozonegraphy.com/tools/image-forensics)

Use two files to investigate a specific question. For example, did a small area change between two exports? Which fields were removed? A compression map or classifier score alone cannot prove forgery, authorship or intent.

## Local use

From the repository root run `node image-forensics/bin/serve.mjs` and open http://127.0.0.1:43825/. Use current desktop Chromium with Web Crypto, blob workers, OffscreenCanvas and WASM SIMD. The standalone page reads assets locally. No upload is needed. The website also uses the usual site services and offers explicit Save to Cloud for a rendered view. Do not share unredacted reports, manifests or thumbnails without checking names, GPS and device identifiers.

- Start with the practice pair. File A contains a second Earth 256 pixels left of its position in B. Run Clone detection on A, then Image difference and Split. The pair is resampled and re-encoded for teaching.
- Open one JPEG, PNG or WebP and optionally add a reference. Limits per file are 50 MB, 16 megapixels and 8192 pixels on either axis. Large rasters and paired analyses can exhaust mobile memory. Work on a desktop when possible. Preserve original files and record their SHA-256 hashes.
- Select a region for pixel tests. Include both possible copies when looking for clones. The magnifier follows the pointer. Click to lock and use arrow keys to move. Start with equally framed, equally sized originals. Resizing the reference can introduce its own differences.
- Save a PNG of the selected view, a CSV from a supported table or a local JSON report with the latest completed run per analysis, including parameters. The PNG is a visualization. Keep the source bytes separately. Switching inputs resets analysis history.

## Interpreting measurements

- [JPEG headers](https://hfarid.org/downloads/publications/tifs11a.pdf) provide quantization and Huffman details. A matching standard luminance table is a clue. Custom tables, repeated encoding and multiple encoders can share settings.
- [ELA](https://29a.ch/2012/4/15/image-error-level-analysis-with-html5) and a [JPEG ghost sweep](https://doi.org/10.1109/TIFS.2008.2012215) use the browser JPEG encoder. Compare similar textures across qualities. High contrast, double compression and flat areas change residuals. PNG and WebP start a new JPEG simulation. Quality numbers vary by encoder.
- [Copy-move analysis](https://ws2.binghamton.edu/fridrich/Research/copymove.pdf) inspired the bounded block search. It groups matches by translation. Repetition can cause false matches. Rotation, scaling and retouching can hide copies. Counts include overlapping blocks.
- [Noise maps](https://29a.ch/2015/08/21/noise-analysis-for-image-forensics) show residual variation. Texture, exposure and sharpening also contribute. Lighting shows image brightness structure. Neither estimates a camera identity or physical light direction.
- The resampling screen checks periodic correlations in residuals. Patterns and compression grids can produce peaks. See [Popescu and Farid](https://hfarid.org/downloads/publications/sp05.pdf) for the broader research. This simpler test does not recover a transform.
- Compare pHash, aHash and dHash by bit distance. There is no universal match threshold. Maps use browser-decoded pixels, which may differ with orientation, color management and alpha handling. Metadata and thumbnail coverage depend on the container and parser. Large binary values are summarized and long fields truncated.
- [C2PA Web](https://opensource.contentauthenticity.org/docs/sdk-repos/c2pa-js/packages/c2pa-web/) loads about 9.3 MB when requested. Inspect the active claim, signature and content binding. No online manifest retrieval, trust list, timestamp trust or online revocation check. Missing credentials are inconclusive.
- Select one classifier at a time. Detectra uses a center crop and the two ViTs resize the full image. Model scores are dataset-dependent and can disagree on known examples. Avoid averaging them or using them for enforcement. See [models and licenses](THIRD_PARTY_NOTICES.md).

## Hosting and testing

Serve this directory over HTTPS. Preserve the sibling `content-aware-fill/vendor/` ONNX runtime files for optional AI. Allow cross-origin reads from the website edition for fonts, scripts, models, modules and WASM. Serve .mjs as JavaScript and .wasm as application/wasm. Allow blob workers and WASM execution. Model files are fetched on request, verified with SHA-256 in src/ai.js and may be cached by the browser.

Run `node image-forensics/tests/engine.cjs`. With the local server running, Chrome and playwright-core available, run `node image-forensics/tests/browser.cjs`. Set FS_SITE=1 to also simulate the sibling PhotoZone_Live page with local assets and stubbed site services. FS_FIXTURES optionally points to a folder with gps_DSCN0010.jpg from [Exif samples](https://github.com/ianare/exif-samples/tree/master/jpg/gps) and C.jpg and XCA.jpg from [C2PA fixtures](https://github.com/contentauth/c2pa-rs/tree/main/sdk/tests/fixtures) for additional checks including model loading.

Set FS_BATCH to a directory of supported .jpg and .png test files to exercise ELA, noise and resampling maps on each file. The batch checks completion and finite summaries. It does not benchmark detection accuracy.
