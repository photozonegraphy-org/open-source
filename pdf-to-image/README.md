# PhotoZone Graphy PDF to Image

A self-hosted browser workspace for converting PDF pages to JPG, PNG and WebP. Filter, sort, preview and select results across a paginated grid or list. Download individual images or a ZIP. The package includes the browser engine, PDF worker, fonts, character maps, decoders and ZIP library used by this edition.

## Run locally

For the current source, run `npm start` in this directory using Node.js 22 or newer. Open the loopback URL printed by the server. The published 1.0.0 package contains the previous interface and can be launched with

    npx --yes --package=@photozonegraphy/pdf-to-image@1.0.0 photozone-pdf-to-image

Open the local address printed in the terminal (normally http://127.0.0.1:4173/). Press Ctrl+C to stop. To install a persistent copy in a local project:

    npm install @photozonegraphy/pdf-to-image@1.0.0
    npx photozone-pdf-to-image --port 4180

From an extracted source directory, run npm start directly. Before registry publication, install the supplied .tgz by passing its full path to npm install. No build or runtime dependency installation is needed for the extracted source. Downloading from npm requires an internet connection; the installed application serves all processing assets locally. A modern desktop browser is recommended.

## Customize a self-hosted copy

Copy the package directory to a folder you own before editing, so npm updates cannot overwrite your branding. For example, in PowerShell:

    Copy-Item -Recurse node_modules/@photozonegraphy/pdf-to-image my-converter
    cd my-converter
    npm start

Edit config.js and refresh the page. Defaults apply across all three layouts.

| Setting | Effect |
| --- | --- |
| name, home | Navbar brand, browser tab title and brand link |
| logo | Local image path, e.g. ./assets/my-logo.png. Use an empty string for text only. |
| navigation | Navbar links specified with label and href |
| footerText, footerLinks | Footer credit and resource links |
| showNavbar, showFooter | Show or hide either component |
| defaultLayout | workspace (Workbench), gallery (Darkroom), compact (horizontal controls) |
| accent | Brand and primary-action color. Use a dark color for readable white text. |

The Layout selector preserves the current queue and outputs. At phone widths the layouts stack. Use assets/workspace.css for workspace controls and assets/shell.css for the header, footer and layout variants. To self-host on a static server, upload the whole folder together and open index.html over HTTP(S). Serve .js and .mjs as JavaScript and .wasm as application/wasm. No Cloud account or analytics installation is required.

## Conversion and storage

Add up to five PDFs of up to 100 MB each. Set DPI (72–300), image format, quality, filename and page ranges. Choose all, odd, even or custom pages. The range applies to each PDF. Select a document to preview its pages. Passwords for encrypted PDFs are held in memory only. The gallery shows 24 results per page. Originals remain local; the optional six-hour cache stores output images and thumbnails in IndexedDB. Expired entries are removed on a subsequent visit or during an active session. Clear results removes their cached copies. Saved presets use browser local storage. This edition offers local downloads, with no PhotoZone account or Cloud backend integration.

Pages default to white. PNG and WebP can preserve transparency where the document has no painted background. DPI controls raster dimensions. The browser encoder may write different resolution metadata. Text selection and PDF interactivity are lost in the export. Large pages consume memory, and batches are subject to browser storage and memory limits. ZIP selections are limited to 256 MiB of encoded images. Use smaller ranges or lower DPI for large documents.

## Website integration

The hosted page loads assets/workspace.css and src/app.js from this folder. The data-hosted attribute enables the account check and explicit Cloud save adapter. Standalone deployments use index.html and local files. Keep the module paths, vendor files and fonts together. The site and standalone editions retain separate browser cache and preset keys.

## Browser API

The optional fifth argument of renderPage accepts { rotation, edge, transparent }. Rotation adds 0, 90, 180 or 270 degrees clockwise to the native PDF rotation. A positive integer edge sets the longest side in pixels, overriding DPI scaling. The limit is 32 million pixels and 16,384 pixels per side. Use pageGeometry(page, dpi, options) to inspect dimensions. openPdf(file, password) accepts an optional password. Destroy opened documents after use.

When serving the package as static files, import its ES module directly. For a plain-browser integration, preserve the directory relationship between src/ and vendor/. Bundlers that move the module must also serve its relative vendor assets.

    import { openPdf, pageNumbers, renderPage } from "./src/engine.js";

    export async function firstPage(file) {
      const doc = await openPdf(file);
      try {
        const [number] = pageNumbers("1", doc.numPages);
        const page = await doc.getPage(number);
        const { blob, thumb, w, h } = await renderPage(page, 144, "png", 0.85);
        return { blob, thumb, w, h };
      } finally {
        await doc.destroy();
      }
    }

openPdf takes a PDF File or Blob. renderPage accepts jpeg, png or webp, with quality between 0 and 1 (ignored for PNG). It returns the encoded image, a smaller JPEG thumbnail and the output dimensions. Conversion requires a browser canvas. Node is used by the local launcher and range tests.

## License and source

Original converter code is MIT licensed. Preserve LICENSE and the vendor notices. The PhotoZone Graphy logo is a brand asset; replace it with your own for independent branding. See THIRD_PARTY_NOTICES.md. Run npm test for the page-range checks.

[Source directory](https://github.com/photozonegraphy-org/open-source/tree/main/pdf-to-image) · [Open-source project](https://opensource.photozonegraphy.com/) · [Production converter](https://photozonegraphy.com/tools/converter/pdf2img)
