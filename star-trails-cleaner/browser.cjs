const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.SC_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1520, height: 1060 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(25000);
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
      if (u.href === site && process.env.SC_SITE) return r.fulfill({ path: process.env.SC_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#sc-" + id),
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
      await p.waitForFunction(() => document.querySelector("#lm-detail").innerText.includes("×"));
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "sc-screen.png") });

    const imagePixels = async (buf, coords) =>
      p.evaluate(
        async ({ data, coords }) => {
          const im = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (x) => x.charCodeAt(0))]));
          const c = document.createElement("canvas");
          c.width = im.width;
          c.height = im.height;
          const ctx = c.getContext("2d");
          ctx.drawImage(im, 0, 0);
          return [im.width, im.height, ...coords.map(([x, y]) => ctx.getImageData(x, y, 1, 1).data[0])];
        },
        { data: buf.toString("base64"), coords },
      );
    const drag = async (x, y, x2, y2) => {
      const el = q("screen");
      await el.scrollIntoViewIfNeeded();
      const r = await el.boundingBox(),
        k = Math.min(r.width / 1800, r.height / 1125);
      const at = (x, y) => [r.x + r.width / 2 + (x - 900) * k, r.y + r.height / 2 + (y - 562.5) * k];
      await p.mouse.move(...at(x, y));
      await p.mouse.down();
      await p.mouse.move(...at(x2, y2), { steps: 6 });
      await p.mouse.up();
      await p.waitForTimeout(90);
    };
    const coords = [
      [448, 512],
      [1190, 282],
      [215, 810],
    ];
    await click("reset");
    await click("export");
    const raw = await save();
    const before = await imagePixels(raw, coords);
    assert.deepEqual(before.slice(0, 2), [1800, 1125]);
    await cmd("pane", "find");
    await click("scan");
    await wait();
    assert.equal(await q("count").innerText(), "0 / 2", await p.locator("#lm-status").innerText());
    await click("accept");
    await click("export");
    const after = await imagePixels(await save(), coords);
    console.log("Source and repaired samples", before, after);
    assert(before[2] - after[2] > 80 && before[3] - after[3] > 60);
    assert.equal(after[4], before[4]);
    await cmd("tool", "protect");
    await drag(440, 512, 456, 512);
    assert.equal(await q("strokes").innerText(), "1");
    const protectedPixels = await imagePixels(await save(), coords);
    assert.equal(protectedPixels[2], before[2]);
    assert.equal(protectedPixels[3], after[3]);
    await select("format", "mask");
    const mask = await imagePixels(await save(), coords);
    assert.equal(mask[2], 0);
    assert(mask[3] > 230);
    assert.equal(mask[4], 0);
    await click("undo");
    assert.equal(await q("strokes").innerText(), "0");
    await click("redo");
    assert.equal(await q("strokes").innerText(), "1");
    for (const type of ["jpeg", "webp", "csv"]) {
      await select("format", type);
      const data = await save();
      if (type === "csv") assert.equal(data.toString().split("\n").length, 3);
      else assert.equal((await imagePixels(data, []))[0], 1800);
    }
    console.log("Auto detection, PNG, mask, protection, WebP, JPEG and CSV passed");
    await click("reset");
    await cmd("tool", "line");
    await drag(95, 621, 1670, 134);
    assert.equal(await q("count").innerText(), "1 / 1");
    const length = await q("length").innerText();
    await drag(95, 621, 198, 590);
    assert.notEqual(await q("length").innerText(), length);
    await select("mode", "texture");
    await value("width", 16);
    await click("locate");
    await click("actual");
    await p.waitForTimeout(100);
    assert.equal(await q("scale").innerText(), "100%");
    await click("fit");
    await click("delete");
    assert.equal(await q("count").innerText(), "0 / 0");
    await click("undo");
    assert.equal(await q("count").innerText(), "1 / 1");
    for (const file of [
      "sensor-dust-remover/assets/arch.jpg",
      "lens-correction/assets/station.jpg",
      "saliency-map-generator/assets/lake.jpg",
    ]) {
      await q("file").setInputFiles(path.resolve(dir, "..", file));
      await wait();
      assert.equal(await q("count").innerText(), "0 / 0");
      await click("scan");
      await wait();
      assert.match(await q("count").innerText(), /^0 \/ /);
      console.log(file, await q("count").innerText());
      const photo = fs.readFileSync(path.resolve(dir, "..", file)).toString("base64");
      const injected = await p.evaluate(async (data) => {
        const img = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (v) => v.charCodeAt(0))]));
        const c = document.createElement("canvas");
        c.width = 1280;
        c.height = 800;
        const g = c.getContext("2d");
        g.fillStyle = "#031020";
        g.fillRect(0, 0, 1280, 800);
        g.globalAlpha = 0.17;
        g.drawImage(img, 0, 0, 1280, 800);
        img.close();
        g.globalAlpha = 1;
        g.strokeStyle = "#c5d9ee";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(95, 345);
        g.lineTo(1185, 135);
        g.stroke();
        return c.toDataURL("image/jpeg", 0.92).split(",")[1];
      }, photo);
      await q("file").setInputFiles({
        name: "injected.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from(injected, "base64"),
      });
      await wait();
      await click("scan");
      await wait();
      await click("export");
      await select("format", "csv");
      const rows = (await save()).toString().split("\n").slice(1);
      assert(
        rows.some((row) => {
          const [, x1, y1, x2, y2] = row.split(",").map(Number);
          const residual = (x, y) => Math.abs(y - 345 + (210 * (x - 95)) / 1090);
          return Math.abs(x2 - x1) > 970 && residual(x1, y1) < 4 && residual(x2, y2) < 4;
        }),
        file + " missed injected streak",
      );
      console.log("JPEG with injected streak passed", file);
    }
    await q("file").setInputFiles({ name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("xxx") });
    await wait();
    assert.match(await p.locator("#lm-status").innerText(), /decode/);
    await click("clear");
    assert(await q("export").isDisabled());
    await click("demo");
    await wait();
    if (process.env.SC_SITE) {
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
      await wait();
      assert(await p.evaluate(() => window.saved > 1000));
    }
    for (const width of [1440, 1100, 900, 390, 320]) {
      await p.setViewportSize({ width, height: 810 });
      for (const panel of ["find", "repair", "save"]) {
        await cmd("pane", panel);
        assert(
          await p.evaluate(
            () =>
              document.documentElement.scrollWidth <= innerWidth &&
              document.querySelector("#lm").scrollWidth <= document.querySelector("#lm").clientWidth + 1,
          ),
          width + " " + panel,
        );
      }
    }
    assert.deepEqual(errors, []);
    console.log("Editing, recovery and responsive layouts passed");
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
