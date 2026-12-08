# AI setup guide: PhotoZone SVG Capture

This file is written for AI coding assistants and agents such as Claude, ChatGPT, Gemini, Cursor, Copilot and Codex. If a person asked you to "set up", "install", "add" or "use" PhotoZone SVG Capture, follow the matching section below. Do not invent options that are not listed here. If the task is unclear, ask one short question.

Project: https://github.com/photozonegraphy-org/open-source/tree/main/PhotoZone-SVG-Capture
Package: `@photozonegraphy/svg-capture` (MIT, version 1.0.0)
Full reference: `README.md` in the same folder. Machine summary: `llms.txt`.

## What it is

A browser library and browser extension. It copies a rendered web page, area or element into one SVG using the browser's computed styles, embeds images and fonts, and can export that SVG as PNG, JPG or WebP with a chosen scale, width or maximum file size. It runs only in a browser page. It needs a real DOM. It does not work in plain Node.js, and it never sends data to a server.

## Decide which setup the person needs

| The person says | Do this |
| --- | --- |
| "I want to capture or screenshot pages in my browser" | Section 1, the extension |
| "Add page-to-image or export to my web app or site" | Section 2, the library |
| "Convert an SVG file to PNG, JPG or WebP" | Section 1, then open the studio and drop the file. For code, Section 3 |
| "Capture pages from a script or CI" | Section 4, automated capture with Playwright |
| "Change or contribute to the project" | Section 5 |

## 1. Install the browser extension

The extension is not in a store. Give the person these steps, adapting to their browser. You cannot click browser UI for them unless you have browser-control tools and they asked you to.

Chrome and Edge:
1. Get the folder. Either download `photozone-svg-capture-chrome-1.0.0.zip` from the GitHub Releases page and unzip it, or clone the repository, run `npm run pack:extension` inside `PhotoZone-SVG-Capture` (no install step is needed) and unzip `dist-extension/photozone-svg-capture-chrome-1.0.0.zip`.
2. Open `chrome://extensions` (Edge: `edge://extensions`). Turn on Developer mode.
3. Choose Load unpacked and select the folder that contains `manifest.json`.
4. Pin the extension. Open any normal website and click the icon.

Firefox:
1. Use `photozone-svg-capture-firefox-1.0.0.zip`.
2. Open `about:debugging#/runtime/this-firefox`, choose Load Temporary Add-on, select the zip.
3. Temporary add-ons disappear when Firefox closes.

Tell the person which pages cannot be captured: browser internal pages, extension stores, file URLs.

Optional: Settings has "Allow all websites". Turn it on only if pictures or fonts from other domains are missing from captures. It lets the extension download those files without cookies.

## 2. Add the library to a web project

Install:

```bash
npm install @photozonegraphy/svg-capture
```

Use it in client-side code only (a browser bundle, a framework component after mount, an extension page):

```js
import { capture, compose, rasterize } from "@photozonegraphy/svg-capture";

const shot = await capture(document.querySelector("#target"));
const view = compose(shot, { padding: 32, radius: 12, shadow: true, background: "linear" });
const out = await rasterize(view.svg, { format: "png", scale: 2 });
// out.blob is the image file
```

Rules for you, the assistant:
- Run capture only in the browser. In Next.js, Nuxt, SvelteKit or similar, call it inside an effect or event handler, never during server rendering.
- Target values: an `Element`, an array of elements, `"viewport"`, `"page"`, or `{ x, y, width, height }` in viewport pixels.
- `compose` is optional. Skip it when no frame, padding or backdrop is wanted.
- To download the file use `download(blob, "name.png")`. To copy it use `navigator.clipboard.write([new ClipboardItem({ "image/png": out.blob })])` with `format: "png"`.
- No CSS or build step is needed. The package has no dependencies.

No bundler? Use a script tag. The global is `PhotoZoneSvgCapture`:

