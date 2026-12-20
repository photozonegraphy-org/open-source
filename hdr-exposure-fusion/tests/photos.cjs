// Optional local regression set. Input photos stay in the test browser.
const { chromium } = require("playwright-core"),
  fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
async function main() {
  const root = process.env.HDR_PHOTOS;
  if (!root) throw Error("Set HDR_PHOTOS to a directory containing JPEG photographs.");
  const files = fs.readdirSync(root).filter((x) => /\.jpe?g$/i.test(x));
  assert(files.length);
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage();
    await p.route("**/*", (r) => r.abort());
    for (const name of ["../../focus-stacking/src/engine.js", "../src/engine.js"])
      await p.addScriptTag({ path: path.resolve(__dirname, name) });
    await p.evaluate(() => (window.engine = exposureEngine(focusEngine())));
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
            const frames = [0.45, 1, 1.96].map((k) => ({
              w,
              h,
              src: pixels.map((v, i) => (i % 4 === 3 ? v : v * k)),
            }));
            const o = E.setup(3, w, h),
              ts = frames.map(E.identity);
            o.depth = 1 + ((start + id) % 5);
            o.detail = (id * 14) % 100;
            o.deghost = (id % 3) * 50;
            const a = E.fuse(frames, ts, o, { preview: true }),
              b = E.fuse(frames, ts, o, { wide: true });
            if (a.used !== w * h || a.counts.reduce((x, y) => x + y) !== a.used)
              throw Error("coverage " + (start + id));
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
      total + " simulated exposure sets at 160×108 passed coverage and preview vs 16-bit export checks",
    );
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
