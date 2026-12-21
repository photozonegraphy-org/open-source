const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.DK_OUT;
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
      if (u.href === site && process.env.DK_SITE) return r.fulfill({ path: process.env.DK_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#dk-" + id),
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
      await p.waitForFunction(() => document.querySelector("#dk-grid")?.width > 300);
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "dk-screen.png") });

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
      await click("after");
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
      const plain = await save();
      assert.deepEqual((await inspect(plain)).size, [960, 1280]);
      await click("dodge");
      await value("flow", 75);
      await value("radius", 26);
      await q("grid").scrollIntoViewIfNeeded();
      const rect = await q("grid").boundingBox();
      await p.mouse.move(rect.x + rect.width * 0.25, rect.y + rect.height * 0.5);
      await p.mouse.down();
      await p.mouse.move(rect.x + rect.width * 0.75, rect.y + rect.height * 0.5, { steps: 10 });
      await p.mouse.up();
      const painted = await save();
      const pixels = await p.evaluate(
        async (parts) => {
          const images = await Promise.all(
            parts.map(async (part) => {
              const im = await createImageBitmap(
                new Blob([Uint8Array.from(atob(part), (s) => s.charCodeAt(0))]),
              );
              const c = document.createElement("canvas");
              c.width = im.width;
              c.height = im.height;
              const context = c.getContext("2d");
              context.drawImage(im, 0, 0);
              im.close();
              return context.getImageData(0, 0, c.width, c.height).data;
            }),
          );
          let changed = 0,
            away = 0;
          for (let i = 0; i < images[0].length; i += 4)
            if (images[0][i] !== images[1][i]) {
              changed++;
              if (Math.abs(Math.floor(i / 4 / 960) - 640) > 142) away++;
            }
          return { changed, away };
        },
        [plain, painted].map((b) => b.toString("base64")),
      );
      assert(pixels.changed > 1000);
      assert.equal(pixels.away, 0);
      await click("undo");
      assert((await save()).equals(plain));
      await click("redo");
      assert((await save()).equals(painted));
      await p.evaluate(() => {
        document.getElementById("dk-download").click();
        document.getElementById("dk-stop").click();
      });
      await q("message").filter({ hasText: "canceled" }).waitFor();
      assert(await q("download").isEnabled());
      assert.deepEqual(errors, []);
      console.log(
        "Passed mixed drag/drop, 20-item ZIP, 21st file, duplicate names, tiny image, EXIF orientation, cancel and recovery",
      );
    }
    async function check() {
      assert.equal(await q("active").innerText(), "Silver");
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
      assert.equal(await q("strip").locator("button").count(), 12);
      await click("after");
      const mid = () => pixel(160, 80);
      const base = await mid();
      neutral(base);
      for (const name of ["Sepia", "Noir", "Green glass", "Red glass", "Neutral"])
        await q("strip").getByRole("button", { name, exact: true }).click();
      assert.deepEqual(await mid(), base);
      await click("dodge");
      await point(0.5, 0.5);
      const bright = await mid();
      assert(bright[0] > base[0], "dodge");
      await click("undo");
      assert.deepEqual(await mid(), base);
      await click("redo");
      assert.deepEqual(await mid(), bright);
      await click("erase");
      await point(0.5, 0.5);
      assert((await mid())[0] < bright[0]);
      await click("wipe");
      assert.deepEqual(await mid(), base);
      await click("undo");
      await click("undo");
      assert.deepEqual(await mid(), bright);
      await q("strip").getByRole("button", { name: "Sepia", exact: true }).click();
      assert((await mid())[0] > (await mid())[2]);
      await click("reset");
      assert.deepEqual(await mid(), bright);
      await click("warn");
      assert.deepEqual(await pixel(315, 65), [0, 128, 255, 255]);
      await select("format", "png");
      const output = await inspect(await save());
      assert.deepEqual(output.size, [320, 160]);
      assert.deepEqual(output.mid, bright);
      assert.deepEqual(output.dark, [0, 0, 0, 255]);
      assert.equal(output.alpha[3], 0);
      await click("next");
      await noBusy();
      assert.deepEqual(await mid(), base, "local editing must stay on its own photo");
      await click("burn");
      await q("grid").focus();
      await p.keyboard.press("Enter");
      await p.waitForFunction(() => !document.getElementById("dk-undo").disabled);
      const darker = await mid();
      assert(darker[0] < base[0], "burn");
      await click("prev");
      await noBusy();
      assert.deepEqual(await mid(), bright);
      await value("contrast", 25);
      await q("active").filter({ hasText: "Custom" }).waitFor();
      const printA = await mid();
      await click("next");
      await noBusy();
      const printB = await mid();
      assert(printA[0] > printB[0]);
      const zip = await JSZip.loadAsync(await save("zip"));
      assert.deepEqual(Object.keys(zip.files), ["01_card-mono.png", "02_other-mono.png"]);
      for (const [i, item] of Object.values(zip.files).entries()) {
        const saved = await inspect(await item.async("nodebuffer"));
        assert.deepEqual(saved.mid, i === 0 ? printA : printB);
      }
      await click("remove");
      await noBusy();
      assert(await q("zip").isDisabled());
      await click("wipe");
      await click("reset");
      assert.deepEqual(await mid(), base);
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
      assert.deepEqual(await pixel(185, 76), base);
      const real = [
        "lens-correction/assets/station.jpg",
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
        await click("after");
        neutral(await pixel(20, 20));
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
      await q("active").filter({ hasText: "Silver" }).waitFor();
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
        "file picker, invalid files, 7 photographs, divider, picker, keyboard controls, dodge, burn, erase, undo, redo, brush isolation, clipping, transparency, JPEG, WebP, PNG, resizing, ZIP, 6 widths",
      );
    }
    await check();
    await stress();
    if (process.env.DK_SITE) {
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
