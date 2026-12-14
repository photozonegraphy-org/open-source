# Universal Image Converter

[Website](https://photozonegraphy.com/tools/image-converter) · [Standalone version](https://opensource.photozonegraphy.com/image-converter/)

Convert images, camera files, static artwork and selected PDF pages in a browser. The website includes PhotoZone navigation, analytics and optional Cloud saving. Standalone processing needs no accounts, uploads, CDN, install step or API keys. Download the complete directory including vendor and assets.

## Run locally

From the repository root with a current Node.js release, run `node image-converter/bin/serve.mjs` and visit http://127.0.0.1:43816/. A local server is needed for module workers and WebAssembly. Use a modern browser with WebAssembly, worker, canvas and ImageBitmap support. Chrome was used for testing.

For hosting, serve JS and MJS as JavaScript and WASM as application/wasm. Allow blob workers, WebAssembly and CORS access to the public modules, fonts and binaries from the website origin. Avoid changing the relative paths. ImageMagick, LibRaw and PDF.js load on demand.

## Live preview

Choose or drop a file to open the first new item. In a batch, use Preview beside any other file. Original shows the decoded source with the chosen RAW, PDF or SVG import settings. Preview applies output dimensions, effects, transparency handling and encoding. Switch PDF pages in the preview bar. Zoom and drag to inspect the image. RAW brightness shows an approximate change during dragging and is replaced by the developed result.

Large previews use a 1,600 px maximum edge before encoding. Only unscaled image previews show encoded byte counts. Convert uses the requested dimensions and verifies the finished files. Some RAW files take several seconds to develop on the device. Clear all releases the working preview.

## Input and output

| Files | Operation |
| --- | --- |
| JPEG, PNG, WebP, GIF, BMP | Browser image decoding, first frame only |
| HEIC, HEIF, AVIF, TIFF, PSD, JPEG XL, JPEG 2000, TGA, QOI, DDS, PCX, ICO, binary PPM/PGM/PAM | ImageMagick WebAssembly, first image or composite only |
| Camera RAW | LibRaw development in 8-bit sRGB. CR2, NEF and ARW tested with real samples. Other RAW extensions trigger a decoder check. Camera, compression and sensor layout determine support. |
| SVG | Self-contained static SVG, rasterized at 1× to 8×. Avoid external assets, scripts, animation, DTDs and foreign content. |
| PDF | Unlocked PDF rendered by PDF.js. Specify pages in order, such as 3,1-2. Use a lower DPI for large pages. |

Destinations are PNG, JPEG, WebP where the browser supports encoding, AVIF, JPEG XL, JPEG 2000, TIFF, GIF, BMP, ICO, TGA, QOI, PPM, PGM, PAM, PCX and single-image PDF. PDF inputs require an image destination. For combining multiple images, use [Image to PDF](https://photozonegraphy.com/tools/converter/img2pdf).

JPEG, GIF, BMP, PPM, PGM and PCX flatten transparent areas over the matte. PGM converts to gray, GIF reduces color count and ICO fits the design inside a square. Other exports may be lossy. Output uses an 8-bit canvas pipeline. Original metadata, embedded profiles, editable layers, vector geometry, animation, searchable text, HDR and sensor data are not preserved. A camera development can look different from the in-camera JPEG.

## Processing and verification

- src/core.js provides input classification, binary signatures, size limits, resize geometry and page selection.
- src/worker.js loads ImageMagick in a dedicated worker. Images have an explicit decoder and frame limit. LibRaw runs in its own worker per file.
- src/app.js manages mixed queues, page rendering, transformations, output checks, previews and ZIP. Browser codecs must return the requested MIME type. The application checks signatures and reopens the bytes to check image dimensions. PDF output must reopen with one page of the intended size. The preview is downsampled. These checks cannot prove pixel fidelity.
- Source images and settings stay in memory. Changing the queue or settings discards previous results. Download outputs before making changes. The website's Save to Cloud action sends a chosen file to PhotoZone Cloud, subject to account and format restrictions.
- Up to 24 inputs, 120 MB each and 300 MB total. SVG is limited to 10 MB. Raster stages are limited to 40 MP and 16,384 px per side. Up to 100 output attempts, 350 MB of results and 250 MB per ZIP. Device memory and codec limits may be lower. Cancel interrupts workers and PDF rendering. Some browser operations finish before cancellation takes effect.

## Tests

Run `node --test image-converter/tests/core.cjs` for signature, selection and geometry checks. For integration testing, make playwright-core available to Node, install Chrome, start the local server and run `node image-converter/tests/browser.cjs`. The browser test generates a transparent SVG, converts it to every destination, verifies download headers and the PCX plane count, converts the results back to PNG and checks reversed page order on a generated two-page PDF.

Manual release checks should include a camera file, a HEIC photo, a transparency chart and intentionally mislabeled data. During development, sample files came from [rawpy tests](https://github.com/letmaik/rawpy/tree/main/test), [LibRaw-Wasm](https://github.com/ybouane/LibRaw-Wasm) and [libheif examples](https://github.com/strukturag/libheif/tree/master/examples). Those samples are excluded from this distribution.

## Licensing

PhotoZone application code uses the MIT license. See [third-party notices](THIRD_PARTY_NOTICES.md) and the vendor directories for the separate terms and source links of the bundled software.
