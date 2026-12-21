# PhotoZone Cinemagraph Studio

[Standalone editor](https://opensource.photozonegraphy.com/cinemagraph-maker/) · [Website edition](https://photozonegraphy.com/tools/cinemagraph-maker)

![Cinemagraph Studio with a spinning record and frozen level meters](preview.png)

## Make a loop

1. Open or drop a local video. A tripod and a steady exposure help the loop blend into the still. Try the built-in turntable. The record rotates in Loop view. Original also shows the level meters moving.
2. Choose the start time, clip length and frame rate. Scrub the strip to a good background pose and choose **Freeze this frame**. If you change the interval or sampling rate the still resets to the first sample.
3. With **Add motion**, drag the brush, rectangle or ellipse over the moving area. **Freeze** erases motion. For a mostly moving scene, start with **Move all**, then freeze just the parts that should stay still. Use Motion mask to check the green areas. Adjust edge softness and undo or redo as needed.
4. Choose a loop, speed and export size. The download contains only the composite, even when Original or Motion mask is showing. MP4 and WebM contain one silent cycle. Turn on repeat in the player. GIF repeats automatically.

## Timing and masks

The editor indexes distinct video presentation timestamps and samples a uniform timeline of up to six seconds. It selects the frame active at each sample and checks the decoder timestamp. Video tracks need one packet per displayed frame. Some files with unusual timestamps may require conversion. A low sampling rate can omit brief motion.

Repeat uses the samples in order. Reverse plays them backward. Ping-pong skips duplicate turnaround frames. Crossfade blends the last group into the first group and shortens the loop by that overlap. Clips with only two samples use repeat instead of crossfade. Freeze this frame uses the outgoing sample at a blended position. GIF timings are rounded cumulatively to hundredths of a second.

The editor stores mask edits as normalized coordinates, up to 250 operations. The mask stays fixed in the picture and does not track a moving subject. The brush diameter and edge softness use the shorter image dimension as a reference. Preview caches reduced frames. Export redraws the mask at output resolution and decodes bounded groups of samples. Soft edges and fine detail can differ from the preview. GIF uses one palette across the loop. The editor does not retain audio, HDR precision or camera metadata.

## Requirements and privacy

Use Chrome or Edge with WebCodecs over HTTPS or localhost. Try H.264 MP4 or VP8 WebM. Codecs depend on browser and device support. The input limit is 12 MP per frame, 8192 pixels per side and 500,000 indexed frames. Choose footage at least 0.1 seconds long. Output dimensions are rounded to even numbers with a maximum long edge of 1920 pixels for video or 640 for GIF. If encoding fails, reduce dimensions or switch formats.

Serve the repository root and visit `/cinemagraph-maker/`. The app uses [shared styles](../luminosity-masks/studio.css), [font assets](../focus-stacking/assets/), the bundled codec library and an [example video](turntable.webm). Files and masks stay in browser memory. The website edition includes navigation, analytics and account scripts. Only an explicit Cloud save transfers the rendered file, whose name includes the source stem. Closing a video discards the edits.

## Tests

- Run `node engine.test.cjs` in this directory for timing, mask coordinates, dimensions and loop sequences.
- Make Playwright Core and Chrome available. Set PO_OUT to an existing test folder. Run `node ../frame-extractor/fixtures.cjs` to generate the portrait and variable-rate test clips there, then `node browser.cjs`. The harness writes cinema.png and cinema-test files to PO_OUT. Without PO_OUT it only tests the example and error handling.
- Set PO_SITE to the local website HTML path to exercise that edition with a simulated Cloud handler. Set CHROME_CHANNEL to msedge to use Edge. The tests decode the exported video and GIF files and compare moving and frozen regions on color-coded footage.
- Run `node example.cjs` to regenerate turntable.webm from the original canvas artwork. This uses the [shared encoder](../depth-motion-studio/THIRD_PARTY_NOTICES.md) and replaces that example file.

## Licenses and build

Original code and the example are [MIT licensed](LICENSE). Third-party files retain their terms. The bundled vendor/media.js uses [Mediabunny 1.66.7 source](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz) by Vanilagy and contributors under [MPL 2.0](vendor/mediabunny-LICENSE.txt) and [gifenc 1.0.3](https://registry.npmjs.org/gifenc/-/gifenc-1.0.3.tgz) by Matt DesLauriers under [MIT](vendor/gifenc-LICENSE.md).

To reproduce the bundle, install mediabunny@1.66.7, gifenc@1.0.3 and esbuild@0.28.2 in a temporary directory. Pipe the following entry to `npx esbuild --bundle --format=iife --global-name=CinemaMedia --minify --outfile=media.js` and copy the result and package licenses into vendor/.

```js
export {Input,BlobSource,ALL_FORMATS,EncodedPacketSink,VideoSampleSink,Output,BufferTarget,CanvasSource,Mp4OutputFormat,WebMOutputFormat,canEncodeVideo} from "mediabunny"; export {GIFEncoder,quantize,applyPalette} from "gifenc";
```
