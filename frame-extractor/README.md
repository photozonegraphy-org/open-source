# PhotoZone Frame Extractor

[Open the tool](https://opensource.photozonegraphy.com/frame-extractor/) · [Website edition](https://photozonegraphy.com/tools/frame-extractor)

![Full-resolution preview with a strip of adjacent frames](preview.png)

## Choose a still

1. Open or drop a video. Use a current browser with WebCodecs over HTTPS or localhost. H.264 MP4 and VP8/VP9 WebM are useful starting points. Support depends on the codec, container and device.
2. Play and pause, scrub, enter elapsed seconds or paste a timestamp such as `00:00:02.500`. Frame numbers start at 1. Left and right step by one frame. Shift steps by ten.
3. Check the frozen frame before export. At 100% each source pixel occupies a CSS pixel. At 200% and 400% drag to pan. Find sharpest ranks up to seven nearby previews by mean squared luminance Laplacian. Texture, grain, motion and scene changes can mislead the ranking.
4. Download PNG to keep the 8-bit decoded image without additional lossy compression. JPEG and WebP expose the browser quality setting. Use Keep frame or Keep nearby to collect a ZIP. Select a pick to revisit it, then Remove pick to discard it.

## Precision and limits

The editor indexes packet timestamps in presentation order. Frame 1 defines elapsed zero. It selects the latest timestamp at or before the requested time. Playback uses a muted video element where supported. Pausing uses the most recent presented time when available. With edit lists, unusual time origins or a slow browser, playback and seeking may differ. Use the frame controls to confirm.

The full-size decoding pass checks its returned timestamp against the requested sample before updating the export canvas. A separate scaled decoder builds the strip. Downloads use the display dimensions after orientation and pixel aspect correction. Zoom, thumbnails, the badge and the page layout never enter the exported image. A 3840 × 2160 input with square pixels and no rotation yields a 3840 × 2160 PNG. Color conversion and tone mapping depend on the browser. This workflow cannot recover lost detail, preserve HDR precision or copy camera metadata.

The index allows 500,000 packets with distinct timestamps. Video tracks need a supported decoder and one display frame per indexed timestamp. Maximum dimensions are 16,384 pixels per side and 36 MP per frame. Memory limits can be lower. ZIP batches allow up to 32 picks and 64 MP combined. Opening another video or closing the page clears all picks.

## Run and test

Serve the repository root and open `/frame-extractor/`. There is no build step. The standalone app loads local scripts, shared styles, fonts and the example reel. Video processing stays in memory on the device. The website edition also uses the site's normal navigation, analytics and account scripts. Only its explicit Cloud action sends the selected image to PhotoZone. Download names may include the original file name.

- Run `node engine.test.cjs` here for the timestamp, neighborhood, file name and sharpness tests.
- Install Playwright Core in your test environment and make Chrome available. For complete fixture coverage set `PO_OUT` to an existing test directory, run `node fixtures.cjs`, then `node browser.cjs`. Fixtures use the [shared encoder](../depth-motion-studio/THIRD_PARTY_NOTICES.md). They overwrite only upright.mp4, upright.webm and vfr4k.webm in that directory. Browser tests save frame.png there.
- Set `PO_SITE` to the website HTML path to include that edition. Set `CHROME_CHANNEL=msedge` for Edge. The harness serves local files, stubs website services and checks Cloud arguments without uploading. Without PO_OUT it tests the bundled example only.

## Dependencies and licensing

Original editor code is [MIT licensed](LICENSE). Third-party files retain their own terms.

- [Mediabunny 1.66.7](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz) by Vanilagy and contributors. The linked npm archive contains the corresponding unmodified source for vendor/media.js under [MPL 2.0](vendor/mediabunny-LICENSE.txt). See the [media sink guide](https://mediabunny.dev/guide/media-sinks).
- To regenerate the decoder bundle, install mediabunny@1.66.7 and esbuild@0.28.2 in a temporary directory. Pipe the line `export {Input, BlobSource, ALL_FORMATS, EncodedPacketSink, CanvasSink} from "mediabunny";` into `npx esbuild --bundle --format=iife --global-name=FrameMedia --minify --outfile=media.js` there. Copy the result to vendor/media.js with the included license.
- Shared [JSZip](../exif-photo-border/vendor/jszip/LICENSE.markdown), [editor styles](../luminosity-masks/studio.css) and [Manrope font assets](../focus-stacking/assets/).
- The example and screenshot use the [Cut Atlas reel](../cut-atlas/example.webm). See its [source images and credits](../cut-atlas/README.md).
