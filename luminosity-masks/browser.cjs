const { chromium } = require("playwright-core"),
  path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const root = path.resolve(__dirname, ".."),
  origin = "https://opensource.photozonegraphy.com/",
  website = "https://photozonegraphy.com/tools/luminosity-masks";
const output = process.env.LM_OUTPUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1520, height: 1060 } }),
      errors = [];
    p.setDefaultTimeout(30000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 140));
    });
    p.on("dialog", (d) => d.accept());
    await p.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.href.startsWith(origin)) {
        const file = path.resolve(root, "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""));
        if (file.startsWith(root + path.sep) && fs.existsSync(file))
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
      }
      if (u.href === website && process.env.LM_SITE) return r.fulfill({ path: process.env.LM_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ contentType: "application/javascript", body: "" });
      errors.push("Unexpected " + u.href);
      return r.abort();
    });
    const q = (id) => p.locator("#lm-" + id),
      click = (id) => q(id).click(),
      select = (id, v) => q(id).selectOption(v);
    const wait = async () => {
      await p.waitForFunction(() => document.querySelector("#lm")?.getAttribute("aria-busy") === "false");
      await p.waitForTimeout(300);
    };
    const tab = (k) => p.locator('[data-tab="' + k + '"]').click();
    const shot = async (name) => {
      if (output) await p.screenshot({ path: path.join(output, name + ".png") });
    };
    const check = async () => {
      const widths = await p.evaluate(() => [
        innerWidth,
        document.documentElement.scrollWidth,
        document.querySelector("#lm").scrollWidth,
        document.querySelector("#lm").clientWidth,
      ]);
      assert(widths[0] >= widths[1] && widths[2] <= widths[3] + 1, JSON.stringify(widths));
    };
    await p.goto(origin + "luminosity-masks/");
    await wait();
    await p.waitForTimeout(950);
    console.log(
      await q("detail").innerText(),
      await q("status").innerText(),
      await q("coverage").textContent(),
    );
    await shot("lm-studio");
    assert.match(await q("coverage").innerText(), /%/);

    const download = async (id) => {
      const [d] = await Promise.all([p.waitForEvent("download"), click(id)]);
      return fs.readFileSync(await d.path());
    };
    const settle = async () => p.waitForTimeout(480);
    const drag = async (x, y, u, v) => {
      const a = await q("canvas").boundingBox();
      await p.mouse.move(a.x + x * a.width, a.y + y * a.height);
      await p.mouse.down();
      await p.mouse.move(a.x + u * a.width, a.y + v * a.height, { steps: 10 });
      await p.mouse.up();
      await settle();
    };
    const initial = await q("coverage").textContent();
    await drag(0.54, 0.5, 0.33, 0.5);
    await q("hist").scrollIntoViewIfNeeded();
    const rect = await q("hist").boundingBox();
    await p.mouse.move(rect.x + 0.25 * rect.width, rect.y + 10);
    await p.mouse.down();
    await p.mouse.move(rect.x + 0.67 * rect.width, rect.y + 18, { steps: 8 });
    await p.mouse.up();
    await settle();
    assert.equal(await q("low").inputValue(), "25");
    assert.equal(await q("high").inputValue(), "67");
    await click("undo");
    await settle();
    assert.equal(await q("coverage").textContent(), initial);
    await p.locator('[data-tone="darks"][data-power="2"]').click();
    await settle();
    assert.notEqual(await q("coverage").textContent(), initial);
    await p.locator('[data-tool="sample"]').click();
    await q("canvas").click();
    await settle();
    assert(await q("low").isVisible());
    await tab("refine");
    await click("pickColor");
    await q("canvas").click();
    await settle();
    assert.equal(await q("colorMode").inputValue(), "include");
    await select("gradient", "radial");
    await drag(0.5, 0.4, 0.72, 0.72);
    await click("flip");
    await p.locator('[data-tool="add"]').click();
    await drag(0.39, 0.39, 0.55, 0.55);
    await p.locator('[data-tool="erase"]').click();
    await drag(0.54, 0.51, 0.53, 0.49);
    assert.match(await q("strokes").textContent(), /2 brush/);
    await click("undo");
    assert.match(await q("strokes").textContent(), /1 brush/);
    await click("redo");
    assert.match(await q("strokes").textContent(), /2 brush/);
    await tab("edit");
    await p.locator("[data-look='Golden light']").click();
    await click("new");
    await click("all");
    await tab("edit");
    await p.locator("[data-look='Monochrome']").click();
    await tab("layers");
    await click("up");
    await click("duplicate");
    await click("remove");
    assert.equal(await q("current").locator("option").count(), 2);
    const recipe = await download("saveRecipe");
    const layers = JSON.parse(recipe.toString()).layers;
    assert.equal(layers[0].saturation, -100);
    assert.equal(layers[1].strokes.length, 2);
    await click("reset");
    await tab("layers");
    await q("recipe").setInputFiles({ name: "recipe.json", mimeType: "application/json", buffer: recipe });
    await settle();
    assert.equal(await q("current").locator("option").count(), 2);
    await click("plus");
    await click("fit");
    await click("expand");
    await p.keyboard.press("Escape");
    await click("export");
    const pack = async (kind, format) => {
      await select("kind", kind);
      await select("format", format);
      return download("download");
    };
    const size = (file, bits, mode, width = 2048) => {
      assert.equal(file[24], bits);
      assert.equal(file[25], mode);
      assert.equal(file.readUInt32BE(16), width);
    };
    const mask = await pack("mask", "png16");
    size(mask, 16, 0);
    const zip = require("../film-negative-converter/vendor/jszip/jszip.min.js");
    await click("export");
    await select("edge", "small");
    const files = await zip.loadAsync(await pack("zip", "png8"));
    assert.equal(Object.keys(files.files).length, 2);
    size(await files.file("mask-2.png").async("nodebuffer"), 8, 0, 1080);
    for (const [kind, format] of [
      ["edit", "png16"],
      ["cut", "png8"],
      ["edit", "jpeg"],
      ["edit", "webp"],
    ]) {
      await click("export");
      const file = await pack(kind, format);
      if (format.startsWith("png")) size(file, format === "png16" ? 16 : 8, 6, 1080);
      else if (format === "webp") assert.equal(file.toString("ascii", 8, 12), "WEBP");
      else assert.equal(file.readUInt16BE(0), 65496);
    }
    await q("file").setInputFiles({ name: "mask.png", mimeType: "image/png", buffer: mask });
    await wait();
    assert.match(await q("detail").innerText(), /16-bit/);
    await q("file").setInputFiles({
      name: "invalid.png",
      mimeType: "image/png",
      buffer: Buffer.from("broken"),
    });
    await wait();
    assert.equal(await q("name").innerText(), "mask.png");
    if (process.env.LM_SITE) {
      await p.goto(website);
      await wait();
      await p.waitForFunction(() => document.querySelector("#lm-coverage").textContent.includes("%"));
      await p.evaluate(
        () => (window.PZCCloudSave = { save: async (files) => (window.saved = files[0].blob.size) }),
      );
      await click("export");
      await click("cloud");
      await wait();
      assert(await p.evaluate(() => window.saved > 1000));
    }
    for (const width of [320, 375, 640, 880, 935, 1200, 1490]) {
      await p.setViewportSize({ width, height: 820 });
      if (width === 375) await shot("lm-mobile");
      await check();
    }
    console.log("Browser interactions, layers, export formats, 16-bit reload, layout and recovery passed");
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
