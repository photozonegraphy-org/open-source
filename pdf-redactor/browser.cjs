const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.PO_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [];
    p.setDefaultTimeout(30000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.href.startsWith(origin)) {
        const file = path.resolve(
          dir,
          "..",
          "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""),
        );
        if (file.startsWith(path.dirname(dir) + path.sep) && fs.existsSync(file)) {
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (u.href === site && process.env.PO_SITE) return r.fulfill({ path: process.env.PO_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#pr-" + id),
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

    const idle = () => p.waitForFunction(() => !document.querySelector("#pr-work").inert);
    const content = (id) => q(id).textContent();
    const load = async (location) => {
      await p.goto(location, { waitUntil: "domcontentloaded" });
      await idle();
      console.log(await content("summary"), await content("message"));
      assert.match(await content("count"), /2 pages/);
      await wait();
    };
    const pick = async (files) => {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles(files);
      await wait();
      await idle();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "pr.png") });
    const lib = require("../pdf-compressor/vendor/pdf-lib.min.js");
    async function fixture(secret) {
      const d = await lib.PDFDocument.create();
      d.setTitle("Secret title");
      d.setAuthor("Private Author");
      await d.attach(Uint8Array.from([65, 66, 67]), "secret.txt", { mimeType: "text/plain" });
      const page = d.addPage([500, 350]);
      page.drawText("Public document", { x: 50, y: 305, size: 18 });
      page.drawText(secret, { x: 70, y: 220, size: 17 });
      page.drawText("contact@example.org", { x: 60, y: 150, size: 14 });
      const form = d.getForm(),
        name = form.createTextField("sensitive-input");
      name.setText("Example value");
      name.addToPage(page, { x: 50, y: 65, width: 190, height: 30 });
      const b = d.addPage([380, 480]);
      b.setRotation(lib.degrees(90));
      b.setCropBox(15, 20, 340, 430);
      b.drawText("contact@example.org", { x: 55, y: 298, size: 16 });
      return Buffer.from(await d.save());
    }
    const run = async (id) => {
      await click(id);
      await idle();
    };
    async function verify() {
      await run("build");
      assert.match(await content("audit"), /Reopened/, await content("message"));
      assert(await q("download").isDisabled());
      await run("confirm");
      assert(await q("download").isDisabled());
      await run("confirm");
      assert(await q("download").isEnabled());
      const bytes = await save();
      const d = await lib.PDFDocument.load(bytes, { updateMetadata: false });
      assert.equal(d.getPageCount(), 2);
      assert.equal(d.getAuthor(), undefined);
      assert.equal(d.getTitle(), undefined);
      for (const k of ["Metadata", "Names", "AcroForm", "OpenAction"])
        assert(!d.catalog.has(lib.PDFName.of(k)));
      for (const page of d.getPages()) {
        assert.equal(page.node.Annots()?.size() || 0, 0);
        const r = page.node.Resources();
        assert.equal(r.lookup(lib.PDFName.of("XObject")).keys().length, 1);
      }
      await run("back");
      return bytes;
    }
    async function check(label) {
      assert.match(await content("count"), /2 covers/);
      await select("pattern", "phrase");
      await q("query").fill("sam rivera");
      await run("scan");
      assert.match(await content("message"), /^2 covers/);
      await run("undo");
      assert.match(await content("count"), /2 covers/);
      await run("redo");
      assert.match(await content("count"), /4 covers/);
      await select("pattern", "number");
      await run("scan");
      await select("pattern", "email");
      await run("scan");
      const demo = await verify();
      if (temp) fs.writeFileSync(path.join(temp, "pr-demo-" + label + ".pdf"), demo);
      await click("clear");
      assert(await q("build").isDisabled());
      await pick({ name: "bad.pdf", mimeType: "application/pdf", buffer: Buffer.from("incomplete") });
      assert.match(await content("message"), /unable to read/i);
      const exports = [];
      for (const secret of ["AAAAA", "BBBBB"]) {
        await pick({ name: "case.pdf", mimeType: "application/pdf", buffer: await fixture(secret) });
        assert.match(await content("count"), /2 pages/);
        await select("pattern", "email");
        const box = await q("layer").boundingBox();
        await p.mouse.move(box.x + box.width * 0.08, box.y + box.height * 0.24);
        await p.mouse.down();
        await p.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.45, { steps: 4 });
        await p.mouse.up();
        assert.match(await content("count"), /1 covers?/);
        await click("repeat");
        assert.match(await content("count"), /2 covers/);
        await run("undo");
        await select("pattern", "email");
        await run("scan");
        assert.match(await content("message"), /^2 covers/);
        await run("scan");
        assert.match(await content("message"), /^0 covers/);
        await select("pattern", "fields");
        await run("scan");
        assert.match(await content("message"), /^1 covers/);
        const result = await verify();
        exports.push(result);
      }
      assert(exports[0].equals(exports[1]), "Changing protected content changed the output");
      if (temp) fs.writeFileSync(path.join(temp, "pr-case-" + label + ".pdf"), exports[0]);
      await select("encoding", "jpeg");
      await select("dpi", "96");
      const jpg = await verify();
      assert(jpg.includes(Buffer.from("DCTDecode")));
      await run("demo");
      for (const width of [320, 375, 768, 1024, 1400]) {
        await p.setViewportSize({ width, height: 810 });
        await wait();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width));
        assert(
          await p.evaluate(() => {
            const r = document.getElementById("pr-sheet").getBoundingClientRect();
            return r.width > 100 && r.height > 80;
          }),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      console.log(
        label,
        "passed demo, search, upload, drawing, history, review, document structure, source independence, JPEG and responsive sizes",
      );
    }
    await check("standalone");
    if (process.env.PO_SITE) {
      await load(site);
      await check("website");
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
