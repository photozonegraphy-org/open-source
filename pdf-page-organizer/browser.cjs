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

    const q = (id) => p.locator("#po-" + id),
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

    const idle = () => p.waitForFunction(() => !document.querySelector("#po-work").inert);
    const content = (id) => q(id).textContent();
    const load = async (location) => {
      await p.goto(location, { waitUntil: "domcontentloaded" });
      await idle();
      console.log(await content("summary"), await content("message"));
      await p.waitForFunction(() => document.querySelectorAll(".po-tile img").length === 6, null, {
        timeout: 12000,
      });
      await wait();
    };
    const pick = async (files) => {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles(files);
      await wait();
      await idle();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "po-screen.png") });
    const lib = require("../pdf-compressor/vendor/pdf-lib.min.js"),
      fflate = require("../pdf-compressor/vendor/fflate.min.js");
    async function inspect(buf) {
      return p.evaluate(async (src) => {
        const pdf =
          await import("https://opensource.photozonegraphy.com/pdf-compressor/vendor/pdfjs/pdf.min.mjs");
        const reader = await pdf.getDocument({
          data: Uint8Array.from(atob(src), (c) => c.charCodeAt(0)),
          isEvalSupported: false,
          standardFontDataUrl:
            "https://opensource.photozonegraphy.com/pdf-compressor/vendor/pdfjs/standard_fonts/",
        }).promise;
        try {
          const out = [];
          for (let i = 1; i <= reader.numPages; i++) {
            const pg = await reader.getPage(i);
            out.push([(await pg.getTextContent()).items.map((t) => t.str).join(" "), pg.rotate]);
          }
          return out;
        } finally {
          await reader.destroy();
        }
      }, Buffer.from(buf).toString("base64"));
    }
    async function file(name, labels) {
      const doc = await lib.PDFDocument.create();
      for (const label of labels) doc.addPage().drawText(label, { x: 50, y: 470 });
      return { name, mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) };
    }
    async function check() {
      const tiles = p.locator(".po-tile");
      assert.equal(await tiles.count(), 6);
      assert.equal(await p.locator(".po-tile img").count(), 6);
      await p.locator(".po-preview-btn").nth(3).click();
      await q("preview").locator("canvas").waitFor();
      await click("next");
      assert.match(await content("caption"), /Travel details/);
      await p.keyboard.press("Escape");
      await tiles.first().dragTo(tiles.nth(2), { targetPosition: { x: 5, y: 64 } });
      assert.match(await tiles.first().getAttribute("aria-label"), /page 2$/);
      await click("undo");
      await value("range", "7");
      await click("keep");
      assert.match(await content("message"), /positions/);
      await value("range", "6, 2, 2, 1");
      await click("keep");
      await tiles.nth(1).click();
      await click("cw");
      const items = await inspect(await save());
      assert.deepEqual(
        items.map((t) => t[1]),
        [0, 90, 0, 0],
      );
      for (const [i, name] of [
        "Trip expenses",
        "The river walk",
        "The river walk",
        "Riverside weekend",
      ].entries())
        assert.ok(items[i][0].includes(name), JSON.stringify(items));
      await select("format", "selected");
      assert.deepEqual(await inspect(await save("save")), [items[1]]);
      await select("format", "ranges");
      await value("groups", "1,4;3-2");
      const zip = fflate.unzipSync(await save());
      assert.deepEqual(Object.keys(zip), ["organized-001.pdf", "organized-002.pdf"]);
      assert.deepEqual(await inspect(zip["organized-001.pdf"]), [items[0], items[3]]);
      assert.deepEqual(await inspect(zip["organized-002.pdf"]), [items[2], items[1]]);
      await click("undo");
      await click("undo");
      assert.equal(await tiles.count(), 6);
      await click("redo");
      assert.equal(await tiles.count(), 4);
      await click("undo");
      await click("odd");
      await click("copy");
      assert.equal(await tiles.count(), 9);
      await click("remove");
      assert.equal(await tiles.count(), 6);
      const a = await file("fronts.pdf", ["front1", "front2", "front3"]),
        other = await file("backs.pdf", ["back2", "back1"]);
      await pick([a, other]);
      assert.equal(await tiles.count(), 5);
      await q("flip").check();
      await click("weave");
      assert.deepEqual(
        (await inspect(await save())).map((t) => t[0]),
        ["front1", "back1", "front2", "back2", "front3"],
      );
      await select("format", "fixed");
      await value("fixed", "2");
      const batch = fflate.unzipSync(await save());
      assert.equal(Object.keys(batch).length, 3);
      assert.deepEqual(await inspect(batch["organized-003.pdf"]), [["front3", 0]]);
      await pick([a, { ...other, buffer: Buffer.from("not a pdf") }]);
      assert.match(await content("message"), /No files added/);
      assert.equal(await tiles.count(), 5);
      await click("clear");
      assert.ok(await q("download").isDisabled());
      await pick([a]);
      assert.match(await content("summary"), /^1 file · 3 pages/);
      await tiles.first().click();
      await tiles.nth(1).click({ modifiers: ["Shift"] });
      await value("dest", "2");
      await click("move");
      assert.deepEqual(
        (await inspect(await save())).map((t) => t[0]),
        ["front3", "front1", "front2"],
      );
      await click("undo");
      await pick([other]);
      assert.equal(await tiles.count(), 5);
      for (const width of [1440, 1060, 951, 930, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 890 });
        await wait();
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
          0,
          "width " + width,
        );
        if (width === 390 && temp) await p.screenshot({ path: path.join(temp, "po-mobile.png") });
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      console.log(
        "Preview, drag, range, extraction, rotation, ZIP, undo, file picker, duplex and responsive checks passed",
      );
    }
    await check();
    if (process.env.PO_SITE) {
      await load(site);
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
