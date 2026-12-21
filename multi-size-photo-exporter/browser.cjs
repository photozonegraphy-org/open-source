const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.MX_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(12000);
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
      if (u.href === site && process.env.MX_SITE) return r.fulfill({ path: process.env.MX_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#mx-" + id),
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
      await p.waitForFunction(() => document.querySelector("#mx-summary")?.textContent.length > 0);
      await wait();
    };
    await load(url);
    await click("demo");
    await q("canvas").waitFor();
    await wait();
    if (temp) await p.screenshot({ path: path.join(temp, "mx-screen.png") });

    const JSZip = require("../exif-photo-border/vendor/jszip/jszip.min.js");
    async function pixels(buffer) {
      return p.evaluate(async (data) => {
        const img = await createImageBitmap(await (await fetch("data:image/png;base64," + data)).blob());
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const at = (x, y) => [...ctx.getImageData(x, y, 1, 1).data];
        return [img.width, img.height, at(0, 0), at(Math.floor(img.width / 2), Math.floor(img.height / 2))];
      }, buffer.toString("base64"));
    }
    const pick = async (files) => {
      const [picker] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await picker.setFiles(files);
      await p.waitForFunction(
        () =>
          !document.querySelector(".lm-bar").inert && document.querySelector("#mx-strip").children.length > 0,
      );
    };
    const size = (i) => q("list").locator("button").nth(i).click();
    const file = (i) => q("strip").locator("button").nth(i).click();
    const unlocked = () => p.waitForFunction(() => !document.querySelector(".lm-bar").inert);
    async function check() {
      assert.match(await q("summary").innerText(), /1 photo · 4 sizes/);
      const img = await save("save");
      assert.deepEqual([...img.slice(0, 2)], [255, 216]);
      assert.deepEqual((await pixels(img)).slice(0, 2), [1080, 1350]);
      await click("result");
      await q("output").waitFor();
      assert.equal(await q("output").evaluate((e) => e.naturalWidth), 1080);
      await click("source");
      await click("own");
      await value("zoom", 170);
      await size(1);
      assert.equal(await q("zoom").inputValue(), "100");
      await size(0);
      assert.equal(await q("zoom").inputValue(), "170");
      const synthetic = Buffer.from(
        await p.evaluate(() => {
          const c = document.createElement("canvas");
          c.width = 300;
          c.height = 100;
          const ctx = c.getContext("2d");
          ["red", "lime", "blue"].forEach((v, i) => {
            ctx.fillStyle = v;
            ctx.fillRect(i * 100, 0, 100, 100);
          });
          return c.toDataURL().split(",")[1];
        }),
        "base64",
      );
      const entry = { name: "Shade.png", mimeType: "image/png", buffer: synthetic };
      await pick([entry, entry, { ...entry, buffer: Buffer.from("invalid") }]);
      assert.equal(await q("strip").locator("button").count(), 2);
      assert.ok(await q("skips").isVisible());
      await value("w", 80);
      await value("h", 80);
      await select("format", "png");
      const canvas = q("canvas");
      await canvas.click({ position: { x: 2, y: 12 } });
      const red = [255, 0, 0, 255],
        green = [0, 255, 0, 255],
        blue = [0, 0, 255, 255];
      assert.deepEqual(await pixels(await save("save")), [80, 80, red, red]);
      await click("own");
      await canvas.click({ position: { x: 295, y: 20 } });
      await file(1);
      await unlocked();
      assert.deepEqual((await pixels(await save("save")))[3], green);
      await file(0);
      await unlocked();
      assert.deepEqual((await pixels(await save("save")))[3], blue);
      await size(1);
      await value("w", 80);
      await value("h", 80);
      await select("format", "png");
      assert.deepEqual((await pixels(await save("save")))[3], red);
      await select("mode", "pad");
      await click("alpha");
      assert.deepEqual(await pixels(await save("save")), [80, 80, [0, 0, 0, 0], green]);
      await select("mode", "fit");
      assert.deepEqual((await pixels(await save("save"))).slice(0, 2), [80, 27]);
      await select("format", "webp");
      assert.equal((await save("save")).toString("ascii", 8, 12), "WEBP");
      await value("w", 0);
      assert.ok(await q("zip").isDisabled());
      await value("w", 80);
      await select("scope", "size");
      const z = await JSZip.loadAsync(await save("zip"), { checkCRC32: true });
      assert.equal(Object.keys(z.files).length, 2);
      await select("scope", "all");
      await value("job", "../unsafe/path");
      const all = await JSZip.loadAsync(await save("zip"), { checkCRC32: true });
      const paths = Object.keys(all.files);
      assert.equal(paths.length, 8);
      assert.ok(paths.every((s) => s.split("/").length === 2 && !s.includes("..")));
      assert.deepEqual((await pixels(await all.file(paths[0]).async("nodebuffer")))[3], blue);
      await click("add");
      await click("swap");
      assert.equal(await q("w").inputValue(), "1080");
      await click("delete");
      await p.locator(".mx-bottom summary").click();
      await click("store");
      await value("w", 777);
      p.once("dialog", (d) => d.accept());
      await click("load");
      assert.equal(await q("w").inputValue(), "80");
      await click("forget");
      await click("remove");
      await unlocked();
      assert.equal(await q("strip").locator("button").count(), 1);
      await click("clear");
      await p.evaluate(() => {
        const dt = new DataTransfer(),
          c = document.createElement("canvas");
        const b = Uint8Array.from(atob(c.toDataURL().split(",")[1]), (x) => x.charCodeAt(0));
        for (let i = 0; i < 21; i++) dt.items.add(new File([b], "Photo" + i + ".png", { type: "image/png" }));
        document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
      });
      await unlocked();
      assert.equal(await q("strip").locator("button").count(), 20);
      for (const width of [1440, 1100, 910, 900, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 850 });
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      await click("clear");
      console.log(
        p.url(),
        "passed real and synthetic files, crop pixel checks, transparency, formats, storage, ZIP, limits and layout",
      );
    }
    await check();
    if (process.env.MX_SITE) {
      await load(site);
      await click("demo");
      await q("canvas").waitFor();
      await wait();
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
