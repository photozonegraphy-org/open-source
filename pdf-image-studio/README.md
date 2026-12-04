# PhotoZone Open Source Studio

A self-hosted PDF and image editor with three switchable layouts. This is the first implementation. Browser, output-quality and accessibility testing are pending.

## Start here

- **Customize the interface** using the [branding and layout guide](readme/customization.md).
- **Upload the source** using the [GitHub instructions and commit message](readme/upload.md).
- **Reuse the editor engine** using the [browser API example](readme/engine.md).
- **Review bundled components** in [Third-party notices](THIRD_PARTY_NOTICES.md).

## Using the editor

1. Choose **Add files**, or drop files on the page. For each PDF, choose a page range and rendering resolution. Enter the password if the document requires one. Images and PDF pages can share one queue.
2. Select a page and adjust it in **Page settings**. Crop uses percentages measured from the original edges. Rotate, mirror, grayscale and invert can be combined. A longest-edge limit reduces dimensions proportionally. **Reset this page** restores the original settings.
3. Choose JPEG, WebP or PNG. Quality affects JPEG and WebP. **Use this format & quality for all** copies just those two choices to the entire queue. Crop, dimensions and color adjustments remain specific to each page.
4. Move pages with **Earlier** and **Later**. Enter an output filename, choose an output and select **Download**.

| Output | Contents |
| --- | --- |
| Selected image | One edited page, encoded in its selected format. PNG and WebP support transparent pixels. JPEG uses white behind transparent pixels. |
| All images (.zip) | One file per page with its own format and quality. Number prefixes preserve queue order and distinguish duplicate source names. |
| Combined PDF | One raster page per queue entry, using that entry’s quality for JPEG encoding. PDF input uses the import DPI for physical dimensions. Standalone images use 96 DPI. |

## Hosting

Place pdf-image-studio/ and shared/ side by side on a static web server and open its URL. Preserve subdirectories. Serve JavaScript modules with a JavaScript MIME type and WebAssembly as `application/wasm`. For local hosting with Python installed, run `py -m http.server 8000 --bind 127.0.0.1` from the parent folder containing both directories on Windows, then open `http://127.0.0.1:8000/pdf-image-studio/`. On macOS or Linux use `python3` in place of `py`.

The application uses browser modules and a PDF worker, so it needs an HTTP(S) origin. The distribution includes its libraries, PDF character maps, fallback PDF fonts and decoders. A local server can serve those files while disconnected from the internet. The UI itself uses installed system fonts. There is no build step, remote conversion service, analytics integration or account requirement in the source.

## Processing limits

The queue holds references to sources and edit settings. The renderer uses a bounded preview and processes batch pages sequentially. PDF documents, image decoding and the completed download still consume memory. The default output limit is 16 megapixels per page, 200 queue entries and a 160 MB encoded-input budget for a batch. These are application limits, not guarantees about browser memory. Reduce DPI, trim the page range, resize, or split large jobs. Importing a large standalone image still requires an initial browser decode.

PDF export rasterizes the visible page. Searchable text, editable forms, links, digital signatures, layers and original metadata are not carried into the new PDF. Animated images contribute a still frame. Color conversion and lossy compression can change appearance. Quality is an encoder setting, not a target file size. A complex PDF may render differently across browsers. A reload clears the queue and edits.

Original application code is distributed under the [MIT license](LICENSE). Bundled components retain their individual licenses.

The optional footer is documented in the [shared signature guide](../shared/branding/README.md).
