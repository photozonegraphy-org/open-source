# Browser engine

`src/engine.js` is a browser ES module independent of the interface. Import it from a page served over HTTP(S). Keep the sibling `vendor/` directory in place. The engine loads the PDF and ZIP libraries on demand.

```js
import config from "./config.js";
import { openPdf, defaultEdits, encode } from "./src/engine.js";

// file is a PDF File from an input or a drop event.
export async function firstPageAsPng(file) {
  const doc = await openPdf(file);
  try {
    const page = await doc.getPage(1);
    const dpi = 144;
    const view = page.getViewport({ scale: dpi / 72 });
    const item = {
      doc, number: 1, dpi, label: "page-1",
      width: Math.max(1, Math.round(view.width)),
      height: Math.max(1, Math.round(view.height)),
      edits: { ...defaultEdits(config), format: "image/png" }
    };
    return await encode(item, config.maxPixels);
  } finally {
    await doc.destroy();
  }
}
```

| Function | Behavior |
| --- | --- |
| `openPdf(file, askPassword?)` | Opens a PDF.js document. The optional asynchronous callback receives an incorrect-password flag and returns a password or null to cancel. Destroy the document when finished. |
| `pageNumbers(text, total, capacity)` | Parses page numbers and ascending ranges, preserves requested order and removes duplicates. Blank input selects all pages. |
| `defaultEdits(config)` | Creates independent settings for one queue entry. |
| `geometry(item)` | Computes cropped and rotated output dimensions before preview scaling. |
| `render(item, options)` | Returns an edited canvas. Supply optional previewEdge, maxPixels and white values. Call release(canvas) after use. |
| `encode(item, maxPixels, format?)` | Returns an encoded image Blob. |
| `batch(items, mode, config, progress?)` | Returns a ZIP or PDF Blob. Use mode "zip" or "pdf". Progress receives the current page and total. |

For an image entry supply its File as `file`, its decoded pixel `width` and `height`, a `label` and independent `edits`. Supply validated settings as the controller does. The engine requires a modern browser with Canvas 2D, createImageBitmap, Blob, ES modules and PDF.js worker support.
