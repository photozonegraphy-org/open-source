const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = path.resolve(__dirname, ".."),
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.CULL_DATA;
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
      if (u.href === site && process.env.CULL_SITE) return r.fulfill({ path: process.env.CULL_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });
    const status = () => p.locator("#qc-live").innerText(),
      ready = async () => {
        await p.waitForFunction(
          () =>
            document.querySelector("#qc").getAttribute("aria-busy") === "false" &&
            document.querySelector("#qc").dataset.ready === "true",
          null,
          { timeout: 120000 },
        );
        if (await p.locator("#qc-label").isDisabled()) throw Error(await status());
      };
    const go = async (url) => {
      await p.goto(url);
      await ready();
      console.log(url, await p.locator("#qc-current").innerText());
    };
    const click = (id) => p.locator("#qc-" + id).click();
    await go(url);

    const read = (id) => p.locator("#qc-" + id).innerText(),
      tab = (id) => p.locator('[data-tab="' + id + '"]').click();
    const sel = (id, v) => p.locator("#qc-" + id).selectOption(v);
    const portraits = path.join(dir, "../business-card-maker/assets/photos/");
    console.log(await read("origin"), await status(), await read("captionA"), await read("captionB"));
    assert(!assets.has("face.onnx"));
    if (temp) await p.screenshot({ path: path.join(temp, "cull.png") });
    assert.match(await read("origin"), /10 photos · 3 groups/);

    const jszip = require("../../film-negative-converter/vendor/jszip/jszip.min.js");
    const download = async (id) => {
      const [ev] = await Promise.all([p.waitForEvent("download", { timeout: 60000 }), click(id)]);
      await ready();
      return fs.readFileSync(await ev.path());
    };
    const zip = async (id) => jszip.loadAsync(await download(id));
    const mark = (decision) => p.locator('[data-mark="' + decision + '"]').click();
    const sizeCheck = async () => {
      const dims = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert(dims[0] <= dims[1], dims);
    };
    await sizeCheck();
    if (temp)
      await p.screenshot({
        path: path.join(temp, "cull-preview.png"),
        clip: { x: 20, y: 54, width: 1400, height: 938 },
      });
    await sel("filter", "exact");
    assert.match(await read("position"), /1 \/ 2/);
    await click("resetFilter");
    await p.locator("#qc-strip .qc-card").first().click();
    await ready();
    await click("native");
    assert.match(await read("captionA"), /100%/);
    assert.match(await read("captionB"), /100%/);
    await sel("overlay", "focus");
    const image = () => p.locator("#qc-a").evaluate((c) => c.toDataURL());
    const peaked = await image();
    await sel("overlay", "normal");
    assert.notEqual(peaked, await image());
    await click("fit");
    await click("pin");
    await ready();
    assert.match(await read("titleB"), /Pinned · butterfly-01/);
    await click("swap");
    await ready();
    assert.equal(await read("current"), "butterfly-01.jpg");
    await click("pin");
    await p.keyboard.press("5");
    await p.keyboard.press("p");
    assert.match(await read("metrics"), /1 picked/);
    await click("undo");
    assert.match(await read("metrics"), /0 picked/);
    await click("redo");
    await sel("label", "Green");
    await p.locator("#qc-note").fill("Print, retouch");
    await p.locator("#qc-note").blur();
    await click("next");
    await mark("reject");
    assert.match(await read("metrics"), /1 rejected/);
    await tab("groups");
    await sel("threshold", "1");
    assert.match(await read("origin"), /9 groups/);
    await sel("threshold", ".875");
    await sel("gap", "1");
    assert.match(await read("origin"), /9 groups/);
    await sel("gap", "0");
    await click("plan");
    assert.equal(await p.locator("#qc-grid button").count(), 2);
    await click("accept");
    assert.match(await read("metrics"), /3 picked/);
    await click("export");
    const json = await download("project");
    const session = JSON.parse(json.toString());
    assert.equal(session.frames[0].rating, 5);
    assert.equal(session.frames[0].label, "Green");
    assert.equal(session.frames[0].note, "Print, retouch");
    const list = (await download("list")).toString().split("\r\n");
    assert.equal(list.length, 3);
    assert.equal(new Set(list.map((name) => name.split("-")[0])).size, 3);
    const report = (await download("csv")).toString();
    assert.match(report, /"Print, retouch"/);
    assert(!assets.has("pdf-lib.min.js"));
    await p.locator("#qc-sheetTitle").fill("Client selects");
    const PDF = require("../../passport-photo/vendor/pdf-lib.min.js");
    const contact = await PDF.PDFDocument.load(await download("sheet"));
    assert.equal(contact.getPageCount(), 1);
    assert.equal(contact.getTitle(), "Client selects");
    const originals = await zip("download");
    assert.equal(Object.keys(originals.files).length, 3);
    const bytes = await originals.file("butterfly-01.jpg").async("nodebuffer");
    const proof = await zip("proofs");
    assert.equal(Object.keys(proof.files).length, 3);
    assert.equal((await proof.file("butterfly-01.jpg").async("nodebuffer")).readUInt16BE(0), 0xffd8);
    await click("xmp");
    assert.match(await status(), /proprietary RAW/);
    await click("undo");
    await p
      .locator("#qc-session")
      .setInputFiles({ name: "review.json", mimeType: "application/json", buffer: json });
    await p.waitForFunction(() => document.querySelector("#qc-live").innerText.includes("Restored 10"));
    assert.match(await read("metrics"), /3 picked/);
    await click("expand");
    await p.keyboard.press("Escape");
    assert.equal(await read("expand"), "Expand");
    console.log("Review, metadata, grouping, keyboard, linked zoom, shortlist and session checks passed");
    const bad = { name: "bad.png", mimeType: "image/png", buffer: Buffer.from("invalid") };
    const copy = { name: "butterfly-01.jpg", mimeType: "image/jpeg", buffer: bytes };
    p.on("dialog", (event) => event.accept());
    await p.locator("#qc-files").setInputFiles([bad, copy, copy]);
    await ready();
    assert.match(await status(), /1 skipped/);
    await tab("save");
    await sel("scope", "all");
    const again = await zip("download");
    assert.deepEqual(await again.file(copy.name).async("nodebuffer"), bytes);
    assert.deepEqual(await again.file("repeated-2/" + copy.name).async("nodebuffer"), bytes);
    await p.locator("#qc-files").setInputFiles(bad);
    await ready();
    assert.match(await read("origin"), /2 photos/);
    await p.setViewportSize({ width: 375, height: 812 });
    await sizeCheck();
    if (temp) await p.screenshot({ path: path.join(temp, "cull-mobile.png") });
    await p.setViewportSize({ width: 1440, height: 1020 });

    await p.locator("#qc-files").setInputFiles(path.join(portraits, "0.jpg"));
    await ready();
    await tab("ai");
    await click("find");
    await ready();
    console.log(await read("faceInfo"), await status());
    assert(assets.has("face.onnx"));
    assert.match(await read("faceInfo"), /1 found/);
    await p.locator("#qc-faceList button").first().click();
    await click("unload");
    const dng = require("../../film-negative-converter/tests/dng.cjs")();
    await p
      .locator("#qc-files")
      .setInputFiles({ name: "photo.dng", mimeType: "image/x-adobe-dng", buffer: dng });
    await ready();
    console.log(await read("info"), await status());
    assert.match(await read("info"), /RAW preview/);

    await tab("save");
    await sel("scope", "all");
    await click("xmp");
    assert.match(await status(), /proprietary RAW/);

    const localFormats = await p.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 144;
      canvas.height = 80;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#11aa88";
      ctx.fillRect(0, 0, 144, 80);
      ctx.fillStyle = "#456";
      ctx.fillRect(42, 0, 51, 80);
      return ["png", "webp"].map((ext) => canvas.toDataURL("image/" + ext).split(",")[1]);
    });
    const pair = localFormats.map((data, i) => ({
      name: i ? "test.webp" : "test.png",
      mimeType: i ? "image/webp" : "image/png",
      buffer: Buffer.from(data, "base64"),
    }));
    await p.locator("#qc-files").setInputFiles(pair);
    await ready();
    assert.match(await read("origin"), /2 photos/);
    await p.locator("#qc-files").setInputFiles(Array.from({ length: 501 }, () => pair[0]));
    await ready();
    assert.match(await status(), /500 images/);
    await p.evaluate(() => {
      const input = document.querySelector("#qc-files");
      const d = new DataTransfer();
      d.items.add(new File(["bad"], "skip.jpg"));
      input.files = d.files;
      input.dispatchEvent(new Event("change"));
      document.querySelector("#qc-stop").click();
    });
    await ready();
    assert.match(await status(), /Canceled/);
    assert.match(await read("origin"), /2 photos/);
    await p.locator("#qc-search").fill("no-results");
    assert.equal(await read("position"), "0 photos");
    await click("resetFilter");
    await ready();
    await p.locator("#qc-a").focus();
    await p.keyboard.press("ArrowRight");
    await p.keyboard.press("p");
    await p.keyboard.press("1");
    assert.match(await read("metrics"), /1 picked/);
    await p.keyboard.press("Control+z");
    await p.keyboard.press("Control+Shift+z");
    assert.equal(await p.locator("#qc-stars [aria-pressed=true]").count(), 1);
    if (process.env.CULL_RAW) {
      const raw = process.env.CULL_RAW.split(path.delimiter);
      await p.locator("#qc-files").setInputFiles(raw);
      await ready();
      console.log("RAW", await status(), await read("info"), await read("meta"));
      assert.match(await read("info"), /RAW preview/);
      if ((await status()).includes("RAW warning")) {
        const warnings = await p.locator(".qc-card small").filter({ hasText: "RAW warning" }).count();
        assert(warnings > 0);
        await tab("groups");
        await p.locator("#qc-target").fill(String(raw.length));
        await click("plan");
        if (warnings !== raw.length) {
          assert.equal(await p.locator("#qc-grid button").count(), raw.length - warnings);
          await click("cancelPlan");
          await p.locator("#qc-grid button").first().click();
          await ready();
        }
        await tab("review");
      }
      await mark("pick");
      await p.locator("[data-star='4']").click();
      await sel("label", "Blue");
      await click("export");
      await sel("scope", "all");
      const sidecars = await zip("xmp");
      assert.equal(Object.keys(sidecars.files).length, raw.length);
      const xml = await sidecars.file(path.parse(raw[0]).name + ".xmp").async("text");
      assert.match(xml, /Rating="4"/);
      assert.match(xml, /Label="Blue"/);
      assert(
        !(await p.evaluate(
          (s) => new DOMParser().parseFromString(s, "application/xml").querySelector("parsererror") !== null,
          xml,
        )),
      );
    }

    const dirPhotos = process.env.CULL_BATCH;
    if (dirPhotos) {
      const photos = fs
        .readdirSync(dirPhotos)
        .filter((f) => /\.jpg$/i.test(f))
        .slice(0, 500)
        .map((f) => path.resolve(dirPhotos, f));
      const start = Date.now();
      await p.locator("#qc-files").setInputFiles(photos);
      await ready();
      assert.match(await read("origin"), new RegExp(photos.length + " photos"));
      console.log(await read("origin"), Date.now() - start, "ms");
      if (photos.length > 48) {
        await click("nextPage");
        await ready();
        assert.match(await read("position"), /Page 2/);
      }
      await click("export");
      await sel("scope", "all");
      await sel("columns", "5");
      await p.locator("#qc-sheetRatings").check();
      const report = await PDF.PDFDocument.load(await download("sheet"));
      console.log("PDF pages", report.getPageCount());
      assert.equal(report.getPageCount(), Math.ceil(photos.length / 30));
    }
    if (process.env.CULL_SITE) {
      await go(site);
      await mark("pick");
      await p.evaluate(
        () => (window.PZCCloudSave = { save: async (files) => (window.cloudFile = files[0]) }),
      );
      await click("export");
      await click("cloud");
      await ready();
      assert.equal(await p.evaluate(() => window.cloudFile.name), "photozone-proofs.zip");
      await p.setViewportSize({ width: 360, height: 800 });
      await sizeCheck();
      await click("clear");
      assert(await p.locator("#qc-label").isDisabled());
      await click("demo");
      await ready();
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
