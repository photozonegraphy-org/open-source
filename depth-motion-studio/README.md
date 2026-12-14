# PhotoZone Depth Motion Studio

[Standalone editor](https://opensource.photozonegraphy.com/depth-motion-studio/) · [Website](https://photozonegraphy.com/tools/depth-motion-studio)

Animate a single photograph in a browser. Keep the original file. Projects store a flattened working copy, edited depth and settings. They do not retain edit history, original metadata or sensor permission.

## Try it

1. Start with Moraine Lake. Its supplied grayscale map was computed with Depth Anything V2 Small. The example does not download a model.
2. Open a JPEG, PNG or WebP up to 50 MB and 64 MP. Working copies are limited to 1920 px on the long edge. Very narrow images are rejected. Alpha is flattened on black.
3. The starter map is a vertical gradient. Choose **Depth → Run AI**, import an aligned grayscale map or use Paint. White is near, black is far. For portraits, run scene depth first, then try MODNet with Lift subject. The models estimate relative depth or subject masks. They do not measure physical distance.
4. Use Overlay to inspect boundaries, then Paint to correct them. Sample picks a gray value. Restore paints from the last generated or imported map. A reopened project uses its saved depth as the restore point. Undo and redo retain 12 map changes.
5. In Camera, choose a path and aspect ratio. Frame the subject with horizontal and vertical offsets when cropping. Reduce travel for fine details, reflections and hair. Still plus pointer response makes an interactive card. Try a moving path for animations.
6. Save a JSON project for later, download the depth or current frame as PNG, or render a loop. The website can also send PNG or GIF to PhotoZone Cloud when explicitly requested.

## Rendering

The renderer separates the depth map into 2 to 20 planes. At each plane, a bounded flood from boundary samples extends background colors under nearer pixels. Near and far layers translate and scale relative to a stationary depth. This is an approximation. Objects can reveal smears, steps or missing detail with extreme travel. Auto-crop reserves extra space around the frame.

Preview layers use up to 1280 px on the long edge. Output layers are sized for the target crop within working resolution. Edge pixels may differ. Exports sample the timeline at i / frameCount without repeating the end frame. Pointer and tilt are excluded from video and GIF. The PNG frame can include interactive movement.

- [MP4 and WebM](https://mediabunny.dev/guide/supported-formats-and-codecs) need WebCodecs encoding support for H.264 or VP9/VP8 respectively. Output runs from 1 to 15 seconds, up to 30 fps and 1920 px on the long edge. Smaller photos can be upscaled.
- GIF uses a shared first-frame palette of 64 to 256 colors, up to 720 px and 20 fps. Use video for smooth gradients.
- Interactive HTML embeds both image layers, parameters and the renderer. It runs standalone or as a full-bleed background in an iframe. Keep the pause button accessible. The player respects reduced motion on startup. For a dedicated interactive background, serve the file from your origin and allow scripts. [Device orientation](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission) may require HTTPS, gyroscope and accelerometer permissions and a button press. Pointer movement works independently.

```html
<iframe src="depth-motion.html" title="Animated landscape" allow="accelerometer; gyroscope" style="width:100%;aspect-ratio:16/9;border:0"></iframe>
```

## Run and test

Run `node depth-motion-studio/bin/serve.mjs` at the repository root, then visit http://127.0.0.1:43826/. Use a recent desktop Chrome for full functionality. With playwright-core and Chrome available, run `node depth-motion-studio/tests/browser.cjs` against that server. Set DM_AI=1 to run model inference. DM_SITE=1 also exercises the sibling PhotoZone_Live page with intercepted asset requests and simulated site services.

Host the directory together with the existing sibling bg-remover/vendor models and content-aware-fill/vendor ONNX Runtime Web files. Enable cross-origin reads from the website for JS, MJS, WOFF2, images, WASM and ONNX. Serve modules as JavaScript and WASM as application/wasm. Allow blob workers, WASM and data images. Local processing uses no inference API. Model and runtime downloads can be cached. The website edition includes the site's usual services. Project and HTML files embed the working image. Treat them as private if the photo is private.

See [third-party materials](THIRD_PARTY_NOTICES.md) for models, source links and licensing.
