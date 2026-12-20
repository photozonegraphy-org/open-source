// Run the three licensed exposures through registration and multiscale fusion.
const { chromium } = require("playwright-core"),
  path = require("node:path"),
  assert = require("node:assert/strict");
async function main() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage();
    const origin = "https://opensource.photozonegraphy.com/hdr-exposure-fusion/assets/";
    await p.route("**/*", (r) => {
      const file = r.request().url();
      if (
        !file.startsWith(origin) ||
        !["short.jpg", "middle.jpg", "long.jpg"].includes(file.slice(origin.length))
      )
        return r.abort();
      return r.fulfill({
        path: path.resolve(__dirname, "../assets", file.slice(origin.length)),
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    });
    for (const name of [
      "../../focus-stacking/src/engine.js",
      "../../focus-stacking/src/codec.js",
      "../src/engine.js",
    ])
      await p.addScriptTag({ path: path.resolve(__dirname, name) });
    const report = await p.evaluate(async () => {
      const E = exposureEngine(focusEngine());
      const frames = await Promise.all(
        ["short", "middle", "long"].map(async (k) =>
          focusCodec().decode(
            await (
              await fetch("https://opensource.photozonegraphy.com/hdr-exposure-fusion/assets/" + k + ".jpg")
            ).blob(),
          ),
        ),
      );
      const { w, h } = frames[0],
        o = E.setup(3, w, h);
      const A = E.pyramid(frames[1]),
        ts = frames.map((f, i) => (i === 1 ? E.identity() : E.align(A, E.pyramid(f), "shift")));
      const transform = E.transforms(o, ts);
      const reference = E.fuse(frames, transform, o);
      const target = E.fuse(frames, transform, o, { preview: true, wide: true });
      let max = 0;
      for (let i = 0; i < target.src.length; i++)
        max = Math.max(max, Math.abs(target.src[i] / 257 - reference.src[i]));
      const stats = [...frames, reference].map(({ src }) => {
        let clipped = 0,
          black = 0,
          mean = 0;
        for (let j = 0; j < src.length; j += 4) {
          const v = Math.max(src[j], src[j + 1], src[j + 2]);
          if (v === 255) clipped++;
          if (v < 2) black++;
          mean += 0.22 * src[j] + 0.71 * src[j + 1] + 0.07 * src[j + 2];
        }
        return { mean: (mean / (w * h)).toFixed(1), black, clipped };
      });
      return { stats, ts: ts.map((t) => [t.x.toFixed(2), t.y.toFixed(2), t.quality.toFixed(2)]), max };
    });
    console.log(report);
    assert(report.max < 0.506);

    const [short, middle, long, output] = report.stats;
    assert(output.clipped < middle.clipped && output.clipped < long.clipped);
    assert(output.black < short.black);
    assert(report.ts.every((t) => +t[2] > 0.75));
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
