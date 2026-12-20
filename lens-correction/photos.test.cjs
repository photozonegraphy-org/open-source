// Optional local regression set. Input photos stay in the test browser.
const { chromium } = require("playwright-core"),
  fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
async function main() {
  const root = process.env.LENS_PHOTOS;
  if (!root) throw Error("Set LENS_PHOTOS to a directory containing JPEG photographs.");
  const files = fs.readdirSync(root).filter((x) => /\.jpe?g$/i.test(x));
  assert(files.length);
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage();
    await p.route("**/*", (r) => r.abort());
    for (const name of ["engine.js"]) await p.addScriptTag({ path: path.resolve(__dirname, name) });
    await p.evaluate(() => (window.engine = lensEngine()));
    let total = 0;
    for (let start = 0; start < files.length; start += 12) {
      const urls = files
        .slice(start, start + 12)
        .map((f) => fs.readFileSync(path.join(root, f)).toString("base64"));
      total += await p.evaluate(
        async ({ urls, start }) => {
          const c = document.createElement("canvas"),
            ctx = c.getContext("2d", { willReadFrequently: true });
          const w = (c.width = 160),
            h = (c.height = 108),
            E = window.engine;
          for (let id = 0; id < urls.length; id++) {
            const im = new Image();
            im.src = "data:image/jpeg;base64," + urls[id];
            await im.decode();
            ctx.drawImage(im, 0, 0, w, h);
            const pixels = ctx.getImageData(0, 0, w, h).data;
            const frame = { src: pixels, w, h },
              i = start + id;
            const o = {
              ...E.defaults,
              distortion: (i % 60) - 25,
              complex: (i % 21) - 10,
              rotate: (i % 23) - 11,
              cx: (i % 17) - 8,
              cy: (i % 19) - 9,
              blue: ((i % 14) - 7) * 0.08,
              red: ((i % 21) - 8) * 0.05,
              corners: (i % 5) - 2,
              protect: i % 100,
              green: i % 100,
              purple: (i * 3) % 100,
            };
            const a = E.render(frame, o),
              b = E.render(frame, o, { wide: true });
            if (a.clear || b.clear) throw Error("auto crop " + i);
            const neutral = E.render(frame, E.defaults);
            for (let j = 0; j < a.src.length; j++)
              if (neutral.src[j] !== pixels[j]) throw Error("neutral edit mismatch " + i);
            for (let j = 0; j < a.src.length; j++)
              if (Math.abs(a.src[j] - b.src[j] / 257) > 0.505)
                throw Error("preview/export mismatch " + (start + id));
          }
          return urls.length;
        },
        { urls, start },
      );
    }
    console.log(
      total + " photos at 160×108 passed neutral identity, auto crop and preview vs 16-bit export checks",
    );
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
