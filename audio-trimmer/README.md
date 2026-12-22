# PhotoZone Audio Trimmer

[Open the tool](https://opensource.photozonegraphy.com/audio-trimmer/) · [Website edition](https://photozonegraphy.com/tools/audio-trimmer) · [MIT license](LICENSE)

Trim a voiceover, take a section from a song or shorten gaps in an interview. The built-in example synthesizes a short melody locally.

![Waveform, selection and pause controls](preview.png)

## Use

1. Choose **Open audio**, drop one file or paste an audio file. Try WAV or MP3. The browser determines codec support.
2. Drag to select a take, adjust either handle or enter start and end times in seconds. **Full track** restores the range.
3. Choose **Trim only** to keep every pause. For speech, try **Conversation** or **Tight cuts**. Amber bands show the parts that will be removed.
4. Compare **Original selection** with **Edited preview** using the player. Use **Sound** for fades, gain, peak matching, mono mixdown and bit depth. Check clipping warnings.
5. Choose **Edited preview** and download the current WAV before leaving the page. Edits never overwrite the input.

## Processing and limitations

- One mono or stereo file up to 50,000,000 bytes and 300 seconds. Web Audio decodes and resamples to 48 kHz. Duration and channel limits are checked after decoding. Long compressed files can exhaust browser memory.
- [engine.js](engine.js) measures the absolute peak across channels every 480 samples. The same blocks drive the waveform and quiet detection. Times snapped to frames use an exclusive end. A block on the edge of a selection can include neighboring peaks.
- Gaps must meet the minimum duration. Internal cuts retain half the requested time on either side. Optional cuts at the ends retain one half each. An entirely quiet selection is preserved. Low-level speech may still be removed. Preview before distributing.
- Each new cut has a taper of up to 4 ms per side. Optional fades act on the edited timeline. Peak matching uses one linked gain for both channels with a −1 dBFS sample peak target and a +24 dB boost limit. Stereo mixdown averages the channels.
- [worker.js](worker.js) processes the track in memory. [app.js](app.js) plays the same PCM WAV blob that is offered for download. The original comparison uses a separate 16-bit render of the selection. Export uses 16- or 24-bit PCM with no source tags.
- No account, microphone, persistent draft, audio upload or remote processing. The website shell has its own navigation, cookies and analytics. The isolated editor sends its height to the website. [embed.js](embed.js) checks the sender and bounds the height.

## Run and test

Serve the repository root over HTTP or HTTPS and open `/audio-trimmer/`. Workers require a web origin. The standalone page and [panel](panel.html) share [base styles](../luminosity-masks/studio.css) and the repository's [Manrope font](../focus-stacking/assets/manrope-latin-wght-normal.woff2). Keep those paths and the existing font license if redistributing. No runtime packages or external services are required.

From this directory run `node test.cjs` for deterministic audio and timeline checks. With playwright-core installed and Chrome available, run `node browser.cjs`. Set CHROME_CHANNEL to msedge for Edge. PO_SITE optionally points to the website HTML for iframe checks. Requests in the browser test are routed to local files. The synthetic test signal puts sound on alternating channels around a one-second pause.