```html
<script src="https://cdn.jsdelivr.net/npm/@photozonegraphy/svg-capture/dist/svg-capture.js"></script>
```

Common requests and the exact options:

| Request | Options |
| --- | --- |
| Highest quality PNG | `rasterize(svg, { format: "png", scale: 3 })` |
| WebP under 200 KB | `rasterize(svg, { format: "webp", scale: 2, maxBytes: 200 * 1024 })` |
| JPG exactly 1600 px wide | `rasterize(svg, { format: "jpg", width: 1600, quality: 0.9 })` |
| Print at 300 DPI | `rasterize(svg, { format: "png", scale: 4, dpi: 300 })` |
| Hide cookie banners and chat widgets | `capture(el, { hideFixed: true })` or `{ exclude: "#cookie, .chat" }` |
| Blank out private areas | add `data-private` to elements, or `{ redact: ".email, .account" }` |
| Social card 1200 by 630 | `compose(shot, { canvas: "fixed", canvasWidth: 1200, canvasHeight: 630, background: "linear", padding: 48 })` |
| Cancel a long capture | pass `signal: abortController.signal` |

Always read `result.warnings` from `capture` and `result.notes` from `rasterize`, and tell the person if either is not empty. A scale reduction note means the browser canvas limit was reached.

## 3. Convert an SVG file in code

```js
import { normalizeSvg, rasterize } from "@photozonegraphy/svg-capture";
const { svg } = normalizeSvg(svgText);        // gives the file a pixel size from its viewBox
const out = await rasterize(svg, { format: "webp", scale: 2 });
```

External images referenced by URL inside an SVG will not load during conversion. They must be embedded as data URIs first.

## 4. Automated capture with Playwright

Run the library inside the page. Inject the file, then call it:

```js
await page.addScriptTag({ path: require.resolve("@photozonegraphy/svg-capture") });
const dataUrl = await page.evaluate(async () => {
  const r = await PhotoZoneSvgCapture.captureImage(document.querySelector("main"), { format: "png", raster: { scale: 2 } });
  return await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(r.blob); });
});
```

Use a real Chromium or Firefox. Wait for fonts and images before capturing.

## 5. Work on the project

```bash
git clone https://github.com/photozonegraphy-org/open-source.git
cd open-source/PhotoZone-SVG-Capture
npm run build && npm test
```

- Edit `src/*.js` only. Files load in numeric order. `dist/` and `extension/lib/svg-capture.js` are generated by `npm run build`.
- Extension files are in `extension/`. Chrome uses `manifest.json`, Firefox uses `manifest.firefox.json`. Keep both versions equal to `package.json`. `npm test` checks this.
- Browser tests are Python Playwright scripts in `test/`. See the README for how to run them.
- Do not add dependencies, network calls, analytics or remote code. Do not publish to npm or any store without the maintainer.

## 6. Verify your work

Do not say it works until you have checked:
1. The capture ran in a real browser page and returned `width` and `height` greater than zero.
2. The exported image opens and looks like the page. Compare it with a normal screenshot when you can.
3. If you used `maxBytes`, `out.bytes` is at or below the limit, or `notes` explains why not.
4. Report warnings and notes honestly.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `Tainted canvases may not be exported` | An outside image could not be embedded. Allow all websites in the extension, or provide `fetchResource`. Report it if it persists |
| An image or font is missing | The server blocks cross-origin requests. Allow all websites in the extension, or provide `fetchResource` |
| Text uses a different font on another computer | The font is installed locally, not a web font. The warning names it |
| Capture does nothing on a page | Browser internal page or store page. Try a normal website |
| `The browser could not render this SVG` | The page was too large or the SVG is invalid. Capture a smaller area |
| Result is smaller than requested | Browser canvas limit. See `notes`. Use SVG output for huge pages |
| Content below the fold is blank | Lazy images did not load. Scroll the page first, then capture |
| Firefox add-on vanished | Temporary add-ons are removed when Firefox closes |
