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

    const q = (id) => p.locator("#pg-" + id),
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
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "gif.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#pg-center,#pg-work,#pg-controls,#pg-stage,#pg-tabs"),
            ]
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.id || el.tagName),
          ),
          [],
          String(width),
        );
      }

      const gif = await save("download");
      assert.equal(gif.slice(0, 6).toString(), "GIF89a");
      if (temp)
        fs.writeFileSync(path.join(temp, "example-" + (location === site ? "site" : "open") + ".gif"), gif);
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
      const frame = q("strip").locator("button");
      await frame.first().dragTo(frame.last());
      assert.match(await value("name"), /arch.jpg/);
      assert(await q("later").isDisabled());
      await click("undo");
      assert(await q("earlier").isDisabled());
      await click("redo");
      await click("sort");
      await click("copy");
      await ready(/^4 photos/);
      await click("remove");
      await q("order").selectOption("reverse");
      assert.match(await value("name"), /station.jpg/);
      await click("play");
      await p.waitForTimeout(320);
      await click("play");
      assert.notEqual(await value("time"), "0.00 s");
      await click("frameTab");
      await click("rotate");
      await click("flip");
      await slider("zoom", 140);
      await click("apply");
      await click("prev");
      await click("fit");
      await click("reset");
      await q("caption").fill("Camera 1");
      const still = await save("still");
      assert.equal(still.slice(1, 4).toString(), "PNG");
      await click("clear");
      const send = async (type, colors, format = "png") =>
        p.evaluate(
          async ([type, colors, format]) => {
            const dt = new DataTransfer();
            let i = 0;
            for (const color of colors) {
              const c = document.createElement("canvas");
              c.width = 180;
              c.height = 120;
              const g = c.getContext("2d");
              g.fillStyle = color;
              g.fillRect(0, 0, 180, 120);
              const blob = await new Promise((r) => c.toBlob(r, "image/" + format));
              dt.items.add(new File([blob], color + i++ + "." + format, { type: blob.type }));
            }
            document.dispatchEvent(
              type === "paste"
                ? new ClipboardEvent(type, { clipboardData: dt })
                : new DragEvent(type, { dataTransfer: dt }),
            );
          },
          [type, colors, format],
        );
      await send("drop", ["red", "lime"]);
      await ready(/^2 photos/);
      await send("paste", ["blue"], "webp");
      await ready(/^3 photos/);
      await upload("open", [
        { name: "photo.jpg", mimeType: "image/jpeg", buffer: fs.readFileSync(real[1]) },
        { name: "bad.png", mimeType: "image/png", buffer: Buffer.from("bad") },
      ]);
      await q("status")
        .filter({ hasText: /unchanged/ })
        .waitFor();
      assert.equal(await value("count"), "3 photos");
      await click("exportTab");
      const set = async (k, v) => {
        await q(k).fill(String(v));
        await q(k).press("Tab");
      };
      await set("w", 1900);
      assert(await q("download").isDisabled());
      await set("w", 180);
      await set("h", 120);
      await q("palette").selectOption("shared");
      await click("loopTab");
      await q("order").selectOption("forward");
      await q("effect").selectOption("cut");
      await slider("delay", 120);
      await frame.nth(1).click();
      await click("frameTab");
      await set("ms", 350);
      await click("loopTab");
      const collect = async (label) => {
        const data = await save("download");
        assert.equal(data.slice(0, 6).toString(), "GIF89a");
        if (temp) fs.writeFileSync(path.join(temp, "pg-" + label + ".gif"), data);
        if (label === "fade") {
          const color = await p.evaluate(async (bytes) => {
            const decoder = new ImageDecoder({ type: "image/gif", data: new Uint8Array(bytes) });
            const { image } = await decoder.decode({ frameIndex: 1 });
            const c = document.createElement("canvas"),
              g = c.getContext("2d");
            g.drawImage(image, 0, 0);
            image.close();
            decoder.close();
            return Array.from(g.getImageData(90, 60, 1, 1).data);
          }, Array.from(data));
          assert(Math.abs(color[0] - 170) < 14 && Math.abs(color[1] - 85) < 14, JSON.stringify(color));
        }
      };
      await q("onion").check();
      await collect("forward");
      await q("order").selectOption("reverse");
      assert.match(await value("name"), /blue/);
      await q("repeat").uncheck();
      await collect("reverse");
      await q("repeat").check();
      await q("order").selectOption("bounce");
      await collect("bounce");
      await q("order").selectOption("forward");
      await click("all");
      await slider("delay", 240);
      await q("effect").selectOption("fade");
      await slider("steps", 2);
      for (const kind of ["fade", "wipe", "slide"]) {
        await q("effect").selectOption(kind);
        await collect(kind);
      }
      await click("exportTab");
      await q("dither").check();
      await q("palette").selectOption("local");
      await q("colors").selectOption("16");
      await collect("dither");
      if (location === site) {
        await p.evaluate(
          () => (window.PZCCloudSave = { save: async (f) => (window.saved = f.map((a) => a.blob.type)) }),
        );
        await click("cloud");
        await p.waitForFunction(() => window.saved);
        assert.deepEqual(await p.evaluate(() => window.saved), ["image/gif"]);
      } else assert(await q("cloud").isHidden());
      await click("clear");
      await send("drop", Array(60).fill("red"));
      await ready(/^60 photos/);
      await send("drop", ["blue"]);
      assert.match(await value("status"), /up to 60/);
      await q("preset").selectOption("1280x720");
      assert(await q("download").isDisabled());
      await q("preset").selectOption("480x360");
      await p.evaluate(() => {
        document.querySelector("#pg-download").click();
        document.querySelector("#pg-cancel").click();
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
