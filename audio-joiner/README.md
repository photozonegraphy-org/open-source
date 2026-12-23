# PhotoZone Audio Joiner

[Standalone editor](https://opensource.photozonegraphy.com/audio-joiner/) · [Website edition](https://photozonegraphy.com/tools/audio-joiner) · [MIT license](LICENSE)

Combine recordings, build a podcast intro or make a rehearsal mix. A synthesized example demonstrates a crossfade and a gap. Use **Hear join** to audition the end of the selected clip and the start of the next one.

![Audio Joiner with three clips and transition settings](preview.png)

## Workflow

1. Choose **Add audio**, drop files or paste audio files. The first successful import replaces the example. Later imports append. Unsupported files are listed separately.
2. Arrange clips by dragging or using the arrow buttons. Select a row, set its start and end in source seconds, name the chapter and adjust gain. To split a take, seek inside its segment on the combined waveform or player and select **Split at playhead**.
3. Choose the outgoing transition. A direct cut concatenates the samples. A gap inserts silence. Linear crossfades use complementary gains. Equal-power crossfades use sine and cosine gains. Choose **Apply to all** to copy just the transition type and duration.
4. Set fades, peak control, mono or stereo and PCM resolution under **Output**. The player uses the same WAV as the download. **Chapters TXT** saves the chapter start times and names in a separate UTF-8 file.
5. Undo and redo cover the last 32 clip edits. Successful audio imports, loading the example and clearing the mix start a new history. Output settings are independent. Save before leaving the tab.

## Limits and signal path

- Up to 16 clips, 50,000,000 bytes per file, five minutes of unique source recordings and five minutes of output. The duration and mono/stereo limits are checked after decoding. Large compressed inputs can exhaust memory. WAV and MP3 are common inputs. Other codecs depend on Web Audio in the user's browser.
- The browser resamples to 48 kHz. The [engine](engine.js) uses integer frame offsets with exclusive ends. Gaps and crossfades are limited to five seconds. Each overlap is capped at half the shorter neighbor to prevent triple overlaps. Reordering, splitting or trimming can change the resulting overlap. Chapter starts include these changes and are rounded to milliseconds.
- Mono sources feed both channels. Mono export averages the two channels. Master fades are linear. Peak protection only turns down a mix that would clip. Peak matching targets −1 dBFS with a maximum boost of 24 dB. Unprotected over-range samples are clamped when encoded. There is no loudness analysis, lossy encoding or metadata transfer.
- The [worker](worker.js) holds decoded audio and returns uncompressed 16- or 24-bit WAV data and waveform peaks. [The editor](app.js) uses temporary blob URLs. No media uploads, microphone requests, accounts or persistent drafts. The [website bridge](embed.js) accepts bounded height updates from the hosted panel. The website shell includes separate navigation, analytics and cookies.

## Run and test

Serve the repository root over HTTP or HTTPS and open `/audio-joiner/`. Keep [the common styles](../luminosity-masks/studio.css) and [local Manrope font](../focus-stacking/assets/manrope-latin-wght-normal.woff2) with their existing licenses. No external runtime packages or media processing services are needed.

Run `node test.cjs` from this directory for WAV, transition, channel, limit and timing tests. With playwright-core and Chrome installed, run `node browser.cjs`. Set CHROME_CHANNEL to msedge for Edge and optionally set PO_SITE to the website HTML path to test the iframe too. The browser suite intercepts requests locally and generates its own PCM fixtures.
