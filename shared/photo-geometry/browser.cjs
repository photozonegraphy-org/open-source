const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = path.resolve(__dirname, "../../"),
  origin = "https://opensource.photozonegraphy.com/",
  temp = process.env.GEOMETRY_DATA;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1020 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(22000);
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
        const file = path.resolve(dir, "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""));
        if (file.startsWith(dir + path.sep) && fs.existsSync(file)) {
          assets.add(path.basename(file));
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (
        u.hostname === "photozonegraphy.com" &&
        process.env.GEOMETRY_SITE &&
        /^\/tools\/(perspective-correction|photo-scan-splitter)$/.test(u.pathname)
      )
        return r.fulfill({ path: path.join(process.env.GEOMETRY_SITE, path.basename(u.pathname) + ".html") });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#pg-" + id),
      click = (id) => q(id).click(),
      read = (id) => q(id).textContent(),
      sel = (id, v) => q(id).selectOption(v);
    const ready = async () => {
      await p.waitForFunction(
        () =>
          document.querySelector("#pg")?.getAttribute("aria-busy") === "false" &&
          document.querySelector("#pg").dataset.ready === "true",
      );
      if (await q("single").isDisabled()) throw Error(await read("status"));
      await p.evaluate(
        () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))),
      );
    };
    const tab = (t) => p.locator('[data-tab="' + t + '"]').click();
    p.on("dialog", async (d) => d.accept());
    for (const slug of ["photo-scan-splitter", "perspective-correction"]) {
      const split = slug === "photo-scan-splitter";
      await p.goto(origin + slug + "/");
      await ready();
      console.log(slug, await read("status"), await read("dims"));
      if (temp) await p.screenshot({ path: path.join(temp, slug + ".png") });

      const image = (id) => q(id).evaluate((c) => c.toDataURL());
      const pieces = () => p.locator("#pg-strip button").count();
      const download = async (id) => {
        const [d] = await Promise.all([p.waitForEvent("download"), click(id)]);
        await ready();
        return fs.readFileSync(await d.path());
      };
      const sizeCheck = async () => {
        const [doc, win] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        assert(doc <= win, "overflow " + doc + " vs " + win);
      };
      const dimensions = async () => (await read("dims")).match(/\d+/g).map(Number);
      const drag = async (x, y, u, v) => {
        const r = await q("source").boundingBox();
        await p.mouse.move(x * r.width + r.x, y * r.height + r.y);
        await p.mouse.down();
        await p.mouse.move(u * r.width + r.x, v * r.height + r.y, { steps: 8 });
        await p.mouse.up();
        await ready();
      };
      await sizeCheck();
      if (split) assert.equal(await pieces(), 4);
      await click("snap");
      await ready();
      assert.match(await read("status"), /Snapped/);
      assert.equal(await q("live").isChecked(), false);
      await click("undo");
      await ready();
      await click("reset");
      if (split) {
        assert(await q("live").isChecked());
        await q("threshold").focus();
        await p.keyboard.press("ArrowRight");
        await p.waitForFunction(() =>
          document.querySelector("#pg-status").textContent.includes("frames detected"),
        );
        await ready();
        assert.equal(await pieces(), 4);
        await click("allTrim");
        await click("reset");
        await ready();
      }
      const dim = await dimensions();
      await click("right");
      await ready();
      assert.deepEqual(await dimensions(), dim.slice().reverse());
      await click("undo");
      await ready();
      assert.deepEqual(await dimensions(), dim);
      await click("redo");
      await ready();
      await click("left");
      await ready();
      const initial = await image("result");
      await click("flip");
      await ready();
      assert.notEqual(await image("result"), initial);
      await click("undo");
      await ready();
      assert.equal(await image("result"), initial);
      await click("draw");
      await drag(0.29, 0.34, 0.72, 0.68);
      assert.notDeepEqual(await dimensions(), dim);
      if (split) assert.equal(await pieces(), 5);
      const x = Number(await q("x").inputValue());
      await q("source").focus();
      await p.keyboard.press("ArrowRight");
      await ready();
      assert.equal(Number(await q("x").inputValue()), x + 1);
      await click("reset");
      await ready();
      await click("plus");
      await ready();
      assert.match(await read("z1"), /145/);
      await click("fit");
      await click("expand");
      await p.keyboard.press("Escape");
      assert.equal(await read("expand"), "Expand");
      if (split) {
        await click("next");
        await click("earlier");
        await ready();
        assert.match(await read("count"), /1 of 4/);
        await click("delete");
        assert.equal(await pieces(), 3);
        await click("detect");
        await ready();
        assert.equal(await pieces(), 4);
        await p.getByText("Split an even grid", { exact: true }).click();
        await q("cols").fill("3");
        await click("grid");
        await ready();
        assert.equal(await pieces(), 6);
        await q("cols").fill("10");
        await q("rows").fill("6");
        await click("grid");
        await ready();
        assert.equal(await pieces(), 60);
        await click("reset");
        await ready();
      } else {
        await click("level");
        await drag(0.15, 0.4, 0.85, 0.53);
        assert.match(await read("status"), /Leveled/);
        await click("full");
        await ready();
        assert.deepEqual(await dimensions(), [1500, 1150]);
        await tab("save");
        await sel("format", "png");
        const png = await download("single");
        assert.equal(png.readUInt32BE(16), 1500);
        assert.equal(png.readUInt32BE(20), 1150);
        await tab("geometry");
        await click("narrow");
        await ready();
        assert.notDeepEqual(await dimensions(), [1500, 1150]);
        await sel("aspect", "1");
        await ready();
        const d = await dimensions();
        assert.equal(d[0], d[1]);
        await click("reset");
        await ready();
      }
      await tab("look");
      await click("paper");
      await ready();
      assert.equal(await q("mode").inputValue(), "ink");
      assert.notEqual(initial, await image("result"));
      await click("restore");
      await ready();
      if (split) await click("apply");
      await tab("save");
      const plan = await download("savePlan");
      const saved = JSON.parse(plan.toString());
      assert.equal(saved.frames.length, split ? 4 : 1);
      assert(saved.frames.every((x) => x.auto));
      await click("reset");
      await q("plan").setInputFiles({ name: "preset.json", mimeType: "application/json", buffer: plan });
      await p.waitForFunction(() =>
        document.querySelector("#pg-status").textContent.startsWith("Loaded the layout"),
      );
      await ready();
      await q("size").fill("320");
      await ready();
      assert.equal(Math.max(...(await dimensions())), 320);
      for (const format of ["png", "jpeg", "webp"]) {
        await sel("format", format);
        const file = await download("single");
        const decoded = await p.evaluate(
          async (b) => {
            const blob = await (await fetch("data:image/" + b[0] + ";base64," + b[1])).blob();
            const bitmap = await createImageBitmap(blob);
            const result = [bitmap.width, bitmap.height];
            bitmap.close();
            return result;
          },
          [format, file.toString("base64")],
        );
        assert.deepEqual(decoded, await dimensions());
        if (format === "png") assert.equal(file.readUInt32BE(0), 0x89504e47);
        if (format === "jpeg") assert.equal(file.readUInt16BE(0), 0xffd8);
        if (format === "webp") assert.equal(file.toString("ascii", 8, 12), "WEBP");
      }
      if (split) {
        const JSZip = require("../../film-negative-converter/vendor/jszip/jszip.min.js");
        const zip = await JSZip.loadAsync(await download("export"));
        assert.deepEqual(
          Object.keys(zip.files),
          [1, 2, 3, 4].map((i) => "prints-00" + i + ".webp"),
        );
      }
      await q("file").setInputFiles(path.join(dir, "focus-stacking/assets/butterfly.jpg"));
      await ready();
      assert.match(await read("fileinfo"), /butterfly/);
      await q("file").setInputFiles({
        name: "bad.png",
        mimeType: "image/png",
        buffer: Buffer.from("invalid"),
      });
      await ready();
      assert.match(await read("fileinfo"), /butterfly/);
      assert.match(await read("status"), /supported image/);
      await click("clear");
      assert(await q("export").isDisabled());
      await click("demo");
      await ready();
      if (process.env.GEOMETRY_SITE) {
        await p.goto("https://photozonegraphy.com/tools/" + slug);
        await ready();
        await p.evaluate(
          () => (window.PZCCloudSave = { save: async (files) => (window.testExport = files[0]) }),
        );
        await click("cloud");
        await ready();
        assert.match(await p.evaluate(() => window.testExport.name), split ? /\.zip$/ : /\.jpg$/);
        await p.setViewportSize({ width: 375, height: 820 });
        await ready();
        await sizeCheck();
        if (temp) await p.screenshot({ path: path.join(temp, slug + "-mobile.png") });
        for (const width of [320, 390, 700, 1024, 1280, 1440]) {
          await p.setViewportSize({ width, height: 1020 });
          await sizeCheck();
        }
      }
      console.log("Exports and interactions passed", slug);
    }
    assert.deepEqual(errors, []);
    console.log("Browser checks passed");
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
