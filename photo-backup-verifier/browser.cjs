const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.BV_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(30000);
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
      if (u.href === site && process.env.BV_SITE) return r.fulfill({ path: process.env.BV_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#bv-" + id),
      click = (id) => q(id).click(),
      select = (id, v) => q(id).selectOption(v);
    const wait = () => p.waitForTimeout(320);
    const save = async (id = "download") => {
      const [d] = await Promise.all([p.waitForEvent("download"), click(id)]);
      return fs.readFileSync(await d.path());
    };
    const load = async (location) => {
      await p.goto(location);
      await p.waitForFunction(() => document.querySelector("#bv-summary")?.textContent.length > 0);
      await wait();
    };
    await load(url);

    const work = fs.mkdtempSync(path.join(require("os").tmpdir(), "pz-check-"));
    const fixture = fs.readFileSync(path.resolve(dir, "../saliency-map-generator/assets/lake.jpg"));
    const paths = [],
      directories = [];
    function folder(name, entries) {
      const folder = path.join(work, name),
        sub = path.join(folder, "DCIM");
      fs.mkdirSync(folder);
      fs.mkdirSync(sub);
      directories.push(sub, folder);
      for (const [key, data] of Object.entries(entries)) {
        const file = path.join(sub, key);
        fs.writeFileSync(file, data);
        paths.push(file);
      }
      return folder;
    }
    const original = folder("card", {
      "IMG.JPG": fixture,
      "IMG.xmp": "red",
      "IMG.CR3": "abc",
      "copy.CR3": "abc",
      "test.MOV": "abcdef",
    });
    const backup = folder("drive", {
      "IMG.JPG": fixture,
      "IMG.xmp": "red",
      "IMG.CR3": "abc",
      "extra.bin": "extra",
      "test.MOV": "abcdeg",
    });
    const picker = async (id, files) => {
      const [dialog] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
      await dialog.setFiles(files);
    };
    const ready = () => q("results").waitFor();
    const run = async () => {
      await click("run");
      await ready();
    };
    const rows = () => q("grid").locator("tr").count();
    const summary = () => q("summary").innerText();
    async function check() {
      await click("demo");
      await ready();
      assert.match(await summary(), /5 of 7/);
      if (temp && p.url() === url) await p.screenshot({ path: path.join(temp, "bv-screen.png") });
      await p.locator('[data-key="moved"]').click();
      assert.equal(await rows(), 1);
      await q("grid").locator("button").first().click();
      assert.match(await q("data").innerText(), /Sunset.NEF/);
      await click("close");
      await click("clear");
      await picker("folder0", original);
      await q("info0").filter({ hasText: "5 files" }).waitFor();
      await run();
      assert.equal(await rows(), 5);
      const manifest = await save("save");
      assert.equal(JSON.parse(manifest).files.length, 5);
      await picker("folder1", backup);
      await q("info1").filter({ hasText: "5 files" }).waitFor();
      await run();
      assert.match(await summary(), /3 of 5/);
      assert.equal(await rows(), 6);
      await click("duplicates");
      assert.equal(await rows(), 2);
      await click("duplicates");
      await select("type", "Sidecar");
      assert.equal(await rows(), 1);
      await select("type", "");
      await q("search").fill("copy");
      assert.equal(await rows(), 1);
      const report = (await save("csv")).toString();
      assert.match(report, /Missing.*DCIM\/copy.CR3/);
      assert(!report.includes("IMG.JPG"));
      await click("clear");
      await picker("load", { name: "card.json", mimeType: "application/json", buffer: manifest });
      await q("summary").filter({ hasText: "Manifest loaded" }).waitFor();
      await picker("folder1", backup);
      await q("info1").filter({ hasText: "5 files" }).waitFor();
      await run();
      assert.match(await summary(), /3 of 5/);
      await p.locator('[data-key="changed"]').click();
      assert.equal(await rows(), 1);
      await q("grid").locator("button").click();
      assert.match(await q("data").innerText(), /test.MOV/);
      assert.match(await q("data").innerText(), /First difference in chunk 1/);
      await click("close");
      await picker("load", { name: "invalid.json", mimeType: "application/json", buffer: Buffer.from("{}") });
      await q("summary").filter({ hasText: "rejected" }).waitFor();
      await click("clear");
      const files = Array.from({ length: 53 }, (_, i) => ({
        name: "image" + i + ".jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from(String(i)),
      }));
      await picker("files0", files);
      await picker("files1", files.reverse());
      await run();
      assert.match(await summary(), /53 of 53/);
      assert.equal(await rows(), 50);
      await click("next");
      assert.equal(await rows(), 3);
      await click("prev");
      for (const width of [1440, 1100, 900, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      assert.deepEqual(errors, []);
      console.log(
        "Passed",
        p.url(),
        "folder picks, file picks, JPEG, missing and changed data, manifest round trip, search, CSV, paging and responsive widths",
      );
    }
    try {
      await check();
      if (process.env.BV_SITE) {
        await load(site);
        await check();
      }
    } finally {
      for (const f of paths) fs.unlinkSync(f);
      for (const f of directories) fs.rmdirSync(f);
      fs.rmdirSync(work);
    }
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
