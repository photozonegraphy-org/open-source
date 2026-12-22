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
    p.setDefaultTimeout(30000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", async (r) => {
      const u = new URL(r.request().url());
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

    const q = (id) => p.locator("#vc-" + id);
    const tab = (id) => p.locator('[data-tab="' + id + '"]').click();

    async function save(id) {
      const [download] = await Promise.all([p.waitForEvent("download", { timeout: 10000 }), q(id).click()]);
      return fs.readFileSync(await download.path());
    }

    p.on("dialog", (d) => d.accept());
    const core = require("./engine.js");
    const file = (name, text) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      await p.setViewportSize({ width: 1390, height: 1120 });
      await p.goto(location);
      await q("status").filter({ hasText: "Sample" }).waitFor();
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "vc-preview.png") });
      await tab("review");
      await q("merge").click();
      assert.equal(await q("list").locator("button").count(), 5);
      assert.match(await q("phones").inputValue(), /0164/);
      await q("undo").click();
      assert.equal(await q("list").locator("button").count(), 6);
      await q("input").setInputFiles([
        file(
          "test.csv",
          "Nick,Email,Phone,Phone 2,Notes,Street\r\nStudioFixture,studiofixture@example.com,+1 202 555 0114,01234,Secret,Hidden road\r\nMei,mei@example.com,0123456789,,,",
        ),
      ]);
      await q("mapping").waitFor();
      await q("cols").locator("select").first().selectOption("first");
      await q("apply").click();
      assert.equal(await q("count").innerText(), "2 of 2");
      assert.equal(await q("first").inputValue(), "StudioFixture");
      assert.equal(await q("phones").inputValue(), "+1 202 555 0114\n01234");
      await tab("share");
      assert(await q("code").isVisible());
      const pic = await save("png");
      assert.deepEqual([...pic.subarray(0, 4)], [137, 80, 78, 71]);
      await p.addScriptTag({ path: path.join(dir, "../business-card-maker/vendor/jsQR.js") });
      const data = await p.evaluate(async (base64) => {
        const img = new Image();
        img.src = "data:image/png;base64," + base64;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        c.getContext("2d").drawImage(img, 0, 0);
        return jsQR(c.getContext("2d").getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data;
      }, pic.toString("base64"));
      assert.match(data, /FN:StudioFixture/);
      assert.doesNotMatch(data, /Secret|Hidden road/);
      assert.equal((await save("one")).toString(), data);
      await q("shareNotes").check();
      assert.match((await save("one")).toString(), /Secret/);
      await q("list").locator("button").nth(1).click();
      assert(!(await q("shareNotes").isChecked()));
      await q("address").uncheck();
      await q("notesOpt").uncheck();
      const exported = (await save("vcf")).toString();
      assert.equal(core.readVcf(exported).rows.length, 2);
      assert.doesNotMatch(exported, /Secret|Hidden road/);
      await q("search").fill("202555");
      await q("scope").selectOption("filtered");
      assert.equal(core.readVcf((await save("vcf")).toString()).rows.length, 1);
      assert.doesNotMatch((await save("csv")).toString(), /Mei|Secret/);
      await q("input").setInputFiles([file("bad.vcf", "BEGIN:VCARD\nFN:X")]);
      await q("error").filter({ hasText: "No complete" }).waitFor();
      assert.equal(await q("count").innerText(), "1 of 2");
      await p.evaluate((text) => {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File([text], "a.vcf"));
        document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true }));
      }, exported);
      await q("count").filter({ hasText: "4 of 4" }).waitFor();
      await q("only").check();
      assert.equal(await q("list").locator("button").count(), 4);
      await tab("edit");
      await q("name").fill("<img src='https://studiofixture.test/'> " + "X".repeat(110));
      await p.waitForTimeout(220);
      assert.equal(await q("heading").locator("img").count(), 0);
      for (const width of [320, 390, 768, 860, 1100, 1440]) {
        await p.setViewportSize({ width, height: 850 });
        for (const id of ["edit", "review", "share"]) {
          await tab(id);
          const metrics = await p.evaluate(() => [
            document.documentElement.scrollWidth,
            innerWidth,
            document.querySelector("#lm").scrollWidth,
            document.querySelector("#lm").clientWidth,
          ]);
          assert(metrics[0] <= metrics[1] + 1 && metrics[2] <= metrics[3] + 1, id + " " + metrics);
        }
      }
      await q("clear").click();
      assert.equal(await q("list").locator("button").count(), 0);
      assert(!(await p.locator("#lm").textContent()).includes("StudioFixture"));
      await q("new").click();
      await q("first").fill("Alex");
      assert.equal(core.readVcf((await save("vcf")).toString()).rows[0].first, "Alex");
      console.log(location, "passed");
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
