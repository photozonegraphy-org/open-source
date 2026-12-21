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
    const p = await b.newPage({ hasTouch: true, viewport: { width: 1530, height: 1060 } }),
      errors = [];
    p.setDefaultTimeout(9000);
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

    const q = (id) => p.locator("#j-" + id),
      click = (id) => q(id).click(),
      select = (id, v) => q(id).selectOption(v);
    const wait = () => p.waitForTimeout(320);
    const save = async (id = "share") => {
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
      await p.locator(".j-piece").first().waitFor({ timeout: 5000 });
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "jg.png") });

    const board = q("board");
    const piece = (id) => p.locator(".j-piece[data-piece='" + id + "']");
    const count = async (n) => assert.equal(await q("count").textContent(), n);
    const order = () => p.locator(".j-piece").evaluateAll((bs) => bs.map((b) => b.dataset.piece));
    const hash = () => board.evaluate((c) => c.toDataURL().slice(4000, 4900));
    const photo = async (name, width, height) => {
      const data = await p.evaluate(
        ([w, h]) => {
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const g = c.getContext("2d");
          g.fillStyle = "#72577f";
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#ffce12";
          g.fillRect(0, 0, w * 0.45, h);
          g.fillStyle = "orange";
          g.fillRect(0, 0, w, h * 0.4);
          return c.toDataURL("image/jpeg");
        },
        [width, height],
      );
      return { name, mimeType: "image/jpeg", buffer: Buffer.from(data.split(",")[1], "base64") };
    };
    async function open(file) {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles(file);
      await wait();
    }
    async function check() {
      await count("0 / 12");
      const original = await hash();
      await select("scene", "1");
      assert.notEqual(await hash(), original);
      await select("scene", "2");
      for (const n of ["96", "48", "24", "6", "12"]) {
        await select("level", n);
        assert.equal(await p.locator(".j-piece").count(), +n);
      }
      await click("edges");
      assert.equal(await p.locator(".j-piece:visible").count(), 10);
      await click("edges");
      await piece(0).click();
      await board.click({ position: { x: 8, y: 9 } });
      await count("1 / 12");
      await piece(1).click();
      await board.click({ position: { x: 8, y: 9 } });
      await count("1 / 12");
      await click("hint");
      assert.match(await q("status").textContent(), /row 1, column 2/);
      await click("pause");
      assert.ok(await q("cover").isVisible());
      await click("resume");
      await click("fit");
      await count("2 / 12");
      await click("peek");
      assert.equal(await q("peek").getAttribute("aria-pressed"), "true");
      await click("peek");
      await select("level", "6");
      await piece(1).focus();
      await p.keyboard.press("Enter");
      await p.keyboard.press("ArrowRight");
      await p.keyboard.press("Enter");
      await count("1 / 6");
      await piece(0).dragTo(board, { targetPosition: { x: 20, y: 20 } });
      await count("2 / 6");
      for (let i = 2; i < 6; i++) await click("fit");
      assert.match(await q("result").textContent(), /Solved/);
      await click("resume");
      await count("0 / 6");
      await click("daily");
      const daily = await order();
      await count("0 / 24");
      await click("mix");
      assert.notDeepEqual(await order(), daily);
      await click("new");
      assert.deepEqual(await order(), daily);
      await click("daily");
      assert.deepEqual(await order(), daily);
      await select("level", "12");
      await open(await photo("portrait.jpg", 315, 860));
      assert.ok(await q("crop").isVisible());
      assert.deepEqual(await board.evaluate((c) => [c.width, c.height]), [1200, 1800]);
      await value("position", "85");
      await click("crop-apply");
      const paths = await order();
      await open({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("bad") });
      assert.match(await q("status").textContent(), /Could not open/);
      assert.deepEqual(await order(), paths);
      const png = await save("print");
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 1800]);
      const html = await save();
      assert.ok(html.length > 10000);
      const off = await b.newPage();
      const exceptions = [],
        net = [];
      off.on("pageerror", (e) => exceptions.push(e.message));
      await off.route(/^https?:/, (r) => {
        net.push(r.request().url());
        return r.abort();
      });
      await off.context().setOffline(true);
      if (temp) {
        const file = path.join(temp, "test-photo-jigsaw.html");
        fs.writeFileSync(file, html);
        await off.goto(require("node:url").pathToFileURL(file).href);
      } else await off.setContent(html.toString());
      await off.waitForSelector(".j-piece", { timeout: 4000 });
      assert.deepEqual(
        await off.locator(".j-piece").evaluateAll((bs) => bs.map((b) => b.dataset.piece)),
        paths,
      );
      assert.equal(
        await off.locator("#j-board").evaluate((c) => c.toDataURL()),
        await board.evaluate((c) => c.toDataURL()),
      );
      await off.locator("#j-fit").click();
      assert.equal(await off.locator("#j-count").textContent(), "1 / 12");
      assert.deepEqual(exceptions, []);
      assert.deepEqual(net, []);
      await off.close();
      const wide = await photo("wide.jpg", 880, 330);
      await p.evaluate((b64) => {
        const d = new DataTransfer();
        d.items.add(
          new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], "wide.jpg", { type: "image/jpeg" }),
        );
        document
          .querySelector("#jigsaw")
          .dispatchEvent(new DragEvent("drop", { dataTransfer: d, bubbles: true }));
      }, wide.buffer.toString("base64"));
      await wait();
      assert.deepEqual(await board.evaluate((c) => [c.width, c.height]), [1800, 1200]);
      for (const width of [1440, 1050, 931, 790, 740, 510, 390, 320]) {
        await p.setViewportSize({ width, height: 850 });
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          "width " + width,
        );
        const r = await board.boundingBox();
        assert.ok(Math.abs(r.width / r.height - 1.5) < 0.01, "ratio " + width);
      }
      await piece(0).tap();
      await board.tap({ position: { x: 10, y: 10 } });
      await count("1 / 12");
      await p.setViewportSize({ width: 1530, height: 1060 });
      console.log(
        "Placement, edge filter, daily seed, keyboard, drag, touch, uploads, PNG, offline replay and layout passed",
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
