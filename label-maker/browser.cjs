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

    const q = (id) => p.locator("#lb-" + id);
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
        if (temp && location === url) fs.writeFileSync(path.join(temp, "lab-" + name), data);
      };
      await p.setViewportSize({ width: 1390, height: 1110 });
      await p.goto(location);
      await pause();
      console.log(await q("status").textContent(), await q("error").textContent());
      assert.match(await q("status").innerText(), /8 labels/);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "lab-preview.png") });
      const badge = await save("pdf");
      record("badge.pdf", badge);
      const doc = await PDFDocument.load(badge);
      assert.equal(doc.getPageCount(), 1);
      assert(Math.abs((doc.getPage(0).getWidth() * 25.4) / 72 - 210) < 0.001);
      await q("example").selectOption("asset");
      assert.match(await q("status").innerText(), /12 labels/);
      const png = await save("png");
      record("asset.pdf", await save("pdf"));
      await p.addScriptTag({ path: path.join(dir, "../business-card-maker/vendor/jsQR.js") });
      const decoded = await p.evaluate(async (data) => {
        const im = new Image();
        im.src = "data:image/png;base64," + data;
        await im.decode();
        const c = document.createElement("canvas");
        c.width = Math.round((im.width / 210) * 70);
        c.height = Math.round((im.width / 210) * 52);
        const ctx = c.getContext("2d");
        ctx.drawImage(im, 0, 0);
        return [
          im.width,
          im.height,
          jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data,
        ];
      }, png.toString("base64"));
      assert.deepEqual(decoded, [2480, 3508, "PZ-1031"]);
      const csv = [
        "Name,Street,City,Postal code",
        ...Array.from({ length: 30 }, (_, i) => "StudioFixture " + (i + 1) + ",1 Example Road,Test,00001"),
      ].join("\n");
      await q("file").setInputFiles(file("clients.csv", csv));
      await q("status").filter({ hasText: "30 labels" }).waitFor();
      await tab("sheet");
      await q("preset").selectOption("us30");
      await pause();
      assert.match(await q("page").innerText(), /of 1/);
      await q("mark").click();
      const rect = await q("canvas").boundingBox();
      await p.mouse.click(rect.x + rect.width * 0.15, rect.y + rect.height * 0.1);
      assert.equal(await q("skip").inputValue(), "1");
      await q("mark").click();
      assert.match(await q("page").innerText(), /of 2/);
      await q("next").click();
      const letter = await save("pdf");
      record("letter.pdf", letter);
      const pages = await PDFDocument.load(letter);
      assert.equal(pages.getPageCount(), 2);
      assert(Math.abs(pages.getPage(0).getWidth() - 612) < 0.0001);
      record("proof.pdf", await save("proof"));
      await q("w").fill("95");
      await pause();
      assert(await q("pdf").isDisabled());
      await q("preset").selectOption("a21");
      await pause();
      assert(await q("pdf").isEnabled());
      await p.evaluate(() => {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(
          new File(
            ["BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Alex Test\r\nADR:;;7 Main Street;Oxford;;;UK\r\nEND:VCARD\r\n"],
            "x.vcf",
          ),
        );
        document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true }));
      });
      await q("status").filter({ hasText: "1 label ·" }).waitFor();
      assert.match(await q("source").inputValue(), /7 Main Street/);
      await q("file").setInputFiles(file("bad.csv", "name,city\nA,B,C"));
      await q("error").filter({ hasText: "columns" }).waitFor();
      assert.match(await q("source").inputValue(), /Alex Test/);
      await tab("data");
      await q("template").fill("{{Missing}}");
      await pause();
      assert(await q("pdf").isDisabled());
      await q("auto").click();
      assert(await q("pdf").isEnabled());
      await q("example").selectOption("badge");
      for (const width of [320, 390, 768, 821, 1030, 1440]) {
        await p.setViewportSize({ width, height: 850 });
        for (const name of ["design", "sheet", "data"]) {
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
      await q("clear").click();
      assert.equal(await q("source").inputValue(), "");
      assert(await q("png").isDisabled());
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
