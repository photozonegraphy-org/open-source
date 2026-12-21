# PhotoZone Cut Atlas

[Standalone editor](https://opensource.photozonegraphy.com/cut-atlas/) · [Website edition](https://photozonegraphy.com/tools/cut-atlas)

Inspect the pacing of an edit, split a flattened video into a review list, annotate selects and make a storyboard. Cut Atlas reads a local file without transcoding it or altering the original.

![Cut Atlas with the example reel, color timeline and shot board](preview.png)

## Workflow

1. Open a seekable video or drop it onto the page. The example uses six shots in a 12-second reel. The editor accepts files up to 4 GiB and two hours long. Container and codec support depends on the browser. Try an H.264 MP4 or a VP8/VP9 WebM proxy for unsupported media.
2. Adjust sensitivity and minimum length to update suggestions from the scan. Enable flash rejection for short lighting spikes. Use **Scan again** after changing the sampling rate.
3. Scrub the color timeline or click a card. **Frame slices** shows horizontally averaged colors from top to bottom. **Mean color** shows a single color per sample. White ticks represent cuts. The summary includes the entire edit.
4. Loop a shot, split at the playhead, merge left or adjust a shot start. The first start stays at zero. Manual boundaries, selects and annotated shots survive detection changes. A new pass can restore automatic boundaries that you removed. Undo and redo cover the current scan.
5. Mark selects and add notes. The board filter and the export filter operate independently. Export before leaving the page. The editor does not store a project after the tab closes.

## Downloads

| File | Contents |
| --- | --- |
| HTML storyboard | Self-contained printable review with shot IDs, times, notes, selects and thumbnails. Open offline and use the browser print dialog. |
| PNG sheet | Up to 60 sampled thumbnails with shot numbers, times and select marks, in two to five columns. |
| CSV | Shot IDs, start and exclusive end times, duration in seconds, select flags and notes. |
| WebVTT | A timed cue for each included shot with its number and notes. Selects keep their source times. |
| Frame PNG | Current decoded video picture up to 36 megapixels. |
| Color strip PNG | Full timeline in the selected color mode, 3,600 × 640 pixels. |

## Limits and method

The scanner seeks through the file at a target of 2, 5 or 12 samples per second, with at most 1,800 positions. It combines spatial RGB changes on a 32 × 18 grid with the change in a color histogram and discounts persistent motion. A short return to the previous look can be suppressed as a flash. The strongest 150 candidate transitions receive closer checks by interval subdivision. The editor picks the strongest qualifying boundaries first while enforcing the requested spacing for automatic cuts.

Browser seeks, sample spacing, long keyframe intervals, dissolves, movement and flashes can affect timing. Very short inserts may disappear between samples. Review the results before using them for conform work. Times are milliseconds from the start of the file, independent of embedded camera timecode. Board thumbnails are small samples near each shot midpoint. Use frame export for a full-resolution image.

Media decoding and analysis happen locally. The standalone page loads the example video, interface assets and scripts from this repository. The website uses its normal navigation, account and analytics scripts. Save sheet to Cloud explicitly sends a PNG contact sheet. Downloaded boards may include file names and recognizable frames. Check notes and selects before distribution.

## Development and tests

Serve the repository root over HTTP and open `/cut-atlas/`. Keep the [shared styles](../luminosity-masks/studio.css) and [Manrope font assets](../focus-stacking/assets/) available. No build step is required.

- Run `node engine.test.cjs` for deterministic sequence, timestamp and export tests.
- Run `node browser.cjs` with Playwright Core and Chrome installed. Requests are intercepted locally and cloud storage is mocked. Set `PO_SITE` to the website HTML path to exercise both editions, `PO_OUT` to an existing temporary directory for test artifacts and `CHROME_CHANNEL=msedge` to test Edge.
- To regenerate fixtures, set `PO_OUT` and run `node fixtures.cjs`. This rewrites the example reel and writes vertical MP4 and WebM files into the output directory. The browser test also checks those files when present. Fixture encoding uses the existing [Mediabunny bundle and license notices](../depth-motion-studio/THIRD_PARTY_NOTICES.md). The editor does not need an encoder.

## Credits

Editor code is [MIT licensed](LICENSE). [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) is distributed under the SIL Open Font License. The example and test clips are animated crops of the following repository photographs.

- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain.
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain.
- [Grand Central Terminal interior](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0.
- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0.
- [Earthrise](https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg), William Anders / NASA, public domain in the US.
