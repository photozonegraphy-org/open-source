const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.PO_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [];
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.href.startsWith(origin)) {
        const file = path.resolve(
          dir,
          "..",
          "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""),
        );
        if (file.startsWith(path.dirname(dir) + path.sep) && fs.existsSync(file)) {
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (u.href === site && process.env.PO_SITE) return r.fulfill({ path: process.env.PO_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#sr-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        const [d] = await Promise.all([p.waitForEvent("download", { timeout: 150000 }), click(id)]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());

    async function check(location) {
      await p.setViewportSize({ width: 1530, height: 1060 });
      await p.goto(location);

      await q("name")
        .filter({ hasText: /Butterfly/ })
        .waitFor();
      const cards = q("cards").locator("article"),
        first = cards.first(),
        second = cards.nth(1);
      assert.equal(await cards.count(), 8);
      await p.mouse.move(0, 0);
      await p.evaluate(() => document.fonts.ready);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "social.png") });
      for (const width of [320, 390, 768, 851, 1050, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        if (width === 390) {
          assert(await q("export").isHidden());
          await click("settings");
          assert(await q("export").isVisible());
          await click("settings");
          await click("sizes");
          assert(await q("chooser").evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
          await click("cancel");
          await p.evaluate(() => scrollTo(0, 0));
        }
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#sr-shell,#sr-controls,#sr-results,#sr-cards article"),
            ]
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.id || el.tagName),
          ),
          [],
          String(width),
        );
      }
      const B = require("./engine.js"),
        JSZip = require("../business-card-maker/vendor/jszip.min.js");
      const archive = await save("zip");
      assert(await p.getByText("Download last export again").isVisible());
      if (temp) fs.writeFileSync(path.join(temp, "social.zip"), archive);
      const zip = await JSZip.loadAsync(archive, { checkCRC32: true });
      const entries = Object.values(zip.files).filter((f) => !f.dir);
      assert.equal(entries.length, 8);
      for (const [i, f] of entries.entries()) {
        const preset = B.presets[i];
        assert.equal(f.name, preset.platform + "/" + B.filename(preset, "Butterfly", "jpeg"));
      }
      await click("ai");
      await q("message")
        .filter({ hasText: /AI framed/ })
        .waitFor({ timeout: 40000 });
      assert.equal(await first.locator(".sr-badge").innerText(), "AI");
      await click("center");
      const upload = async (id, files) => {
        const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
        await chooser.setFiles(files);
      };
      const slider = async (k, v) =>
        q(k).evaluate((e, v) => {
          e.value = v;
          e.dispatchEvent(new Event("input", { bubbles: true }));
        }, v);

      const photo = first.locator("canvas");
      const sample = (c) => c.evaluate((canvas) => canvas.toDataURL());
      const old = await sample(photo),
        neighbor = await sample(second.locator("canvas"));
      const r = await photo.boundingBox();
      await p.mouse.move(r.x + 30, r.y + 30);
      await p.mouse.down();
      await p.mouse.move(r.x + 76, r.y + 30, { steps: 4 });
      await p.mouse.up();
      await first.getByText("Custom").waitFor();
      assert.notEqual(await sample(photo), old);
      assert.equal(await sample(second.locator("canvas")), neighbor);
      await q("main").press("Shift+ArrowLeft");
      await first.getByText("Relink").click();
      assert.notEqual(await sample(photo), old);
      await click("center");
      assert.equal(await sample(photo), old);
      await first.getByText("Edit").click();
      await slider("mag", 155);
      await q("single").press("ArrowDown");
      await click("done");
      assert.match(await first.innerText(), /Custom/);
      await click("reset");
      await q("pack").selectOption("All sizes");
      assert.equal(await cards.count(), 32);
      if (location === url) {
        const all = await save("zip");
        if (temp) fs.writeFileSync(path.join(temp, "all-social.zip"), all);
        assert.equal(
          Object.values((await JSZip.loadAsync(all, { checkCRC32: true })).files).filter((f) => !f.dir)
            .length,
          32,
        );
      }
      await click("sizes");
      await q("search").fill("1080x1920");
      assert.equal(await q("choices").locator("label").count(), 3);
      await click("none");
      await q("w").fill("6000");
      await q("h").fill("6000");
      await click("add");
      assert(await q("use").isDisabled());
      await q("w").fill("380");
      await q("h").fill("380");
      await click("add");
      await click("store");
      await click("none");
      await click("recall");
      await click("use");
      assert.equal(await cards.count(), 1);
      await upload("open", { name: "bad.png", mimeType: "image/png", buffer: Buffer.from("broken") });
      await q("message")
        .filter({ hasText: /Choose a JPEG/ })
        .waitFor();
      assert.match(await value("name"), /Butterfly/);
      await upload("open", path.resolve(dir, "../sensor-dust-remover/assets/arch.jpg"));
      await q("name")
        .filter({ hasText: /arch.jpg/ })
        .waitFor();
      const input = async (type, format) =>
        p.evaluate(
          async ([type, format]) => {
            const c = document.createElement("canvas");
            c.width = 600;
            c.height = 200;
            const g = c.getContext("2d");
            for (let x = 0; x < 3; x++) {
              g.fillStyle = ["red", "lime", "blue"][x];
              g.fillRect(x * 200, 0, 200, 200);
            }
            const file = new File(
              [await new Promise((r) => c.toBlob(r, "image/" + format))],
              "bands." + format,
              { type: "image/" + format },
            );
            const dt = new DataTransfer();
            dt.items.add(file);
            document.dispatchEvent(
              type === "paste"
                ? new ClipboardEvent(type, { clipboardData: dt })
                : new DragEvent(type, { dataTransfer: dt }),
            );
          },
          [type, format],
        );
      await input("paste", "webp");
      await q("name")
        .filter({ hasText: /bands.webp/ })
        .waitFor();
      await input("drop", "png");
      await q("name")
        .filter({ hasText: /bands.png/ })
        .waitFor();
      const single = async () => {
        const [d] = await Promise.all([p.waitForEvent("download"), first.getByText("Save").click()]);
        const buffer = fs.readFileSync(await d.path());
        return p.evaluate(async (data) => {
          const im = await createImageBitmap(
            await (await fetch("data:application/octet-stream;base64," + data)).blob(),
          );
          const c = document.createElement("canvas");
          c.width = im.width;
          c.height = im.height;
          const g = c.getContext("2d");
          g.drawImage(im, 0, 0);
          const px = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data);
          return [im.width, im.height, px(190, 190), px(10, 10), px(10, 190)];
        }, buffer.toString("base64"));
      };
      await q("format").selectOption("png");
      assert.deepEqual((await single()).slice(0, 3), [380, 380, [0, 255, 0, 255]]);
      await q("mode").selectOption("Clear");
      assert.deepEqual((await single()).slice(3), [
        [0, 0, 0, 0],
        [255, 0, 0, 255],
      ]);
      await q("mode").selectOption("Matte");
      assert.deepEqual((await single())[3], [255, 255, 255, 255]);
      await q("mode").selectOption("Blur");
      assert.equal((await single())[3][3], 255);
      await q("format").selectOption("webp");
      await q("limit").fill("12");
      const web = await JSZip.loadAsync(await save("zip"));
      const f = Object.values(web.files).find((f) => !f.dir);
      assert.match(f.name, /380x380.*webp$/);
      const bytes = await f.async("nodebuffer");
      assert(bytes.length <= 12288);
      assert.equal(bytes.slice(8, 12).toString(), "WEBP");
      await q("format").selectOption("jpeg");
      await q("limit").fill("1");
      await click("zip");
      await q("detail")
        .filter({ hasText: /Target too small/ })
        .waitFor();
      await click("stop");
      await q("limit").fill("");
      if (location === site) {
        await p.evaluate(
          () => (window.PZCCloudSave = { save: async (f) => (window.saved = f.map((a) => a.blob.type)) }),
        );
        await click("cloud");
        await p.waitForFunction(() => window.saved);
        assert.deepEqual(await p.evaluate(() => window.saved), ["image/jpeg"]);
      } else assert(await q("cloud").isHidden());
      await q("pack").selectOption("All sizes");
      await p.evaluate(() => {
        document.querySelector("#sr-zip").click();
        document.querySelector("#sr-stop").click();
      });
      await q("message")
        .filter({ hasText: /cancelled/ })
        .waitFor();
      console.log(location, "passed", b.version());
    }
    await check(url);
    if (process.env.PO_SITE) await check(site);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
