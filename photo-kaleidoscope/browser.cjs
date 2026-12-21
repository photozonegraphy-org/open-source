const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.KL_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(30000);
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
      if (u.href === site && process.env.KL_SITE) return r.fulfill({ path: process.env.KL_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#kl-" + id),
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
      await p.goto(location, { waitUntil: "domcontentloaded" });
      await p.waitForFunction(() => document.querySelector("#kl-summary")?.textContent.length > 0);
      await wait();
    };
    await load(url);
    await wait();
    if (temp) await p.screenshot({ path: path.join(temp, "kl-screen.png") });

    async function input(action, data) {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(action)]);
      await chooser.setFiles(data);
      await wait();
    }
    const sample = async () =>
      q("view").evaluate((c) => {
        const ctx = c.getContext("2d");
        const test = document.createElement("canvas");
        test.width = test.height = 24;
        test.getContext("2d").drawImage(c, 0, 0, 24, 24);
        return test.toDataURL();
      });
    const open = async (fmt, size) => {
      await select("format", fmt);
      await select("size", String(size));
      return save();
    };
    async function inspect(buf, type) {
      return p.evaluate(
        async ({ data, type }) => {
          const blob = new Blob([Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0))], { type });
          if (type.startsWith("video/")) {
            const v = document.createElement("video");
            v.muted = true;
            v.src = URL.createObjectURL(blob);
            try {
              await new Promise((resolve, reject) => {
                v.onloadeddata = resolve;
                v.onerror = () => reject(Error("Video failed to decode"));
              });
              return [v.videoWidth, v.videoHeight, Math.round(v.duration * 100) / 100];
            } finally {
              URL.revokeObjectURL(v.src);
            }
          }
          if (type === "image/gif" && window.ImageDecoder) {
            const decoder = new ImageDecoder({ type, data: await blob.arrayBuffer() });
            await decoder.tracks.ready;
            const tr = decoder.tracks.selectedTrack;
            const { image } = await decoder.decode({ frameIndex: tr.frameCount - 1 });
            const result = [
              image.displayWidth,
              image.displayHeight,
              tr.frameCount,
              tr.repetitionCount === Infinity,
            ];
            image.close();
            decoder.close();
            return result;
          }
          const pic = await createImageBitmap(blob);
          const dims = [pic.width, pic.height];
          pic.close();
          return dims;
        },
        { data: buf.toString("base64"), type },
      );
    }
    async function check() {
      const start = await sample();
      await q("source").click({ position: { x: 15, y: 20 } });
      await wait();
      assert.notEqual(await sample(), start);
      await click("undo");
      await wait();
      assert.equal(await sample(), start);
      await click("redo");
      await wait();
      assert.notEqual(await sample(), start);
      await click("reset");
      const distinct = new Set();
      for (const el of await q("looks").locator("button").all()) {
        await el.click();
        await p.waitForTimeout(125);
        distinct.add(await sample());
      }
      assert.equal(distinct.size, 8);
      await click("shuffle");
      await value("petals", 9);
      await value("rings", 3);
      await value("twist", -136);
      await select("ratio", "4:5");
      const recipe = await save("recipe");
      const settings = JSON.parse(recipe);
      assert.equal(settings.values.petals, 9);
      assert.equal(settings.values.rings, 3);
      await click("reset");
      await input("load", { name: "look.json", mimeType: "application/json", buffer: recipe });
      assert.equal(await q("petals").inputValue(), "9");
      assert.equal(await q("ratio").inputValue(), "4:5");
      await input("load", { name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{}") });
      assert.match(await q("message").innerText(), /valid/);
      for (const fmt of ["png", "jpeg", "webp"]) {
        const data = await open(fmt, 512);
        assert.deepEqual(await inspect(data, "image/" + fmt), [410, 512]);
      }
      await click("play");
      await wait();
      await click("play");
      assert.ok(Number(await q("time").inputValue()) > 0);
      await click("expand");
      await p.keyboard.press("Escape");
      assert.equal(await q("expand").getAttribute("aria-label"), "Expand preview");
      await click("motion");
      await value("duration", 2);
      await select("fps", "10");
      await select("ratio", "1:1");
      const gif = await open("gif", 256);
      assert.equal(gif.toString("ascii", 0, 6), "GIF89a");
      const gi = await inspect(gif, "image/gif");
      assert.deepEqual(gi.slice(0, 2), [256, 256]);
      if (gi.length > 2) assert.deepEqual(gi, [256, 256, 20, true]);
      for (const fmt of ["mp4", "webm"]) {
        const buf = await open(fmt, 480);
        assert.deepEqual(await inspect(buf, "video/" + fmt), [480, 480, 2]);
      }
      await value("duration", 12);
      await select("fps", "20");
      await select("format", "gif");
      await select("size", "640");
      await click("download");
      await click("stop");
      await q("message").filter({ hasText: "canceled" }).waitFor();
      assert.ok(await q("download").isEnabled());
      await input("open", path.resolve(dir, "../saliency-map-generator/assets/lake.jpg"));
      assert.match(await q("name").innerText(), /lake.jpg/);
      await input("open", { name: "invalid.jpg", mimeType: "image/jpeg", buffer: Buffer.from("corrupt") });
      assert.match(await q("message").innerText(), /decode/);
      assert.match(await q("name").innerText(), /lake.jpg/);
      await p.evaluate(async () => {
        const dt = new DataTransfer(),
          c = document.createElement("canvas");
        dt.items.add(new File([await new Promise((r) => c.toBlob(r))], "drop.png", { type: "image/png" }));
        document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
      });
      await q("name").filter({ hasText: "drop.png" }).waitFor();
      for (let i = 1; i <= 3; i++) {
        await select("example", String(i));
        await wait();
        assert.match(await q("name").innerText(), /jpg/);
      }
      await click("pattern");
      for (const width of [1440, 1120, 961, 900, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 850 });
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      console.log(
        p.url(),
        "passed 8 looks, recipes, still and loop decoding, cancel, file input, drag/drop and responsive layouts",
      );
    }
    const result = await p.evaluate(() => {
      const K = Kaleido,
        render = K.renderer();
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === "webgl2" ? null : original.call(this, type, ...args);
      };
      const cpu = K.renderer();
      HTMLCanvasElement.prototype.getContext = original;
      const a = document.createElement("canvas"),
        b = document.createElement("canvas"),
        src = document.querySelector("#kl-source");
      let diff = 0,
        num = 0;
      for (const [, look] of K.looks) {
        const p = { ...K.defaults, ...look };
        for (const engine of [render, cpu]) engine.render(engine === cpu ? a : b, src, p, 0.22, 160, 132);
        const data = a.getContext("2d").getImageData(0, 0, 160, 132).data,
          data2 = b.getContext("2d").getImageData(0, 0, 160, 132).data;
        for (let i = 0; i < data.length; i++) {
          if (i % 4 !== 3) {
            diff += Math.abs(data[i] - data2[i]);
            num++;
          }
        }
      }
      return { fast: render.fast, fallback: !cpu.fast, mean: diff / num };
    });
    console.log("Renderer comparison", result);
    assert.ok(result.fallback && result.mean < 2);
    await check();
    if (process.env.KL_SITE) {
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
