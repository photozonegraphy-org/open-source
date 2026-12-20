const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.AR_OUT;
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
      if (u.href === site && process.env.AR_SITE) return r.fulfill({ path: process.env.AR_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#ar-" + id),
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
    if (temp) await p.screenshot({ path: path.join(temp, "ar-screen.png") });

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
    const amount = async (id) => Number((await q(id).innerText()).replaceAll(",", ""));
    assert((await amount("total")) > 1200);
    await cmd("preset", "deep");
    assert.equal(await q("dim").inputValue(), "48");
    await click("undo");
    assert.equal(await q("dim").inputValue(), "22");
    await click("redo");
    await click("reset");
    await click("inspect");
    await p.waitForTimeout(150);
    await click("actual");
    await p.waitForTimeout(150);
    assert.equal(await q("scale").innerText(), "100%");
    await value("shrink", 55);
    assert.equal(await q("scale").innerText(), "100%");
    await click("fit");
    const data = await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 800;
      c.height = 500;
      const g = c.getContext("2d"),
        im = g.createImageData(800, 500);
      for (let i = 0; i < 800 * 500; i++) {
        const x = i % 800,
          y = Math.floor(i / 800);
        let level = 20;
        for (const [a, b] of [
          [200, 250],
          [400, 250],
          [600, 250],
        ])
          level += 180 * Math.exp((-2.77259 * ((x - a) ** 2 + (y - b) ** 2)) / 64);
        im.data.set([level, level, level, 255], i * 4);
      }
      g.putImageData(im, 0, 0);
      return c.toDataURL().split(",")[1];
    });
    await q("file").setInputFiles({
      name: "controlled.png",
      mimeType: "image/png",
      buffer: Buffer.from(data, "base64"),
    });
    await wait();
    assert.equal(await amount("count"), 3);
    await cmd("tool", "protect");
    const at = async (x, y) => {
      await q("screen").scrollIntoViewIfNeeded();
      const box = await q("screen").boundingBox(),
        k = Math.min(box.width / 800, box.height / 500);
      await p.mouse.click(box.x + box.width / 2 + (x - 400) * k, box.y + box.height / 2 + (y - 250) * k);
      await p.waitForTimeout(90);
    };
    await at(200, 250);
    assert.equal(await amount("locked"), 1);
    assert.equal(await amount("count"), 2);
    await click("export");
    const points = [
      [200, 250],
      [400, 250],
      [404, 250],
      [396, 250],
      [120, 120],
    ];
    const result = await imagePixels(await save(), points);
    console.log("PNG samples", result);
    assert.deepEqual(result.slice(0, 3), [800, 500, 200]);
    assert(result[3] < 175 && result[3] > 140);
    assert(result[4] < 65 && result[4] === result[5]);
    assert.equal(result[6], 20);
    await select("format", "mask");
    const mask = await imagePixels(await save(), points);
    assert.equal(mask[2], 0);
    assert(mask[3] > 0 && mask[4] > mask[3]);
    assert.equal(mask[6], 0);
    for (const f of ["jpeg", "webp", "csv"]) {
      await select("format", f);
      const buf = await save();
      if (f === "csv") {
        const rows = buf.toString().split("\n");
        assert.equal(rows.length, 4);
        assert(rows.some((r) => r.trim().endsWith("false,true")));
      } else assert.equal((await imagePixels(buf, []))[0], 800);
    }
    await cmd("tool", "restore");
    await at(200, 250);
    assert.equal(await amount("count"), 3);
    await select("bright", "190");
    assert.equal(await amount("count"), 0);
    await select("bright", "0");
    await value("sky", 40);
    assert.equal(await amount("count"), 0);
    await cmd("tool", "add");
    await at(400, 250);
    assert.equal(await amount("count"), 1);
    await at(400, 250);
    assert.equal(await amount("count"), 0);
    await click("reset");
    await cmd("pane", "reduce");
    await value("blend", 0);
    await click("export");
    await select("format", "png");
    assert.deepEqual(await imagePixels(await save(), points), [800, 500, 200, 200, 110, 110, 20]);
    console.log("Selection filters, protected core, symmetry, identity and all output formats passed");
    await q("file").setInputFiles({ name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("xxx") });
    await wait();
    assert.match(await p.locator("#lm-status").innerText(), /decode/);
    await click("clear");
    assert(await q("export").isDisabled());
    await click("demo");
    await wait();
    if (process.env.AR_SITE) {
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
      for (const panel of ["reduce", "find", "save"]) {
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
