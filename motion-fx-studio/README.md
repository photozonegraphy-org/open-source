# Motion FX Studio

[Watch the six-second demo](./preview.mp4) · [Standalone editor](https://opensource.photozonegraphy.com/motion-fx-studio/) · [PhotoZone Graphy](https://photozonegraphy.com/tools/motion-fx-studio)

A browser animation studio for a single captured pose. The camera and hand overlay update live. Triggering a take freezes the matching input frame, builds a subject mask and animates that frame. Files can be photos, transparent artwork or a selected moment from a browser-decodable video. This version does not apply effects continuously across an entire video or synthesize a moving background.

## Get a clean disappearance

1. Try the included illustrated demo and scrub through the take. No camera or model is needed.
2. Start the camera. Set it on a stable support, pick the selfie mirror setting and keep lighting fixed. Choose **Capture empty scene** and step out during the countdown. For video, seek to an empty frame first and capture it. A solid, transparent or uploaded background is also available under Mask.
3. Return to the shot. Choose **Capture & play** for a one-click AI capture or **Freeze frame** for manual work. If there is no scene capture, the default is a solid midnight background. A captured scene records whatever was visible at that moment.
4. For a gesture, open **Trigger**, enable hand tracking, select a pose and press **Arm gesture**. Show both hands with raised index fingers close together, or try two fingers on one hand, a palm, a pinch or a fist. Keep hands lit and visible. A trigger needs a sustained match. It disarms after capture.
5. For a personal trigger, choose **Learn my sign** and hold a clear pose for the countdown. The studio compares normalized fingertip distances and finger extension to the example, with either hand order. The tolerance control trades strictness for flexibility. One pose is held in memory until forgotten or the page closes. This is a geometric template, not model training or identity recognition. It does not distinguish every orientation or occluded sign.
6. Under **Mask**, inspect the green overlay. Adjust threshold and edge blend, then add or erase with mouse, pen or touch. Brush edits override the automatic mask. Undo stores the last 16 strokes. Recalculating a cutout, starting a new capture or opening the demo resets brush edits.
7. Choose crow flight, feathers, fragments, embers, vortex, sand or echo. Change release direction, paths, scale, wind, darkening and timing. Reverse the transformation or make it return. Space plays or pauses with focus on the page. Left and right arrow keys scrub a frame at 30 fps. Loop repeats the preview.
8. Save the current frame as PNG or record a single silent clip. A transparent background is preserved in PNG. Video uses black in transparent areas. Available MP4 and WebM encoders depend on the browser. Encoding runs in real time. The studio then plays the result silently at an accelerated rate to check decoding and duration before download. Keep the tab visible. If frames drop, try 480p at 24 fps, a smaller flock or VP8. The 16:9 preview is 1280 × 720. At 1080p the input is upscaled and the procedural graphics are drawn at output resolution.

Fast hand motion, overlapping hands, poor lighting, camera movement and changes to exposure can affect the result. The model segments people together. For separate subjects use the eraser. The brush and AI mask use a 480 × 270 working grid. A manual mask can be used without downloading models.

## Implementation and data flow

- `engine.mjs` implements gesture matching, the hold timer, seeded motion and launch-point sampling inside the mask. `render.mjs` draws the original scene and projects jointed wings and flight feathers with perspective, roll and depth. It uses Canvas 2D without a remote renderer.
- `app.mjs` owns the preview, media lifecycle, brush and recording. It reuses a capture for repeated takes. It retains no project history outside the current tab. No microphone is requested. Closing the camera, hiding the tab or leaving releases camera tracks. Accessible camera use requires HTTPS or localhost. Embedding requires camera and fullscreen delegation.
- `tracking.js` performs MediaPipe inference in a classic web worker. It receives one image at a time and returns the confidence mask and hand landmarks. Detection preserves source proportions up to a 640-pixel long side. The original frame is paired with its own detection result. Images and clips are neither transmitted to a model server nor included in cross-window messages.
- The website embeds the standalone app and retains its existing analytics. The standalone editor has no tracking scripts. The embed sends only layout height. On request the worker loads the vendored [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/0.10.22-rc.20250304) bundle and one WASM variant, about 10 MB before compression. Google hosts the two optional weight files below. Downloads are checked against pinned SHA-256 values and cached when browser storage permits. Clear model cache unloads tracking and removes the named weight cache. Ordinary browser HTTP caching of scripts and runtime assets is separate.

| Resource | Uncompressed download | SHA-256 |
| --- | ---: | --- |
| [Selfie Segmenter](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite) | 249,537 bytes | `191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b` |
| [Hand Landmarker](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) | 7,819,105 bytes | `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` |

Original project code and graphics use the repository [MIT license](../LICENSE). The third-party runtime is covered by its [Apache 2.0 notice](./vendor/LICENSE). The vendor folder contains the JS and WASM files from the npm archive, with the CommonJS bundle served under a .js filename. The model weights are separate downloads. References include the [hand tracker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web), [segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter?tab=Web), [canvas stream](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/captureStream) and [recorder format support](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static).

## Development

Serve this directory over localhost with JavaScript MIME types for .mjs and .js and application/wasm for .wasm. No build step is needed. From the tool directory run `node tests/engine.test.mjs`. For the browser check, serve the directory on a local port and run `node tests/browser.cjs http://127.0.0.1:8000/` with playwright-core and Chrome available. The test uses a simulated camera, exercises all seven effects, mask correction, PNG, video playback and viewport sizes. Physical camera calibration, lens behavior, device heat and mobile browser permissions need device testing.
