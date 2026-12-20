const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.L_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1520, height: 1060 } }),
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
      if (u.href === site && process.env.L_SITE) return r.fulfill({ path: process.env.L_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#lm-" + id),
      click = (id) => q(id).click(),
      select = (id, v) => q(id).selectOption(v),
      cmd = (k, v) => p.locator("[data-" + k + "=" + v + "]").click();
    const wait = async () => {
      await p.waitForFunction(() => document.querySelector("#lm")?.getAttribute("aria-busy") === "false");
      await p.waitForTimeout(420);
    };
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
      await p.goto(location);
      await p.waitForFunction(() => document.querySelector("#lm-coverage").innerText.includes("%"));
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "lens-screen.png") });
    assert.equal(await q("distortion").inputValue(), "-21");
    await cmd("tab", "color");
    await click("resetColor");
    await click("estimate");
    await wait();
    console.log(await q("match").innerText());
    assert(Math.abs(+(await q("red").inputValue()) - 0.37) < 0.065);
    assert(Math.abs(+(await q("blue").inputValue()) + 0.32) < 0.065);
    await cmd("view", "fringe");
    await value("purple", 55);
    await wait();
    await cmd("tab", "light");
    await click("lift");
    await cmd("view", "shading");
    await wait();
    await cmd("tab", "shape");
    await click("reset");
    const canvas = q("canvas"),
      bounds = await canvas.boundingBox();
    const mark = async (x, y) => canvas.click({ position: { x: x * bounds.width, y: y * bounds.height } });
    await cmd("tool", "line");
    await mark(0.22, 0.23);
    await mark(0.5, 0.18);
    await mark(0.78, 0.23);
    await canvas.scrollIntoViewIfNeeded();
    const pos = await canvas.boundingBox();
    await p.mouse.move(pos.x + pos.width * 0.5, pos.y + pos.height * 0.18);
    await p.mouse.down();
    await p.mouse.move(pos.x + pos.width * 0.5, pos.y + pos.height * 0.19);
    await p.mouse.up();
    assert.match(await q("status").innerText(), /refine/);
    await click("solve");
    await wait();
    assert(+(await q("distortion").inputValue()) < 0);
    console.log(await q("status").innerText());
    await cmd("tool", "level");
    await mark(0.28, 0.36);
    await mark(0.72, 0.39);
    await wait();
    assert(+(await q("rotate").inputValue()) < 0);
    await click("undo");
    assert.equal(await q("rotate").inputValue(), "0");
    await click("redo");
    await click("actual");
    await wait();
    const before = await q("fit").textContent();
    await q("distortion").evaluate((el) => {
      for (let i = 0; i < 100; i++) {
        el.value = -22 + i / 10;
        el.dispatchEvent(new Event("input"));
      }
    });
    await wait();
    assert.equal(await q("fit").textContent(), before);
    assert.equal(await q("distortion").inputValue(), "-12.1");
    await click("fit");
    await select("grid", "12");
    await cmd("tab", "profiles");
    const profile = await save("saveProfile");
    await click("reset");
    await q("recipe").setInputFiles({ name: "lens.json", mimeType: "application/json", buffer: profile });
    await wait();
    assert.equal(await q("distortion").inputValue(), "-12.1");
    await q("recipe").setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from("{}"),
    });
    await wait();
    assert.match(await q("status").innerText(), /profile/);
    assert.equal(await q("distortion").inputValue(), "-12.1");
    console.log("Guides, color analysis, profile validation, zoom and history passed");
    const codec = require("../focus-stacking/src/codec.js")(),
      E = require("./engine.js");
    const pixels = new Uint16Array(96 * 64 * 4);
    for (let i = 0; i < pixels.length; i += 4) pixels.set([10000 + i, 12002, 53142, 65535], i);
    const file = {
      name: "a.png",
      mimeType: "image/png",
      buffer: Buffer.from(await (await codec.encode(pixels, 96, 64)).arrayBuffer()),
    };
    await q("file").setInputFiles([file, { ...file, name: "b.png" }]);
    await wait();
    await click("actual");
    await wait();
    assert.equal(await q("actual").getAttribute("aria-pressed"), "true");
    await cmd("view", "shading");
    await click("export");
    await select("format", "png16");
    const raw = await codec.decode(new Blob([await save()]));
    assert.deepEqual(raw.src, pixels);
    await cmd("tab", "shape");
    await value("distortion", 15);
    await click("next");
    await wait();
    assert.equal(await q("distortion").inputValue(), "15");
    await click("export");
    await select("which", "all");
    const zip = await require("../film-negative-converter/vendor/jszip/jszip.min.js").loadAsync(await save());
    const ids = Object.keys(zip.files);
    assert.equal(ids.length, 2);
    const expected = E.render(
      { w: 96, h: 64, src: pixels },
      { ...E.defaults, distortion: 15 },
      { wide: true },
    );
    for (const id of ids) {
      const frame = await codec.decode(new Blob([await zip.file(id).async("nodebuffer")]));
      assert.deepEqual(frame.src, expected.src);
    }
    for (const [format, first] of [
      ["jpeg", 255],
      ["webp", 82],
      ["png", 137],
    ]) {
      await click("export");
      await select("which", "current");
      await select("format", format);
      assert.equal((await save())[0], first);
    }
    await q("file").setInputFiles({
      name: "test.dng",
      mimeType: "image/x-adobe-dng",
      buffer: require("../focus-stacking/tests/dng.cjs")(),
    });
    await wait();
    assert.match(await q("detail").innerText(), /LibRaw RGB16/);
    await q("file").setInputFiles({ name: "test.jpg", mimeType: "image/jpeg", buffer: Buffer.from("xxx") });
    await wait();
    assert.match(await q("status").innerText(), /JPEG/);
    assert.match(await q("detail").innerText(), /LibRaw RGB16/);
    console.log("ZIP output, PNG 16, PNG 8, WebP, JPEG, raw DNG and recovery passed");
    if (process.env.L_SITE) {
      await load(site);
      await p.evaluate(
        () =>
          (window.PZCCloudSave = {
            save: (files) => {
              window.saved = files[0].blob.size;
            },
          }),
      );
      await click("export");
      await click("cloud");
      await p.waitForFunction(() => window.saved > 1000);
    }
    for (const width of [1440, 1100, 900, 390, 320]) {
      await p.setViewportSize({ width, height: 826 });
      for (const key of ["shape", "color", "light", "profiles"]) {
        await cmd("tab", key);
        const sizes = await p.evaluate(() => [
          innerWidth,
          document.documentElement.scrollWidth,
          document.querySelector("#lm").clientWidth,
          document.querySelector("#lm").scrollWidth,
        ]);
        assert(sizes[0] >= sizes[1] && sizes[3] <= sizes[2] + 1, width + " " + key + " " + sizes);
      }
    }
    console.log("Responsive panels and browser checks passed");
    await click("clear");
    await wait();
    assert(await q("export").isDisabled());
    await click("example");
    await wait();
    assert(await q("export").isEnabled());
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
