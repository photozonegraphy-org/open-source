# PhotoZone String Art Studio

[Open the editor](https://opensource.photozonegraphy.com/string-art/) · [Website edition](https://photozonegraphy.com/tools/string-art)

Turn a photo into one continuous route around a ring of evenly spaced pins. Use it for portraits, silhouettes or a physical string art project.

![Delicate Arch rendered with a continuous thread](preview.png)

## Make a pattern

1. Open, paste or drop one JPEG, PNG or WebP photo. Files can be up to 40 MiB and 24 megapixels, with a maximum of 10,000 pixels per side and a 20:1 aspect ratio.
2. Use **Compare** to see the circular crop. Adjust magnification and position. A clear subject against a simple background tends to produce the strongest result.
3. Choose 64–256 pins, a line limit up to 5,000 and the minimum spacing between the endpoints of each line. Lighter strands typically need more passes. The solver stops early when no available line from the current pin improves its estimate.
4. Adjust density, contrast and edge detail under **Style**. Use Midnight for light thread on a dark board. The artwork width and color controls change appearance without moving pins.
5. Choose **Replay** to watch the path. Zoom by scrolling, pinching or using + and −. Drag to pan. With the preview focused, use the arrow keys to move and 0 to fit.

## Build it

Set the circle diameter in millimeters. Check the spacing against the pins you plan to use. The length estimate sums straight chords between pin centers. Set an extra allowance for wraps, knots and waste. Physical thread thickness, tension, light and board colors can change the result.

| Download | Use |
| --- | --- |
| Pin layout SVG | Print at actual size. Check the 50 mm reference before marking the board. Use poster tiling in a suitable print application for larger layouts. |
| Steps CSV | One row per line, including the move number, both pin numbers, chord length, pin count and diameter. |
| Offline guide HTML | Open in a browser with JavaScript enabled. Use Next, Back or the arrow keys. Enter the number of completed lines to resume. |
| Artwork SVG or PNG | Complete design regardless of the replay position. PNG sizes range from 1,024 to 5,600 pixels square. |

Pin 1 is at the top. Count clockwise. Select **Start**, wrap at pin 1, wind to the indicated pin and press **Next** after each line. Blue marks the current pin and orange marks the destination. Keep the downloaded guide and your completed line number for later sessions. Changing the crop, tonal mapping or solver parameters creates a new route.

## Implementation

The editor uses a 320 × 320 luminance grid with alpha-aware targeting. Starting at the current pin, the solver estimates the reduction in squared error from each unused eligible chord, weighted by length. It subtracts the selected strand's contribution and advances to the other endpoint. Unordered pin pairs are cached. Each edge is used at most once. This greedy method produces an approximation and does not guarantee a globally optimal path. See [Demoussel, Larboulette and Dattatreya, A Greedy Algorithm for Generative String Art](https://archive.bridgesmathart.org/2022/bridges2022-63.html) for background.

Processing is local. The solver runs in a worker with a chunked fallback. The standalone editor loads its shared CSS, font, photo input helper and example from this repository. Downloads contain geometry, rendered art or instructions. The website also loads its usual navigation, analytics and account controls. Save to Cloud explicitly sends the finished PNG.

## Development

Serve the repository root over HTTP and open `/string-art/`. Preserve relative paths to the [photo input helper](../shared/photo-input.js), [shared styles](../luminosity-masks/studio.css), [Manrope assets](../focus-stacking/assets/) and [example photo](../sensor-dust-remover/assets/arch.jpg).

Run `node engine.test.cjs` for route invariants. Run `node browser.cjs` with Playwright Core and Chrome installed. Optionally set `CHROME_CHANNEL=msedge`, `PO_SITE` to the website edition HTML path, `PO_OUT` to an existing output directory or `PO_PORTRAIT` to a local test photo. Browser tests intercept network requests with local assets and mock the cloud upload.

## Credits

Editor code is [MIT licensed](LICENSE). [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) is distributed under the SIL Open Font License. [Delicate Arch by Philippe Lavoie](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) was released into the public domain by the author.
