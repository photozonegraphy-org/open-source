const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = path.resolve(__dirname, ".."),
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.MOTION_TEST_DATA;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1020 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(40000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });
    await p.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.href.startsWith(origin)) {
        const file = path.resolve(
          dir,
          "..",
          "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""),
        );
        if (file.startsWith(path.dirname(dir) + path.sep) && fs.existsSync(file)) {
          assets.add(path.basename(file));
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (u.href === site && process.env.MOTION_SITE) return r.fulfill({ path: process.env.MOTION_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });
    const status = () => p.locator("#status").innerText(),
      ready = async () => {
        await p.waitForFunction(() => !document.querySelector("#motionStudio").classList.contains("busy"));
        if (await p.locator("#download").isDisabled()) throw Error(await status());
      };
    const go = async (url) => {
      await p.goto(url);
      await ready();
      console.log(url, await p.locator("#metrics").innerText());
    };
    const click = (id) => p.locator("#" + id).click();
    await go(url);
    assert(!assets.has("u2netp.onnx"));
    if (temp) {
      await p.screenshot({ path: path.join(temp, "motion.png") });
      await p.screenshot({
        path: path.join(temp, "motion-preview.png"),
        clip: { x: 28, y: 54, width: 1384, height: 724 },
      });
    }

    if (!temp) throw Error("Set MOTION_TEST_DATA to the archive directory.");
    const names = fs
      .readdirSync(temp)
      .filter((f) => f.endsWith(".jpg") && fs.existsSync(path.join(temp, f.replace(".jpg", ".rgba"))))
      .sort();
    assert.equal(names.length, 300);
    await p.evaluate(() => {
      const list = document.createElement("input");
      list.id = "archive";
      list.type = "file";
      list.multiple = true;
      document.body.append(list);
    });
    await p.locator("#archive").setInputFiles(names.map((n) => path.join(temp, n)));
    p.setDefaultTimeout(360000);
    const report = await p.evaluate(async () => {
      const url = URL.createObjectURL(
        new Blob(
          [
            photoWeights.toString(),
            "\n",
            detailWeights.toString(),
            "\n",
            motionWeights.toString(),
            "\n",
            motionTools.toString(),
            "\n",
            deblurEngine.toString(),
            "\n",
            enhanceCodec.toString(),
            "\n(",
            deblurWorker.toString(),
            ")(",
            JSON.stringify(new URL("../", location.href).href),
            ")",
          ],
          { type: "text/javascript" },
        ),
      );
      const worker = new Worker(url);
      const call = (data) =>
        new Promise((resolve, reject) => {
          worker.onmessage = ({ data }) => {
            if (data.phase) return;
            if (data.error) reject(Error(data.error));
            else resolve(data);
          };
          worker.onerror = (e) => reject(Error(e.message));
          worker.postMessage(data);
        });
      const E = deblurEngine(photoWeights(), motionTools(motionWeights(), detailWeights())),
        report = { count: 0, changed: 0 };
      for (const file of document.querySelector("#archive").files) {
        const { w, h } = await call({ action: "open", file });
        const r = await call({
          action: "preview",
          layer: "result",
          o: { ...E.defaults, manual: true, length: 7, angle: 31 },
          limit: 256,
          whole: true,
        });
        if (
          !Number.isFinite(r.delta) ||
          r.data.length !== 4 * r.width * r.height ||
          !r.original.some((x) => x) ||
          r.data.length !== r.original.length ||
          !r.data.some((x) => x) ||
          Math.abs(r.width - (r.height * w) / h) > 4
        )
          throw Error(file.name);
        report.count++;

        if (r.data.some((v, i) => v !== r.original[i])) report.changed++;
      }
      worker.terminate();
      URL.revokeObjectURL(url);
      return report;
    });
    console.log(report);
    assert.equal(report.count, 300);
    assert.equal(report.changed, 300);

    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
