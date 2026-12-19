const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = path.resolve(__dirname, ".."),
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.MOTION_TEST_DATA;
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
      if (u.href === site && process.env.MOTION_SITE) return r.fulfill({ path: process.env.MOTION_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });
    const status = () => p.locator("#status").innerText(),
      ready = async () => {
        await p.waitForFunction(() => !document.querySelector("#motionStudio").classList.contains("busy"));
        if (await p.locator("#download").isDisabled()) throw Error(await status());
      };
    const go = async (url) => {
      await p.goto(url);
      await ready();
      console.log(url, await p.locator("#metrics").innerText());
    };
    const click = (id) => p.locator("#" + id).click();
    await go(url);
    assert(!assets.has("u2netp.onnx"));
    if (temp) {
      await p.screenshot({ path: path.join(temp, "motion.png") });
      await p.screenshot({
        path: path.join(temp, "motion-preview.png"),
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
    assert.match(await p.innerText("#found"), /motion/i);
    await set("deblur", 0);
    await ready();
    assert.notEqual(await checksum(), initial);
    await click("reset");
    await ready();
    await view("Result");
    await set("refine", 0);
    await ready();
    assert.notEqual(await checksum(), initial);
    await click("reset");
    await ready();
    await click("blind");
    await ready();
    assert.match(await p.innerText("#found"), /Local AI/);
    await set("angle", 37);
    await ready();
    assert.equal(await p.getAttribute("#manual", "aria-pressed"), "true");
    await set("length", 14);
    await ready();
    await p.locator("summary").filter({ hasText: "Motion path" }).click();
    await select("shape", "arc");
    await set("bend", -28);
    await ready();
    const curved = await checksum();
    await select("shape", "double");
    assert.notEqual(await checksum(), curved);
    await click("automatic");
    await ready();
    await click("trace");
    await ready();
    const vp = p.locator("#viewport");
    await vp.scrollIntoViewIfNeeded();
    const rect = await vp.boundingBox(),
      x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 24, y + 12, { steps: 5 });
    await p.mouse.up();
    await ready();
    assert.equal(await p.getAttribute("#manual", "aria-pressed"), "true");
    assert(Math.abs(+(await p.inputValue("#angle")) - 26.5) < 1);
    await click("reset");
    await ready();
    await view("Result");
    assert.equal(await checksum(), initial);
    await set("strength", 0);
    await ready();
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
    await click("reset");
    await ready();
    for (const preset of ["portrait", "dim", "neutral", "print", "detail", "auto"]) {
      await p.click("[data-preset=" + preset + "]");
      await ready();
    }
    await p.locator("summary").filter({ hasText: "My preset" }).click();
    await click("keep");
    await set("sharp", 80);
    await ready();
    await click("reuse");
    await ready();
    assert.equal(await p.inputValue("#sharp"), "0");
    await click("forget");
    await click("upscale");
    await ready();
    assert.equal(await p.inputValue("#ow"), "902");
    await click("actual");
    await ready();
    assert.match(await p.innerText("#badge"), /100% pixels/);
    const beforePan = await checksum();
    await c.focus();
    await p.keyboard.press("ArrowDown");
    await ready();
    assert.notEqual(await checksum(), beforePan);
    await click("fit");
    await ready();
    const up = await save("download");
    assert.equal(up.readUInt32BE(16), 902);
    await click("neural");
    await ready();
    assert(!up.equals(await save("download")));
    await click("reset");
    await ready();
    for (const v of ["Difference", "Mask", "Clipping", "Compare"]) await view(v);
    await tab("mask");
    for (const tool of ["protect", "include"]) {
      await p.click("[data-tool=" + tool + "]");
      await ready();
      await c.click();
      await ready();
    }
    assert(await p.locator("#clearBrush").isEnabled());
    await click("clearBrush");
    await ready();
    await click("invert");
    await ready();
    await click("clearMask");
    await ready();
    await set("feather", 0);
    await ready();
    await tab("color");
    await set("ev", 0.5);
    await ready();
    await click("neutral");
    await ready();
    await tab("crop");
    await p.click("[data-orient=right]");
    await ready();
    assert.equal(await p.inputValue("#cw"), "300");
    assert.equal(await p.inputValue("#ch"), "451");
    await click("undo");
    await ready();
    assert.equal(await p.inputValue("#cw"), "451");
    await select("ratio", "1:1");
    assert.equal(await p.inputValue("#cw"), "300");
    bounds = await c.boundingBox();
    const corner = bounds.x + bounds.width / 2 + bounds.height / 2;
    await p.mouse.move(corner - 3, bounds.y + bounds.height - 3);
    await p.mouse.down();
    await p.mouse.move(corner - 65, bounds.y + bounds.height - 65, { steps: 3 });
    await p.mouse.up();
    await ready();
    assert(+(await p.inputValue("#cw")) < 300);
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
    await select("format", "jpg");
    const quality = await checksum();
    await set("quality", 10);
    await ready();
    assert.notEqual(await checksum(), quality);
    await select("format", "png16");
    for (const id of ["saveDiff", "saveMask"]) assert.equal((await save(id))[24], 16);
    await p.setViewportSize({ width: 390, height: 844 });
    for (const key of ["enhance", "mask", "color", "crop", "export"]) {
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
    if (process.env.MOTION_SITE) {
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
    await tab("export");
    await select("format", "png16");
    const actual = await codec.decode(new Blob([await save("download")]));
    assert.deepEqual(actual.src, orig.data);
    console.log("Browser export matches the 16-bit engine");
    if (temp) {
      await click("example");
      await ready();
      await tab("mask");
      await click("detect");
      await ready();
      for (const model of ["u2netp", "modnet"]) {
        await select("model", model);
        assert.equal(await p.locator("#detect").getAttribute("aria-pressed"), "true", await status());
        assert(assets.has(model + ".onnx"));
      }
      await click("detect");
      await ready();
      console.log("Optional masks passed");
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
