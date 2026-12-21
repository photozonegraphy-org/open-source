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

    const q = (id) => p.locator("#pc-" + id),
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
      await ready("Example · 4 photos");
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(240);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "collage.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#pc-center,#pc-work,#pc-controls,#pc-stage,#pc-layout"),
            ]
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.id || el.tagName),
          ),
          [],
          String(width),
        );
      }
      await click("preview");
      assert(await q("clean").isVisible());
      await click("close");
      const jpeg = await save("download");
      assert.equal(jpeg[0], 255);
      assert.equal(jpeg[1], 216);
      if (temp) fs.writeFileSync(path.join(temp, "example-collage.jpg"), jpeg);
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
      await upload("open", real);
      await ready(/^3 photos/);
      assert.match(await value("photo"), /arch.jpg/);
      assert.equal(await q("layout").locator('[aria-pressed="true"]').innerText(), "Auto");
      await click("down");
      await click("undo");
      await click("redo");
      assert.match(await value("photo"), /^2\. arch/);
      await click("remove");
      await ready(/^2 photos/);
      await click("undo");
      await ready(/^3 photos/);
      await upload("replace", real[2]);
      await q("photo")
        .filter({ hasText: /2\. station/ })
        .waitFor();
      for (const id of ["grid", "strip", "stack", "top", "left", "auto"]) {
        await q("layout")
          .locator('[data-layout="' + id + '"]')
          .click();
        assert.equal(
          await q("layout")
            .locator('[data-layout="' + id + '"]')
            .getAttribute("aria-pressed"),
          "true",
        );
      }
      await q("w").fill("8200");
      await q("w").press("Tab");
      assert(await q("download").isDisabled());
      await q("preset").selectOption("2000x2000");
      await click("clear");
      const send = async (type, n, format = "png") =>
        p.evaluate(
          async ([type, n, format]) => {
            const dt = new DataTransfer();
            for (let i = 0; i < n; i++) {
              const c = document.createElement("canvas");
              c.width = 900;
              c.height = 300;
              const g = c.getContext("2d");
              if (i === 0) {
                for (let x = 0; x < 3; x++) {
                  g.fillStyle = ["red", "lime", "blue"][x];
                  g.fillRect(x * 300, 0, 300, 300);
                }
              } else {
                g.fillStyle = "#ff00ff";
                g.fillRect(0, 0, 900, 300);
              }
              const blob = await new Promise((r) => c.toBlob(r, "image/" + format));
              dt.items.add(new File([blob], "sample" + i + "." + format, { type: blob.type }));
            }
            document.dispatchEvent(
              type === "paste"
                ? new ClipboardEvent(type, { clipboardData: dt })
                : new DragEvent(type, { dataTransfer: dt }),
            );
          },
          [type, n, format],
        );
      await send("drop", 2);
      await ready(/^2 photos/);
      await send("paste", 1, "webp");
      await ready(/^3 photos/);
      assert.match(await value("photo"), /webp/);
      await click("remove");
      await ready(/^2 photos/);
      await upload("open", [
        { name: "photo.jpg", mimeType: "image/jpeg", buffer: fs.readFileSync(real[1]) },
        { name: "bad.png", mimeType: "image/png", buffer: Buffer.from("bad") },
      ]);
      await q("status")
        .filter({ hasText: /unchanged/ })
        .waitFor();
      assert.equal(await value("count"), "2 photos");
      await q("layout").locator('[data-layout="strip"]').click();
      await q("w").fill("800");
      await q("w").press("Tab");
      await q("h").fill("400");
      await q("h").press("Tab");
      for (const k of ["gap", "margin", "radius"]) await slider(k, 0);
      await q("format").selectOption("png");
      const pixel = async (x, y) =>
        q("board")
          .evaluate((c) => new Promise((r) => requestAnimationFrame(() => r(c.width))))
          .then(() =>
            q("board").evaluate(
              (c, [x, y]) => Array.from(c.getContext("2d").getImageData(x, y, 1, 1).data),
              [x, y],
            ),
          );
      const green = [0, 255, 0, 255],
        pink = [255, 0, 255, 255];
      assert.deepEqual(await pixel(200, 200), green);
      assert.deepEqual(await pixel(600, 200), pink);
      const move = async (a, b) => {
        await q("board").scrollIntoViewIfNeeded();
        const r = await q("board").boundingBox();
        await p.mouse.move(r.x + r.width * a, r.y + r.height * 0.5);
        await p.mouse.down();
        await p.mouse.move(r.x + r.width * b, r.y + r.height * 0.5, { steps: 4 });
        await p.mouse.up();
      };
      await move(0.1, 0.45);
      assert.deepEqual(await pixel(200, 200), [255, 0, 0, 255]);
      await click("undo");
      assert.deepEqual(await pixel(200, 200), green);
      await click("swap");
      await move(0.25, 0.75);
      assert.deepEqual(await pixel(200, 200), pink);
      await click("pan");
      await click("rotate");
      await click("flip");
      await slider("zoom", 140);
      await click("reset");
      await q("alpha").check();
      await click("fit");
      await click("every");
      assert.deepEqual(await pixel(200, 20), [0, 0, 0, 0]);
      const png = await save("download");
      if (temp) fs.writeFileSync(path.join(temp, "test-collage.png"), png);
      assert.deepEqual(
        await p.evaluate(async (data) => {
          const im = await createImageBitmap(await (await fetch("data:image/png;base64," + data)).blob());
          const c = document.createElement("canvas");
          c.width = im.width;
          c.height = im.height;
          const g = c.getContext("2d");
          g.drawImage(im, 0, 0);
          return [
            im.width,
            im.height,
            ...[
              [5, 5],
              [200, 200],
              [600, 200],
              [740, 200],
            ].map(([x, y]) => Array.from(g.getImageData(x, y, 1, 1).data)),
          ];
        }, png.toString("base64")),
        [800, 400, [0, 0, 0, 0], pink, green, [0, 0, 255, 255]],
      );
      await q("caption").fill("Outdoor session • 01");
      await q("format").selectOption("webp");
      const webp = await save("download");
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
      await send("drop", 20);
      await ready(/^20 photos/);
      await send("drop", 1);
      assert.match(await value("status"), /up to 20/);
      await p.evaluate(() => {
        document.querySelector("#pc-download").click();
        document.querySelector("#pc-cancel").click();
      });
      await q("status")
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
