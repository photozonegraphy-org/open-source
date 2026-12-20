const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.SB_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(45000);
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
      if (u.href === site && process.env.SB_SITE) return r.fulfill({ path: process.env.SB_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#sb-" + id),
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
    if (temp) await p.screenshot({ path: path.join(temp, "sb-screen.png") });

    const status = () => p.locator("#lm-status").innerText();
    const upload = async (f) => {
      await q("file").setInputFiles(f);
      await wait();
    };
    const count = async () => Number(await q("count").textContent());
    assert.ok((await count()) > 0);
    await click("skyDemo");
    await wait();
    assert.ok((await count()) > 0);
    const data = await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 401;
      c.height = 251;
      const g = c.getContext("2d"),
        d = g.createImageData(401, 251);
      for (let y = 0; y < 251; y++)
        for (let x = 0; x < 401; x++) {
          const v = 20 + Math.round(220 * Math.exp(-((x - 200) ** 2 + (y - 125) ** 2) / 15));
          d.data.set([v, v, v, 255], 4 * (y * 401 + x));
        }
      g.putImageData(d, 0, 0);
      return c.toDataURL().split(",")[1];
    });
    await upload({ name: "one.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") });
    assert.equal(await count(), 1);
    const file = async (fmt) => {
      await select("format", fmt);
      return save();
    };
    const img = async (fmt) =>
      p.evaluate(
        async (uri) => {
          const im = await createImageBitmap(await (await fetch(uri)).blob());
          const c = document.createElement("canvas");
          c.width = im.width;
          c.height = im.height;
          const g = c.getContext("2d", { willReadFrequently: true });
          g.drawImage(im, 0, 0);
          im.close();
          const pixel = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data);
          return [c.width, c.height, pixel(0, 0), pixel(200, 125), pixel(210, 125), pixel(200, 135)];
        },
        "data:image/png;base64," + (await file(fmt)).toString("base64"),
      );
    await cmd("preset", "flare");
    await value("glow", 0);
    await click("export");
    let [w, h, corner, core, horizontal, vertical] = await img("png");
    assert.deepEqual([w, h], [401, 251]);
    assert.deepEqual(corner, [20, 20, 20, 255]);
    assert.ok(core[0] > 240 && horizontal[0] > 30);
    assert.deepEqual(vertical, [20, 20, 20, 255]);
    await value("angle", 90);
    let back = await img("mask");
    assert.equal(back[4][0], 0);
    assert.ok(back[5][0] > 10);
    assert.equal(back[2][3], 255);
    const alpha = await img("alpha");
    assert.equal(alpha[2][3], 0);
    assert.ok(alpha[5][3] > 0);
    await value("blend", 0);
    const none = await img("png");
    assert.equal(none[3][0], 240);
    assert.equal(none[5][0], 20);
    const csv = (await file("csv")).toString().split("\r\n");
    assert.equal(csv.length, 2);
    assert.match(csv[1], /auto,true,false/);
    for (const [fmt, sig] of [
      ["jpeg", "ffd8ff"],
      ["webp", "52494646"],
    ])
      assert.ok((await file(fmt)).toString("hex").startsWith(sig));
    console.log("Full-size pixels, rotation, isolation, transparent rays, CSV, JPEG and WebP passed");
    await cmd("tool", "protect");
    await q("screen").click();
    assert.equal(await count(), 0);
    await click("undo");
    assert.equal(await count(), 1);
    await click("redo");
    assert.equal(await count(), 0);
    await cmd("tool", "restore");
    await q("screen").click();
    assert.equal(await count(), 1);
    await value("limit", 0);
    assert.equal(await count(), 0);
    await cmd("tool", "add");
    await q("screen").click();
    assert.equal(await count(), 1);
    await q("screen").click();
    assert.equal(await count(), 0);
    await click("reset");
    await click("plus");
    await p.waitForTimeout(180);
    const before = await q("scale").textContent();
    await cmd("pane", "filter");
    for (const name of ["prism", "night", "soft", "flare", "snow", "cross"]) await cmd("preset", name);
    await cmd("pane", "color");
    await select("colorMode", "tint");
    const saved = await save("preset");
    assert.equal(JSON.parse(saved).rays, 4);
    await value("rays", 12);
    await q("json").setInputFiles({ name: "preset.json", mimeType: "application/json", buffer: saved });
    await wait();
    assert.equal(await q("rays").inputValue(), "4");
    assert.equal(await q("scale").textContent(), before);
    await upload({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("wrong") });
    assert.match(await status(), /decode/);
    assert.equal(await count(), 1);
    await click("clear");
    assert.equal(await q("open").isEnabled(), true);
    assert.equal(await q("download").isEnabled(), false);
    console.log("Painting, undo/redo, presets, zoom and recovery passed");
    if (process.env.SB_SITE) {
      await load(site);
      await p.evaluate(() => {
        window.PZCCloudSave = {
          save: (files) => {
            window.saved = files[0].blob.size;
          },
        };
      });
      await click("export");
      await select("format", "jpeg");
      await click("cloud");
      await wait();
      assert.ok(await p.evaluate(() => window.saved > 1000));
    } else await load(url);
    for (const width of [1440, 1100, 900, 390, 320]) {
      await p.setViewportSize({ width, height: 840 });
      for (const pane of ["filter", "find", "color", "save"]) {
        await cmd("pane", pane);
        const moves = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(moves <= 1, width + "/" + pane + " overflow " + moves);
      }
    }
    assert.deepEqual(errors, []);
    console.log("Browser checks passed");
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
