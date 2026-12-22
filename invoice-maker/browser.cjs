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

    const q = (id) => p.locator("#iv-" + id);
    const tab = (id) => p.locator('[data-tab="' + id + '"]').click();

    async function save(id) {
      const [download] = await Promise.all([p.waitForEvent("download", { timeout: 30000 }), q(id).click()]);
      return fs.readFileSync(await download.path());
    }

    p.on("dialog", (d) => d.accept());

    const { PDFDocument } = require("../exif-photo-border/vendor/pdf-lib.min.js");
    const pause = () => p.waitForTimeout(240);
    const file = (name, body) => ({ name, mimeType: "text/plain", buffer: Buffer.from(body) });

    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      const record = (name, data) => {
        if (temp && location === url) fs.writeFileSync(path.join(temp, "iv-" + name), data);
      };
      await p.setViewportSize({ width: 1420, height: 1150 });
      await p.goto(location);
      await q("status").filter({ hasText: "1 page" }).waitFor();
      assert.equal(await q("total").innerText(), "USD 1,210.00");
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "iv-preview.png") });
      const simple = await save("download");
      record("sample.pdf", simple);
      const doc = await PDFDocument.load(simple);
      assert.equal(doc.getPageCount(), 1);
      assert(Math.abs((doc.getPage(0).getWidth() * 25.4) / 72 - 210) < 0.001);
      await q("kind").selectOption("Quote");
      assert.equal(await q("total").innerText(), "USD 1,510.00");
      assert.equal(await q("number").inputValue(), "Q-1042");
      await q("client").fill("StudioFixture & Co.");
      await q("clientInfo").fill("編集部 · 東京\nनमस्ते\nবাংলা");
      await tab("style");
      await q("paper").selectOption("Letter");
      await q("theme").selectOption("classic");
      const png = await p.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = c.height = 100;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#006355";
        ctx.fillRect(10, 10, 80, 80);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 58px Arial";
        ctx.fillText("N", 28, 70);
        return c.toDataURL().split(",")[1];
      });
      await q("logo").setInputFiles({
        name: "logo.png",
        mimeType: "image/png",
        buffer: Buffer.from(png, "base64"),
      });
      await p.waitForFunction(() => !document.getElementById("iv-remove").disabled);
      await q("logo").setInputFiles(file("fake.jpg", "not a photo"));
      await q("error").filter({ hasText: "Use a PNG" }).waitFor();
      const project = await save("save");
      assert.match(JSON.parse(project).document.logo, /^data:image\/png/);
      const quote = await save("download");
      record("quote.pdf", quote);
      assert.equal((await PDFDocument.load(quote)).getPage(0).getWidth(), 612);
      await q("new").click();
      await q("download").click();
      assert.match(await q("error").innerText(), /business name/);
      await q("file").setInputFiles(file("project.json", project));
      await q("convert").waitFor();
      await q("convert").click();
      assert.equal(await q("number").inputValue(), "INV-1042");
      assert.doesNotMatch(await q("terms").inputValue(), /quote expires/);
      await tab("style");
      await q("terms").fill("Payment by bank transfer.");
      await tab("details");
      await q("kind").selectOption("Quote");
      await q("convert").click();
      assert.equal(await q("terms").inputValue(), "Payment by bank transfer.");
      assert.equal(await q("client").inputValue(), "StudioFixture & Co.");
      await tab("items");
      await q("discount").fill("10");
      await q("tax").fill("5");
      await q("paid").fill("100");
      assert.equal(await q("total").innerText(), "USD 1,326.95");
      await q("mode").selectOption("included");
      assert.equal(await q("total").innerText(), "USD 1,259.00");
      await q("paid").fill("9000");
      assert(await q("download").isDisabled());
      await q("paid").fill("0");
      await q("add").click();
      assert.equal(await q("list").locator("textarea").count(), 4);
      await q("list").locator("textarea").last().fill("Extra");
      await q("list").getByRole("button", { name: "Remove item 4" }).click();
      const csv = [
        "Description,Quantity,Rate",
        ...Array.from(
          { length: 60 },
          (_, i) =>
            "StudioFixture line " +
            String(i + 1).padStart(3, "0") +
            " - studio photography and postproduction,2,25.50",
        ),
      ].join("\r\n");
      await q("csv").setInputFiles(file("lines.csv", csv));
      await p.waitForFunction(() => document.querySelectorAll("#iv-list textarea").length === 60);
      assert.equal(await q("total").innerText(), "USD 2,754.00");
      await q("forward").click();
      assert.match(await q("page").innerText(), /Page 2/);
      const long = await save("download");
      record("long.pdf", long);
      assert((await PDFDocument.load(long)).getPageCount() > 2);
      await q("csv").setInputFiles(file("bad.csv", "a,b,c\nx,y,z"));
      await q("error").filter({ hasText: "CSV headers" }).waitFor();
      assert.equal(await q("list").locator("textarea").count(), 60);
      await q("expand").click();
      await p.keyboard.press("Escape");
      assert.equal(await q("expand").getAttribute("aria-pressed"), "false");
      for (const width of [320, 390, 768, 831, 1040, 1440]) {
        await p.setViewportSize({ width, height: 850 });
        for (const name of ["details", "items", "style"]) {
          await tab(name);
          const metrics = await p.evaluate(() => [
            document.documentElement.scrollWidth,
            innerWidth,
            document.querySelector("#lm").scrollWidth,
            document.querySelector("#lm").clientWidth,
          ]);
          assert(metrics[0] <= metrics[1] + 1 && metrics[2] <= metrics[3] + 1, name + " " + metrics);
        }
      }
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
