const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.DUST_OUT;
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
      if (u.href === site && process.env.DUST_SITE) return r.fulfill({ path: process.env.DUST_SITE });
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
      await p.waitForFunction(() => document.querySelector("#lm-repairs").innerText.includes("6"));
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "dust-screen.png") });

    const count = async (n) => assert.equal(+(await q("repairs").textContent()), n);
    await count(6);
    await click("reset");
    await wait();
    await count(0);
    assert.equal(+(await q("found").textContent()), 6);
    await click("inspect");
    await value("gain", 9);
    await click("locate");
    await wait();
    await click("skip");
    await click("restore");
    await click("approve");
    await count(1);
    await click("undo");
    await count(0);
    await click("redo");
    await count(1);
    await click("fit");
    await cmd("tab", "review");
    await click("afterSpot");
    await click("delete");
    await count(0);
    await click("fit");
    const canvas = q("canvas"),
      mark = async (x, y) => {
        const r = await canvas.boundingBox();
        await canvas.click({ position: { x: x * r.width, y: y * r.height } });
      };
    await cmd("tool", "add");
    await mark(0.42, 0.3);
    await count(1);
    await select("method", "clone");
    await click("source");
    await mark(0.65, 0.45);
    assert.match(await q("donor").innerText(), /Custom/);
    await click("actual");
    await wait();
    assert.equal(await q("actual").getAttribute("aria-pressed"), "true");
    const before = await q("fit").textContent();
    await q("radius").evaluate((el) => {
      for (let i = 0; i < 100; i++) {
        el.value = i + 1;
        el.dispatchEvent(new Event("input"));
      }
    });
    await wait();
    assert.equal(await q("fit").textContent(), before);
    await value("strength", 45);
    await value("feather", 17);
    await cmd("view", "mask");
    await cmd("view", "changes");
    await cmd("tab", "batch");
    const profile = await save("saveProfile");
    assert.equal(JSON.parse(profile).repairs[0].r, 100 / 960);
    assert.equal(JSON.parse(profile).repairs[0].strength, 45);
    await click("reset");
    await count(0);
    await q("recipe").setInputFiles({ name: "dust.json", mimeType: "application/json", buffer: profile });
    await wait();
    await count(1);
    await q("recipe").setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from("{}"),
    });
    await wait();
    assert.match(await q("status").innerText(), /map/);
    await count(1);
    console.log("Review, manual sampling, profile validation, zoom and history passed");
    const codec = require("../focus-stacking/src/codec.js")(),
      E = require("./engine.js");
    const pixels = new Uint16Array(240 * 160 * 4);
    for (let i = 0; i < pixels.length; i += 4) pixels.set([30544, 32002, 43142, 65535], i);
    const dirty = E.simulate({ w: 240, h: 160, src: pixels }, [[0.4, 0.23, 5, 0.35]]);
    const file = {
      name: "a.png",
      mimeType: "image/png",
      buffer: Buffer.from(await (await codec.encode(dirty.src, 240, 160)).arrayBuffer()),
    };
    await q("file").setInputFiles([file, { ...file, name: "b.png" }]);
    await wait();
    await cmd("view", "changes");
    await click("export");
    await select("format", "png16");
    const raw = await codec.decode(new Blob([await save()]));
    assert.deepEqual(raw.src, dirty.src);
    await click("scan");
    await wait();
    assert.match(await q("info").innerText(), /2 frames/);
    await click("approve");
    await count(1);
    await cmd("tab", "batch");
    const map = JSON.parse(await save("saveProfile"));
    assert.equal(map.repairs[0].scope, -1);
    await cmd("tab", "review");
    const mask = await p.evaluate(
      async (bytes) => {
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/png" }));
        const { width, height } = bitmap;
        const ctx = new OffscreenCanvas(width, height).getContext("2d");
        ctx.drawImage(bitmap, 0, 0);
        const corner = ctx.getImageData(0, 0, 1, 1).data[0],
          center = ctx.getImageData(96, 37, 1, 1).data[0];
        return { width, height, corner, center };
      },
      [...(await save("maskFile"))],
    );
    assert.equal(mask.width, 240);
    assert.equal(mask.height, 160);
    assert.equal(mask.corner, 0);
    assert(mask.center > 200);
    await cmd("tool", "add");
    await mark(0.65, 0.52);
    await count(2);
    await select("method", "clone");
    await value("radius", 6);
    await click("source");
    await mark(0.434, 0.24);
    await cmd("tab", "batch");
    const firstMap = JSON.parse(await save("saveProfile"));
    assert.equal(firstMap.repairs[1].scope, 0);
    assert.notDeepEqual(
      E.render(dirty, firstMap.repairs, { wide: true }).src,
      E.render(dirty, map.repairs, { wide: true }).src,
    );
    await click("next");
    await wait();
    await count(1);
    await click("export");
    await select("which", "all");
    const zip = await require("../film-negative-converter/vendor/jszip/jszip.min.js").loadAsync(await save());
    const ids = Object.keys(zip.files);
    assert.equal(ids.length, 2);
    const expected = E.render(dirty, map.repairs, { wide: true });
    assert.notDeepEqual(expected.src, dirty.src);
    for (const id of ids) {
      const frame = await codec.decode(new Blob([await zip.file(id).async("nodebuffer")]));
      assert.deepEqual(
        frame.src,
        id.startsWith("01") ? E.render(dirty, firstMap.repairs, { wide: true }).src : expected.src,
      );
    }
    await cmd("tab", "find");
    await click("reset");
    await q("flat").setInputFiles(file);
    await wait();
    assert.match(await q("origin").innerText(), /a.png/);
    await click("approveAll");
    await count(1);
    await q("flat").setInputFiles(path.join(dir, "assets/arch.jpg"));
    await wait();
    assert.match(await q("status").innerText(), /dimensions/);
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
    const large = E.simulate({ src: new Uint8ClampedArray(1800 * 240 * 4).fill(255), w: 1800, h: 240 }, [
      [0.35, 0.5, 5, 0.31],
    ]);
    const largeFile = {
      name: "fine.png",
      mimeType: "image/png",
      buffer: Buffer.from(await (await codec.encode(large.src, 1800, 240)).arrayBuffer()),
    };
    await q("file").setInputFiles([largeFile, file]);
    await wait();
    await click("detailScan");
    await wait();
    assert.match(await q("origin").innerText(), /Fine scan complete/);
    assert(+(await q("found").textContent()) > 0);
    await click("next");
    await wait();
    assert.match(await q("status").innerText(), /dimensions/);
    assert.match(await q("name").innerText(), /fine.png/);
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
    if (process.env.DUST_SITE) {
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
      for (const key of ["find", "edit", "review", "batch"]) {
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
    await count(6);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
