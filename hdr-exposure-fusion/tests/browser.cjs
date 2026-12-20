const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = path.resolve(__dirname, ".."),
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.HDR_TEST_DATA;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1020 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(40000);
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
      if (u.href === site && process.env.HDR_SITE) return r.fulfill({ path: process.env.HDR_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });
    const status = () => p.locator("#status").innerText(),
      ready = async () => {
        await p.waitForFunction(() => !document.querySelector("#focusStudio").classList.contains("busy"));
        if (await p.locator("#download").isDisabled()) throw Error(await status());
      };
    const go = async (url) => {
      await p.goto(url);
      await ready();
      console.log(url, await p.locator("#metrics").innerText());
    };
    const click = (id) => p.locator("#" + id).click();
    await go(url);
    assert.equal(await p.locator("#strip button").count(), 3);
    if (temp) {
      await p.screenshot({ path: path.join(temp, "hdr.png") });
      await p.screenshot({
        path: path.join(temp, "hdr-preview.png"),
        clip: { x: 28, y: 54, width: 1384, height: 724 },
      });
    }

    const select = async (id, v) => {
      await p.selectOption("#" + id, v);
      await ready();
    };
    const set = async (id, value) =>
      p.locator("#" + id).evaluate((el, v) => {
        el.value = v;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }, value);
    const tab = async (name) => {
      await p.click("[data-tab=" + name + "]");
      await ready();
    };
    const view = async (name) => {
      await p.click("[data-view=" + name + "]");
      await ready();
    };
    const checksum = () =>
      p.locator("#viewport").evaluate((canvas) => {
        const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
        let hash = 42;
        for (let i = 0; i < data.length; i += 196) hash = (Math.imul(hash, 31) + data[i]) | 0;
        return hash;
      });
    const save = async (id) => {
      const [file] = await Promise.all([p.waitForEvent("download", { timeout: 90000 }), click(id)]);
      return fs.readFileSync(await file.path());
    };
    const initial = await checksum();
    await view("Result");
    const merged = await checksum();
    await view("Source");
    assert.notEqual(await checksum(), merged);
    await view("Map");
    const map = await checksum();
    await view("Motion");
    assert.notEqual(await checksum(), map);
    await view("Clipping");
    assert.notEqual(await checksum(), merged);
    await view("Result");
    await select("method", "mean");
    assert.notEqual(await checksum(), merged);
    await select("method", "weighted");
    await select("method", "best");
    await p.locator("[data-preset=action]").click();
    await ready();
    assert.equal(await p.inputValue("#deghost"), "100");
    await click("inspectMotion");
    await ready();
    await tab("frames");
    await p.locator("#strip button").last().click();
    await ready();
    await click("reference");
    await ready();
    assert(await p.locator("#include").isDisabled());
    await select("source", "0");
    await set("fx", 4.5);
    await ready();
    await click("include");
    await ready();
    assert.equal(await p.isChecked("#include"), false);
    await click("undo");
    await ready();
    assert(await p.isChecked("#include"));
    await click("redo");
    await ready();
    assert.equal(await p.isChecked("#include"), false);
    await click("reset");
    await ready();
    assert.equal(await checksum(), initial);
    await click("plus");
    await ready();
    const zoom = await p.innerText("#badge");
    await p.evaluate(() => {
      const el = document.getElementById("priority");
      for (let i = 0; i < 100; i++) {
        el.value = 1 + (i % 16);
        el.dispatchEvent(new Event("input"));
      }
    });
    await ready();
    assert.equal(await p.innerText("#badge"), zoom);
    assert.equal(await p.inputValue("#priority"), "4");
    await click("fit");
    await ready();
    await tab("retouch");
    const c = p.locator("#viewport");
    const original = await checksum();
    await c.click();
    await ready();
    assert(await p.locator("#clearBrush").isEnabled());
    assert.notEqual(await checksum(), original);
    await click("clearBrush");
    await ready();
    assert.equal(await checksum(), original);
    await tab("crop");
    await click("common");
    await ready();
    await select("ratio", "1:1");
    const crop = +(await p.inputValue("#cw"));
    assert(crop >= 900 && crop <= 960);
    assert.equal(+(await p.inputValue("#ch")), crop);
    await tab("export");
    await set("ow", 240);
    await ready();
    assert.equal(await p.inputValue("#oh"), "240");
    for (const id of ["saveMap", "saveMotion", "saveClipping"]) {
      const f = await save(id);
      assert.equal(f.readUInt32BE(16), 240);
    }
    assert.equal(JSON.parse((await save("report")).toString()).frames.length, 3);
    const codec = require("../../focus-stacking/src/codec.js")();
    for (const format of ["png16", "png", "jpg", "webp"]) {
      await select("format", format);
      const f = await save("download");
      if (format.startsWith("png")) {
        assert.equal(f.readUInt32BE(16), 240);
        assert.equal(f[24], format === "png16" ? 16 : 8);
      } else assert.equal(f[0], format === "jpg" ? 255 : 82);
    }
    await p.setViewportSize({ width: 390, height: 844 });
    for (const key of ["stack", "frames", "retouch", "crop", "export"]) {
      await tab(key);
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), key);
    }
    await p.setViewportSize({ width: 1440, height: 1020 });
    console.log("Brush, crop, frame edits, export, history, rapid changes and mobile checks passed");
    if (process.env.HDR_SITE) {
      await go(site);
      await p.evaluate(() => {
        window.PZCCloudSave = { save: (files) => (window.saved = files[0].blob.size) };
      });
      await click("cloud");
      await p.waitForFunction(() => window.saved > 1000);
    }
    const input = p.locator("#file");
    if (temp && fs.existsSync(path.join(temp, "StLouisArchMultExpEV-4.72.JPG"))) {
      const real = fs
        .readdirSync(temp)
        .filter((v) => v.startsWith("StLouisArchMultExpEV") && v.endsWith(".JPG"));
      await input.setInputFiles(real.map((k) => path.join(temp, k)));
      await ready();
      console.log("Full-size bracket", await p.innerText("#filename"), await status());
      await click("actual");
      await ready();
      assert.match(await p.innerText("#badge"), /100% source/);
      await tab("export");
      const r = JSON.parse((await save("report")).toString());
      console.log(
        "Alignment",
        r.frames.map((f) => [
          f.alignment.x.toFixed(1),
          f.alignment.y.toFixed(1),
          f.alignment.quality.toFixed(2),
        ]),
      );
      const file = await save("download");
      assert.equal(file.readUInt32BE(16), 2816);
      assert.equal(file.readUInt32BE(20), 2112);
    }
    if (fs.existsSync(path.join(dir, "../image-converter/vendor/raw/worker.js"))) {
      assert(!assets.has("libraw.wasm"));
      const raw = {
        name: "test.dng",
        mimeType: "image/x-adobe-dng",
        buffer: require("../../focus-stacking/tests/dng.cjs")(),
      };
      await input.setInputFiles([raw, { ...raw, name: "second.dng" }]);
      await ready();
      assert.match(await p.innerText("#filename"), /160 × 128 · LibRaw RGB16/);
      const f = await save("download");
      assert.equal(f.readUInt32BE(16), 160);
      console.log("LibRaw DNG decoding passed");
    }
    if (process.env.HDR_RAW) {
      const r = process.env.HDR_RAW;
      await input.setInputFiles([r, r]);
      await ready();
      console.log("Camera pair", await p.innerText("#filename"));
    }
    const pix = new Uint16Array(96 * 64 * 4);
    for (let i = 0; i < pix.length; i += 4) pix.set([12013 + ((i / 4) % 96) * 100, 20332, 14754, 65535], i);
    const blob = await codec.encode(pix, 96, 64);
    const file = { name: "test.png", mimeType: "image/png", buffer: Buffer.from(await blob.arrayBuffer()) };
    await input.setInputFiles([file, { ...file, name: "t2.png" }]);
    await ready();
    await tab("export");
    await select("format", "png16");
    const result = await codec.decode(new Blob([await save("download")]));
    assert.deepEqual(result.src, pix);
    await input.setInputFiles([file, { name: "bad.png", buffer: Buffer.from("bad"), mimeType: "image/png" }]);
    await p.waitForFunction(() => document.querySelector("#status").classList.contains("problem"));
    assert(await p.locator("#download").isDisabled());
    console.log("16-bit identity and error handling passed");

    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
