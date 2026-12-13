# PhotoZone Graphy Image to PDF

Open `index.html` locally, or serve the directory on a static web host. All editing and PDF generation run in the browser. Inputs stay in memory unless you explicitly save an editing session on this device. You can optionally retain the latest PDF or ZIP in browser storage for six hours. Expired copies are discarded when the tab is active or next opened. Uncheck the option to clear the stored copy. The standalone version runs offline. The PhotoZone website also loads its usual site services and offers signed-in users an explicit Save to Cloud action.

## Embed

Place this tag in the body where the converter should appear, after publishing this folder at the URL below. It opens the standalone workspace in a titled frame. The PhotoZone website integration uses the same script with the workspace already present in HTML.

```html
<script defer src="https://opensource.photozonegraphy.com/image-to-pdf/img2pdf-source.js"></script>
```

## Editing and export

Add JPG, PNG, WebP, GIF or BMP images. Animated inputs become a single still page. The grid shows 24 images per page. Use Edit to draw a crop, rotate, change width, invert colours, apply grayscale, black and white or sepia, and add a text or logo watermark. A selected crop is applied before the next rotation. Width preserves aspect ratio. Input images and resized output are limited to 40 megapixels each. Apply edits to one image or the whole queue. Each page has one undo and redo step for its latest applied edit. History is cleared on session restore. Reset restores its original pixels and Cancel discards pending edits.

Choose PDF page size, margins, background and JPEG quality. Fit to image follows each image’s shape. Fixed paper sizes use the selected orientation. Download one combined PDF or a ZIP of individual PDFs. Available device memory limits the batch size.

## Print preview and effects

Use Print preview to inspect the combined document before export. Select 2, 4, 6 or 9 photos per sheet and adjust gaps, margins, frames and page numbers. Multi-image layouts switch from Fit to A4. Auto orientation uses the first photo on each sheet. ZIP always exports one PDF per image. Title, author and subject are optional and travel with the PDF.

The browser API exposes `PhotoZonePDF.sheetLayout(items, options)` for one sheet. It returns page dimensions and image boxes in millimetres. Combined exports accept `perSheet`, `gap`, `numbers`, `border` (hex), `title`, `author`, `subject`, `orientation` (portrait, landscape or auto), `customWidth` and `customHeight` for custom paper, and `dpi` for fit mode. Changing print DPI sets the physical size without adding pixels.

Select a filter thumbnail, then adjust strength, saturation, temperature and vignette. Clean scan and black and white include a threshold control. Use a centered crop preset or draw a custom selection. The live preview reflects applied geometry, effects and watermarks before PDF compression.

## Maintenance

Edit the interface in `index.html`, styles in `img2pdf.css`, PDF generation in `src/img2pdf-core.js` and editor behaviour in `src/editor.js`. Change pixel effects in `src/effects.js` and print layout controls in `src/sheets.js`. Run `node build.cjs` from this directory after changing JavaScript. Commit the rebuilt `img2pdf-source.js` with its sources. When changing HTML, update the matching website template as well. See LICENSE and THIRD_PARTY_NOTICES.md for licensing.

## Local server and package

Run `npm start` in this folder and open the printed address. Use `npm test` for page layout checks or `npm pack --dry-run` to inspect the package before publishing.
The navigation and footer are plain HTML in index.html. Edit the links and brand text, or remove the visible footer. Preserve the applicable license notices in your distribution.

## Editing
Open Edit on a page. The source canvas lets you drag a crop. Live preview shows the cropped, rotated, resized and filtered output including the watermark. Fit scales the display to the panel. Choose 100% and scroll to inspect individual output pixels. Leave output width empty to keep cropped resolution. A wider export can upscale an image but cannot recover missing detail.

Apply Changes edits the current image. Apply changes to all images uses these settings on every page in order. A crop is relative to each page and a specified width preserves each page's cropped aspect ratio. Reset to Original followed by Apply to all starts every page from its original pixels. Cancel discards pending changes.

Text and logo watermarks support position, size, margins and opacity. For a logo with a flat background, choose its background colour and increase tolerance gradually. Removal starts at the outside edges and preserves disconnected areas of the same colour. This local colour operation works best on flat backgrounds. Background removal supports logos up to eight megapixels.

## PDF quality
JPEG uses the quality slider for both combined PDFs and individual PDFs in ZIP exports. Lossless PNG preserves the edited pixels and can produce larger files. PDF page size, margins and orientation control placement on the page. The edit preview shows pixels before PDF encoding.

## Device storage
Expand Save an editing session on this device. Save session keeps original files, applied edits, page order, filename options and PDF settings in browser storage for six hours from the last save. Pending dialog edits must be applied first. Restore or delete the session in the same browser and on the same website. Unavailable storage or a full browser quota may prevent saving. Expired sessions are removed when the page opens or is active. The separate latest-export checkbox keeps a completed PDF or ZIP. Neither cache requires an account.


