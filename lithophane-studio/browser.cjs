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
    const p = await b.newPage({ viewport: { width: 1520, height: 1130 } }),
      errors = [];
    p.setDefaultTimeout(12000);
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

    const q = (id) => p.locator("#li-" + id),
      click = (id) => q(id).click(),
      select = (id, v) => q(id).selectOption(v);
    const wait = () => p.waitForTimeout(320);
    const save = async (id = "save") => {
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
      await p.waitForFunction(() => document.querySelector("#li-faces").textContent.length > 0, null, {
        timeout: 7000,
      });
      await wait();
      console.log(await q("dimensions").textContent(), await q("status").textContent());
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "litho.png") });
    const zip = require("../pdf-compressor/vendor/fflate.min.js"),
      checkMesh = require("./engine.test.cjs");
    const tab = (name) => p.locator('[data-tab="' + name + '"]').click();
    const pixels = () => q("scene").evaluate((c) => c.toDataURL());
    async function model(shape) {
      await tab("panel");
      await click(shape);
      await value("width", "61");
      await tab("print");
      await value("pitch", "1");
      await wait();
      const count = Number((await q("faces").textContent()).replace(/\D/g, ""));
      await select("format", "stl");
      const stl = await save();
      assert.equal(stl.readUInt32LE(80), count);
      assert.equal(stl.length, 84 + 50 * count);
      await select("format", "3mf");
      const file = await save();
      const entries = zip.unzipSync(file);
      const parts = Object.keys(entries).sort();
      assert.deepEqual(parts, ["3D/3dmodel.model", "[Content_Types].xml", "_rels/.rels"]);
      const xml = zip.strFromU8(entries[parts[0]]);
      const parsed = await p.evaluate((src) => {
        const doc = new DOMParser().parseFromString(src, "application/xml");
        return [
          doc.documentElement.localName,
          doc.documentElement.getAttribute("unit"),
          doc.querySelectorAll("triangle").length,
          doc.querySelector("item")?.getAttribute("objectid"),
        ];
      }, xml);
      assert.deepEqual(parsed, ["model", "millimeter", count, "1"]);
      const vertices = [],
        tri = [];
      for (const m of xml.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"\/>/g))
        vertices.push(...m.slice(1).map(Number));
      for (const m of xml.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"\/>/g))
        tri.push(...m.slice(1).map(Number));
      assert.equal(checkMesh({ vertices, tri }).chi, shape === "tube" ? 0 : 2);
      for (let i = 0; i < count; i++)
        for (let j = 0; j < 9; j++) {
          const actual = stl.readFloatLE(84 + 50 * i + 12 + j * 4),
            expected = vertices[3 * tri[i * 3 + Math.floor(j / 3)] + (j % 3)];
          assert.ok(Math.abs(actual - expected) < 0.000001);
        }
      console.log(shape, count, "triangles verified in STL and 3MF");
    }
    async function check() {
      const a = await pixels();
      await click("solid");
      await wait();
      assert.notEqual(a, await pixels());
      await click("lit");
      await wait();
      assert.equal(a, await pixels());
      await q("scene").press("ArrowLeft");
      await wait();
      assert.notEqual(a, await pixels());
      await value("min", "3");
      await value("max", "2");
      assert.ok(await q("save").isDisabled());
      await click("reset");
      for (const shape of ["flat", "arc", "tube"]) await model(shape);
      for (const type of ["png", "map"]) {
        await select("format", type);
        const buf = await save();
        assert.equal(buf.toString("ascii", 1, 4), "PNG");
        if (type === "png") assert.deepEqual([buf.readUInt32BE(16), buf.readUInt32BE(20)], [2000, 1400]);
        else assert.equal(buf.readUInt32BE(16), 64);
      }
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles(path.resolve(dir, "../ai-image-enhancer/assets/chelsea.png"));
      await p.waitForFunction(() => document.querySelector("#li-name").textContent === "chelsea.png");
      await wait();
      const photo = await pixels();
      assert.notEqual(a, photo);
      await tab("photo");
      await click("turn");
      await wait();
      assert.notEqual(photo, await pixels());
      await click("reset");
      await wait();
      assert.equal(photo, await pixels());
      await q("file").setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("no") });
      await wait();
      assert.match(await q("status").textContent(), /Cannot read/);
      assert.equal(photo, await pixels());
      await tab("print");
      await select("format", "3mf");
      await click("save");
      await q("cancel").evaluate((el) => el.click());
      await p.waitForFunction(() => !document.querySelector("#li-work").inert);
      assert.match(await q("status").textContent(), /canceled/);
      for (const width of [1200, 850, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 860 });
        for (const lang of ["zh", "es", "en"]) {
          await select("lang", lang);
          for (const k of ["print", "photo", "panel"]) {
            await p.locator('[data-tab="' + k + '"]').evaluate((el) => el.click());
            assert.equal(
              await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
              0,
              width + " " + lang + " " + k,
            );
          }
        }
        if (width === 390 && temp) await p.screenshot({ path: path.join(temp, "li-mobile.png") });
      }
      await p.setViewportSize({ width: 1520, height: 1130 });
      console.log("Preview, upload, controls, PNGs, cancellation and responsive layouts passed");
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
