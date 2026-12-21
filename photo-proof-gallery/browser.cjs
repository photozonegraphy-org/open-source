const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.PG_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(10000);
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
      if (u.href === site && process.env.PG_SITE) return r.fulfill({ path: process.env.PG_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#pg-" + id),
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
      await p.goto(location);
      await p.waitForFunction(() => document.querySelector("#pg-summary")?.textContent.includes("photos"));
      await wait();
    };
    await load(url);
    const demo = async () => {
      await click("demo");
      await p.waitForFunction(() => document.querySelector("#pg-summary").textContent.startsWith("3 photos"));
    };
    await demo();
    if (temp) await p.screenshot({ path: path.join(temp, "pg-screen.png") });

    async function check() {
      const hostile = "Summer </script><script>window.injected=true</script> & friends";
      await value("title", hostile);
      await value("limit", "1");
      await select("edge", "720");
      const water = () =>
        p
          .locator("#pg-grid canvas")
          .first()
          .evaluate((e) => e.toDataURL());
      const first = await water();
      await select("place", "repeat");
      assert.notEqual(await water(), first);
      await select("fit", "cover");
      await select("theme", "light");
      await click("preview");
      await p.frameLocator("#pg-frame").locator(".open").first().waitFor();
      await click("close");
      const html = (await save()).toString();
      assert(!html.includes("lake.jpg"));
      const target = fs.mkdtempSync(path.join(require("os").tmpdir(), "proof-test-"));
      const file = path.join(target, "gallery.html");
      fs.writeFileSync(file, html);
      const guest = await b.newPage();
      guest.setDefaultTimeout(6000);
      guest.on("pageerror", (e) => errors.push(e.message));
      await guest.context().setOffline(true);
      await guest.goto(require("url").pathToFileURL(file).href);
      assert.equal(await guest.textContent("#title"), hostile);
      assert(!(await guest.evaluate(() => window.injected)));
      await guest.click(".open");
      await guest.waitForFunction(() => document.querySelector("#photo").naturalWidth === 720);
      await guest.selectOption("#stars", "5");
      await guest.fill("#notes", '=test "clip"');
      await guest.click("#toggle");
      await guest.click("#zoom");
      await guest.click("#next");
      await guest.click("#toggle");
      assert.match(await guest.textContent("#info"), /limit/);
      await guest.click("#close");
      await guest.click("#filter");
      assert.equal(await guest.locator("article:visible").count(), 1);
      const [d] = await Promise.all([guest.waitForEvent("download"), guest.click("#save")]);
      const buffer = fs.readFileSync(await d.path());
      const reply = { name: "reply.json", mimeType: "application/json", buffer };
      await guest.reload();
      await guest.setInputFiles("#file", reply);
      await guest.locator("#notice").filter({ hasText: "restored" }).waitFor();
      await guest.click(".open");
      assert.equal(await guest.inputValue("#notes"), '=test "clip"');
      await guest.setViewportSize({ width: 360, height: 800 });
      assert(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await guest.close();
      fs.unlinkSync(file);
      fs.rmdirSync(target);
      await p.reload();
      const paths = [
        "lens-correction/assets/station.jpg",
        "sensor-dust-remover/assets/arch.jpg",
        "saliency-map-generator/assets/lake.jpg",
      ].map((x) => path.resolve(dir, "..", x));
      const [picker] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await picker.setFiles([...paths, paths[0]]);
      await p.waitForFunction(() => document.querySelector("#pg-message").textContent.includes("Duplicate"));
      await q("file").setInputFiles({ name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("oops") });
      await p.waitForFunction(() =>
        document.querySelector("#pg-message").textContent.includes("Unsupported"),
      );
      await q("json").setInputFiles(reply);
      await q("report").filter({ hasText: "1 of 3 picked" }).waitFor();
      await click("only");
      assert.equal(await p.locator("#pg-grid article:visible").count(), 1);
      assert.match((await save("csv")).toString(), /lake.jpg",Yes,5,"'=test ""clip"""/);
      const zip = await require("../exif-photo-border/vendor/jszip/jszip.min.js").loadAsync(
        await save("zip"),
      );
      assert.deepEqual(Object.keys(zip.files), ["001_lake.jpg"]);
      assert((await zip.file("001_lake.jpg").async("nodebuffer")).equals(fs.readFileSync(paths[2])));
      await click("only");
      await click("sort");
      for (const width of [1440, 1100, 900, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        await wait();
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
        "file input, watermark, preview, offline picks, resume, feedback, ZIP and five widths",
      );
    }
    await check();
    if (process.env.PG_SITE) {
      await load(site);
      await demo();
      await check();
    }
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
