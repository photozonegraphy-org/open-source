const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = path.resolve(__dirname, ".."),
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.MATCH_DATA;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1020 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(22000);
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
      if (u.href === site && process.env.MATCH_SITE) return r.fulfill({ path: process.env.MATCH_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });
    const status = () => p.locator("#cm-status").innerText(),
      ready = async () => {
        await p.waitForFunction(
          () => !document.querySelector("#cm-studio").getAttribute("aria-busy").includes("true"),
        );
        if (await p.locator("#cm-lut").isDisabled()) throw Error(await status());
      };
    const go = async (url) => {
      await p.goto(url);
      await ready();
      console.log(url, await p.locator("#cm-filename").innerText());
    };
    const click = (id) => p.locator("#cm-" + id).click();
    await go(url);
    if (temp) {
      await p.screenshot({ path: path.join(temp, "match.png") });
      await p.screenshot({
        path: path.join(temp, "match-preview.png"),
        clip: { x: 28, y: 55, width: 1384, height: 724 },
      });
    }
    const el = (id) => p.locator("#cm-" + id);
    const save = async (id) => {
      const ev = p.waitForEvent("download");
      await click(id);
      return fs.readFileSync(await (await ev).path());
    };
    const select = async (id, v) => {
      await el(id).selectOption(v);
      await ready();
    };
    const tab = async (key) => {
      await p.click('[data-tab="' + key + '"]');
      await ready();
    };
    const slider = async (id, v) => {
      await el(id).evaluate((input, n) => {
        input.value = n;
        input.dispatchEvent(new Event("input"));
      }, v);
      await ready();
    };
    const engine = require("../src/engine.js");
    const JSZip = require("../../film-negative-converter/vendor/jszip/jszip.min.js");
    const drag = async () => {
      const bounds = await el("canvas").boundingBox();
      const pt = (dx, dy) => [bounds.x + bounds.width * dx, bounds.y + bounds.height * dy];
      await p.mouse.move(...pt(0.32, 0.2));
      await p.mouse.down();
      await p.mouse.move(...pt(0.72, 0.74), { steps: 4 });
      await p.mouse.up();
      await ready();
    };
    const png = await save("save");
    assert.equal(png.readUInt32BE(16), 1280);
    const cube = await save("lut");
    assert.equal(engine.parseCube(cube.toString()).size, 33);
    await click("more");
    const badge = await el("badge").innerText();
    await p.evaluate(() => {
      const input = document.querySelector("#cm-strength");
      for (let k = 0; k <= 100; k++) {
        input.value = 100 - k;
        input.dispatchEvent(new Event("input"));
      }
    });
    await ready();
    assert.equal(await el("badge").innerText(), badge);
    assert.notDeepEqual(await save("save"), png);
    await click("undo");
    await ready();
    assert.deepEqual(await save("save"), png);
    await click("redo");
    await ready();
    assert.equal(await el("strength").inputValue(), "0");
    await click("reset");
    await ready();
    await select("mode", "zones");
    await click("sampleSource");
    await drag();
    assert(!(await el("area").innerText()).startsWith("Source · 100%"));
    await click("sampleRef");
    await drag();
    assert(!(await el("area").innerText()).endsWith("Reference · 100%"));
    await click("sampleReset");
    await ready();
    await select("mode", "global");
    await click("swap");
    await ready();
    await click("swap");
    await ready();
    await tab("tune");
    await slider("contrast", 22);
    await p.click('[data-preset="bw"]');
    await ready();
    assert.equal(await el("saturation").inputValue(), "0");
    await tab("export");
    await select("grid", "65");
    assert.equal(engine.parseCube((await save("lut")).toString()).size, 65);
    await select("grid", "17");
    assert.equal(engine.parseCube((await save("lut")).toString()).size, 17);
    await el("cube").setInputFiles({ name: "my.cube", mimeType: "text/plain", buffer: cube });
    await ready();
    assert.equal(await el("mode").inputValue(), "lut");
    const second = await save("save");
    const compare = async (a, b) =>
      p.evaluate(
        async ([a, b]) => {
          async function pixels(data) {
            const response = await fetch("data:image/png;base64," + data);
            const bitmap = await createImageBitmap(await response.blob());
            const canvas = new OffscreenCanvas(bitmap.width, bitmap.height),
              ctx = canvas.getContext("2d");
            ctx.drawImage(bitmap, 0, 0);
            return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          }
          const A = await pixels(a),
            B = await pixels(b);
          let max = 0;
          for (let i = 0; i < A.length; i++) max = Math.max(max, Math.abs(A[i] - B[i]));
          return max;
        },
        [a.toString("base64"), b.toString("base64")],
      );
    const diff = await compare(png, second);
    assert(diff <= 1);
    await tab("export");
    for (const [format, start] of [
      ["jpg", 255],
      ["webp", 82],
    ]) {
      await select("format", format);
      assert.equal((await save("save"))[0], start);
    }
    await select("format", "png");
    const input = { name: "first.png", mimeType: "image/png", buffer: png };
    const ev = p.waitForEvent("download");
    await el("batch").setInputFiles([input, { ...input, name: "second.png" }]);
    const files = Object.values((await JSZip.loadAsync(fs.readFileSync(await (await ev).path()))).files);
    assert.equal(files.length, 2);
    await el("file").setInputFiles(input);
    await ready();
    assert.deepEqual(await files[0].async("nodebuffer"), await save("save"));
    if (temp && fs.existsSync(path.join(temp, "enhance", "bsds"))) {
      const folder = path.join(temp, "enhance", "bsds");
      const originals = fs
        .readdirSync(folder)
        .filter((f) => f.endsWith(".jpg"))
        .slice(0, 30)
        .map((f) => path.join(folder, f));
      const action = p.waitForEvent("download");
      await el("batch").setInputFiles(originals);
      const archive = await JSZip.loadAsync(fs.readFileSync(await (await action).path()));
      assert.equal(Object.keys(archive.files).length, 30);
      await ready();
      console.log("30-photo ZIP passed");
    }
    await click("clear");
    assert(await el("lut").isDisabled());
    await el("file").setInputFiles(input);
    await ready();
    assert.equal(await el("mode").inputValue(), "manual");
    const other = path.resolve(dir, "../film-negative-converter/assets/iris.jpg");
    await el("ref").setInputFiles(other);
    await ready();
    assert.equal(await el("mode").inputValue(), "zones");
    await el("mode").selectOption("pair");
    await p.waitForFunction(() => document.querySelector("#cm-status").classList.contains("error"));
    assert(await el("save").isDisabled());
    await select("mode", "zones");
    await el("cube").setInputFiles({ name: "bad.cube", mimeType: "text/plain", buffer: Buffer.from("bad") });
    await ready();
    assert.equal(await el("mode").inputValue(), "zones");
    await p.setViewportSize({ width: 375, height: 812 });
    for (const panel of ["match", "tune", "export"]) {
      await tab(panel);
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), panel);
    }
    if (temp) await p.screenshot({ path: path.join(temp, "match-mobile.png"), fullPage: true });
    await p.setViewportSize({ width: 1440, height: 1020 });
    if (process.env.MATCH_SITE) {
      await go(site);
      await tab("export");
      await p.evaluate(() => {
        window.PZCCloudSave = { save: (files) => (window.saved = files[0].blob.size) };
      });
      await click("cloud");
      await p.waitForFunction(() => window.saved > 1000);
    }
    console.log(
      "Sample boxes, LUT grids, import, image export, ZIP, history, zoom, input errors and mobile passed. Maximum reimport error",
      diff,
    );
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
