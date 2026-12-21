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
    const p = await b.newPage({ viewport: { width: 1520, height: 1130 } }),
      errors = [];
    p.setDefaultTimeout(12000);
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

    const q = (id) => p.locator("#sp-" + id),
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
      await p.locator("#sp-tray button").first().waitFor({ timeout: 5000 });
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "spin.png") });
    async function decode(buf, type) {
      return p.evaluate(
        async ([b, type]) => {
          const data = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
          const img = type === "GIF" || type === "PNG";
          const blob = new Blob([data], { type: (img ? "image/" : "video/") + type.toLowerCase() });
          const canvas = document.createElement("canvas"),
            g = canvas.getContext("2d");
          canvas.width = 480;
          canvas.height = 480;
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
            if (d.tracks.selectedTrack.frameCount !== 24) throw Error("Unexpected GIF frame count");
            const a = (await d.decode({ frameIndex: 0 })).image,
              c = (await d.decode({ frameIndex: 10 })).image;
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
          video.currentTime = 0.8;
          await next;
          const result = [
            video.videoWidth,
            video.videoHeight,
            Math.abs(video.duration - 2) < 0.1 && key(video) !== start,
          ];
          URL.revokeObjectURL(video.src);
          return result;
        },
        [buf.toString("base64"), type],
      );
    }
    const zip = require("../pdf-compressor/vendor/fflate.min.js");
    const tab = (name) => p.locator('[data-tab="' + name + '"]').click();
    const tile = (i) => p.locator("#sp-tray button").nth(i);
    const name = () => q("name").textContent();
    const content = () => q("scene").evaluate((c) => c.toDataURL());
    const source = await p.evaluate(() =>
      [0, 1, 2].map((i) => {
        const c = document.createElement("canvas"),
          g = c.getContext("2d");
        c.width = c.height = 260;
        g.fillStyle = "#fff";
        g.fillRect(0, 0, 260, 260);
        g.fillStyle = ["#e54142", "#20775d", "#2d3f8c"][i];
        g.fillRect(20 + i * 40, 75, 90, 130);
        return c.toDataURL().split(",")[1];
      }),
    );
    const files = source.map((data, i) => ({
      name: "Product-" + [10, 1, 2][i] + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(data, "base64"),
    }));
    async function choose(k, f) {
      const [picker] = await Promise.all([p.waitForEvent("filechooser"), click(k)]);
      await picker.setFiles(f);
      await wait();
      await p.waitForFunction(() => !document.querySelector("#sp-work").inert);
    }
    async function check() {
      assert.equal(await p.locator("#sp-tray button").count(), 36);
      const demo = await content();
      await q("scene").press("ArrowLeft");
      assert.match(await name(), /36$/);
      await click("next");
      assert.equal(await content(), demo);
      await click("play");
      await wait();
      await click("play");
      assert.notEqual(await content(), demo);
      await choose("open", files.slice(0, 2));
      assert.equal(await name(), "Product-1.png");
      await choose("add", [files[2]]);
      assert.equal(await name(), "Product-2.png");
      await click("sort");
      await click("next");
      assert.equal(await name(), "Product-2.png");
      await click("first");
      await click("next");
      assert.equal(await name(), "Product-10.png");
      await click("remove");
      assert.ok(await q("remove").isDisabled());
      await click("undo");
      await click("redo");
      await click("undo");
      await click("sort");
      await tile(0).dragTo(tile(2));
      await tile(0).click();
      assert.equal(await name(), "Product-2.png");
      await click("sort");
      await choose("open", [files[0], { ...files[1], buffer: Buffer.from("wrong") }]);
      assert.match(await q("status").textContent(), /No changes/);
      assert.equal(await name(), "Product-1.png");
      await choose("open", files);
      await tab("align");
      await click("center");
      assert.match(await q("status").textContent(), /3 \/ 3/);
      assert.ok(+(await q("dx").inputValue()) > 5);
      const clean = await content();
      await q("grid").check();
      assert.notEqual(await content(), clean);
      await tab("style");
      assert.equal(await content(), clean);
      await q("label").fill("Product 01");
      await tab("sequence");
      await value("duration", "2");
      await click("save");
      await select("width", "480");
      const html = await save();
      const off = await b.newPage();
      off.on("pageerror", (e) => errors.push(e.message));
      await off.context().setOffline(true);
      if (temp) {
        const file = path.join(temp, "test-spin.html");
        fs.writeFileSync(file, html);
        await off.goto(require("node:url").pathToFileURL(file).href);
      } else await off.setContent(html.toString());
      const im = off.locator("img");
      await im.evaluate((i) => i.decode());
      assert.equal(await im.evaluate((i) => i.naturalWidth), 480);
      assert.equal(await off.locator("output").textContent(), "1 / 3");
      await im.press("ArrowRight");
      assert.equal(await off.locator("output").textContent(), "2 / 3");
      await off.close();
      await select("format", "zip");
      const entries = zip.unzipSync(await save());
      assert.deepEqual(Object.keys(entries), ["spin-001.jpg", "spin-002.jpg", "spin-003.jpg"]);
      for (const bytes of Object.values(entries)) assert.equal(bytes[0], 255);
      await select("format", "png");
      assert.deepEqual(await decode(await save(), "PNG"), [480, 480, true]);
      for (const type of ["GIF", "MP4", "WebM"]) {
        await select("format", type);
        await select("fps", "12");
        assert.deepEqual(await decode(await save(), type), [480, 480, true], type);
      }
      await click("download");
      await q("cancel").evaluate((b) => b.click());
      await p.waitForFunction(() => !document.querySelector("#sp-work").inert);
      assert.match(await q("status").textContent(), /Canceled/);
      await choose("open", [
        path.resolve(dir, "../depth-motion-studio/assets/lake.jpg"),
        path.resolve(dir, "../ai-image-enhancer/assets/chelsea.png"),
      ]);
      assert.equal(await name(), "chelsea.png");
      const dropped = await p.evaluate(async (b64) => {
        const buf = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)),
          dt = new DataTransfer();
        for (let i = 72; i > 0; i--)
          dt.items.add(new File([buf], "angle-" + i + ".png", { type: "image/png" }));
        document
          .querySelector("#spin")
          .dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true }));
        return dt.files.length;
      }, source[1]);
      assert.equal(dropped, 72);
      await p.waitForFunction(() => !document.querySelector("#sp-work").inert);
      assert.equal(await p.locator("#sp-tray button").count(), 72);
      assert.equal(await name(), "angle-1.png");
      await click("prev");
      assert.equal(await name(), "angle-72.png");
      await click("save");
      await select("format", "GIF");
      assert.ok(await q("download").isDisabled());
      await tab("sequence");
      await value("duration", "8");
      await click("save");
      assert.ok(await q("download").isEnabled());
      for (const width of [1350, 850, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 860 });
        for (const lang of ["es", "zh", "en"]) {
          await select("lang", lang);
          for (const k of ["style", "save", "align", "sequence"]) {
            await p.locator('[data-tab="' + k + '"]').evaluate((el) => el.click());
            assert.equal(
              await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
              0,
              width + " " + lang,
            );
          }
        }
      }
      await p.setViewportSize({ width: 1520, height: 1130 });
      console.log(
        "Verified file picker, numeric sort, history, alignment, drag, keyboard, playback, six exports, cancellation and mobile layouts",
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
