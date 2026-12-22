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

    async function check(target) {
      await p.setViewportSize({ width: 1440, height: 1050 });
      await p.goto(target, { waitUntil: "domcontentloaded" });
      const $ = (s) => p.locator("#la-" + s);
      assert.equal(await $("model").inputValue(), "qwen2.5:1.5b");
      assert.equal(await $("model").locator("option").count(), 6);
      if (temp && target === url) await p.screenshot({ path: path.join(temp, "server-preview.png") });
      await p.locator('[data-mode="code"]').click();
      assert.equal(await $("model").locator("option").count(), 3);
      await $("model").selectOption("qwen2.5-coder:7b");
      assert.match(await $("size").innerText(), /4.7 GB/);
      await $("context").selectOption("16384");
      await $("output").selectOption("4096");
      await $("context").selectOption("2048");
      assert.equal(await $("output").inputValue(), "1024");
      await $("limit").selectOption("30");
      for (const [os, keyword] of [
        ["Linux", "sh start.command"],
        ["Windows", "Start PhotoZone.cmd"],
        ["macOS", "start.command"],
      ]) {
        await $("os").selectOption(os);
        assert((await $("instructions").innerText()).includes(keyword));
      }
      for (const width of [320, 600, 920, 960, 1400]) {
        await p.setViewportSize({ width, height: 980 });
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "layout " + width);
      }
      const [file] = await Promise.all([p.waitForEvent("download"), $("download").click()]);
      const z = await JSZip.loadAsync(fs.readFileSync(await file.path()), { checkCRC32: true });
      const config = JSON.parse(await z.file("setup.json").async("text"));
      assert.deepEqual(config, {
        model: "qwen2.5-coder:7b",
        context: 2048,
        output: 1024,
        rpm: 30,
        temperature: 0.2,
      });
      const expected = await JSZip.loadAsync(fs.readFileSync(path.join(dir, "server.zip")));
      assert.deepEqual(Object.keys(z.files).sort(), Object.keys(expected.files).sort());
      for (const name of Object.keys(z.files)) {
        assert.equal(z.files[name].dir, expected.files[name].dir);
        if (name !== "setup.json" && !z.files[name].dir)
          assert.deepEqual(await z.file(name).async("nodebuffer"), await expected.file(name).async("nodebuffer"));
      }
      assert(z.file("prompt-lab/engine.js") && z.file("lab-client.js"));
      assert(z.file("start.command").unixPermissions & 0o100);
      assert(z.file("Start PhotoZone.cmd"));
      console.log("Setup and ZIP verified", target, b.version());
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
