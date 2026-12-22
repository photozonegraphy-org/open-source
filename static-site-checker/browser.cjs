const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.PO_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  const url = origin + slug + "/";
  try {
    const context = await b.newContext(),
      p = await context.newPage(),
      errors = [];
    const JSZip = require("../exif-photo-border/vendor/jszip/jszip.min.js");
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (r.request().method() !== "GET" || decodeURIComponent(u.href).includes("PRIVATE_CONTENT"))
        errors.push(u.hostname);
      if (u.href.startsWith(origin)) {
        const file = path.resolve(dir, "..", "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""));
        if (file.startsWith(path.dirname(dir) + path.sep) && fs.existsSync(file)) {
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (u.href === site && process.env.PO_SITE) return r.fulfill({ path: process.env.PO_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      errors.push(u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#sc-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        console.log("Testing", id);
        const [d] = await Promise.all([
          p.waitForEvent("download", { timeout: 60000 }).catch(async (e) => {
            throw Error(e.message + " " + (await value("status")));
          }),
          click(id),
        ]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());
    async function check(location) {
      await p.setViewportSize({ width: 1440, height: 1030 });
      await p.goto(location, { waitUntil: "domcontentloaded", timeout: 60000 });

      const ready = async (msg) =>
        q("status")
          .filter({ hasText: msg })
          .waitFor({ timeout: 6500 })
          .catch(async (e) => {
            throw Error((await value("status")) + " " + e.message.slice(0, 130));
          });
      const open = async (buffer, name = "test.zip") =>
        q("files").setInputFiles({ name, mimeType: "application/zip", buffer });
      const report = async () => JSON.parse((await save("json")).toString());
      await ready("Sample report");
      assert.equal(await q("results").locator("details").count(), 6);
      await q("results").locator("summary").first().click();
      assert.match(await value("results"), /Match the exact spelling/);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "checker.png") });
      for (const width of [320, 390, 600, 849, 900, 1280]) {
        await p.setViewportSize({ width, height: 900 });
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          "overflow " + width,
        );
      }
      await q("level").selectOption("Error");
      assert.equal(await q("results").locator("details").count(), 2);
      await q("query").fill("sunset");
      assert.equal(await q("results").locator("details").count(), 1);
      await click("map");
      await ready("public URL");
      await click("clear");
      assert(await q("json").isDisabled());
      const z = new JSZip();
      z.file(
        "build/index.html",
        '<html lang="en"><head><title>Home</title></head><body><h1>Home</h1><script>throw Error("PRIVATE_CONTENT")</script><img src="https://blocked.test/out.png" alt=""><link href="app.css" rel="stylesheet"><a href="about#faq">About</a><a href="photos/">Photography</a><a href="https://example.org/site/hidden.html">Hidden</a><a href="https://example.org/beyond.html">Offsite</a></body></html>',
      );
      z.file("build/app.css", "/* url(skip.gif) */ body{background:url('img/rose%20one.png?v=2')}");
      z.file("build/img/rose one.png", Buffer.from([1, 2, 3, 4]));
      z.file(
        "build/about.html",
        '<title>About</title><h1 id="faq">About</h1><img srcset="img/rose%20one.png 1x, /site/img/rose%20one.png 2x" alt="">',
      );
      z.file("build/hidden.html", '<title>Hidden</title><meta name="robots" content="nofollow, noindex">');
      z.file("build/photos/index.html", '<title>Photos</title><a href="../index.html">Home</a>');
      z.file("build/empty.js", "");
      await open(await z.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
      await ready("Check complete");
      const first = await report();
      assert.equal(first.files, 7);
      assert.equal(first.pages.length, 4);
      assert(first.issues.some((i) => i.target === "about#faq" && i.level === "Error"));
      await q("base").fill("https://example.org/site");
      await q("clean").check();
      await click("run");
      await ready("Check complete");
      const full = await report();
      assert.deepEqual(
        full.issues.filter((i) => i.level === "Error"),
        [],
      );
      assert.equal(full.external.length, 2);
      assert(full.issues.some((i) => i.message === "Outside the deployment folder"));
      assert.equal(full.assets.find((a) => a.file.endsWith(".png")).references, 3);
      assert(full.pages.every((x) => x.reachable));
      const xml = (await save("map")).toString();
      assert.equal((xml.match(/<loc>/g) || []).length, 3);
      assert(xml.includes("/site/photos/") && !xml.includes("hidden"));
      assert((await save("csv")).toString().includes("Missing viewport"));
      for (const [name, count] of [
        ["Pages", 4],
        ["Assets", 3],
        ["External", 2],
      ]) {
        await p.locator('[data-tab="' + name + '"]').click();
        assert.equal(await q("results").locator("details").count(), count);
      }
      await open(Buffer.from("broken"));
      await ready("Previous report retained");
      await click("clear");
      await q("files").setInputFiles({
        name: "index.html",
        mimeType: "text/html",
        buffer: Buffer.from('<a href="=2+2">test</a>'.repeat(35)),
      });
      await ready("Check complete");
      assert((await save("csv")).toString().includes("'=2+2"));
      await click("next");
      assert.match(await value("showing"), /21–/);
      await click("prev");
      await click("clear");
      await q("folder").setInputFiles(path.join(__dirname, "../web-playground"));
      await ready("Check complete");
      const real = await report();
      assert.equal(real.pages.length, 1);
      assert(real.assets.some((x) => x.file === "vendor/editor.js" && x.references === 1));
      await click("clear");
      const transfer = await p.evaluateHandle(() => {
        const dt = new DataTransfer();
        dt.items.add(
          new File(
            ['<title>Drop test</title><svg><title>SVG title</title></svg><a href="#missing">Jump</a>'],
            "index.html",
            { type: "text/html" },
          ),
        );
        return dt;
      });
      await q("drop").dispatchEvent("drop", { dataTransfer: transfer });
      await ready("Check complete");
      const dropped = await report();
      assert.equal(dropped.pages[0].title, "Drop test");
      assert(dropped.issues.some((i) => i.message === "Fragment does not exist"));
      await transfer.dispose();
      await click("clear");
      // Exercise the Web Playground export engine and its actual multi-page project.
      await p.addScriptTag({ url: origin + "web-playground/starters.js" });
      await p.addScriptTag({ url: origin + "web-playground/engine.js" });
      const raw = await p.evaluate(async () =>
        Array.from(
          new Uint8Array(await (await Playground.zip(webExamples.portfolio, PZEditor, JSZip)).arrayBuffer()),
        ),
      );
      await open(Buffer.from(raw), "portfolio.zip");
      await ready("Check complete");
      const portfolio = await report();
      assert.equal(portfolio.pages.length, 2);
      assert.deepEqual(
        portfolio.issues.filter((x) => x.level === "Error"),
        [],
      );
      console.log(location, "passed", b.version());
    }
    await check(url);
    if (process.env.PO_SITE) await check(site);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
