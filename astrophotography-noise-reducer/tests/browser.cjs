const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const D = path.resolve(__dirname, ".."),
  N = path.basename(D);
const url = "https://opensource.photozonegraphy.com/" + N + "/",
  site = "https://photozonegraphy.com/tools/" + N;
const errors = [],
  models = new Set();
const codec = require("../src/codec.js")();
async function verify() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
    p.setDefaultTimeout(60000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 200));
    });
    await p.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.href.startsWith(url)) {
        const file = path.resolve(D, u.pathname.slice(N.length + 2) || "index.html");
        if (file.startsWith(D + path.sep) && fs.existsSync(file)) {
          if (file.endsWith("json")) models.add(path.basename(file));
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (u.href === site && process.env.ASTRO_SITE)
        return r.fulfill({ path: path.resolve(process.env.ASTRO_SITE) });
      if (u.host === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unhandled", u.href);
      return r.abort();
    });
    const ready = async () => {
      await p.waitForFunction(
        () =>
          !document.querySelector("#download").disabled ||
          /(error|unavailable|fail|invalid)/i.test(document.querySelector("#status").textContent),
      );
      const s = await p.locator("#status").innerText();
      assert.match(s, /Ready/);
      console.log(s.slice(0, 42));
    };
    const save = async (id = "download") => {
      const [d] = await Promise.all([p.waitForEvent("download"), p.click("#" + id)]);
      return fs.readFileSync(await d.path());
    };
    const file = (name, buffer, mimeType = "image/png") =>
      p.setInputFiles("#file", { name, buffer, mimeType });
    await p.goto(url);
    await ready();
    assert.equal(models.size, 0);
    if (process.env.ASTRO_PREVIEW) await p.screenshot({ path: process.env.ASTRO_PREVIEW });
    // Compare an actual downloaded PNG to the on-screen 1:1 preview, pixel for pixel.
    async function comparePng() {
      await p.click("#one");
      await p.click("[data-view=after]");
      await p.waitForTimeout(100);
      const png = await save();
      const check = await p.evaluate(async (encoded) => {
        const blob = await fetch("data:image/png;base64," + encoded).then((r) => r.blob());
        const bitmap = await createImageBitmap(blob);
        const canvas = document.querySelector("#view"),
          { width: w, height: h } = canvas;
        const scratch = document.createElement("canvas");
        scratch.width = w;
        scratch.height = h;
        const c = scratch.getContext("2d");
        c.drawImage(bitmap, Math.round((w - bitmap.width) / 2), Math.round((h - bitmap.height) / 2));
        const expected = c.getImageData(0, 0, w, h).data;
        const actual = canvas.getContext("2d").getImageData(0, 0, w, h).data;
        const pixels = (id) => {
          const el = document.getElementById(id);
          return el.getContext("2d").getImageData(0, 0, el.width, el.height).data;
        };
        const a = pixels("originalPixels"),
          b = pixels("resultPixels");
        return { match: actual.every((v, i) => v === expected[i]), changed: a.some((v, i) => v !== b[i]) };
      }, png.toString("base64"));
      assert.deepEqual(check, { match: true, changed: true });
      await p.click("[data-view=split]");
      await p.click("#fit");
    }
    await comparePng();
    await p.locator("[data-param=luma]").fill("0");
    await p.locator("[data-param=color]").fill("0");
    await ready();
    assert.match(await p.innerText("#changed"), /^0 pixels/);
    await p.click("#reset");
    await ready();
    await p.click("[data-view=delta]");
    await p.selectOption("#diffGain", "16");
    await p.click("[data-view=split]");
    const input = process.env.ASTRO_TEST;
    if (input) {
      await p.setInputFiles("#file", input);
      await ready();
      for (const preset of ["default", "compressed"]) {
        if (preset !== "default") {
          await p.selectOption("#preset", preset);
          await ready();
        }
        console.log(
          await p.innerText("#filename"),
          preset,
          await p.innerText("#noise"),
          await p.innerText("#diff"),
          await p.innerText("#changed"),
        );
        await comparePng();
      }
      await p.selectOption("#preset", "default");
      await ready();
    }
    for (const m of ["small", "medium", "advanced"]) {
      await p.selectOption("#model", m);
      await ready();
      assert(models.has(m + ".json"));
    }
    await p.click("summary");
    await p.click("#sample");
    await p.locator("#view").click();
    await p.waitForFunction(() => document.querySelector("#measurement").textContent.includes("applied"));
    await ready();
    assert(+(await p.locator("[data-param=sigma]").inputValue()) > 0);
    await p.click("#one");
    await p.click("[data-panel=protect]");
    await p.click("[data-tool=paint]");
    const v = await p.locator("#view").boundingBox();
    await p.mouse.move(v.x + v.width / 2, v.y + v.height / 2);
    await p.mouse.down();
    await p.mouse.move(v.x + v.width / 2 + 100, v.y + v.height / 2, { steps: 10 });
    await p.mouse.up();
    await ready();
    await p.click("[data-panel=export]");
    await p.selectOption("#format", "mask");
    const mask = await save();
    assert.equal(mask[25], 0);
    await p.click("#undo");
    await ready();
    assert(!mask.equals(await save()));
    await p.click("#redo");
    await ready();
    assert(mask.equals(await save()));
    await p.click("[data-view=delta]");
    await p.click("[data-view=split]");
    for (const f of ["png", "webp", "jpeg"]) {
      await p.selectOption("#format", f);
      const bytes = await save();
      assert.equal(bytes[0], { png: 137, webp: 82, jpeg: 255 }[f]);
    }
    await p.click("[data-panel=tone]");
    await p.locator("[data-param=stretch]").fill("12");
    await ready();
    assert.equal(await p.innerText("#scale"), "100%");
    await p.click("[data-panel=export]");
    const recipe = await save("saveRecipe");
    assert.equal(JSON.parse(recipe).settings.model, "advanced");
    assert((await save("report")).toString().includes("estimated_y_after"));
    await p.click("#reset");
    await ready();
    p.once("dialog", (d) => d.accept());
    await p.setInputFiles("#recipe", { name: "recipe.json", buffer: recipe, mimeType: "application/json" });
    await p.waitForFunction(() => document.querySelector("#model").value === "advanced");
    await ready();
    assert.equal(await p.locator("[data-param=stretch]").inputValue(), "12");
    const a = Uint16Array.from({ length: 64 * 32 * 4 }, (_, i) => (i % 4 === 3 ? 65535 : i * 7));
    const png16 = Buffer.from(await (await codec.encode(a, 64, 32)).arrayBuffer());
    await file("wide.png", png16);
    await ready();
    await p.click("[data-panel=export]");
    await p.selectOption("#format", "png");
    const wide = await save();
    assert.equal(wide[24], 16);
    assert.equal(wide.readUInt32BE(16), 64);
    await file("truncated.png", png16.subarray(0, 70));
    await p.waitForFunction(() => /damaged|truncated/i.test(document.querySelector("#status").textContent));
    assert.equal(await p.locator("#download").isEnabled(), true);
    await p.setViewportSize({ width: 390, height: 844 });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    if (process.env.ASTRO_SITE) {
      await p.goto(site);
      await ready();
      assert(await p.locator("#cloud").isVisible());
      await p.selectOption("#model", "small");
      await ready();
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    }
    const big = await p.evaluate(async () => {
      const c = document.createElement("canvas");
      c.width = 4032;
      c.height = 3024;
      return c.toDataURL("image/jpeg").split(",")[1];
    });
    p.once("dialog", (d) => d.dismiss());
    await file("large.jpg", Buffer.from(big, "base64"), "image/jpeg");
    await p.waitForFunction(() => document.querySelector("#status").textContent.includes("canceled"));
    p.once("dialog", (d) => d.accept());
    await file("large.jpg", Buffer.from(big, "base64"), "image/jpeg");
    await ready();
    assert.match(await p.innerText("#filename"), /copy from 4032/);
    await p.click("#clearPhoto");
    assert(await p.locator("#download").isDisabled());
    assert.deepEqual(errors, []);
    console.log("Chrome integration passed");
  } finally {
    await b.close();
  }
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
