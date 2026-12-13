# Watermark Studio

[Standalone editor](https://opensource.photozonegraphy.com/watermark/) · [Website edition](https://photozonegraphy.com/tools/watermark)

Add text, signatures and logos to photos in a browser. The same renderer drives both editions. PhotoZone Graphy adds optional Save to Cloud for the current result on its main website.

## Local use

Keep the watermark and bg-remover directories together at the repository root, including fonts and vendor files. With Node.js installed, run:

```sh
node watermark/bin/serve.mjs
node --test watermark/tests/editor.cjs
```

Run the test command in another terminal. Visit http://127.0.0.1:43799/watermark/ and press Ctrl+C to stop the loopback server. No package install or build is needed. Local HTTP allows fonts, workers and model files to load offline. Opening the HTML as a file can block these resources.

## Editing workflow

- Drop, paste or choose up to 40 photos. Use the photo selector to crop, rotate or flip each one. Photo color adjustments apply to all files.
- Replace the sample signature with your credit. If you add a logo with the untouched sample text, the logo takes its place. Add up to 10 text and logo layers. Use the layer list to select one, hide, duplicate or bring it to the front. Undo and redo track up to 30 edits. Adding or removing photos clears edit history.
- Add {file}, {number}, {date} or {year} fields to the text and filename. Dates use the device clock at rendering time. Choose a bundled font or open a local font for the current session. The browser synthesizes bold and italic where available.
- Drag the selected layer, nudge with arrows or use Position. Hold Shift while dragging to pan. Pattern spacing and placement are relative to the rendered frame. Test the layout on both horizontal and vertical images.
- For a flat colored background, sample the intended hex value in the color picker and use Remove a color. All matching pixels are affected. AI cleanup runs the sibling background remover's General model on the original logo. It can lose small type. Use Original logo to clear cleanup and insets. For hand edits, open the full background remover, download a cutout and use Replace logo.
- Export the current image, transparent overlay, cleaned PNG logo or a numbered ZIP. The Before view hides watermarks and keeps photo adjustments. Exports use the design regardless of preview zoom or Before. Edits are temporary. Download before reloading.

## Implementation and limits

The editor uses Canvas 2D. src/render.js exposes WMRender in a browser and CommonJS for tests. dimensions calculates the rotated output bounds, layout fits rotated marks, tokens substitutes fields, photo draws the crop and color adjustments, logoPixels handles cleanup and stamp composites each layer. src/app.js handles the editing session, font loading, worker requests and exports. src/fonts.js lists the family IDs and available WOFF2 subsets.

Use a current browser supporting CSS nesting, Canvas 2D, createImageBitmap and FontFace. Filter support, SVG rendering, glyph fallback, WebP encoding and clipboard access depend on the browser. Clipboard access can require a secure context. AI requires WebAssembly SIMD and workers.

Each photo is limited to 64 MiB, 32 megapixels and 16,384 pixels per side. The editor keeps reduced previews and decodes the original again during export. Logo processing uses up to 2,048 pixels per side. SVG logos are rasterized as images and limited to 2 MB. Download sizes are capped at the original cropped size. ZIP generation stops when encoded images exceed 300 MiB. Large batches, dense patterns and high-resolution exports can take time or exceed device memory.

## Privacy and hosting

Manual editing reads local files in the browser. The standalone editor loads its own scripts and selected font subsets, with no remote font API or analytics. The optional AI action requests ONNX Runtime Web, WebAssembly and U²-Netp from the neighboring bg-remover/vendor directory, about 15 MB. No remote inference service receives the photo. The website uses PhotoZone shared services and sends the current output to Cloud only on request.

Publish watermark/ alongside bg-remover/. Serve .woff2 as font/woff2 and .wasm as application/wasm. Allow cross-origin access from the website for fonts and AI files. Permit the worker blob and WebAssembly in your content security policy. See [third-party notices](THIRD_PARTY_NOTICES.md) before redistribution.
