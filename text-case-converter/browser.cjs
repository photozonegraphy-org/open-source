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
    p.setDefaultTimeout(25000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (block && (!u.href.startsWith(origin + slug + "/assets/") || (u.search && !/^\?v=\d+$/.test(u.search))))
        errors.push("request after load to " + u.hostname);
      if (r.request().method() !== "GET" || decodeURIComponent(u.href).includes("studiofixture"))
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

    let block = false;

    p.on("dialog", (d) => d.accept());
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (value) => {
            window.testCopy = value;
          },
        },
      });
    });
    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      block = false;
      await p.setViewportSize({ width: 1360, height: 1060 });
      await p.goto(location);
      const frame = location === site ? p.frameLocator("#tc-frame") : p;
      const q = (id) => frame.locator("#tc-" + id),
        tab = (id) => frame.locator('[data-tab="' + id + '"]').click();
      const edit = q("text"),
        change = (id) => frame.locator('[data-case="' + id + '"]').click();
      await q("status").filter({ hasText: "Ready" }).waitFor();
      await p.waitForTimeout(500);
      block = true;
      await q("example").click();
      await q("state").filter({ hasText: "Local review" }).waitFor({ timeout: 15000 });
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "tc-preview.png") });
      await q("issues").getByRole("button", { name: "receive", exact: true }).first().click();
      assert((await edit.inputValue()).includes("receive"));
      await q("issues").getByRole("button", { name: "We were", exact: true }).first().click();
      assert((await edit.inputValue()).includes("We were"));
      await q("lang").selectOption("gb");
      await edit.fill("This is speling.");
      await q("issues").getByRole("button", { name: "spelling", exact: true }).first().click({ timeout: 12000 });
      assert.equal(await edit.inputValue(), "This is spelling.");
      await q("lang").selectOption("off");
      await edit.fill("my good photo");
      await edit.evaluate((n) => n.setSelectionRange(3, 7));
      await change("upper");
      assert.equal(await edit.inputValue(), "my GOOD photo");
      await q("copy").click();
      assert.equal(await edit.evaluate(() => window.testCopy), "GOOD");
      await q("undo").click();
      assert.equal(await edit.inputValue(), "my good photo");
      await q("redo").click();
      assert.equal(await edit.inputValue(), "my GOOD photo");
      await tab("words");
      await q("alts").getByText("HELPFUL", { exact: true }).click();
      assert.equal(await edit.inputValue(), "my HELPFUL photo");
      await q("replace").locator("summary").click();
      await q("find").fill("photo");
      await q("with").fill("studiofixture $&");
      await q("all").click();
      assert.equal(await edit.inputValue(), "my HELPFUL studiofixture $&");
      const [download] = await Promise.all([p.waitForEvent("download"), q("save").click()]);
      assert.equal(fs.readFileSync(await download.path(), "utf8"), await edit.inputValue());
      await q("file").setInputFiles({
        name: "text.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("hello world\nNew design"),
      });
      await q("status").getByRole("button", { name: "Replace draft" }).click();
      await q("status").filter({ hasText: "imported" }).waitFor();
      await q("extra").selectOption("snake");
      await q("apply").click();
      assert.equal(await edit.inputValue(), "hello_world\nnew_design");
      await tab("stats");
      await q("metrics").filter({ hasText: "UTF-8" }).waitFor();
      await tab("review");
      await q("lang").selectOption("us");
      await edit.fill("We was using speling   suggestions.");
      await q("state").filter({ hasText: "Local review" }).waitFor();
      await q("spacing").click();
      assert.equal(await edit.inputValue(), "We was using speling suggestions.");
      if (location === site)
        assert(await p.evaluate(() => document.querySelector("#tc-frame").contentDocument === null));
      for (const width of [320, 390, 768, 921, 1100, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        await p.waitForTimeout(160);
        assert(
          await edit.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          "panel overflow " + width,
        );
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          "page overflow " + width,
        );
      }
      await q("clear").click();
      assert.equal(await edit.inputValue(), "");
      assert(await edit.evaluate(() => !localStorage.length && !sessionStorage.length));
      console.log("Passed review, selection, undo, vocabulary, export, import and widths", location);
    }
    assert.deepEqual(errors, []);
    console.log("Passed", b.version());
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
