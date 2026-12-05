# PhotoZone Graphy Image to PDF

Open `index.html` locally, or serve the directory on a static web host. All editing and PDF generation run in the browser. Inputs stay in memory. You can optionally retain the latest PDF or ZIP in browser storage for six hours. Expired copies are discarded when the tab is active or next opened. Uncheck the option to clear the stored copy. The standalone version runs offline. The PhotoZone website also loads its usual site services and offers signed-in users an explicit Save to Cloud action.

## Embed

Place this tag in the body where the converter should appear, after publishing this folder at the URL below. It opens the standalone workspace in a titled frame. The PhotoZone website integration uses the same script with the workspace already present in HTML.

```html
<script defer src="https://opensource.photozonegraphy.com/image-to-pdf/img2pdf-source.js"></script>
```

## Editing and export

Add JPG, PNG, WebP, GIF or BMP images. Animated inputs become a single still page. The grid shows 24 images per page. Use Edit to draw a crop, rotate, change width, invert colours, apply grayscale, black and white or sepia, and add a text or logo watermark. A selected crop is applied before the next rotation. Width preserves aspect ratio. Input images and resized output are limited to 40 megapixels each. Changes apply to one image. Reset restores its original pixels and Cancel discards pending edits.

Choose PDF page size, margins, background and JPEG quality. Fit to image follows each image’s shape. Fixed paper sizes use the selected orientation. Download one combined PDF or a ZIP of individual PDFs. Available device memory limits the batch size.

## Maintenance

Edit the interface in `index.html`, styles in `img2pdf.css`, PDF generation in `src/img2pdf-core.js` and editor behaviour in `src/editor.js`. Run `node build.cjs` from this directory after changing JavaScript. Commit the rebuilt `img2pdf-source.js` with its sources. When changing HTML, update the matching website template as well. See LICENSE and THIRD_PARTY_NOTICES.md for licensing.

## Local server and package

Run `npm start` in this folder and open the printed address. Use `npm test` for page layout checks or `npm pack --dry-run` to inspect the package before publishing.
The navigation and footer are plain HTML in index.html. Edit the links and brand text, or remove the visible footer. Preserve the applicable license notices in your distribution.
