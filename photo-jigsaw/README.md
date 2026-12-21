# Photo Jigsaw

[Play on PhotoZone](https://photozonegraphy.com/tools/photo-jigsaw) · [Standalone edition](https://opensource.photozonegraphy.com/photo-jigsaw/)

Turn a picture into a jigsaw with 6, 12, 24, 48 or 96 pieces. Play Alpine morning, Northern lights or Autumn sunset without choosing a file. The illustrations are drawn by [landscape.js](landscape.js).

![Alpine morning with interlocking pieces and a tray](preview.png)

## Play

- Drag a piece to a matching cell, or tap the piece and then its spot. On the keyboard, Tab to a piece, press Enter, move with the arrow keys and press Enter again. Escape clears the selection on the board.
- Use Edges to work on the frame. Shuffle rearranges the remaining tray. Guide changes the faint picture under the puzzle. See photo shows the complete image.
- Hint marks the matching spot. Place one fills the selected piece or the first available one. The timer starts on the first pick and pauses when the tab becomes hidden. Hints and automatic placements are counted separately.
- Daily puzzle selects a scene and a 24-piece layout using the UTC date. Compare your time and help counts with a friend. Restart repeats the daily challenge. Regular puzzles get a fresh cut and shuffle.

## Photos and downloads

Open, drop or paste a browser-readable raster image. JPEG, PNG and WebP are recommended. The game accepts up to 32 MiB and 64 megapixels, subject to browser memory and decoding limits. It uses a single frame, composites transparency on white and offers crop positioning for aspect ratios outside 2:3 through 3:2. The output has a 1,800-pixel long side. Small images may look soft.

- **Cut sheet PNG** saves the picture with cutting outlines for printing.
- **Save playable puzzle** produces a self-contained HTML game with the cropped image, the same piece shapes and the original shuffle. Open in a desktop browser with local JavaScript enabled. Some mobile file previews disable scripts and some messaging services block HTML attachments. Only open HTML from trusted sources.

Photo data and progress stay in memory on the device. Reloading clears the session. Both downloads contain the cropped picture. Share only with permission. The website loads the usual PhotoZone site scripts.

## Run and test

Serve the repository root over HTTP or HTTPS, then open `/photo-jigsaw/`. The standalone page uses [shared styles](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) and the scripts in this folder. No build or third-party game engine is required. The playable download reads game.css from the tool host to embed its rules and license. Allow that stylesheet through CORS when serving the website edition from another domain.

[puzzle.js](puzzle.js) generates seeded cuts, shuffled IDs and placement state. [app.js](app.js) handles Canvas rendering, controls, images and exports.

Run `node engine.test.cjs` from this directory. Run `node browser.cjs` with playwright-core available and Chrome installed. Set CHROME_CHANNEL to choose another installed Chromium channel. PO_SITE can point to the website HTML for a second test pass. PO_OUT can point to an existing screenshot folder. The browser tests intercept the static files locally, stub the site shell and exercise the downloaded game offline.

[MIT license](LICENSE)
