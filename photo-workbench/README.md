# PhotoZone Photo Workbench

[Website edition](https://photozonegraphy.com/tools/photo-workbench) · [Standalone editor](https://opensource.photozonegraphy.com/photo-workbench/) · [Tool index](llms.txt)

![Lake crop in Photo Workbench](preview.png)

## Prepare a photo

1. Open, paste or drop one still JPEG, PNG or WebP. Examples include a sample crop. Your own image opens at its full dimensions.
2. Drag a crop box, move it from inside or resize a corner. You can also set a ratio or enter coordinates. **Apply edit** keeps the operation in the current session. Switching tools discards the uncommitted preview.
3. Choose **Resize** and set the dimensions. Keep proportions linked for a natural result. Use the history buttons, Undo or Redo to revisit applied stages. Before shows the image just before the active operation. Compare splits that image against the preview.
4. Search for a tool. Set a brush size before drawing. Brush settings affect all strokes in the pending operation. Apply to keep them before changing settings. Click the photo to position graphics, place text or sample a source color.
5. Choose **Compress** or **Export photo**. Both open the same output controls and export includes the current preview. JPEG uses a white background. PNG and WebP preserve transparency when available. The target size in KiB applies only to JPEG and WebP. The browser tries different quality levels under the chosen maximum. If the lowest quality still exceeds the target, decrease the dimensions or increase the limit.
6. Save a copy before leaving. Edits are in tab memory. The editor stores up to 50 applied steps. Photos are processed locally. The website edition includes PhotoZone navigation and analytics. Save to Cloud sends the rendered output to your PhotoZone account only on request.

## AI and fonts

Use the general model for objects or the portrait model for people. Click **Run on device** to request the model and runtime. The editor reuses the subject mask across AI tools until the next committed edit. Check the result before applying, especially around hair and transparent objects. Segmentation is an estimate. The font picker loads selected families from the PhotoZone open-source repository on demand.

## Limits

Still images up to 40 MiB, 10,000 pixels per side and 24 MP. The preview uses a long edge of at most 1,050 pixels. Exports replay operations at the requested dimensions using an 8-bit canvas. Fine texture, edges, grain, blur, brush strokes and text can differ from the preview. Color profiles and original metadata are not preserved. Large photos or many effects can exceed device memory. Browser font coverage and image encoders vary.

## Development

Serve the repository root over HTTP and visit `/photo-workbench/`. The editor uses the shared decoder, stylesheet, font files, example photographs and AI runtime in sibling directories. See [dependency notices](THIRD_PARTY_NOTICES.md).

- [engine.js](engine.js) lists tool definitions, defaults and dimensions. [render.js](render.js) applies the operations. [app.js](app.js) handles controls, file I/O and model orchestration.
- Run `node engine.test.cjs` for registry and sizing tests. Run `node browser.cjs` with Playwright Core and Chrome installed. Set `CHROME_CHANNEL=msedge` for Edge. To include the website edition, set `PO_SITE` to its HTML file path. The browser suite intercepts requests locally and stubs the site shell. It does not contact the Cloud service. Set `PO_OUT` to an existing folder for sample exports.

Code is [MIT licensed](LICENSE).

## Tool index

- **Essentials** — Crop, Resize, Compress, Rotate, Flip, Straighten, Skew, Round corners, Ellipse cutout, Canvas padding
- **Light** — Exposure, Brightness, Contrast, Shadows, Highlights, Whites, Blacks, Gamma, Fade, Levels
- **Color** — Warmth, Tint, Saturation, Vibrance, Hue shift, Channel balance, Split tone, Replace color, Color splash, Monochrome mixer
- **Detail** — Sharpen, Clarity, Film grain, Gaussian blur, Motion blur, Zoom blur, Tilt shift, Pixelate, Surface smoothing, High pass
- **Lens** — Vignette, Graduated filter, Lens flare, Chromatic shift, Barrel distortion, Swirl, Ripple, Mirror symmetry, Kaleidoscope, Highlight bloom
- **Effects** — Sepia, Negative, Solarize, Posterize, Threshold, Duotone, Halftone, Pencil sketch, Emboss, Glitch
- **AI & auto** — AI cutout, AI background color, AI background blur, AI subject color, AI subject light, AI outline, Auto levels, Auto white balance, Auto contrast, Auto exposure
- **Brushes** — Paint, Highlighter, Blur brush, Dodge, Burn, Erase, Mosaic brush, Desaturate brush, Sharpen brush, Color tint brush
- **Text & graphics** — Text, Caption bar, Tiled watermark, Logo overlay, Arrow, Line, Rectangle, Circle outline, Number badge, Speech bubble
- **Frames** — Inside border, Double keyline, Instant print, Film strip, Floor reflection, Drop shadow, Blurred fit, Tile grid, Perforated edge, Torn paper
