const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.MO_OUT;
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
      if (u.href === site && process.env.MO_SITE) return r.fulfill({ path: process.env.MO_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#mo-" + id),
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
    if (temp) await p.screenshot({ path: path.join(temp, "mo-screen.png") });

    assert.match(await q("stats").textContent(), /1,836 cells|1836 cells/);
    await click("plus");
    assert.match(await q("label").textContent(), /150%/);
    await click("fit");
    await cmd("view", "split");
    await cmd("pane", "style");
    await value("split", 32);
    await select("shape", "circle");
    await value("gap", 12);
    await q("mono").check();
    await click("export");
    const mono = await save();
    assert.equal(mono.readUInt32BE(16), 1200);
    const fixture = async (colors, name) => {
      const base64 = await p.evaluate((colors) => {
        const c = document.createElement("canvas");
        c.width = 240;
        c.height = 120;
        const g = c.getContext("2d");
        colors.forEach((color, i) => {
          g.fillStyle = color;
          g.fillRect((i * 240) / colors.length, 0, 240 / colors.length, 120);
        });
        return c.toDataURL().split(",")[1];
      }, colors);
      return { name, mimeType: "image/png", buffer: Buffer.from(base64, "base64") };
    };
    const inspect = async (buf) =>
      p.evaluate(
        async (uri) => {
          const a = new Image();
          a.src = uri;
          await a.decode();
          const c = document.createElement("canvas");
          c.width = a.width;
          c.height = a.height;
          const g = c.getContext("2d");
          g.drawImage(a, 0, 0);
          return [0.125, 0.375, 0.625, 0.875].map((k) =>
            [...g.getImageData(a.width * k, a.height / 4, 1, 1).data].slice(0, 3),
          );
        },
        "data:image/png;base64," + buf.toString("base64"),
      );
    for (const [r, g, b] of await inspect(mono)) assert.ok(r === g && g === b);
    await click("clear");
    assert.equal(await q("download").isDisabled(), true);
    const cols = ["#ff0000", "#00ff00", "#0000ff", "#ffff00"];
    await q("file").setInputFiles(await fixture(cols, "strip.png"));
    await wait();
    const parts = await Promise.all(cols.map((c, i) => fixture([c], (i ? "tile" + i : "=test") + ".png")));
    await q("library").setInputFiles(parts);
    await wait();
    assert.equal(await q("thumbs").locator("button").count(), 4);
    await cmd("pane", "layout");
    await value("cells", 4);
    for (const k of ["blend", "tint", "noise", "variety"]) await value(k, 0);
    await q("avoid").uncheck();
    await click("export");
    const png = await save();
    assert.equal(png.readUInt32BE(20), 600);
    assert.deepEqual(await inspect(png), [
      [255, 0, 0],
      [0, 255, 0],
      [0, 0, 255],
      [255, 255, 0],
    ]);
    assert.ok((await save("csv")).toString().includes("'=test.png"));
    await q("screen").focus();
    await p.keyboard.press("ArrowRight");
    await q("thumbs").locator("button").nth(2).click();
    await wait();
    assert.match(await q("selected").textContent(), /Pinned/);
    await click("undo");
    await wait();
    assert.doesNotMatch(await q("selected").textContent(), /Pinned/);
    await click("redo");
    await wait();
    await click("export");
    assert.deepEqual((await inspect(await save()))[0], [0, 0, 255]);
    for (const f of ["jpeg", "webp"]) {
      await select("format", f);
      const img = await save();
      assert.equal(
        f === "jpeg" ? img.readUInt16BE(0) : img.toString("ascii", 8, 12),
        f === "jpeg" ? 0xffd8 : "WEBP",
      );
    }
    console.log("PNG pixels, compare, monochrome, keyboard, history, manual pins, CSV, JPEG, WebP passed");
    await click("demo");
    await q("library").setInputFiles(
      Array.from({ length: 301 }, (_, i) => ({ ...parts[i % 4], name: "tile" + i + ".png" })),
    );
    await wait();
    assert.equal(await q("thumbs").locator("button").count(), 300);
    await cmd("pane", "layout");
    await value("cells", 160);
    await wait();
    assert.match(await q("stats").textContent(), /160 × 100/);
    await cmd("pane", "style");
    await select("shape", "diamond");
    await click("export");
    await select("size", "xxl");
    const large = await save();
    assert.ok(large.readUInt32BE(16) * large.readUInt32BE(20) <= 16000000);
    assert.ok(large.readUInt32BE(16) > 5000);
    console.log("300-tile import limit and large diamond export passed");
    await click("demo");
    if (temp) {
      const files = fs
        .readdirSync(temp)
        .filter((f) => f.startsWith("eso-") && f.endsWith(".jpg"))
        .map((f) => path.join(temp, f));
      if (files.length) {
        await q("library").setInputFiles(files);
        await wait();
        const used = await q("thumbs").locator("button").count();
        console.log("Library", used, await q("count").textContent());
        assert.equal(used, files.length);
        for (const f of files.slice(0, 5)) {
          await q("file").setInputFiles(f);
          await wait();
          assert.equal(await p.locator("#lm-name").textContent(), path.basename(f));
          await click("export");
          assert.ok((await save()).length > 1000);
        }
        console.log("Photo imports and 5 exports passed");
      }
    }
    if (process.env.MO_SITE) {
      await load(site);
      await p.evaluate(() => {
        window.PZCCloudSave = {
          save: (files) => {
            window.saved = files[0].blob.size;
          },
        };
      });
      await click("export");
      await click("cloud");
      await wait();
      assert.ok(await p.evaluate(() => window.saved > 1000));
    }
    for (const width of [1440, 1100, 900, 390, 320]) {
      await p.setViewportSize({ width, height: 900 });
      for (const tab of ["layout", "style", "tiles", "save"]) {
        await cmd("pane", tab);
        const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.equal(overflow, 0, width + " " + tab);
      }
    }
    assert.deepEqual(errors, []);
    console.log("All panes at five widths passed");
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
