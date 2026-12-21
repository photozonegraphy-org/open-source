# Photo Music Box

[Open the standalone instrument](https://opensource.photozonegraphy.com/photo-music-box/) · [Play on PhotoZone Graphy](https://photozonegraphy.com/tools/photo-music-box)

Make a tune from a photo. Try moving the strip from the lake to the mountain ridgeline, then switch from brightness to contrast to hear how the texture changes the melody.

![A mountain lake with a horizontal scan strip, sampled colors and an editable note grid](preview.png)

## Play and edit

1. Press **Play** to hear the example. Choose a different example, open a local still image, drag it into the editor or paste it. Audio starts after user interaction.
2. Move the strip on the photo with a pointer or arrow keys. Use Shift for larger steps. Set the width, direction and number of steps. A vertical scan reads horizontal slices from top to bottom or bottom to top.
3. Choose one of six styles or set the voice, scale, key and octave separately. **Remix** changes a selection of musical settings. **Reset** restores the default composition on this photo.
4. Click a grid cell to set a note. Click an active note again to insert a rest. Focus the grid to use the arrow keys and Enter, or use Delete for a rest. Click the color strip above the grid to seek. Edited notes are gold. The note positions persist when you change scales or instruments. Steps hidden by shortening the tune return when you lengthen it again. Restore notes removes manual changes. Opening another photo or resetting clears edits.
5. Adjust bass, drums, swing and echo. The playback volume control only changes monitoring. Download a single cycle in the format you need.

## How the mapping works

Each step reads the mean color, weighted brightness and brightness variation of its slice. Pitch comes from brightness, hue or local contrast. Near-neutral colors fall back to brightness in Hue mode. Stretch range expands differences across 12 scale positions when there is enough variation. Invert pitch reverses that mapping. Density favors high-contrast, brighter areas and strong beats. Hand edits take precedence.

A bar contains eight eighth-note steps in 4/4. Swing delays alternate steps. The tempo range is 50–180 BPM. The synth creates six voices with oscillators and envelopes, plus optional bass and percussion. Note tails and echo wrap around the loop boundary. No external recordings are required.

- **WAV** contains 44.1 kHz, 16-bit mono PCM from the playback engine, including echo and accompaniment.
- **MIDI** is a standard format 0 file at 480 ticks per quarter note. It includes the tempo, program changes and note events on melody, bass and drum channels. A receiving instrument determines the sound. Audio effects are omitted.
- **PNG** is an illustrated 1,800 × 1,600 pixel score with the source photo and melody grid. Check the photo before sharing. The audio formats do not embed the picture.

## Local operation and limits

Serve the repository root with a static HTTP server and visit /photo-music-box/. Use a browser supporting Canvas, Web Audio and createImageBitmap. Inputs are JPEG, PNG, WebP and browser-supported AVIF stills up to 40 MiB and 48 megapixels. The working image is limited to a 1,920 px long edge. Analysis uses up to 512 pixels per dimension. Transparency is composited on dark blue.

The standalone page loads local styles, a font and a bundled lake example. Other sample photos load on selection. User photos, note edits and audio remain in memory. The editor has no upload endpoint or persistent project storage. The website edition also runs PhotoZone site scripts.

## Tests

Run `node engine.test.cjs` to check color scans, scale mapping, audio bounds, WAV headers and MIDI event timing. Run `node browser.cjs` with playwright-core and Chrome installed for playback, editing, upload and export tests. Set MB_SITE to the absolute website HTML path to test the website edition too. The tests intercept browser requests locally and stub external website scripts.

## Credits

Project code uses the [MIT license](LICENSE). It reuses the [shared styles](../luminosity-masks/studio.css) and [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt).

- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain. The preview uses this example.
- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0.
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain.
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0.
