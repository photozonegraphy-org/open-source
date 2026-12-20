const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.PR_OUT;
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
          return r.fulfill({ path: file, headers: { "Accepr-Control-Allow-Origin": "*" } });
        }
      }
      if (u.href === site && process.env.PR_SITE) return r.fulfill({ path: process.env.PR_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#pr-" + id),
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
    if (temp) await p.screenshot({ path: path.join(temp, "pr-screen.png") });

    const status = () => p.locator("#lm-status").innerText();
    const upload = async (f) => {
      await q("file").setInputFiles(f);
      await wait();
    };
    const fixture = async (width) => ({
      name: "directions.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        await p.evaluate((w) => {
          const c = document.createElement("canvas");
          c.width = w;
          c.height = 128;
          const ctx = c.getContext("2d"),
            pixels = ctx.createImageData(w, 128);
          for (let y = 0; y < 128; y++)
            for (let x = 0; x < w; x++) pixels.data.set([x, y * 2, 89, 255], (y * w + x) * 4);
          ctx.putImageData(pixels, 0, 0);
          return c.toDataURL().split(",")[1];
        }, width),
        "base64",
      ),
    });
    const readPixels = async (buf, pts) =>
      p.evaluate(
        async ([url, pts]) => {
          const im = await createImageBitmap(await (await fetch(url)).blob());
          const c = document.createElement("canvas");
          c.width = im.width;
          c.height = im.height;
          const g = c.getContext("2d", { willReadFrequently: true });
          g.drawImage(im, 0, 0);
          im.close();
          return [c.width, c.height, ...pts.map(([x, y]) => Array.from(g.getImageData(x, y, 1, 1).data))];
        },
        ["data:image/png;base64," + buf.toString("base64"), pts],
      );
    await upload(await fixture(256));
    assert.match(await status(), /Drag to explore/);
    await cmd("lens", "cube");
    await click("export");
    await value("edge", 65);
    const pts = [
      [0, 0],
      [32, 32],
      [64, 64],
      [12, 34],
      [4, 63],
      [64, 0],
      [0, 64],
    ];
    const faces = ["front", "right", "back", "left", "top", "bottom"];
    const [w, h, ...tiles] = await readPixels(
      await save(),
      faces.flatMap((_, i) => pts.map(([x, y]) => [x + 65 * (i % 3), y + 65 * Math.floor(i / 3)])),
    );
    assert.equal(w, 195);
    assert.equal(h, 130);
    for (const [i, face] of faces.entries()) {
      await select("face", face);
      const [w, h, ...actual] = await readPixels(await save(), pts);
      assert.deepEqual([w, h], [65, 65]);
      assert.deepEqual(actual, tiles.slice(i * pts.length, (i + 1) * pts.length));
      if (i < 4)
        assert.deepEqual(
          actual[1],
          [
            [128, 127, 89, 255],
            [192, 127, 89, 255],
            [128, 127, 89, 255],
            [64, 127, 89, 255],
          ][i],
        );
      else assert.equal(actual[1][1], i === 4 ? 0 : 254);
    }
    const zip = await require("../business-card-maker/vendor/jszip.min.js").loadAsync(await save("zip"));
    assert.deepEqual(Object.keys(zip.files).sort(), faces.map((f) => f + ".png").sort());
    for (let i = 0; i < 6; i++) {
      const arr = await readPixels(await zip.file(faces[i] + ".png").async("nodebuffer"), pts);
      assert.deepEqual(arr.slice(2), tiles.slice(i * pts.length, (i + 1) * pts.length));
    }
    console.log("ZIP and individual exports match");
    console.log("Six faces match atlas and expected directions");
    await cmd("pane", "camera");
    await cmd("lens", "perspective");
    await value("yaw", 90);
    await click("mark");
    const saved = await save("preset");
    await click("reset");
    await q("list").locator("button").first().click();
    assert.equal(await q("yaw").inputValue(), "90");
    await click("undo");
    assert.equal(await q("yaw").inputValue(), "0");
    await click("redo");
    assert.equal(await q("yaw").inputValue(), "90");
    await click("reset");
    await q("json").setInputFiles({ name: "settings.json", mimeType: "application/json", buffer: saved });
    await wait();
    assert.equal(await q("yaw").inputValue(), "90");
    await upload(await fixture(180));
    assert.match(await status(), /2:1 panorama/);
    assert.equal(await q("yaw").inputValue(), "90");
    await cmd("pane", "camera");
    await q("screen").press("ArrowRight");
    assert.equal(await q("yaw").inputValue(), "91");
    await q("map").click({ position: { x: 10, y: 45 } });
    assert.ok(Number(await q("yaw").inputValue()) < -160);
    await cmd("view", "split");
    await cmd("view", "source");
    await cmd("view", "result");
    await click("grid");
    const resize = async (k, n) => {
      await q(k).fill(String(n));
      await q(k).press("Tab");
    };
    for (const m of ["cylinder", "fisheye", "planet", "hole", "perspective"]) {
      await cmd("pane", "camera");
      await cmd("lens", m);
      await value("yaw", 0);
      await click("export");
      await resize("width", 167);
      await resize("height", 101);
      const [w, h, center] = await readPixels(await save(), [[83, 50]]);
      assert.deepEqual([w, h], [167, 101]);
      assert.equal(center[1], m === "planet" ? 254 : m === "hole" ? 0 : 127);
    }
    await cmd("pane", "look");
    await cmd("grade", "mono");
    await click("export");
    await click("fine");
    const [, , [r, g, blue]] = await readPixels(await save(), [[28, 30]]);
    assert.ok(r === g && g === blue);
    for (const [fmt, sig] of [
      ["jpeg", "ffd8ff"],
      ["webp", "52494646"],
    ]) {
      await select("format", fmt);
      assert.ok((await save()).toString("hex").startsWith(sig));
    }
    await click("clear");
    assert.equal(await q("open").isEnabled(), true);
    assert.equal(await q("download").isEnabled(), false);
    console.log("Projection, finish, settings, undo/redo, bookmarks and recovery passed");
    if (process.env.PR_SITE) {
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
      for (const pane of ["camera", "look", "views", "save"]) {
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
