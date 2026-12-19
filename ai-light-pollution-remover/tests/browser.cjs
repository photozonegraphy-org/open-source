const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = path.resolve(__dirname, ".."),
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.GLOW_TEST_DATA;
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
      if (u.href === site && process.env.GLOW_SITE) return r.fulfill({ path: process.env.GLOW_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });
    const status = () => p.locator("#status").innerText(),
      ready = async () => {
        await p.waitForFunction(() => !document.querySelector("#night").classList.contains("busy"));
        if (await p.locator("#download").isDisabled()) throw Error(await status());
      };
    const go = async (url) => {
      await p.goto(url);
      await ready();
      console.log(url, await p.locator("#metrics").innerText());
    };
    const click = (id) => p.locator("#" + id).click();
    await go(url);
    assert(!assets.has("skyseg-u8.onnx"));
    if (temp) {
      await p.screenshot({ path: path.join(temp, "glow.png") });
      await p.screenshot({
        path: path.join(temp, "glow-preview.png"),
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
      const ev = p.waitForEvent("download");
      await click(id);
      return fs.readFileSync(await (await ev).path());
    };
    await view("Result");
    const initial = await checksum();
    await set("strength", 0);
    await ready();
    assert.match(await status(), /at zero/);
    assert.notEqual(await checksum(), initial);
    const rawKey = await checksum();
    await view("Original");
    assert.equal(await checksum(), rawKey);
    await view("Result");
    await click("undo");
    await ready();
    assert.equal(await checksum(), initial);
    await click("redo");
    await ready();
    assert.equal(await checksum(), rawKey);
    await click("reset");
    await ready();
    const c = p.locator("#viewport");
    await c.scrollIntoViewIfNeeded();
    let bounds = await c.boundingBox();
    await p.mouse.move(bounds.x + bounds.width * 0.5, bounds.y + bounds.height * 0.5);
    await p.mouse.down();
    await p.mouse.move(bounds.x + bounds.width * 0.65, bounds.y + bounds.height * 0.5);
    await p.mouse.up();
    assert.equal(await p.inputValue("#split"), "65");
    await click("plus");
    await ready();
    const zoomed = await p.innerText("#badge");
    await p.evaluate(() => {
      for (let i = 0; i < 120; i++) {
        const el = document.querySelector("#strength");
        el.value = i % 101;
        el.dispatchEvent(new Event("input"));
      }
    });
    assert(await p.locator("#download").isDisabled());
    await ready();
    assert.equal(await p.inputValue("#strength"), "18");
    assert.equal(await p.innerText("#badge"), zoomed);
    assert.equal(await p.inputValue("#split"), "65");
    await click("fit");
    await click("expand");
    await p.keyboard.press("Escape");
    for (const mode of ["plane", "quad", "local", "ai"]) await select("mode", mode);
    for (const preset of ["city", "moon", "cast", "gentle"]) {
      await p.click("[data-preset=" + preset + "]");
      await ready();
    }
    for (const v of ["Glow", "Sky", "Samples", "Compare"]) await view(v);
    await tab("sky");
    for (const tool of ["protect", "include", "exclude", "pin"]) {
      await p.click("[data-tool=" + tool + "]");
      await ready();
      await c.click();
      await ready();
    }
    assert(await p.locator("#clearBrush").isEnabled());
    assert(await p.locator("#clearPins").isEnabled());
    await click("clearBrush");
    await ready();
    await click("clearPins");
    await ready();
    await set("horizon", 63);
    await ready();
    await set("feather", 0);
    await ready();
    await tab("develop");
    await set("ev", 0.5);
    await ready();
    await click("neutral");
    await ready();
    await tab("crop");
    await select("ratio", "1:1");
    assert.equal(await p.inputValue("#cw"), "720");
    bounds = await c.boundingBox();
    const corner = bounds.x + bounds.width / 2 + bounds.height / 2;
    await p.mouse.move(corner - 3, bounds.y + bounds.height - 3);
    await p.mouse.down();
    await p.mouse.move(corner - 65, bounds.y + bounds.height - 65, { steps: 3 });
    await p.mouse.up();
    await ready();
    assert(+(await p.inputValue("#cw")) < 720);
    await select("ratio", "free");
    await set("cw", 400);
    await set("ch", 300);
    await ready();
    await tab("export");
    await set("ow", 200);
    await ready();
    assert.equal(await p.inputValue("#oh"), "150");
    const codec = require("../src/codec.js")();
    for (const type of ["png16", "png", "jpg", "webp"]) {
      await select("format", type);
      const file = await save("download");
      if (type.startsWith("png")) {
        assert.equal(file.readUInt32BE(16), 200);
        assert.equal(file.readUInt32BE(20), 150);
        assert.equal(file[24], type === "png" ? 8 : 16);
        if (type === "png16") {
          const decoded = await codec.decode(new Blob([file]));
          assert(decoded.src.some((v) => v % 257));
        }
      } else if (type === "jpg") assert.equal(file[0], 255);
      else assert.equal(file.toString("ascii", 8, 12), "WEBP");
    }
    assert.match((await save("csv")).toString(), /fit_weight/);
    await select("format", "png16");
    for (const id of ["saveGlow", "saveMask"]) assert.equal((await save(id))[24], 16);
    await p.setViewportSize({ width: 390, height: 844 });
    for (const key of ["remove", "sky", "develop", "crop", "export"]) {
      await tab(key);
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), key);
    }
    await p.setViewportSize({ width: 1440, height: 1020 });
    const load = async (f) => {
      await p.locator("#file").setInputFiles(f);
      await ready();
    };
    await p
      .locator("#file")
      .setInputFiles({ name: "bad.png", buffer: Buffer.from("not an image"), mimeType: "image/png" });
    await p.waitForFunction(() => document.querySelector("#status").classList.contains("problem"));
    assert(await p.locator("#download").isDisabled());
    console.log("Preview, undo, controls, mask, crop, resizing, exports and mobile checks passed");
    if (process.env.GLOW_SITE) {
      await go(site);
      await p.evaluate(() => {
        window.PZCCloudSave = { save: (files) => (window.saved = files[0].blob.size) };
      });
      await click("cloud");
      await p.waitForFunction(() => window.saved > 1000);
    }
    const pixels = new Uint16Array(160 * 120 * 4);
    for (let i = 0; i < pixels.length; i += 4)
      pixels.set([5000 + ((i / 4) % 160) * 173, 14524, 18725, 65535], i);
    const png = await codec.encode(pixels, 160, 120);
    await load({ name: "samples.png", mimeType: "image/png", buffer: Buffer.from(await png.arrayBuffer()) });
    const E = require("../src/engine.js"),
      input = { src: pixels, w: 160, h: 120 };
    const orig = E.render(input, null, E.estimate(input, null, E.defaults), E.defaults, {
      save: true,
      wide: true,
    });
    const actual = await codec.decode(new Blob([await save("download")]));
    assert.deepEqual(actual.src, orig.data);
    console.log("Browser export matches the 16-bit engine");
    if (temp) {
      await load(path.join(temp, "eso-yb_vlt_milkyway.jpg"));
      await tab("sky");
      await click("detect");
      await ready();
      assert.equal(await p.locator("#detect").getAttribute("aria-pressed"), "true");
      assert(assets.has("skyseg-u8.onnx"));
      await set("skyEV", 1.5);
      await ready();
      assert.equal(await p.locator("#detect").getAttribute("aria-pressed"), "true");
      await click("detect");
      await ready();
      console.log("Optional AI sky model and live exposure passed");
      if (fs.existsSync(path.join(temp, "canon.cr2"))) {
        p.setDefaultTimeout(120000);
        await load(path.join(temp, "canon.cr2"));
        assert.match(await p.innerText("#filename"), /LibRaw RGB16/);
        console.log("RAW", await p.innerText("#filename"));
      }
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
