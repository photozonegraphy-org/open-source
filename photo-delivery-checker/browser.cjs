const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.PD_OUT;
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
    await p.route("**/*", (r) => {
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
      if (u.href === site && process.env.PD_SITE) return r.fulfill({ path: process.env.PD_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#pd-" + id),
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
      await p.waitForFunction(() => document.querySelector("#pd-summary")?.textContent.length > 0);
      await wait();
    };
    await load(url);
    await click("demo");
    await q("rows").locator(".pd-row").first().waitFor();
    await wait();
    if (temp) await p.screenshot({ path: path.join(temp, "pd-screen.png") });

    const JSZip = require("../exif-photo-border/vendor/jszip/jszip.min.js");
    const piexif = require("../exif-extractor/vendor/piexif.js");
    const data = piexif.dump({
      "0th": { [piexif.ImageIFD.Artist]: "Photographer", [piexif.ImageIFD.Orientation]: 6 },
      GPS: {
        1: "N",
        2: [
          [23, 1],
          [48, 1],
          [12, 1],
        ],
        3: "E",
        4: [
          [90, 1],
          [23, 1],
          [1, 1],
        ],
      },
    });
    const sample = async (type) =>
      Buffer.from(
        await p.evaluate((type) => {
          const c = document.createElement("canvas");
          c.width = 320;
          c.height = 200;
          return c.toDataURL(type).split(",")[1];
        }, type),
        "base64",
      );
    const tiny = await sample("image/jpeg");
    const gps = Buffer.from(piexif.insert(data, tiny.toString("binary")), "binary");
    const idle = () => p.waitForFunction(() => !document.querySelector(".lm-bar").inert);
    const pick = async (files, action = "open") => {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(action)]);
      await chooser.setFiles(files);
      await wait();
      await idle();
    };
    const prepare = async () => {
      await click("fix");
      await idle();
    };
    const content = (id) => q(id).textContent();
    const readZip = async (n) => {
      const files = Object.values((await JSZip.loadAsync(await save("zip"), { checkCRC32: true })).files);
      assert.equal(files.length, n);
      const output = [];
      for (const f of files) {
        const bytes = await f.async("nodebuffer");
        assert.match(f.name, /^\d+-[^/]+\.jpg$/);
        assert.equal(bytes.readUInt16BE(0), 0xffd8);
        output.push(bytes);
      }
      return output;
    };
    async function check() {
      await idle();
      for (const [k, v] of Object.entries({ count: 5, review: 3, pass: 2, blocked: 0 }))
        assert.equal(await content(k), String(v));
      await select("filter", "duplicate");
      assert.equal(await q("rows").locator(".pd-row").count(), 2);
      assert.match((await save("csv")).toString(), /Extension mismatch/);
      await prepare();
      assert.match(await content("total"), /^3 ready/);
      await readZip(3);
      await click("keep");
      await prepare();
      assert.match(await content("total"), /^4 ready/);
      await readZip(4);
      await q("rows").locator("button").first().click();
      assert.ok(await q("zip").isDisabled());
      assert.equal(await content("review"), "1");
      await click("clear");
      await select("preset", "Basic checks");
      await pick([
        { name: "rotate.jpg", buffer: gps, mimeType: "image/jpeg" },
        { name: "broken.jpg", buffer: tiny.subarray(0, -3), mimeType: "image/jpeg" },
      ]);
      await click("author");
      assert.match(await content("rows"), /200 × 320/);
      assert.match(await content("rows"), /GPS tags/);
      assert.match(await content("rows"), /Owner or serial tags/);
      assert.equal(await content("blocked"), "1");
      await value("maxEdge", 160);
      await prepare();
      assert.match(await content("total"), /^1 ready/);
      const [copy] = await readZip(1);
      const meta = piexif.load(copy.toString("binary"));
      assert.deepEqual(meta.GPS, {});
      assert.equal(meta["0th"][piexif.ImageIFD.Artist], undefined);
      assert.deepEqual(
        await p.evaluate(async (s) => {
          const im = new Image();
          im.src = "data:image/jpeg;base64," + s;
          await im.decode();
          return [im.width, im.height];
        }, copy.toString("base64")),
        [100, 160],
      );
      await value("minEdge", 300);
      assert.ok(await q("zip").isDisabled());
      assert.ok(await q("csv").isDisabled());
      await select("preset", "Print 4 × 6");
      assert.match(await content("rows"), /Below 300 PPI/);
      assert.match(await content("rows"), /Print crop/);
      await click("clear");
      await select("preset", "Basic checks");
      await pick(
        await Promise.all(
          ["png", "webp"].map(async (ext) => ({
            name: "small." + ext,
            buffer: await sample("image/" + ext),
            mimeType: "image/" + ext,
          })),
        ),
      );
      assert.equal(await content("pass"), "2");
      await prepare();
      assert.match(await content("total"), /^0 ready/); // Both transparent photos flatten to the same white JPEG
      await click("dupes");
      await prepare();
      await readZip(2);
      await click("clear");
      await pick(path.resolve(dir, "../lens-correction/assets"), "folder");
      assert.match(await content("rows"), /station.jpg/i);
      await click("clear");
      await p.evaluate(() => {
        const dt = new DataTransfer();
        for (let i = 0; i < 23; i++) dt.items.add(new File(["oops"], "X" + i + ".jpg"));
        document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
      });
      await idle();
      await click("next");
      assert.equal(await q("rows").locator(".pd-row").count(), 3);
      await value("search", "x13");
      assert.equal(await q("rows").locator(".pd-row").count(), 1);
      for (const width of [1440, 1100, 921, 900, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 850 });
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      console.log("Passed", p.url());
    }
    await check();
    if (process.env.PD_SITE) {
      await load(site);
      await click("demo");
      await q("rows").locator(".pd-row").first().waitFor();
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
