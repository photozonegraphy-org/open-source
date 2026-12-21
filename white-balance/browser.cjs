const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.WB_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(30000);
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
      if (u.href === site && process.env.WB_SITE) return r.fulfill({ path: process.env.WB_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#wb-" + id),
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
      await p.waitForFunction(() => document.querySelector("#wb-grid")?.width > 300);
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "wb-screen.png") });

    const JSZip = require("../exif-photo-border/vendor/jszip/jszip.min.js");
    const pixel = (x, y) =>
      q("grid").evaluate((c, [x, y]) => Array.from(c.getContext("2d").getImageData(x, y, 1, 1).data), [x, y]);
    const pick = async (files) => {
      const [picker] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await picker.setFiles(files);
    };
    const file = (name, buffer) => ({ name, mimeType: "image/png", buffer });
    const colors = await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 320;
      c.height = 160;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "rgb(172,150,124)";
      ctx.fillRect(0, 0, 320, 160);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 60, 160);
      ctx.fillStyle = "#000";
      ctx.fillRect(260, 0, 60, 160);
      ctx.clearRect(0, 130, 320, 30);
      return c.toDataURL().split(",")[1];
    });
    const pattern = file("card.png", Buffer.from(colors, "base64"));
    const inspect = (buffer) =>
      p.evaluate(async (encoded) => {
        const blob = new Blob([Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0))]);
        const im = await createImageBitmap(blob);
        const c = document.createElement("canvas");
        c.width = im.width;
        c.height = im.height;
        const ctx = c.getContext("2d");
        ctx.drawImage(im, 0, 0);
        im.close();
        const get = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
        return {
          size: [c.width, c.height],
          mid: get(160, 80),
          light: get(5, 65),
          dark: get(315, 65),
          alpha: get(80, 145),
        };
      }, buffer.toString("base64"));
    const noBusy = async () => p.waitForFunction(() => !document.querySelector("#lm .lm-bar").inert);
    const neutral = (rgba) =>
      assert(Math.max(...rgba.slice(0, 3)) - Math.min(...rgba.slice(0, 3)) <= 1, rgba.toString());
    async function stress() {
      await p.evaluate(async () => {
        const dt = new DataTransfer(),
          c = document.createElement("canvas");
        for (let i = 0; i < 21; i++) {
          c.width = 20 + i;
          c.height = i === 0 ? 1 : 60;
          const x = c.getContext("2d");
          x.fillStyle = "rgb(" + (100 + i) + ",98,92)";
          x.fillRect(0, 0, c.width, c.height);
          const blob = await new Promise((done) => c.toBlob(done, i % 2 ? "image/webp" : "image/png"));
          dt.items.add(new File([blob], i % 2 ? "duplicate.webp" : "duplicate.png", { type: blob.type }));
        }
        document
          .getElementById("lm")
          .dispatchEvent(new DragEvent("drop", { dataTransfer: dt, cancelable: true, bubbles: true }));
      });
      await q("message").filter({ hasText: "20 photo limit" }).waitFor();
      assert.equal(await q("list").locator("option").count(), 20);
      await select("format", "png");
      await select("edge", "0");
      await click("auto");
      const out = await JSZip.loadAsync(await save("zip"));
      assert.equal(Object.keys(out.files).length, 20);
      for (const [index, entry] of Object.values(out.files).entries()) {
        const raw = await entry.async("nodebuffer");
        assert.equal(raw.readUInt32BE(16), index + 20);
        assert.equal(raw.readUInt32BE(20), index === 0 ? 1 : 60);
      }
      const jpeg = fs.readFileSync(path.resolve(dir, "../sensor-dust-remover/assets/arch.jpg"));
      // A single EXIF orientation tag requesting a 90 degree clockwise display.
      const exif = Buffer.from(
        "ffe1002245786966000049492a0008000000010012010300010000000600000000000000",
        "hex",
      );
      const oriented = Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]);
      await pick([{ name: "portrait.jpg", mimeType: "image/jpeg", buffer: oriented }]);
      await q("summary").filter({ hasText: "portrait.jpg" }).waitFor();
      assert.match(await q("summary").innerText(), /960 × 1280/);
      assert.deepEqual((await inspect(await save())).size, [960, 1280]);
      await p.evaluate(() => {
        document.getElementById("wb-download").click();
        document.getElementById("wb-stop").click();
      });
      await q("message").filter({ hasText: "canceled" }).waitFor();
      assert(await q("download").isEnabled());
      assert.deepEqual(errors, []);
      console.log(
        "Passed mixed drag/drop, 20-item ZIP, 21st file, duplicate names, tiny image, EXIF orientation, cancel and recovery",
      );
    }
    async function check() {
      assert.match(await q("base").innerText(), /Auto/);
      const demo = await pixel(900, 300);
      await click("before");
      assert.notDeepEqual(await pixel(900, 300), demo);
      await click("split");
      const r = await q("grid").boundingBox();
      await p.mouse.move(r.x + r.width * 0.5, r.y + r.height * 0.5);
      await p.mouse.down();
      await p.mouse.move(r.x + r.width * 0.8, r.y + r.height * 0.5, { steps: 5 });
      await p.mouse.up();
      assert(Math.abs(+(await q("position").inputValue()) - 80) <= 1);
      await pick([pattern, file("other.png", pattern.buffer), file("broken.png", Buffer.from("no image"))]);
      await q("message").filter({ hasText: "Skipped 1" }).waitFor();
      assert.match(await q("summary").innerText(), /320 × 160/);
      assert.equal(await q("list").locator("option").count(), 2);
      const point = async (x, y) => {
        const b = await q("grid").boundingBox();
        await q("grid").click({ position: { x: b.width * x, y: b.height * y } });
      };
      await point(0.5, 0.5);
      assert.equal(await q("points").locator("button").count(), 1);
      neutral(await pixel(200, 72));
      assert.deepEqual(await pixel(100, 72), [172, 150, 124, 255]);
      await point(0.05, 0.5);
      assert.match(await q("message").innerText(), /clipped/);
      await click("multi");
      await point(0.36, 0.45);
      assert.equal(await q("points").locator("button").count(), 2);
      await q("points").locator("button").first().click();
      await click("after");
      await q("grid").focus();
      await p.keyboard.press("ArrowRight");
      await p.keyboard.press("Enter");
      assert.equal(await q("points").locator("button").count(), 2);
      await click("auto");
      await click("warn");
      assert.deepEqual(await pixel(315, 65), [0, 133, 255, 255]);
      await select("format", "png");
      const output = await inspect(await save());
      assert.deepEqual(output.size, [320, 160]);
      neutral(output.mid);
      assert.deepEqual(output.mid, await pixel(160, 80));
      assert.deepEqual(output.dark, [0, 0, 0, 255]);
      assert.equal(output.alpha[3], 0);
      const one = await pixel(185, 76);
      await click("next");
      await noBusy();
      assert.deepEqual(await pixel(185, 76), one);
      await value("warmth", 40);
      await p.waitForFunction(
        () => document.getElementById("wb-grid").getContext("2d").getImageData(185, 76, 1, 1).data[0] > 165,
      );
      const warm = await pixel(185, 76);
      assert(warm[0] > warm[2]);
      const zip = await JSZip.loadAsync(await save("zip"));
      assert.deepEqual(Object.keys(zip.files), ["01_card-balanced.png", "02_other-balanced.png"]);
      for (const item of Object.values(zip.files)) {
        const saved = await inspect(await item.async("nodebuffer"));
        assert.deepEqual(saved.mid, warm);
      }
      await click("remove");
      await noBusy();
      assert(await q("zip").isDisabled());
      await click("reset");
      assert.deepEqual(await pixel(185, 76), [172, 150, 124, 255]);
      await select("format", "jpeg");
      const jpeg = await save();
      assert.equal(jpeg[0], 255);
      assert.equal(jpeg[1], 216);
      const matte = (await inspect(jpeg)).alpha;
      assert(matte[3] === 255 && matte.slice(0, 3).every((n) => n > 245));
      await select("format", "webp");
      assert.equal((await save()).toString("ascii", 8, 12), "WEBP");
      await pick([file("bad.png", Buffer.from([0, 1, 2]))]);
      await q("message").filter({ hasText: "No usable" }).waitFor();
      assert.deepEqual(await pixel(185, 76), [172, 150, 124, 255]);
      const real = [
        "saliency-map-generator/assets/lake.jpg",
        "sensor-dust-remover/assets/arch.jpg",
        "focus-stacking/assets/butterfly.jpg",
        "film-negative-converter/assets/iris.jpg",
        "depth-motion-studio/assets/earthrise.jpg",
        "hdr-exposure-fusion/assets/middle.jpg",
      ].map((s) => path.resolve(dir, "..", s));
      await pick(real);
      await q("message").filter({ hasText: "Opened 6" }).waitFor();
      for (let i = 0; i < real.length; i++) {
        await select("list", String(i));
        await noBusy();
        assert((await q("summary").innerText()).includes(path.basename(real[i])));
        await click("auto");
        assert.match(await q("base").innerText(), /Auto/);
      }
      await select("list", "0");
      await noBusy();
      await select("edge", "1080");
      const resized = await inspect(await save());
      assert.deepEqual(resized.size, [1080, 810]);
      const archive = await JSZip.loadAsync(await save("zip"));
      assert.equal(Object.keys(archive.files).length, 6);
      for (const item of Object.values(archive.files)) {
        const saved = await inspect(await item.async("nodebuffer"));
        assert(Math.max(...saved.size) <= 1080);
      }
      await click("clear");
      assert(await q("download").isDisabled());
      await click("demo");
      await q("base").filter({ hasText: "Auto" }).waitFor();
      for (const width of [1440, 1100, 900, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      assert.deepEqual(errors, []);
      console.log(
        "Passed",
        p.url(),
        "file picker, invalid files, 7 photographs, divider, picker, keyboard controls, multi-sample, neutral correction, clipping, transparency, JPEG, WebP, PNG, resizing, ZIP, 6 widths",
      );
    }
    await check();
    await stress();
    if (process.env.WB_SITE) {
      await load(site);
      await check();
      await stress();
    }
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
