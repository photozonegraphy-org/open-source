const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.PRINT_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1520, height: 1060 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(14000);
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
      if (u.href === site && process.env.PRINT_SITE) return r.fulfill({ path: process.env.PRINT_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#lm-" + id),
      click = (id) => q(id).click(),
      select = (id, v) => q(id).selectOption(v),
      cmd = (k, v) => p.locator("[data-" + k + "=" + v + "]").click();
    const wait = async () => {
      await p.waitForFunction(() => document.querySelector("#lm")?.getAttribute("aria-busy") === "false");
      await p.waitForTimeout(190);
    };
    const save = async (id = "download") => {
      const [d] = await Promise.all([p.waitForEvent("download"), click(id)]);
      return fs.readFileSync(await d.path());
    };
    const value = (k, v) =>
      q(k).evaluate((e, v) => {
        e.value = v;
        e.dispatchEvent(new Event("input", { bubbles: true }));
      }, v);
    const load = async (location) => {
      await p.goto(location);
      await p.waitForFunction(() => document.querySelector("#lm-pixels").innerText.includes("×"));
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "print-screen.png") });

    const api = require("../pdf-compressor/vendor/pdf-lib.min.js");
    const check = async (buf, pages, w, h, bleed = 0) => {
      const pdf = await api.PDFDocument.load(buf);
      assert.equal(pdf.getPageCount(), pages);
      for (const sheet of pdf.getPages()) {
        const t = sheet.getTrimBox();
        assert(
          Math.abs((sheet.getWidth() * 25.4) / 72 - w) < 0.001 &&
            Math.abs((sheet.getHeight() * 25.4) / 72 - h) < 0.001,
        );
        assert(
          Math.abs((t.x * 25.4) / 72 - bleed) < 0.001 &&
            Math.abs((t.width * 25.4) / 72 - w + 2 * bleed) < 0.001,
        );
      }
    };
    const inspect = async (buf, id) => {
      if (!temp) return;
      fs.writeFileSync(path.join(temp, "print-" + id + ".pdf"), buf);
      const raster = await p.evaluate(async (data) => {
        const base = "../pdf-compressor/vendor/pdfjs/";
        const lib = await import(base + "pdf.min.mjs");
        lib.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
        const doc = await lib.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) })
          .promise;
        const page = await doc.getPage(1);
        const viewport = page.getViewport({ scale: 760 / Math.max(...page.view.slice(-2)) });
        const c = document.createElement("canvas");
        c.width = viewport.width;
        c.height = viewport.height;
        await page.render({ viewport, canvasContext: c.getContext("2d") }).promise;
        const result = c.toDataURL().split(",")[1];
        await doc.destroy();
        return result;
      }, buf.toString("base64"));
      fs.writeFileSync(path.join(temp, "print-proof-" + id + ".png"), Buffer.from(raster, "base64"));
    };
    const output = async (f = "pdf") => {
      await click("export");
      await select("format", f);
      return save();
    };
    assert.equal(await q("pixels").innerText(), "2100 × 1500");
    await cmd("units", "mm");
    assert.equal(await q("width").inputValue(), "177.8");
    await value("bleed", 3);
    const single = await output();
    await check(single, 1, 183.8, 133, 3);
    await inspect(single, "single");
    await click("reset");
    await cmd("units", "in");
    for (const fmt of ["jpeg", "png"]) {
      const data = await output(fmt);
      if (fmt === "png") {
        assert.equal(data.readUInt32BE(41), 11811);
        assert.equal(data.readUInt32BE(45), 11811);
      } else {
        assert.equal(data.readUInt16BE(14), 300);
        assert.equal(data[13], 1);
      }
      if (temp) fs.writeFileSync(path.join(temp, "print-test." + fmt), data);
    }
    console.log("Single print, bleed and image density passed");
    await cmd("tab", "crop");
    await value("zoom", 142);
    await click("turnLeft");
    await click("undo");
    assert.equal(await q("zoom").inputValue(), "142");
    await click("cropReset");
    await cmd("mode", "copies");
    await value("ppi", 100);
    await value("copies", 99);
    assert(await q("export").isDisabled());
    await value("copies", 0);
    assert(await q("export").isEnabled());
    const copies = await output();
    await check(copies, 1, 210, 297);
    await inspect(copies, "copies");
    await cmd("mode", "poster");
    assert.match(await q("plan").textContent(), /8 sheets/);
    await click("map");
    await click("next");
    const poster = await output();
    await check(poster, 8, 210, 297);
    await inspect(poster, "poster");
    console.log("Copy layout and 8-page poster passed");
    const imgs = [
      "sensor-dust-remover/assets/arch.jpg",
      "lens-correction/assets/station.jpg",
      "saliency-map-generator/assets/lake.jpg",
      "focus-stacking/assets/butterfly.jpg",
      "film-negative-converter/assets/iris.jpg",
    ];
    await q("file").setInputFiles(imgs.map((s) => path.resolve(dir, "..", s)));
    await wait();
    await cmd("mode", "contact");
    await value("columns", 2);
    await value("rows", 2);
    await value("ppi", 150);
    await cmd("tab", "crop");
    assert.equal(await p.locator("[data-fit=fit]").getAttribute("aria-pressed"), "true");
    await cmd("mode", "print");
    await cmd("tab", "crop");
    await value("zoom", 135);
    await cmd("mode", "contact");
    await cmd("tab", "crop");
    assert.equal(await q("zoom").inputValue(), "100");
    await cmd("mode", "print");
    await cmd("tab", "crop");
    assert.equal(await q("zoom").inputValue(), "135");
    await cmd("mode", "contact");
    await cmd("tab", "queue");
    await click("later");
    const recipe = await save("saveProfile");
    assert(!recipe.toString().includes(".jpg"));
    await click("reset");
    await q("recipe").setInputFiles({ name: "layout.json", mimeType: "application/json", buffer: recipe });
    await wait();
    await cmd("tab", "size");
    await click("gridFit");
    assert.equal(await q("page").textContent(), "1 / 1");
    await click("undo");
    assert.equal(await q("page").textContent(), "1 / 2");
    const contact = await output();
    await check(contact, 2, 210, 297);
    await inspect(contact, "contact");
    const zip = await require("../film-negative-converter/vendor/jszip/jszip.min.js").loadAsync(
      await output("jpeg"),
    );
    assert.equal(Object.keys(zip.files).length, 2);
    console.log("5 sources, layout reload, contact pages and ZIP passed");
    await q("file").setInputFiles({
      name: "test.dng",
      mimeType: "image/x-adobe-dng",
      buffer: require("../focus-stacking/tests/dng.cjs")(),
    });
    await wait();
    assert.equal(await q("name").textContent(), "test.dng", await q("status").innerText());
    await q("file").setInputFiles({ name: "broken.jpg", mimeType: "image/jpeg", buffer: Buffer.from("xxx") });
    await wait();
    assert.equal(await q("name").textContent(), "test.dng");
    await click("clear");
    assert(await q("export").isDisabled());
    await click("example");
    await wait();
    if (process.env.PRINT_SITE) {
      await load(site);
      await p.evaluate(
        () =>
          (window.PZCCloudSave = {
            save: (files) => {
              window.saved = files[0].blob.size;
            },
          }),
      );
      await click("export");
      await click("cloud");
      await p.waitForFunction(() => window.saved > 1000);
    }
    for (const width of [1440, 1100, 900, 390, 320]) {
      await p.setViewportSize({ width, height: 826 });
      for (const key of ["size", "crop", "style", "queue"]) {
        await cmd("tab", key);
        const sizes = await p.evaluate(() => [
          innerWidth,
          document.documentElement.scrollWidth,
          document.querySelector("#lm").clientWidth,
          document.querySelector("#lm").scrollWidth,
        ]);
        assert(sizes[0] >= sizes[1] && sizes[3] <= sizes[2] + 1, width + " " + key + " " + sizes);
      }
    }
    console.log("DNG, recovery and responsive panels passed");
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
