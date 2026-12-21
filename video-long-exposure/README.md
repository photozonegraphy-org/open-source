# PhotoZone Video Long Exposure

[Standalone](https://opensource.photozonegraphy.com/video-long-exposure/) · [Website edition](https://photozonegraphy.com/tools/video-long-exposure)

![Night traffic blended into a single photograph](preview.png)

## Capture motion in a still

Open a local video shot from a fixed camera. Choose **View clip** to scrub the original. Pause and use **Start here** and **End here** to mark the interval. Fine-tune the inclusive frame numbers, then return to **Exposure**. The default selection covers up to the first 96 frames.

| Effect | Calculation | Try it on |
| --- | --- | --- |
| Light trails | Retains the RGB triplet with the highest weighted brightness | Traffic and fireworks |
| Slow shutter | Converts sRGB to linear light, averages and converts back | Water and moving clouds |
| Smooth motion | Averages displayed color values directly | Motion blur or static low-light scenes |
| Dark trails | Retains the RGB triplet with the lowest weighted brightness | Silhouettes against a bright sky |
| Neon | Takes the maximum of each color channel independently | Mixed light sources |

Pick a first, middle or last reference frame. Use the mix slider to bring it back into the exposure. Ignore small changes suppresses the effect where the largest channel difference falls below the threshold. Use **Freeze area** and drag a rectangle to keep part of the reference. The edges feather inward. Exposure and saturation apply after the mask. Compare and Still are preview choices only. All downloads contain the finished effect.

## Timing and quality

The decoder sorts the video track's packet timestamps, checks each returned sample and uses elapsed time from the first frame. Timing relies on one packet per presented frame with distinct timestamps. Up to 240 samples are evenly distributed by frame number including both endpoints. For averages, each retained frame represents the combined display time of the source frames assigned to its nearest index. The reference can be decoded separately without affecting the average. Long intervals, skipped frames or short shutter speeds can leave gaps in trails. Shorten the interval for continuous light paths. There is no stabilization, alignment or synthetic frame generation.

The preview uses up to 960 pixels on the long edge. Export repeats the blend at the requested size without upscaling. Fine detail and brightness winners can differ after resampling. PNG preserves the finished 8-bit image. Input HDR precision, transparency, audio, source metadata and camera exposure information are not retained. Use a browser with WebCodecs over HTTPS or localhost. Try H.264 MP4 or VP8 WebM in Chrome or Edge. Codec support and available memory vary. Limits are 500,000 indexed frames, 12 MP per frame and 8,192 pixels per side.

## Hosting and privacy

Serve the repository root and visit `/video-long-exposure/`. The app loads shared [styles](../luminosity-masks/studio.css), [Manrope fonts](../focus-stacking/assets/), a local decoder and the included example clip. Local files stay in browser memory. Closing the video clears the selection. The website includes its usual navigation, analytics and account scripts. Its explicit Cloud action sends the rendered still and its file name. Output names contain the input stem and frame range.

## Reproduce the tests

- Run `node engine.test.cjs` here to verify sample distribution, timing weights, all five modes, masking and thresholds.
- For browser tests make Playwright Core and Chrome available. Set `PO_OUT` to an existing test directory. Run `node ../frame-extractor/fixtures.cjs` to generate portrait MP4 and WebM clips and a variable-duration 4K clip there. Then run `node browser.cjs`. The tests write exposure.png there. Omit PO_OUT to test only the bundled example.
- To include the website edition set `PO_SITE` to the absolute path of its HTML file. The test serves local assets and mocks Cloud. Set `CHROME_CHANNEL=msedge` to use Edge.
- The original cityscape, road and traffic animation are drawn in [example.cjs](example.cjs). Running it overwrites [city.webm](city.webm) using the [shared video encoder](../depth-motion-studio/THIRD_PARTY_NOTICES.md).

## Licensing

Original code and the example are [MIT licensed](LICENSE). Shared assets retain their own terms. The decoder in vendor/media.js is built from [Mediabunny 1.66.7 source](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz) by Vanilagy and contributors, under [MPL 2.0](vendor/mediabunny-LICENSE.txt).

To regenerate it, install mediabunny@1.66.7 and esbuild@0.28.2 in a temporary directory. Pipe `export {Input, BlobSource, ALL_FORMATS, EncodedPacketSink, VideoSampleSink} from "mediabunny";` to `npx esbuild --bundle --format=iife --global-name=ExposureMedia --minify --outfile=media.js` and copy the resulting file and package license into vendor/.
