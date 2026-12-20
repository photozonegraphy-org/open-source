// Optional local regression set. Input photos stay in the test browser.
const { chromium } = require("playwright-core"),
  fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
async function main() {
  const root = process.env.DUST_PHOTOS;
  if (!root) throw Error("Set DUST_PHOTOS to a directory containing JPEG photographs.");
  const files = fs.readdirSync(root).filter((x) => /\.jpe?g$/i.test(x));
  assert(files.length);
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage();
    await p.route("**/*", (r) => r.abort());
    for (const name of ["engine.js"]) await p.addScriptTag({ path: path.resolve(__dirname, name) });
    await p.evaluate(() => (window.engine = dustEngine()));
    let total = 0,
      results = [];
    for (let start = 0; start < files.length; start += 12) {
      const urls = files
        .slice(start, start + 12)
        .map((f) => fs.readFileSync(path.join(root, f)).toString("base64"));
      const batch = await p.evaluate(
        async ({ urls, start }) => {
          const c = document.createElement("canvas"),
            ctx = c.getContext("2d", { willReadFrequently: true });
          const w = (c.width = 320),
            h = (c.height = 216),
            E = window.engine;
          const scores = [];
          for (let id = 0; id < urls.length; id++) {
            const im = new Image();
            im.src = "data:image/jpeg;base64," + urls[id];
            await im.decode();
            ctx.drawImage(im, 0, 0, w, h);
            const pixels = ctx.getImageData(0, 0, w, h).data;
            const frame = { src: pixels, w, h },
              i = start + id;

            const neutral = E.render(frame, []);
            for (let j = 0; j < pixels.length; j++)
              if (neutral.src[j] !== pixels[j]) throw Error("neutral edit mismatch " + i);
            // Locate a fairly even patch without using the detector.
            let best = Infinity,
              x = 0.5,
              y = 0.5;
            for (let u = 18; u < w - 18; u += 18)
              for (let v = 18; v < h - 18; v += 18) {
                let m = 0,
                  s = 0;
                for (let l = -12; l <= 12; l += 2)
                  for (let k = -12; k <= 12; k += 2) {
                    const val = pixels[4 * ((v + l) * w + u + k) + 1];
                    s += val * val;
                    m += val;
                  }
                m /= 169;
                const variance = s / 169 - m * m + Math.max(0, 100 - m) ** 2;
                if (variance < best) {
                  best = variance;
                  x = u / w;
                  y = v / h;
                }
              }
            const r = 3 + (i % 5),
              dirty = E.simulate(frame, [[x, y, r, 0.14 + 0.025 * (i % 6)]]);
            const candidates = E.detect(dirty),
              found = candidates.find((p) => E.distance(p, { x, y }, w, h) <= r);
            const improvements = [];
            for (const method of E.methods) {
              const fix = { x, y, r: (1.7 * r) / h, ...E.defaults, method };
              const a = E.render(dirty, [fix]),
                b = E.render(dirty, [fix], { wide: true });
              let error = 0,
                after = 0;
              for (let j = 0; j < pixels.length; j++) {
                if (Math.abs(a.src[j] - b.src[j] / 257) > 0.505) throw Error("preview mismatch " + i);
                error += Math.abs(dirty.src[j] - pixels[j]);
                after += Math.abs(a.src[j] - pixels[j]);
              }
              improvements.push([after < error, after / error]);
            }
            const orig = E.detect(frame);
            scores.push([
              found?.score || 0,
              orig.map((p) => p.score),
              improvements,
              best <= 25,
              found
                ? E.render(dirty, [{ ...E.defaults, ...found }]).src.reduce(
                    (n, v, k) => n + Math.abs(v - pixels[k]),
                    0,
                  ) < dirty.src.reduce((n, v, k) => n + Math.abs(v - pixels[k]), 0)
                : false,
            ]);
          }
          return scores;
        },
        { urls, start },
      );
      total += batch.length;
      results.push(...batch);
    }
    console.log(total + " JPEGs at 320×216. Neutral identity and 16-bit render consistency passed.");
    for (const group of [results, results.filter((r) => r[3])]) {
      const strong = group.filter((r) => r[0] >= 70);
      console.log({
        total: group.length,
        matched: group.filter((r) => r[0]).length,
        atDefault: strong.length,
        improvedAtDefault: strong.filter((r) => r[4]).length,
        otherSuggestions: group.reduce((n, p) => n + p[1].filter((v) => v >= 70).length, 0),
      });
      for (let j = 0; j < 4; j++)
        console.log(
          ["Heal", "Smooth", "Lift", "Clone"][j],
          "improved at known position",
          group.filter((p) => p[2][j][0]).length,
        );
    }
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
