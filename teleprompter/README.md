# PhotoZone Teleprompter

[Standalone](https://opensource.photozonegraphy.com/teleprompter/) · [Website](https://photozonegraphy.com/tools/teleprompter) · [MIT license](LICENSE)

![Script editor and reading guide](preview.png)

## Rehearse a script

Type or paste your script, or choose a UTF-8 TXT, MD, SRT or VTT file. Leave a blank line between paragraphs to create separate cues. Markdown stays plain text. Common SRT and WebVTT blocks are converted to text paragraphs, dropping timing and basic formatting. Use Subtitle Studio for timed caption editing.

Set a speed in words per minute, a countdown and a pause between paragraphs. Alternatively enter a target duration and choose Calculate pace. The calculation subtracts paragraph pauses and excludes the initial countdown. Check the result aloud. The player follows the schedule independently of your voice.

Click the reading screen to start or pause. With the reading area focused, Space toggles playback, Left and Right move between cues, Up and Down adjust speed by five WPM, Home returns to the start and F toggles fullscreen. Scrubbing or jumping to a paragraph pauses the player. Switching tabs pauses playback. Editing restarts the timeline. Loop repeats the script without another countdown.

Use Display to set size, typeface, alignment, line spacing, colors, column width and the guide position. Mirror reverses the script for reflective glass. Vertical flipping is separate. Fullscreen depends on browser support and permissions. The player can expand within the panel if native fullscreen is unavailable.

## Timing and limits

The [engine](engine.js) uses browser word segmentation when available and whitespace as a fallback. A punctuation-only cue gets one beat. It counts up to 5,000 words and 500 paragraphs in 30,000 UTF-16 units. Imported files are limited to 500 KB. The player measures word positions after layout changes and interpolates between visible lines using elapsed time. A pace change maps the old position to the same fraction of the current cue or pause. Rounded pace and integer time labels can differ slightly from a target.

## Hosting and privacy

Serve the repository root over HTTPS or localhost and open `/teleprompter/`. The tool uses the shared [stylesheet](../luminosity-masks/studio.css) and [Manrope font](../focus-stacking/assets/manrope-latin-wght-normal.woff2) under their existing terms. No build step or server API is required. The standalone page requests static assets. The website also loads standard PhotoZone navigation and analytics. Its [embedded reading panel](panel.html) sends a numeric height to [the parent script](embed.js) for layout. Publish the open-source folder before linking to it from the website.

The prompter does not upload scripts, record performances or request microphone or camera access. Drafts stay in the tab. Use Save TXT before leaving. Settings and playback position are temporary.

## Tests

Run `node test.cjs` for timing and file parsing tests. Use `node browser.cjs` with Playwright Core and Chrome installed. Set `CHROME_CHANNEL=msedge` to use Edge and `PO_SITE` to the absolute website HTML path for both editions. Browser tests route static requests to local files, stub website shell scripts and simulate a visibility change.
