const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.DS_OUT;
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
    p.on("worker", () => workers++);
    let workers = 0;
    await p.context().route("**/*", (r) => {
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
      if (u.href === site && process.env.DS_SITE) return r.fulfill({ path: process.env.DS_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#ds-" + id),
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
      await p.goto(location, { waitUntil: "domcontentloaded" });
      await p.waitForFunction(() => document.querySelector("#ds-dims")?.textContent.includes("px"));
      await wait();
    };
    await load(url);

    if (temp) await p.screenshot({ path: path.join(temp, "ds-screen.png") });
    const idle = () => p.waitForFunction(() => !document.querySelector(".ds-layout").inert);
    const pick = async (files) => {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles(files);
      await wait();
      await idle();
    };

    const { PDFDocument } = require("../passport-photo/vendor/pdf-lib.min.js");
    const content = (id) => q(id).textContent();
    const make = async (w, h, type) => ({
      name: w + "." + type,
      mimeType: "image/" + type,
      buffer: Buffer.from(
        await p.evaluate(
          ([w, h, type]) => {
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            const ctx = c.getContext("2d");
            ctx.fillStyle = "#f9fbfc";
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = "#252525";
            ctx.fillRect(w * 0.25, h * 0.25, w * 0.5, h * 0.08);
            return c.toDataURL("image/" + type).split(",")[1];
          },
          [w, h, type],
        ),
        "base64",
      ),
    });
    const portrait = await make(480, 720, "jpeg"),
      landscape = await make(640, 320, "png"),
      square = await make(500, 500, "webp");
    async function check() {
      await idle();
      assert.match(await content("dims"), /90\d × 120\d/);
      const c = await q("source").boundingBox();
      await p.mouse.move(c.x + c.width * 0.1, c.y + c.height * 0.1);
      await p.mouse.down();
      assert.ok(await q("loupe").isVisible());
      await p.mouse.move(c.x + c.width * 0.18, c.y + c.height * 0.2, { steps: 5 });
      await p.mouse.up();
      assert.ok(await q("loupe").isHidden());
      assert.ok(await q("undo").isEnabled());
      await click("undo");
      await click("redo");
      await click("detect");
      await q("source").press("1");
      await q("source").press("Shift+ArrowRight");
      await click("undo");
      await pick([
        portrait,
        landscape,
        square,
        { name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("oops") },
      ]);
      assert.match(await content("message"), /1 skipped/);
      assert.equal(await content("summary"), "Page 1 of 3");
      await click("full");
      await click("cw");
      await wait();
      assert.equal(await content("dims"), "720 × 480 px");
      await click("undo");
      await wait();
      assert.equal(await content("dims"), "480 × 720 px");
      await select("preset", "ink");
      await value("threshold", 88);
      await wait();
      assert.equal(
        await q("result").evaluate((c) =>
          c
            .getContext("2d")
            .getImageData(0, 0, c.width, c.height)
            .data.every((v) => v === 0 || v === 255),
        ),
        true,
      );
      await click("apply");
      await click("right");
      assert.equal(await content("summary"), "Page 2 of 3");
      await q("pages").locator("button").first().click();
      await idle();
      assert.equal(await q("threshold").inputValue(), "88");
      await select("paperType", "auto");
      const doc = await PDFDocument.load(await save());
      assert.equal(doc.getPageCount(), 3);
      assert.deepEqual(
        doc.getPages().map((pg) => [Math.round(pg.getWidth() / 0.36), Math.round(pg.getHeight() / 0.36)]),
        [
          [640, 320],
          [480, 720],
          [500, 500],
        ],
      );
      await click("remove");
      await idle();
      assert.equal(await content("summary"), "Page 1 of 2");
      await select("format", "png");
      const png = await save();
      assert.equal(png.readUInt32BE(16), 480);
      assert.equal(png.readUInt32BE(20), 720);
      await select("format", "jpeg");
      assert.equal((await save()).readUInt16BE(0), 0xffd8);
      await select("format", "pdf");
      await select("paperType", "a4");
      const pdf = await PDFDocument.load(await save());
      assert.equal(pdf.getPageCount(), 2);
      assert.equal(Math.round(pdf.getPages()[0].getHeight()), 842);
      await click("clear");
      for (const kind of ["paste", "drop"]) {
        await p.evaluate(
          ({ kind, bytes }) => {
            const data = new DataTransfer();
            data.items.add(new File([Uint8Array.from(bytes)], "scan.png", { type: "image/png" }));
            document
              .querySelector("#lm")
              .dispatchEvent(
                kind === "paste"
                  ? new ClipboardEvent("paste", { clipboardData: data, bubbles: true })
                  : new DragEvent("drop", { dataTransfer: data }),
              );
          },
          { kind, bytes: [...landscape.buffer] },
        );
        await idle();
        assert.match(await content("name"), /scan.png/);
        await click("clear");
      }
      await pick([path.resolve(dir, "../saliency-map-generator/assets/lake.jpg")]);
      await click("full");
      await select("limit", "1600");
      await select("format", "png");
      assert.equal((await save()).readUInt32BE(16), 1600);
      for (const width of [1440, 1080, 920, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 850 });
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      console.log("Passed", p.url(), "worker launches", workers);
    }
    await check();
    if (process.env.DS_SITE) {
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
