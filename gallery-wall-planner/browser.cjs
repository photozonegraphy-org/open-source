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

    const q = (id) => p.locator("#gw-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        const [d] = await Promise.all([p.waitForEvent("download", { timeout: 45000 }), click(id)]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());

    async function check(location) {
      await p.setViewportSize({ width: 1530, height: 1060 });
      await p.goto(location);

      const ready = async (text) => q("count").filter({ hasText: text }).waitFor({ timeout: 25000 });
      await ready("Example · 3 prints");
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(240);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "wall.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#gw-center,#gw-work,#gw-controls,#gw-stage,#gw-tabs"),
            ]
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.id || el.tagName),
          ),
          [],
          String(width),
        );
      }

      const mock = await save("save");
      assert.equal(mock[0], 255);
      if (temp) fs.writeFileSync(path.join(temp, "room.jpg"), mock);
      await click("planTab");
      const svg = await save("svg"),
        csv = await save("csv");
      if (temp) {
        fs.writeFileSync(path.join(temp, "wall.svg"), svg);
        fs.writeFileSync(path.join(temp, "wall.csv"), csv);
      }
      assert.match(svg.toString(), /Gallery wall/);
      assert.equal(csv.toString().split("\r\n").length, 4);
      const upload = async (id, files) => {
        const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
        await chooser.setFiles(files);
      };
      const slider = async (k, v) =>
        q(k).evaluate((e, v) => {
          e.value = v;
          e.dispatchEvent(new Event("input", { bubbles: true }));
        }, v);

      const real = [
        "sensor-dust-remover/assets/arch.jpg",
        "focus-stacking/assets/butterfly.jpg",
        "lens-correction/assets/station.jpg",
      ].map((f) => path.resolve(dir, "..", f));
      const set = async (k, v) => {
        await q(k).fill(String(v));
        await q(k).press("Tab");
      };
      const thumb = q("strip").locator("button");
      await click("frameTab");
      await set("edge", 2);
      await set("mat", 3);
      assert.match(await value("opening"), /98 × 70/);
      await set("mat", 60);
      assert.equal(await q("mat").inputValue(), "3");
      await q("unit").selectOption("in");
      await q("preset").selectOption("40.64,50.8");
      assert.equal(await q("w").inputValue(), "16");
      assert.equal(await q("h").inputValue(), "20");
      await click("turn");
      assert.equal(await q("w").inputValue(), "20");
      await click("undo");
      assert.equal(await q("w").inputValue(), "16");
      await click("redo");
      assert.equal(await q("w").inputValue(), "20");
      await q("unit").selectOption("cm");
      await click("layoutTab");
      await set("exact", 5.08);
      await q("unit").selectOption("in");
      assert.equal(await q("exact").inputValue(), "2");
      await q("unit").selectOption("cm");
      for (const style of ["grid", "column", "row", "auto"])
        await q("layouts")
          .locator('[data-style="' + style + '"]')
          .click();
      await upload("add", real);
      await ready(/^3 prints/);
      await thumb.nth(1).click();
      await upload("replace", real[0]);
      await q("name")
        .filter({ hasText: /2\. arch.jpg/ })
        .waitFor();
      await click("remove");
      await ready(/^2 prints/);
      await click("undo");
      await ready(/^3 prints/);
      await upload("add", { name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("bad") });
      await q("message")
        .filter({ hasText: /Current layout kept/ })
        .waitFor();
      assert.equal(await value("count"), "3 prints");
      await click("clear");
      const input = async (type, colors, format = "png") =>
        p.evaluate(
          async ([type, colors, format]) => {
            const dt = new DataTransfer();
            for (const color of colors) {
              const c = document.createElement("canvas");
              c.width = 800;
              c.height = 400;
              const g = c.getContext("2d");
              g.fillStyle = color;
              g.fillRect(0, 0, 800, 400);
              if (color === "red") {
                g.fillStyle = "blue";
                g.fillRect(400, 0, 400, 400);
              }
              const blob = await new Promise((r) => c.toBlob(r, "image/" + format));
              dt.items.add(new File([blob], color + "." + format, { type: blob.type }));
            }
            if (type === "room") {
              const field = document.querySelector("#gw-room");
              field.files = dt.files;
              field.dispatchEvent(new Event("change"));
            } else
              document.dispatchEvent(
                type === "paste"
                  ? new ClipboardEvent(type, { clipboardData: dt })
                  : new DragEvent(type, { dataTransfer: dt }),
              );
          },
          [type, colors, format],
        );
      await input("room", ["white"]);
      await q("message")
        .filter({ hasText: /full width/ })
        .waitFor();
      assert(await q("svg").isDisabled());
      await click("confirm");
      assert(await q("confirm").isHidden());
      await click("undo");
      assert(await q("confirm").isVisible());
      await click("calibrate");
      const rect = async () => {
        await q("board").scrollIntoViewIfNeeded();
        return q("board").boundingBox();
      };
      const refBox = await rect();
      for (const a of [0.25, 0.5])
        await p.mouse.click(refBox.x + refBox.width * a, refBox.y + refBox.height * 0.7);
      await q("message")
        .filter({ hasText: /Estimated/ })
        .waitFor();
      assert(Math.abs(+(await q("ww").inputValue()) - 400) < 2);
      await set("ww", 400);
      assert.equal(await q("wh").inputValue(), "200");
      await input("drop", ["red"]);
      await ready(/^1 print/);
      await input("paste", ["lime"], "webp");
      await ready(/^2 prints/);
      assert.match(await value("name"), /lime.webp/);
      await thumb.first().click();
      await q("preset").selectOption("50,50");
      await click("apply");
      await set("x", 202);
      assert.match(await value("alert"), /Overlapping/);
      assert(await q("csv").isDisabled());
      await set("x", -1);
      assert.match(await value("alert"), /Outside/);
      await set("x", 50);
      await set("y", 40);
      assert.equal(await value("alert"), "");
      await q("board").press("Shift+ArrowRight");
      assert.equal(+(await q("x").inputValue()), 51);
      const drag = async (a, b, y) => {
        const r = await rect();
        await p.mouse.move(r.x + (r.width * a) / 400, r.y + (r.height * y) / 200);
        await p.mouse.down();
        await p.mouse.move(r.x + (r.width * b) / 400, r.y + (r.height * y) / 200, { steps: 4 });
        await p.mouse.up();
      };
      await drag(75, 85, 65);
      assert(Math.abs(+(await q("x").inputValue()) - 61) < 1);
      await set("x", 50);
      await set("y", 40);
      await click("crop");
      await drag(75, 20, 65);
      await click("guide");
      await click("planTab");
      await q("format").selectOption("png");
      await q("res").selectOption("1280");
      const png = await save("save");
      const pixels = await p.evaluate(async (bytes) => {
        const img = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/png" }));
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0);
        return [
          c.width,
          c.height,
          ...[
            [0, 0],
            [240, 208],
            [208, 208],
          ].map(([x, y]) => Array.from(g.getImageData(x, y, 1, 1).data)),
        ];
      }, Array.from(png));
      assert.deepEqual(pixels, [1280, 640, [255, 255, 255, 255], [0, 0, 255, 255], [0, 0, 255, 255]]);
      const plan = (await save("csv")).toString().split("\r\n");
      assert.deepEqual(plan[1].split(",").slice(0, 7), ["1", "50", "40", "50", "50", "75", "65"]);
      await q("format").selectOption("webp");
      const webp = await save("save");
      assert.equal(webp.slice(8, 12).toString(), "WEBP");
      if (location === site) {
        await p.evaluate(
          () => (window.PZCCloudSave = { save: async (f) => (window.saved = f.map((a) => a.blob.type)) }),
        );
        await click("cloud");
        await p.waitForFunction(() => window.saved);
        assert.deepEqual(await p.evaluate(() => window.saved), ["image/webp"]);
      } else assert(await q("cloud").isHidden());
      await click("clear");
      await input("drop", Array(16).fill("blue"));
      await ready(/^16 prints/);
      await input("drop", ["red"]);
      await q("message")
        .filter({ hasText: /up to 16/ })
        .waitFor();
      await p.evaluate(() => {
        document.querySelector("#gw-save").click();
        document.querySelector("#gw-cancel").click();
      });
      await q("message")
        .filter({ hasText: /Cancelled/ })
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
