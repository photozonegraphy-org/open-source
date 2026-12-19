const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = path.resolve(__dirname, ".."),
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.FILM_TEST_DATA;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1020 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(14000);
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
      if (u.href === site && process.env.FILM_SITE) return r.fulfill({ path: process.env.FILM_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });
    const status = () => p.locator("#status").innerText(),
      ready = async () => {
        await p.waitForFunction(() => !document.querySelector("#filmLab").classList.contains("busy"));
        if (await p.locator("#download").isDisabled()) throw Error(await status());
      };
    const go = async (url) => {
      await p.goto(url);
      await ready();
      console.log(url, await p.locator("#filename").innerText());
    };
    const click = (id) => p.locator("#" + id).click();
    await go(url);
    if (temp) {
      await p.screenshot({ path: path.join(temp, "studio.png") });
      await p.screenshot({
        path: path.join(temp, "preview.png"),
        clip: { x: 28, y: 54, width: 1384, height: 724 },
      });
    }
    const view = async (v) => {
      await p.click('[data-view="' + v + '"]');
      await ready();
    };
    const tab = async (v) => {
      await p.click('[data-tab="' + v + '"]');
      await ready();
    };
    const select = async (id, v) => {
      await p.selectOption("#" + id, v);
      await ready();
    };
    const set = async (id, value) =>
      p.locator("#" + id).evaluate((el, v) => {
        el.value = v;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }, value);
    const save = async (id) => {
      const ev = p.waitForEvent("download");
      await click(id);
      return fs.readFileSync(await (await ev).path());
    };
    const input = p.locator("#file");
    const hash = () =>
      p.locator("#viewport").evaluate((canvas) => {
        const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
        let hash = 0;
        for (let k = 0; k < data.length; k += 452) hash = (Math.imul(31, hash) + data[k]) | 0;
        return hash;
      });
    const initial = await hash();
    await view("positive");
    const positive = await hash();
    assert.notEqual(initial, positive);
    await view("scan");
    assert.notEqual(await hash(), positive);
    await view("clip");
    const plain = await save("download");
    await click("plus");
    await ready();
    const zoom = await p.innerText("#badge");
    await p.evaluate(() => {
      const el = document.getElementById("curve");
      for (let k = 0; k < 100; k++) {
        el.value = k % 50;
        el.dispatchEvent(new Event("input"));
      }
    });
    await ready();
    assert.equal(await p.innerText("#badge"), zoom);
    assert.equal(await p.inputValue("#curve"), "49");
    await click("undo");
    await ready();
    assert.deepEqual(await save("download"), plain);
    await click("redo");
    await ready();
    assert.equal(await p.inputValue("#curve"), "49");
    await click("reset");
    await ready();
    await view("positive");
    assert.equal(await hash(), positive);
    await select("mode", "simple");
    assert.notEqual(await hash(), positive);
    await select("mode", "mono");
    const mono = await save("download");
    await select("mode", "slide");
    assert.notEqual(await hash(), positive);
    await select("mode", "print");
    assert.notEqual(await hash(), positive);
    await select("mode", "color");
    assert.equal(await hash(), positive);
    await click("lock");
    await ready();
    assert.match(await p.innerText("#baseValue"), /Fixed/);
    await p.getByText("Roll settings", { exact: true }).click();
    const profile = await save("saveProfile");
    assert.equal(JSON.parse(profile).base.length, 3);
    await click("auto");
    await ready();
    assert.match(await p.innerText("#baseValue"), /Auto/);
    await p
      .locator("#profile")
      .setInputFiles({ name: "levels.json", mimeType: "application/json", buffer: profile });
    await p.waitForFunction(() => document.querySelector("#baseValue").textContent.startsWith("Fixed"));
    await ready();
    await click("auto");
    await ready();
    const c = p.locator("#viewport");
    await p.click("[data-picker=base]");
    await ready();
    await c.click({
      position: await c.evaluate((el) => ({
        x: el.clientWidth / 2 + el.clientHeight * 0.29,
        y: el.clientHeight * 0.63,
      })),
    });
    await ready();
    assert.match(await p.innerText("#baseValue"), /Fixed/);
    console.log("Base eyedropper", await p.innerText("#baseValue"), await status());
    await click("reset");
    await ready();
    await click("actual");
    await ready();
    assert.match(await p.innerText("#badge"), /100%/);
    await click("fit");
    await ready();
    await tab("dust");
    const untreated = await save("download");
    await c.click();
    await ready();
    assert.match(await p.innerText("#dustCount"), /^1 of/);
    assert.notDeepEqual(await save("download"), untreated);
    await click("clearDust");
    await ready();
    assert.deepEqual(await save("download"), untreated);
    await tab("frame");
    await click("right");
    await ready();
    await click("mirror");
    await ready();
    const rotated = await save("download");
    assert.equal(rotated.readUInt32BE(16), 470);
    const bb = await c.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2 - 150, bb.y + 60);
    await p.mouse.down();
    await p.mouse.move(bb.x + bb.width / 2 + 150, bb.y + bb.height - 60, { steps: 4 });
    await p.mouse.up();
    await ready();
    assert(+(await p.inputValue("#cw")) < 540);
    await click("divide");
    await ready();
    assert.equal(await p.locator("#strip button").count(), 3);
    await click("next");
    await ready();
    await tab("tone");
    await set("sat", 42);
    await ready();
    await tab("export");
    await click("rollSettings");
    await ready();
    await select("resize", "long");
    await set("ow", 120);
    const zip = await save("zip");
    const JSZip = require("../vendor/jszip/jszip.min.js");
    const files = Object.values((await JSZip.loadAsync(zip)).files);
    assert.equal(files.length, 3);
    for (const f of files) {
      const bytes = await f.async("nodebuffer");
      assert.equal(Math.max(bytes.readUInt32BE(16), bytes.readUInt32BE(20)), 120);
    }
    await click("prev");
    await ready();
    assert.equal(await p.inputValue("#sat"), "42");
    await select("resize", "custom");
    await set("ow", 210);
    await set("oh", 160);
    const codec = require("../src/codec.js")();
    for (const f of ["png", "png16", "webp", "jpg", "tif"]) {
      await select("format", f);
      const result = await save("download");
      if (f.startsWith("png")) {
        assert.equal(result.readUInt32BE(16), 210);
        assert.equal(result[24], f === "png" ? 8 : 16);
      } else if (f === "tif") {
        const img = await codec.decode(new Blob([result]));
        assert.equal(img.h, 160);
        assert.equal(img.w, 210);
      } else assert.equal(result[0], f === "jpg" ? 255 : 82);
    }
    console.log("Live editing, zoom, roll settings, split, retouch and 5 output formats passed");
    await p.setViewportSize({ width: 375, height: 812 });
    for (const key of ["film", "tone", "frame", "dust", "export"]) {
      await tab(key);
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), key);
    }
    await p.setViewportSize({ width: 1440, height: 1020 });
    if (process.env.FILM_SITE) {
      await go(site);
      await p.evaluate(() => {
        window.PZCCloudSave = { save: (files) => (window.saved = files[0].blob.size) };
      });
      await click("cloud");
      await p.waitForFunction(() => window.saved > 1000);
    }
    if (fs.existsSync(path.join(dir, "../image-converter/vendor/raw/worker.js"))) {
      assert(!assets.has("libraw.wasm"));
      const raw = { name: "test.dng", mimeType: "image/x-adobe-dng", buffer: require("./dng.cjs")() };
      await input.setInputFiles(raw);
      await ready();
      assert.match(await p.innerText("#filename"), /160 × 128 · LibRaw RGB16/);
    }
    await tab("export");
    await select("resize", "original");
    const pix = Uint16Array.from({ length: 80 * 92 * 4 }, (_, k) =>
      k % 4 === 3 ? 65535 : (k * 835) % 65536,
    );
    const blob = await codec.encode(pix, 80, 92);
    const png = { name: "first.png", mimeType: "image/png", buffer: Buffer.from(await blob.arrayBuffer()) };
    const tif = {
      name: "other.tif",
      mimeType: "image/tiff",
      buffer: Buffer.from(await codec.writeTiff({ src: pix, w: 80, h: 92 }).arrayBuffer()),
    };
    await input.setInputFiles([png, tif]);
    await ready();
    await tab("film");
    await select("mode", "slide");
    await tab("export");
    await select("format", "png16");
    let result = await codec.decode(new Blob([await save("download")]));
    assert.deepEqual(result.src, pix);
    await click("next");
    await ready();
    await tab("film");
    await select("mode", "slide");
    result = await codec.decode(new Blob([await save("download")]));
    assert.deepEqual(result.src, pix);
    await input.setInputFiles([{ name: "bad.png", buffer: Buffer.from("bad"), mimeType: "image/png" }, png]);
    await p.waitForFunction(() => document.querySelector("#status").classList.contains("problem"));
    assert(await p.locator("#download").isDisabled());
    await click("next");
    await ready();
    await click("clear");
    const choose = p.waitForEvent("filechooser");
    await click("open");
    const many = Array.from({ length: 36 }, (_, i) => ({ ...png, name: "img" + i + ".png" }));
    await (await choose).setFiles(many);
    await ready();
    await tab("export");
    await select("format", "png");
    const batch = await JSZip.loadAsync(await save("zip"));
    assert.equal(Object.keys(batch.files).length, 36);
    console.log("Clear, reopen and 36-file ZIP passed");
    console.log("Mobile layout, 16-bit PNG and TIFF, RAW, invalid-file recovery passed");
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
