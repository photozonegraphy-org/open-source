const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.RN_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(12000);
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
      if (u.href === site && process.env.RN_SITE) return r.fulfill({ path: process.env.RN_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#rn-" + id),
      click = (id) => q(id).click(),
      select = (id, v) => q(id).selectOption(v);
    const wait = () => p.waitForTimeout(320);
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
      await p.goto(location, { waitUntil: "domcontentloaded" });
      await p.waitForFunction(() => document.querySelector("#rn-summary")?.textContent.length > 0);
      await wait();
    };
    await load(url);
    await click("demo");
    await q("grid").locator("tr").first().waitFor();
    await wait();
    if (temp) await p.screenshot({ path: path.join(temp, "rn-screen.png") });

    const JSZip = require("../exif-photo-border/vendor/jszip/jszip.min.js");
    const lake = fs.readFileSync(path.resolve(dir, "../saliency-map-generator/assets/lake.jpg"));
    const rows = q("grid").locator("tr");
    async function pick(list, action = "open") {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(action)]);
      await chooser.setFiles(list);
      await rows.first().waitFor();
      await p.waitForFunction(() => !document.querySelector("#rn-open").closest(".lm-bar").inert);
    }
    async function check() {
      assert.equal(await rows.count(), 5);
      assert.match(await q("grid").innerText(), /2005-09-17/);
      assert.match(await q("grid").innerText(), /Canon PowerShot A70/);
      assert.equal(await q("to").innerText(), "Studio_0001.JPG");
      await select("filter", "paired");
      assert.equal(await rows.count(), 2);
      const zip = await JSZip.loadAsync(await save(), { checkCRC32: true });
      assert.equal(Object.keys(zip.files).length, 5);
      assert.ok(lake.equals(await zip.file("Studio_0001.JPG").async("nodebuffer")));
      assert.match(await zip.file("Studio_0001.xmp").async("string"), /xmpmeta/);
      const csv = (await save("csv")).toString();
      assert.equal(csv.trim().split("\r\n").length, 6);
      assert.ok(csv.includes('"IMG_0421.JPG","Studio_0001.JPG"'));
      await select("filter", "");
      await value("search", "0424");
      assert.equal(await rows.count(), 1);
      await value("search", "");
      await value("pattern", "{unknown}");
      assert.ok(await q("download").isDisabled());
      await select("preset", "{date}_{time}_{camera}_{seq}");
      await select("folders", "year");
      await q("options").locator("summary").filter({ hasText: "Text cleanup" }).click();
      await select("extension", "lower");
      assert.equal(await q("to").innerText(), "2005/20050917_185324_Canon-PowerShot-A70_0001.jpg");
      await select("fallback", "manual");
      assert.ok(await q("download").isDisabled());
      await value("manual", "2025-12-03");
      assert.match(await q("grid").innerText(), /20251203_No-time/);
      await q("profile").locator("summary").click();
      await click("save");
      await click("reset");
      await click("restore");
      assert.equal(await q("manual").inputValue(), "2025-12-03");
      assert.equal(await q("extension").inputValue(), "lower");
      await click("forget");
      assert.ok(await q("restore").isDisabled());
      await click("reset");
      await click("group");
      assert.match(await q("message").innerText(), /5 sets/);
      await click("reset");
      await click("clear");
      assert.equal(await rows.count(), 0);
      const raw = Buffer.alloc(4194321, 42);
      const file = (name, buffer = lake) => ({ name, buffer, mimeType: "application/octet-stream" });
      await pick([
        file("IMG_299.CR3", raw),
        file("IMG_299.CR3.xmp", Buffer.from("sidecar")),
        file("IMG_299.JPG"),
        file("notes.txt"),
        file("blank.JPG", Buffer.alloc(0)),
      ]);
      assert.match(await q("skipped").innerText(), /2 skipped/);
      assert.equal(await rows.count(), 3);
      await value("job", "Josh & Zoë");
      await value("start", "92");
      await value("pattern", "{job}_{seq}_{date}");
      const z = await JSZip.loadAsync(await save(), { checkCRC32: true });
      const stem = "Josh-&-Zoë_0092_20050917";
      assert.ok(raw.equals(await z.file(stem + ".CR3").async("nodebuffer")));
      assert.equal(await z.file(stem + ".CR3.xmp").async("string"), "sidecar");
      assert.ok(lake.equals(await z.file(stem + ".JPG").async("nodebuffer")));
      await rows.first().locator("button").click();
      assert.equal(await rows.count(), 2);
      await click("clear");
      await click("reset");
      await pick(path.resolve(dir, "../lens-correction/assets"), "folder");
      assert.match(await q("grid").innerText(), /assets\/station.jpg/);
      await click("clear");
      await p.evaluate(() => {
        const dt = new DataTransfer();
        for (let i = 0; i < 28; i++) dt.items.add(new File(["stub"], "IMG_" + i + ".NEF"));
        document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
      });
      await rows.first().waitFor();
      assert.equal(await rows.count(), 25);
      await click("next");
      assert.equal(await rows.count(), 3);
      await click("prev");
      await value("job", "B".repeat(80));
      for (const width of [1440, 1100, 950, 900, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 850 });
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      await click("clear");
      console.log(
        p.url(),
        "passed picker, drag/drop, folder, metadata, pagination, patterns, ZIP byte checks, CSV, mobile layout",
      );
    }
    await check();
    if (process.env.RN_SITE) {
      await load(site);
      await click("demo");
      await rows.first().waitFor();
      await wait();
      await check();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
