# PhotoZone SVG Capture

![License](https://img.shields.io/badge/License-MIT-green.svg) ![Version](https://img.shields.io/badge/version-1.0.0-2855a0.svg) ![npm](https://img.shields.io/badge/npm-%40photozonegraphy%2Fsvg--capture-cb3837.svg) ![Runs locally](https://img.shields.io/badge/Processing-100%25%20on%20your%20device-brightgreen.svg)

Capture any web page, area or element as one faithful SVG, then export it as PNG, JPG or WebP at an exact scale, width or file size. Use it as a browser extension for Chrome, Edge and Firefox, or as a JavaScript library in your own project.

Nothing is uploaded. There is no account, no analytics and no server. Every capture is built and converted inside your browser.

[Open Source Website](https://opensource.photozonegraphy.com/) · [PhotoZone Graphy](https://photozonegraphy.com) · [Releases](https://github.com/photozonegraphy-org/open-source/releases) · [Changelog](./CHANGELOG.md) · [AI setup guide](./AI-SETUP.md)

## Why this exists

Most capture tools draw a page into a bitmap and lose detail, or walk the page and skip anything they do not understand. Gradients, transforms, pseudo-elements, web fonts, shadows, clipped scroll areas, form controls and shadow DOM tend to go missing.

SVG Capture takes a different route. It copies the rendered page, with the browser's own computed styles, into a single SVG. The browser then draws that SVG with the same engine that drew the page, so what you see is what you get. Images and web fonts are embedded, so the file works on its own.

## Features

| Area | What you get |
| --- | --- |
| Capture targets | Picked element, drawn area, visible area, full page, or a list of elements from code |
| Fidelity | Gradients, transforms, filters, blend modes, clip paths, borders, shadows, `::before` and `::after`, list markers, placeholders, pseudo-element content |
| Content | Inline SVG with `<use>` sprites, canvas, video frames, same-origin iframes, open shadow DOM with slots, scrolled containers, fixed and sticky elements |
| Fonts and images | Only the web font faces a page actually uses are embedded, along with images and CSS backgrounds. Image optimization is optional |
| Export | SVG, PNG, JPG, WebP, with scale up to 8×, exact pixel width, quality, DPI metadata and **maximum file size** |
| Size control | Set a limit such as 200 KB. JPG and WebP lower quality until the file fits, then reduce pixels only if needed. PNG reduces pixels |
| Presentation | Padding, rounded corners, drop shadow, light or dark browser frame, solid, linear or radial backdrop, fixed canvases for social cards and posters |
| Convert any SVG | Open or drop an `.svg` file in the studio and export it to PNG, JPG or WebP |
| Batch | Download SVG, PNG, JPG and WebP together as one ZIP |
| Privacy | Typed form values masked by default, passwords always hidden, `data-private` blanked, exclude any selector, hide fixed elements |
| Developer friendly | Zero dependencies, UMD, ES module and TypeScript types, abortable, progress callback |

## Install the extension

The extension is not in a browser store yet. Install the packaged build or load the folder directly.

### Chrome and Edge

1. Download `photozone-svg-capture-chrome-1.0.0.zip` from [Releases](https://github.com/photozonegraphy-org/open-source/releases) and unzip it. Or run `npm run pack:extension` and unzip the file in `dist-extension/`. You can also use the `extension/` folder from this repository after running `npm run build`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder that contains `manifest.json`.
4. Pin the extension from the puzzle-piece menu.

### Firefox

1. Use `photozone-svg-capture-firefox-1.0.0.zip` from the same place.
2. Open `about:debugging#/runtime/this-firefox` and choose **Load Temporary Add-on**.
3. Select the zip file. Firefox removes temporary add-ons when it closes. Install a signed build for permanent use.

Firefox support is built from the same code and a separate manifest. It has had less testing than Chrome, so please report problems.

### Use it

Click the extension icon and choose **Pick an element**, **Select an area**, **Visible area** or **Full page**. The studio opens with your capture. Change the format and size on the right and press **Download**.

| Shortcut | Action |
| --- | --- |
| `Alt+Shift+E` | Pick an element |
| `Alt+Shift+R` | Select an area |
| `Alt+Shift+V` | Capture the visible area |
| `Alt+Shift+P` | Capture the full page |

Your browser may leave a shortcut unset if another extension uses it. Change them at `chrome://extensions/shortcuts`. While picking an element, the up arrow selects the parent, the down arrow goes back and Escape cancels. A full guide is built into the extension.

## Use the library

```bash
npm install @photozonegraphy/svg-capture
```

```js
import { capture, compose, rasterize } from "@photozonegraphy/svg-capture";

// 1. Capture. The target can be an element, a list of elements, "viewport", "page" or a region.
const shot = await capture(document.querySelector("#pricing"), { hideFixed: true });
console.log(shot.width, shot.height, shot.warnings);

// 2. Optional presentation.
const view = compose(shot, { frame: "browser", padding: 48, radius: 14, shadow: true, background: "linear" });

// 3. Export. Limit the file to 250 KB at up to 3x.
const png = await rasterize(view.svg, { format: "webp", scale: 3, maxBytes: 250 * 1024 });
console.log(png.width, png.height, png.bytes, png.quality, png.notes);
```

Capture needs a browser page. The library does not run in Node without a DOM. Load it from a CDN with a script tag if you prefer:

```html
<script src="https://cdn.jsdelivr.net/npm/@photozonegraphy/svg-capture/dist/svg-capture.js"></script>
<script>
  PhotoZoneSvgCapture.captureImage(document.body, { format: "png", raster: { scale: 2 } })
    .then((r) => PhotoZoneSvgCapture.download(r.blob, "page.png"));
</script>
```

### API

| Function | Returns | Purpose |
| --- | --- | --- |
| `capture(target, options)` | `{ svg, width, height, warnings, stats }` | Turns part of the page into an SVG string |
| `compose(result, options)` | `{ svg, width, height }` | Adds frame, padding, radius, shadow, backdrop, fixed canvas |
| `rasterize(svg, options)` | `{ blob, width, height, scale, quality, bytes, notes }` | SVG to PNG, JPG or WebP with size control |
| `captureImage(target, options)` | like `rasterize`, plus `capture` | Capture, compose and export in one call |
| `normalizeSvg(text)` | `{ svg, width, height }` | Gives any SVG file a pixel size from its `viewBox` |
| `zip(files)`, `download(blob, name)`, `filename(template, ctx)`, `minifySvg(svg)` | | Helpers used by the studio |

**Capture options**

| Option | Default | Meaning |
| --- | --- | --- |
| `images` | `"original"` | `"original"`, `"optimize"` or `"none"` |
| `imageQuality`, `imageMaxEdge` | `0.86`, `2400` | Used when optimizing images |
| `fonts` | `"embed"` | `"embed"` or `"none"` |
| `mask` | `"values"` | Replace typed form values with dots. Passwords are always hidden |
| `redact` | `[data-private],[data-sensitive]` | Selector of elements replaced by blank boxes |
| `exclude` | empty | Selector of elements left out |
| `hideFixed` | `false` | Leave out fixed and sticky elements |
| `pseudo` | `true` | Include `::before` and `::after` |
| `background` | `"auto"` | `"auto"`, `"transparent"` or a CSS colour for page-level captures |
| `timeout`, `signal` | `120000`, none | Cancel a capture |
| `fetchResource(url)` | none | Fallback loader for files the page cannot fetch. Return `{ dataURL }` |
| `onProgress({ stage })` | none | Progress callback |

**Raster options**

| Option | Default | Meaning |
| --- | --- | --- |
| `format` | `"png"` | `"png"`, `"jpg"` or `"webp"` |
| `scale` | `2` | Pixel multiplier. Reduced automatically if the browser canvas limit would be passed |
| `width` | none | Exact output width in pixels. Overrides `scale` |
| `quality` | `0.92` | For JPG and WebP |
| `maxBytes` | none | Largest allowed file size. See below |
| `dpi` | none | Written into PNG and JPG files |
| `background` | `"auto"` | Transparent for PNG and WebP, white for JPG, or any CSS colour |

TypeScript types are included.

## How size control works

With `maxBytes` set, JPG and WebP search for the highest quality that fits. If even the lowest quality is too large, the image is made smaller and the search repeats. PNG is lossless and has no quality setting, so it reduces pixels. `notes` tells you what changed, and the studio shows the final pixel size and file size before you download.

## How it works

1. The target and its descendants are cloned with their computed styles. Only values that differ from the tag default or from the inherited value are written, and identical rules share a class.
2. Pseudo-elements become real elements. Fixed elements become absolute, scroll offsets become transforms, shadow DOM is flattened and canvas and video become images.
3. Images, CSS backgrounds and used web font faces are fetched and embedded as data URIs. If a request is blocked the extension can fetch it for you.
4. The result is wrapped in one `<foreignObject>` inside an SVG. The browser draws it with its normal layout engine, and the raster step paints that onto a canvas.

## Limits

* The SVG holds live HTML and CSS inside a `foreignObject`. It scales sharply and looks like the page, but text and boxes are not separate vector shapes in Illustrator or Figma. Use Chrome or Firefox to open it.
* Fonts installed only on your computer are not embedded. A notice names them.
* Closed shadow roots, cross-origin iframes, DRM video and protected pages cannot be copied. Browser pages and extension stores are blocked by the browser.
* Images or fonts from other sites need either CORS access or the optional "all websites" permission.
* Browsers limit canvas size. The library lowers the scale automatically and reports it. Use SVG output for very large pages.
* Animations are captured as the current frame.

## Privacy

Everything runs on your device. See [PRIVACY.md](./PRIVACY.md). A capture can contain whatever is visible on the page, so review it before sharing.

## Develop

```bash
git clone https://github.com/photozonegraphy-org/open-source.git
cd open-source/PhotoZone-SVG-Capture
npm run build            # src/*.js -> dist/ and extension/lib/
npm test                 # build and syntax and manifest checks
npm run pack:extension   # zips for Chrome and Firefox in dist-extension/
```

Source lives in `src/`, numbered in load order: `00-util`, `10-styles`, `20-resources`, `30-clone`, `40-compose`, `50-raster`, `90-api`. Edit those, then run the build. Do not edit `dist/` or `extension/lib/svg-capture.js` by hand.

`test/` holds browser tests that use Playwright for Python and a fixture page with gradients, transforms, pseudo-elements, web fonts, canvas, inline SVG, shadow DOM, iframes and form controls:

```bash
pip install playwright && playwright install chromium
cd test/fixture && python3 -m http.server 8777 &
python3 test/e2e.py        # compares a capture with a real screenshot
python3 test/formats.py    # formats, size limits, targets
xvfb-run -a python3 test/ext.py element   # loads the extension and drives the studio
```

## Contributing and support

Issues and pull requests are welcome. Keep the library dependency-free and say honestly what a change can and cannot do. See the repository [CONTRIBUTING.md](../CONTRIBUTING.md) and [SECURITY.md](../SECURITY.md).

## License

MIT. See [LICENSE](./LICENSE) and [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md). The PhotoZone Graphy name and logo are not licensed for use as your own brand.
