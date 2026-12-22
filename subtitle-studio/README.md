# PhotoZone Subtitle Studio

[Standalone editor](https://opensource.photozonegraphy.com/subtitle-studio/) · [PhotoZone website](https://photozonegraphy.com/tools/subtitle-studio) · [License](LICENSE)

![A six-caption example showing the timeline and text editor](preview.png)

## Workflow

1. Open a local video or drop it together with one UTF-8 subtitle file. To convert a subtitle file on its own, choose **Import subtitles**. SRT and WebVTT provide timings. Each nonempty TXT line starts as a three-second caption.
2. Choose a row to seek. Use **Add here** for new dialogue. To insert many lines, open **Sync**, paste your script and choose a duration. The editor does not transcribe speech.
3. Set start and end in seconds, nudge by 100 ms, or scrub and mark the current time. To split, place the playhead within the caption and put the text cursor between words. **Merge next** keeps both texts on separate lines.
4. If a track starts 250 ms early, shift by +250. If ten seconds of captions should span eleven seconds of video, set the scale to 110%. Scale is applied from zero before the shift. Undo and redo cover track edits and imports in this session. Download a timed file before closing the tab.
5. **Needs review** finds overlapping cues, empty text, captions extending beyond the clip, more than two typed lines and reading speeds over 20 characters per second. Check line wrapping, names, contrast and accuracy by playing the result.
6. Use **Style** and drag vertically in the preview to place captions. **Export** can save the complete track or render a short captioned video. Hiding captions and muting playback only affect the preview. Choose **Mute** in Export to remove sound from the file.

## Limits

- Text inputs up to 2 MiB, 3,000 captions, 1,000 UTF-16 code units per caption and 400,000 total. Timestamps use integer milliseconds below 100 hours. Cues include their start and exclude their end. Overlaps display together. Negative times and invalid intervals are rejected.
- Timed exports are plain text with normalized line endings, whitespace and timing. Rich styling, cue names, speaker tags, positioning, comments and regions are omitted. TXT has no timestamps. Keep original files for round trips that require these fields. Format references include [WebVTT](https://developer.mozilla.org/en-US/docs/Web/API/WebVTT_API/Web_Video_Text_Tracks_Format) and [SubRip](https://www.loc.gov/preservation/digital/formats/fdd/fdd000569.shtml).
- Video requires a secure context, browser playback and WebCodecs support. Try desktop Chrome or Edge with a seekable MP4 or WebM. Input dimensions are limited to 12 megapixels and 8,192 pixels per side. Output is up to 60 seconds per clip, with an even frame size and a maximum long edge of 1,920 pixels. The browser encodes H.264/AAC or VP8/Opus where available. Only primary tracks are used. If audio encoding is unavailable, switch formats or explicitly choose silent export. Frame rendering uses canvas and system fonts. Review glyph coverage on your device.
- Processing is local. The website has an optional Cloud action for the rendered video. The standalone editor has no Cloud action. This tool does not persist work across reloads.

## Run and test

Serve the repository root on localhost or HTTPS, then open /subtitle-studio/. Keep the relative paths to shared assets intact. No build is needed.

- Run `node engine.test.cjs` in this directory for parsing, serialization, Unicode, timing, limits and interval lookup.
- Install playwright-core for Node and provide a local Chrome installation. Run `node browser.cjs` for the example, editing controls, file inputs, responsive checks and text downloads. Set CHROME_CHANNEL to msedge for Edge.
- For video checks set PO_OUT to an existing temporary directory and generate reframe-audio.webm, upright.mp4 and vfr4k.webm with the [Reframe fixtures](../video-reframe/fixtures.cjs) and [Frame Extractor fixtures](../frame-extractor/fixtures.cjs). The Reframe fixture script also regenerates its balloons.webm demo. Use a disposable checkout when regenerating it. Run the browser tests again. They decode the downloaded files, inspect the caption interval against a known color band, check audio samples, and exercise cancellation, portrait and variable frame rate footage.
- Optionally set PO_SITE to the local website wrapper. The tests intercept network requests, serve repository files, stub shared website services and inspect the Cloud call without uploading.

## Credits

Original editor code is [MIT licensed](LICENSE). Shared assets retain their own licenses.

- [Mediabunny 1.66.7 bundle](../video-reframe/vendor/media.js) by Vanilagy and contributors under [MPL 2.0](../video-reframe/vendor/mediabunny-LICENSE.txt). [Source archive](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz) and [bundle instructions](../video-reframe/README.md).
- [Studio styles](../luminosity-masks/studio.css) and [Manrope font assets](../focus-stacking/assets/).
- The [Cut Atlas reel](../cut-atlas/example.webm) supplies the example and screenshot. See its [photograph credits](../cut-atlas/README.md).
