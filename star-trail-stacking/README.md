# Star Trail Stacking

[Standalone editor](https://opensource.photozonegraphy.com/star-trail-stacking/) · [Website edition](https://photozonegraphy.com/tools/star-trail-stacking) · [Source](https://github.com/photozonegraphy-org/open-source/tree/main/star-trail-stacking)

Build trails from a sequence shot on a stationary camera. This browser editor processes your photographs locally. The standalone page requests its own scripts, font and styles, and generates its 48-exposure night example in the browser. It has no account or analytics dependency. The website edition includes shared site services. Save to Cloud sends the rendered file when requested.

## Capture and edit

1. Use a tripod and fixed focus, exposure, lens and white balance. Keep the gap between exposures short. Moving stars form the trails. Camera motion will double the foreground.
2. Open files or drop them on the editor. Shift-drop appends to a real sequence. Imports are sorted by filename within each batch. Check frame order, scrub or play the sequence, and exclude frames spoiled by stray lights. Select an included reference for comparisons and foreground protection.
3. Start with Lighten. Brightest RGB preserves one measured color using weighted luminance. Comet fades early frames, Reverse comet fades late frames and Both ends emphasizes the middle of the sequence. Average provides a stationary baseline. Screen and Add build intensity. Darken takes channel minima. Comet modes retain an average brightness floor.
4. Optionally add up to 32 matching dark frames taken with the lens covered. The engine averages them and subtracts the scaled result before blending. Use caution with JPEGs and edited files. This operates on decoded channels and is not linear RAW calibration.
5. Use Sky to choose a horizon, a manual brush or optional local AI. The detector uses the selected frame. Automatic chooses preprocessing based on the upper part of the frame. Blue sky emphasizes blue over red, Dark sky boosts luminance contrast, and Natural preserves the input color. AI exposure affects detection only. Rerun after changing profile or input exposure. Inspect teal areas, adjust threshold and softness, then protect buildings, trees and foreground lights. Brush strokes override the base mask. A mask estimated on one frame assumes a fixed camera.
6. Adjust exposure, black point, shadows, contrast, saturation, temperature, sharpness and vignette. The histogram measures the uncropped preview. Gap repair interpolates short breaks along horizontal, vertical and diagonal directions. This can also connect unrelated bright pixels. Leave gap repair off for a pure Lighten composite. Crop by dragging, choosing a ratio or entering original pixel coordinates. All image downloads use the selected crop. Mask PNGs show the full preview area.

## Limits

Use matching JPEG, PNG, WebP or browser-supported AVIF stills, 16–8192 pixels per side, up to 16 MP and 60 MB per file, with up to 600 light frames. Develop RAW consistently before import. Stacking uses 8-bit browser-decoded RGB on black. PNG, JPEG and supported WebP export at original crop resolution. Exports do not preserve camera metadata. On low-memory devices, reduce image dimensions. The worker decodes frames sequentially and retains accumulators. A large full-resolution export may still need several hundred MB of memory. The working preview is capped at 1280 pixels on its long edge and approximately 0.96 MP. Stars, sharpness and gap repair can differ at full resolution.

Replay shows intermediate blends. Playback and replay are previews. Downloads are stills, a mask or a sequence report. Reloading clears edits.

## Local setup

From the repository root run `node star-trail-stacking/bin/serve.mjs` and open [the local editor](http://127.0.0.1:43824/). There is no build step. Use a modern browser with OffscreenCanvas, dedicated workers, WebAssembly and Web Crypto. Serve over HTTPS or localhost. Allow blob workers, CORS for shared public assets and application/wasm for the runtime. Keep the sibling bg-remover/vendor runtime files for optional AI. First use loads roughly 55 MB including the model. The model is checked against its SHA-256 hash. No images are sent to a remote inference service.

## Verification

Run `node --test star-trail-stacking/tests/engine.cjs`. With the local server running and Chrome and playwright-core available, run `node star-trail-stacking/tests/browser.cjs` from the repository root. Set STACK_SITE=1 to test the sibling website HTML with stubbed site services.

Pass two or more naturally ordered matching JPEG or PNG filenames as arguments to the browser test for an independent Lighten comparison. Set STACK_AI=1 with a scene containing a clear sky boundary to run sky inference as well.

Local validation also used 12 separate JPEGs from [javierbyte/startrails](https://github.com/javierbyte/startrails/tree/main/public/sample) and 24 decoded frames of [Twilight and night sky time-lapse](https://www.eso.org/public/videos/p4paranal/) by ESO/S. Guisard. For default Lighten, exported PNG channels were checked against independently computed per-channel maxima across all inputs. Those third-party photographs and video are not bundled. The [StarStaX manual](https://starstax.net/manual/) informed the stacking workflow. Original code is MIT licensed. See [model and asset credits](THIRD_PARTY_NOTICES.md).
