# PhotoZone Video Reframe Studio

[Standalone editor](https://opensource.photozonegraphy.com/video-reframe/) · [Website edition](https://photozonegraphy.com/tools/video-reframe)

![A vertical crop following a balloon over a mountain lake](preview.png)

## Reframe a shot

1. Drop a local video or open the example. Press **Play** to see a crop follow the main balloon. **Reset** returns to a centered, fixed crop.
2. Choose an aspect ratio and output size. The long edge controls both dimensions. A 1920-pixel edge at 9:16 produces 1080 × 1920. At 4:5, choose 1350 for 1080 × 1350. Output dimensions are rounded to even numbers.
3. Click or drag on the source to position the crop. Use the arrow keys with the source focused to move by one source pixel, or Shift and an arrow to move by 20. Zoom in to make more vertical or horizontal movement available.
4. For an animated crop, press **+ Keyframe** at the first position. Scrub to a different time and move or zoom the crop. Each edit creates or updates a keyframe while any exist. Use the time buttons below the strip to revisit a point. **Clear keyframes** keeps the current composition across the entire shot.
5. Choose in and out points in seconds. A source longer than one minute initially selects its first 60 seconds. Set the interval before exporting a video. Save PNG captures the current crop independently of the selected interval.

## Timing, audio and rendering

Keyframes store the zoom and normalized center at millisecond precision. The editor interpolates those values and constrains each crop to the image. Linear changes position at constant rates. Ease in and out uses a cubic smoothstep. Hold changes composition at each keyframe. Trimming preserves the original path and its time origin. The subject is framed manually. No automatic tracking runs.

The source preview uses the browser player. The export converts the primary video track from the file using its frame timestamps and trim position. Sampling and color conversion can vary between browser playback and export. The guides, thumbnail strip and interface never appear in downloads. The rendered output is 8-bit and can upscale a small crop, which cannot restore lost detail. Video export does not copy the original metadata tags.

Preview audio starts muted. The **Sound** setting independently requests the primary soundtrack or a silent video. The encoder targets H.264 with AAC for MP4 and VP8 with Opus for WebM. Availability depends on the browser and operating system. Try WebM if an audio encoder is unavailable. No fallback intentionally removes requested audio.

## Requirements and privacy

Serve the repository root over HTTPS or localhost and open `/video-reframe/`. Try a current Chrome or Edge browser with WebCodecs. Use seekable footage of at least 0.1 seconds, up to 12 MP per frame and 8192 pixels on either side. Each video export is limited to 60 seconds and 1920 pixels on its longest side. Output is buffered in memory. Shorter intervals and smaller sizes can help on lower-memory devices.

The standalone page loads repository files including the [shared stylesheet](../luminosity-masks/studio.css), [font assets](../focus-stacking/assets/), bundled media library and example. Source video and edits remain in this browser. Closing the editor clears the work. The website includes standard account, analytics and navigation scripts. The optional Cloud action transfers the rendered clip and a file name containing the source stem.

## Tests and example

- Run `node engine.test.cjs` in this folder for crop bounds, interpolation, timing and dimensions.
- Make Playwright Core and Chrome available. Set PO_OUT to an existing temporary directory. Run `node ../frame-extractor/fixtures.cjs` for portrait and variable-rate test inputs. Run `node fixtures.cjs` to regenerate balloons.webm and create reframe-audio.webm in PO_OUT. The latter has three color bands and a 440 Hz test tone.
- Run `node browser.cjs` for local browser checks. With PO_OUT set, the harness uses the extra fixtures and saves reframe.png there. Set PO_SITE to the website HTML file for a second pass with a simulated Cloud handler. Set CHROME_CHANNEL to msedge for Edge.

## Credits and build

Original code is [MIT licensed](LICENSE). The example combines an original canvas balloon animation with the public-domain [Moraine Lake photograph by Gorgo](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) stored in [Depth Motion Studio](../depth-motion-studio/assets/lake.jpg). Third-party files retain their own licenses.

The browser bundle uses [Mediabunny 1.66.7 source](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz) by Vanilagy and contributors under [MPL 2.0](vendor/mediabunny-LICENSE.txt). Install mediabunny@1.66.7 and esbuild@0.28.2 in a temporary directory to reproduce the bundle. Pipe this entry into `npx esbuild --bundle --format=iife --global-name=ReframeMedia --minify --outfile=media.js` and copy the result and license into vendor/.

```js
export {Input,BlobSource,ALL_FORMATS,Conversion,Output,BufferTarget,Mp4OutputFormat,WebMOutputFormat,VideoSampleSink,AudioSampleSink,AudioBufferSource,CanvasSource,canEncodeAudio,canEncodeVideo} from "mediabunny";
```
