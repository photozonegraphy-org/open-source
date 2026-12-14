# Median Stacking (Tourist Remover)

[Standalone editor](https://opensource.photozonegraphy.com/median-stacking/) · [Website edition](https://photozonegraphy.com/tools/median-stacking) · [Source](https://github.com/photozonegraphy-org/open-source/tree/main/median-stacking)

Recover a stationary background from a sequence of stills. The browser processes the photos locally. The standalone editor has no account or analytics dependency. Shared site services and optional Cloud saving are available on the website. A Cloud save sends the rendered export when requested.

## Photograph the scene

Keep the camera in one position with consistent focus and exposure. Aim for 5–15 shots as people move. The median works best when each background pixel is clear in more than half the usable frames. A stationary object can remain undetected. Two frames can produce a double exposure. Moving foliage, water, camera parallax and changing shadows need particular care.

1. Open matching photos or drop a sequence. Shift-drop appends frames. Use the thumbnail strip to inspect the sources. The first frame is the alignment reference.
2. Inspect static edges with **Overlay reference**. Auto-align estimates translation using a multiscale search on image gradients, a capped difference cost and local subpixel refinement. Brightness matching estimates a median luminance offset on overlapping areas. Results are estimates from reduced images. Rotation and scale are manual. Changing reference clears transforms. Rerun alignment as needed.
3. Compare recorded samples. Median uses independent channel medians. Closest frame chooses an actual sample near the median. Clean mean averages values within the agreement threshold, falling back to the median if none qualify. Average blends motion. Percentile selects a channel rank. Lighten and Darken choose by brightness.
4. Optionally run **AI**. MODNet finds portrait foreground. U²-Netp finds prominent objects. Both can miss people or select scenery. Inspect each mask and adjust threshold and margin. Margin is a square expansion in model pixels. AI runs in a worker on this device. It excludes samples and does not generate replacement pixels.
5. In **Brush**, choose a clear frame and paint Use to copy its pixels directly. Exclude rejects a sample in that frame. Erase removes manual edits in the brushed area. Strokes use aligned canvas coordinates. Check them again after realignment.
6. Review the diagnostics and export a full-resolution PNG, JPEG or WebP. Crop uses the shared rectangular area of translated frames. Camera rotation or scale disables this crop. JPEG uses a solid background. Canvas export omits original metadata. Download a CSV report to record individual frame settings.

## Reading diagnostics

Motion shows color differences among usable samples. Coverage shows the fraction of available samples in green, weak agreement in amber and no usable samples in red. A position is weak when fewer than two samples remain or at most half agree with the statistical target. An explicit Use stroke overrides this check. If every usable source is rejected, the editor falls back to the first nontransparent sample unless transparent holes are enabled. Neither map can identify scenery hidden in every shot. Try [Content-Aware Fill](../content-aware-fill/) for a missing area.

## Operation and limits

Use 2–24 files, the same dimensions after orientation, up to 50 MB per file, 16–8192 pixels per side, 24 MP each and 144 MP total. Supported stills include JPEG, PNG, WebP and AVIF when the browser can decode them. Memory-constrained devices may need fewer frames. Previews and diagnostic maps use at most 1280 pixels on the long edge and about 1 MP. Full export decodes the originals and processes horizontal strips. Fine edges and threshold decisions can vary at full resolution. Reloading clears the session.

From the repository root run `node median-stacking/bin/serve.mjs` and visit [the local editor](http://127.0.0.1:43823/). Keep the sibling content-aware-fill photos for the demo and bg-remover runtime and models for optional AI. Use HTTPS or localhost, a modern browser with OffscreenCanvas, Web Workers, WebAssembly for AI, and a policy allowing blob workers. Public assets need CORS for the website edition. The demo loads two images and constructs a five-frame simulated sequence in memory. AI downloads about 15–18 MB on first use.

Run `node --test median-stacking/tests/engine.cjs`. With the local server running, Chrome installed and playwright-core resolvable by Node, run `node median-stacking/tests/browser.cjs` from the repository root. Set STACK_SITE=1 to include the sibling website page with stubbed shared services.

## Further reading

- [Adobe image stacks](https://helpx.adobe.com/photoshop/desktop/create-manage-layers/create-layer-compositions/create-and-process-image-stacks.html) describes median removal and mean noise reduction.
- [scikit-image registration](https://scikit-image.org/docs/stable/auto_examples/registration/plot_register_translation.html) illustrates translation and subpixel shifts with another approach.
- [MODNet](https://github.com/ZHKKKe/MODNet) and [U²-Net](https://github.com/xuebinqin/U-2-Net) describe the foreground models.

Original code is MIT licensed. See [third-party notices](THIRD_PARTY_NOTICES.md).
