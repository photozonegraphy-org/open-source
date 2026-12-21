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
    const p = await b.newPage({ viewport: { width: 1490, height: 1130 } }),
      errors = [];
    p.setDefaultTimeout(30000);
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

    const q = (id) => p.locator("#fl-" + id),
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
      await p.goto(location);
      await p.waitForFunction(() => !document.querySelector("#fl-toggle").disabled, null, { timeout: 6500 });
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "fl.png") });
    const drag = async (x, y, x2, y2) => {
      const el = q("overlay");
      await el.scrollIntoViewIfNeeded();
      const r = await el.boundingBox();
      await p.mouse.move(r.x + r.width * x, r.y + r.height * y);
      await p.mouse.down();
      await p.mouse.move(r.x + r.width * x2, r.y + r.height * y2, { steps: 6 });
      await p.mouse.up();
    };
    const pixels = () => q("c").evaluate((c) => c.toDataURL());
    const tool = (k) => p.locator('[data-tool="' + k + '"]').click();
    async function decode(buf, type) {
      return p.evaluate(
        async ([b, type]) => {
          const data = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
          const img = type === "GIF" || type === "PNG";
          const blob = new Blob([data], { type: (img ? "image/" : "video/") + type.toLowerCase() });
          const canvas = document.createElement("canvas"),
            g = canvas.getContext("2d");
          canvas.width = 480;
          canvas.height = 360;
          const key = (src) => {
            g.drawImage(src, 0, 0);
            return canvas.toDataURL();
          };
          if (type === "PNG") {
            const im = await createImageBitmap(blob);
            return [im.width, im.height, true];
          }
          if (type === "GIF") {
            const d = new ImageDecoder({ data, type: "image/gif" });
            await d.tracks.ready;
            if (d.tracks.selectedTrack.frameCount !== 12) throw Error("Unexpected GIF frame count");
            const a = (await d.decode({ frameIndex: 0 })).image,
              c = (await d.decode({ frameIndex: 4 })).image;
            const result = [a.displayWidth, a.displayHeight, key(a) !== key(c)];
            a.close();
            c.close();
            d.close();
            return result;
          }
          const video = document.createElement("video");
          video.muted = true;
          const event = (name) =>
            new Promise((r, j) => {
              video["on" + name] = r;
              video.onerror = () => j(Error("decode failed"));
              setTimeout(() => j(Error("timeout " + name)), 4000);
            });
          const ready = event("loadeddata");
          video.src = URL.createObjectURL(blob);
          await ready;
          const start = key(video);
          const next = event("seeked");
          video.currentTime = 0.33;
          await next;
          const result = [
            video.videoWidth,
            video.videoHeight,
            Math.abs(video.duration - 1) < 0.1 && key(video) !== start,
          ];
          URL.revokeObjectURL(video.src);
          return result;
        },
        [buf.toString("base64"), type],
      );
    }
    async function check() {
      await value("pos", "0");
      const s = await pixels();
      const shore = () =>
        q("c").evaluate((c) => {
          const e = document.createElement("canvas");
          e.width = c.width;
          e.height = Math.floor(c.height * 0.66);
          e.getContext("2d").drawImage(c, 0, 0);
          return e.toDataURL();
        });
      const shoreStart = await shore();
      await value("pos", "500");
      assert.notEqual(s, await pixels());
      assert.equal(shoreStart, await shore());
      await value("pos", "1000");
      assert.equal(s, await pixels());
      await select("lang", "zh");
      assert.equal(
        await q("open")
          .textContent()
          .then((t) => t.trim()),
        "打开照片",
      );
      await select("lang", "es");
      assert.equal(
        await q("open")
          .textContent()
          .then((t) => t.trim()),
        "Abrir foto",
      );
      await select("lang", "en");
      await select("max", "480");
      await select("fps", "12");
      await value("seconds", "1");
      for (const type of ["GIF", "MP4", "WebM", "PNG"]) {
        await select("format", type);
        const buf = await save();
        assert.deepEqual(await decode(buf, type), [480, 360, true], type);
      }
      await select("format", "GIF");
      await click("download");
      await q("cancel").evaluate((b) => b.click());
      await p.waitForFunction(() => !document.querySelector("#fl-work").inert);
      assert.match(await q("status").textContent(), /canceled/);
      await click("clear");
      assert.equal(await q("area").textContent(), "0.0%");
      assert.ok(await q("download").isDisabled());
      await drag(0.2, 0.5, 0.8, 0.5);
      assert.ok(parseFloat(await q("area").textContent()) > 5);
      await select("mode", "swing");
      await value("pos", "250");
      const full = await pixels();
      await tool("hold");
      await drag(0.38, 0.5, 0.58, 0.5);
      assert.notEqual(full, await pixels());
      await click("undo");
      assert.equal(full, await pixels());
      await click("redo");
      assert.notEqual(full, await pixels());
      await tool("release");
      await drag(0.33, 0.5, 0.63, 0.5);
      await tool("erase");
      await drag(0.45, 0.35, 0.45, 0.7);
      await click("map");
      const recipe = await save("saveRecipe"),
        obj = JSON.parse(recipe);
      assert.deepEqual(
        obj.strokes.map((s) => s.type),
        ["arrow", "hold", "release", "erase"],
      );
      assert.ok(!recipe.includes("data:image"));
      const edited = await pixels();
      await click("wind");
      await q("json").setInputFiles({ name: "a.json", mimeType: "application/json", buffer: recipe });
      await wait();
      assert.equal(edited, await pixels());
      await q("json").setInputFiles({
        name: "invalid.json",
        mimeType: "application/json",
        buffer: Buffer.from("{}"),
      });
      await wait();
      assert.equal(edited, await pixels());
      assert.match(await q("status").textContent(), /Invalid/);
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles(path.resolve(dir, "../depth-motion-studio/assets/earthrise.jpg"));
      await p.waitForFunction(() => document.querySelector("#fl-name").textContent === "Your photo");
      assert.equal(await q("area").textContent(), "0.0%");
      await click("sky");
      assert.ok(parseFloat(await q("area").textContent()) > 5);
      const data = await pixels();
      await q("file").setInputFiles({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("wrong") });
      await wait();
      assert.equal(data, await pixels());
      for (const width of [1440, 1000, 835, 790, 570, 390, 320]) {
        await p.setViewportSize({ width, height: 850 });
        for (const l of ["es", "zh", "en"]) {
          await select("lang", l);
          assert.equal(
            await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
            0,
            width + " " + l,
          );
        }
      }
      await p.setViewportSize({ width: 1490, height: 1130 });
      console.log(
        "Verified timeline, playback, GIF/MP4/WebM decoding, PNG, cancel, 4 brushes, undo, JSON presets, uploads and 3 languages",
      );
    }
    await check();
    if (process.env.PO_SITE) {
      await load(site);
      await check();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
