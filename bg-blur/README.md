# Background Blur

[Standalone editor](https://opensource.photozonegraphy.com/bg-blur/) · [PhotoZone website](https://photozonegraphy.com/tools/bg-blur)

Blur selected regions of a photo with an editable mask. Choose on-device segmentation, draw a focus zone, paint by hand or import a mask. Both editions use the same image processing code.

## Run locally

Keep bg-blur and bg-remover side by side in a copy of this repository. Include the AI runtime and model files in bg-remover/vendor. With Node.js installed, run the following from the repository root.

```sh
node --test bg-blur/tests/blur.cjs
node bg-blur/bin/serve.mjs
```

Visit http://127.0.0.1:43802/bg-blur/ and use Ctrl+C to stop the loopback server. No build or package install is required. With these files present, editing and AI work offline over local HTTP. Direct file URLs can block workers and model loading.

## Getting started

1. Open, paste or drop a photo. For AI, choose Portrait for people or General for an object. The first run loads about 15–18 MB for the chosen model and ONNX Runtime. Cancel preserves your previous mask.
2. For a manual start, paint blur directly, use Blur all and restore focus, or place an Iris or Tilt-shift zone. On a fresh photo, changing the radius or effect starts with a full-frame blur.
3. In Focus, select the zone shape and click the photo. Use Add another zone for up to eight centers. Radius, angle, stretch and transition apply to every center. The last point is green. Focus controls replace the working mask. Apply brush corrections afterward.
4. In Mask, white represents focus and black receives the full effect. Drag a brush, lasso, rectangle, ellipse or fade. Click polygon vertices and press Enter. Magic wand selects connected pixels. By color matches across the source frame. Use edge refinement for expansion, contraction, feathering or contrast. Full-frame mask export is compatible with the background remover.
5. Under Blur, choose Gaussian, box, bokeh, motion, radial spin, zoom, spiral, cross streaks, frosted glass, mosaic, soft glow or diffusion. Adjust radius and mix independently. Bokeh uses shaped sampling and extra weight above a brightness threshold. Higher sample counts take longer.
6. Color adjustments can affect the sharp layer, blur layer or both. Choose a crop, rotate or flip, then export. The main download contains the composite. The blur layer export omits the sharp overlay. Guides are excluded. JPG fills transparency with white.
7. Use C to compare, Shift-drag to pan, + and − to zoom, [ and ] to resize the brush, Alt to restore and Escape to cancel a crop or path. Ctrl or Command with Z, Shift+Z and S invokes undo, redo and download.

## Implementation and limits

- src/effects.js exposes PZBlur in a browser and CommonJS for tests. effect takes RGBA bytes, width, height, settings and an optional byte mask. The Gaussian approximation uses three separable box passes. Edge protection weights samples by unfocused coverage. Fully protected neighborhoods fall back to source color. The effect is a simulation and cannot reconstruct hidden detail.
- src/mask.js contains connected-color selection, erosion, dilation, smoothing and trim bounds. src/render.js maps source coordinates to rotated and cropped canvas coordinates. src/app.js manages mask history, photo input, AI and export. These components are adapted from PhotoZone Graphy's MIT-licensed background remover.
- The blur worker computes a reusable effect layer. Editing uses a working frame up to 1,440 pixels on its longest edge. The default output composites sharp original pixels and a scaled blur layer in strips. A larger export cannot add mask detail. Input is capped at 64 MiB, 32 MP and 16,384 pixels per side. Animated input produces a still. High-resolution export or fine sampling may take time on low-memory devices.
- Use a current browser with Canvas 2D, createImageBitmap, CSS nesting and Web Workers. AI additionally requires WebAssembly SIMD. The effect engine has a synchronous fallback if a worker cannot start. WebP encoding and clipboard support depend on the browser.

## Privacy and deployment

Editing runs in memory. Recent AI masks retain up to six source files until cleared or reloaded. Undo holds up to 30 edits. Manual editing needs no model download. The shared worker adapter is loaded from ../bg-remover/src/ai.js. Only invoking AI requests its runtime and selected weights. The standalone editor has no analytics or upload service. The website uses PhotoZone navigation and analytics and offers an explicit Save to Cloud action for the rendered file.

Host the two directories together. Serve .wasm as application/wasm and .onnx as binary. Permit CORS for assets used across the website and open-source domains. Allow blob workers and WebAssembly in any applicable content policy. Retain the [editor license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).

## Further reading

- [Adobe Blur Gallery](https://helpx.adobe.com/photoshop/desktop/effects-filters/blur-sharpen-filters/use-blur-gallery-depth-of-field-effects.html) describes the photographic concepts behind iris focus, tilt-shift and highlight controls.
- [Adobe Lightroom lens blur](https://helpx.adobe.com/lightroom/web/edit-photos/apply-effects/apply-lens-blur.html) illustrates refining focus with brush tools.
- [MDN Canvas filter compatibility](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/filter) explains why brush and effect rendering use pixel processing instead of relying on Canvas filter strings.
