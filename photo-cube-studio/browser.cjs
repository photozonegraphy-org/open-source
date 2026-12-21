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

    const q = (id) => p.locator("#cu-" + id),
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
      await p.waitForFunction(() => !document.querySelector(".c-body").inert);
      await wait();
      console.log(await q("status").textContent());
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "cu.png") });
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
            Math.abs(video.duration - 2) < 0.1 && key(video) !== start,
          ];
          URL.revokeObjectURL(video.src);
          return result;
        },
        [buf.toString("base64"), type],
      );
    }
    const scene = q("scene"),
      face = (i) => p.locator('[data-face="' + i + '"]'),
      panel = (name) => p.locator('[data-tab="' + name + '"]').click();
    const thumb = (i) =>
      face(i)
        .locator("canvas")
        .evaluate((c) => c.toDataURL());
    const palette = ["#f52525", "#05ca59", "#4585fe", "#ffd126", "#7f30fe", "#ba35bd"];
    const files = await p.evaluate(
      (colors) =>
        colors.map((col, i) => {
          const c = document.createElement("canvas");
          c.width = 440;
          c.height = 340;
          const g = c.getContext("2d");
          g.fillStyle = col;
          g.fillRect(0, 0, 440, 340);
          g.fillStyle = "white";
          g.fillRect(64, 36, 24, 42);
          g.font = "bold 56px sans-serif";
          g.fillText(i + 1, 98, 100);
          g.fillStyle = "#101020";
          g.fillRect(280, 254, 67, 45);
          return c.toDataURL().split(",")[1];
        }),
      palette,
    );
    const photos = files.map((s, i) => ({
      name: "face-" + (i + 1) + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(s, "base64"),
    }));
    const idle = () =>
      p.waitForFunction(
        () => !document.querySelector(".c-body").inert && !document.querySelector("#cu-work").inert,
      );
    async function pick(k, files) {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(k)]);
      await chooser.setFiles(files);
      await wait();
      await idle();
    }
    async function samplePNG(buf, coords) {
      return p.evaluate(
        async ([src, coords]) => {
          const im = new Image();
          im.src = "data:image/png;base64," + src;
          await im.decode();
          const c = document.createElement("canvas");
          c.width = im.width;
          c.height = im.height;
          const g = c.getContext("2d");
          g.drawImage(im, 0, 0);
          return coords.map(([x, y]) => Array.from(g.getImageData(x, y, 1, 1).data));
        },
        [buf.toString("base64"), coords],
      );
    }
    const pixels = palette.map((col) => [...Buffer.from(col.slice(1), "hex"), 255]);
    async function check() {
      assert.match(await q("status").textContent(), /Open or drop/);
      await pick("open", photos.slice(0, 1));
      assert.equal(await thumb(0), await thumb(5));
      await pick("open", photos);
      const hashes = await Promise.all(photos.map((_, i) => thumb(i)));
      assert.equal(new Set(hashes).size, 6);
      await pick("open", [photos[1], { ...photos[0], buffer: Buffer.from("broken") }]);
      assert.match(await q("status").textContent(), /Could not open/);
      assert.equal(await thumb(0), hashes[0]);
      await q("crop").press("ArrowLeft");
      assert.notEqual(await thumb(0), hashes[0]);
      await click("reset");
      await click("turn");
      assert.notEqual(await thumb(0), hashes[0]);
      await click("undo");
      assert.equal(await thumb(0), hashes[0]);
      await click("redo");
      await click("reset");
      await face(1).dragTo(face(4));
      assert.equal(await thumb(4), hashes[1]);
      await click("undo");
      await select("swap", "3");
      assert.equal(await thumb(3), hashes[0]);
      await click("undo");
      await face(2).click();
      await pick("replace", [photos[5]]);
      assert.equal(await thumb(2), hashes[5]);
      await click("undo");
      await click("copy");
      assert.equal(await thumb(4), hashes[2]);
      await click("undo");
      await panel("design");
      await value("light", "0");
      await panel("face");
      for (let i = 0; i < 6; i++) {
        await face(i).click();
        await click("view");
        assert.deepEqual(
          await scene.evaluate((c) => [
            ...c.getContext("2d").getImageData(c.width / 2, c.height / 2, 1, 1).data,
          ]),
          pixels[i],
        );
      }
      await click("home");
      await scene.scrollIntoViewIfNeeded();
      const box = await scene.boundingBox(),
        x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      const current = await q("angles").innerText();
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + 90, y + 26, { steps: 4 });
      await p.mouse.up();
      assert.notEqual(await q("angles").innerText(), current);
      await click("home");
      await panel("motion");
      await value("seconds", "2");
      await click("play");
      await wait();
      await click("play");
      assert.ok(Number(await q("time").inputValue()) > 0);
      await value("time", "0");
      await click("save");
      await select("size", "480");
      await q("transparent").check();
      const png = await save();
      assert.equal((await samplePNG(png, [[0, 0]]))[0][3], 0);
      await select("format", "SHEET");
      const net = await save();
      const coords = [
        [1, 1],
        [2, 1],
        [3, 1],
        [0, 1],
        [1, 0],
        [1, 2],
      ].map((pair) => pair.map((n) => 168 + 768 * n + 384));
      assert.deepEqual(await samplePNG(net, coords), pixels);
      await select("format", "GLB");
      const glb = await save();
      assert.equal(glb.readUInt32LE(0), 0x46546c67);
      assert.equal(glb.readUInt32LE(8), glb.length);
      const end = 20 + glb.readUInt32LE(12),
        g = JSON.parse(glb.toString("utf8", 20, end));
      for (const [i, im] of g.images.entries()) {
        const v = g.bufferViews[im.bufferView],
          offset = end + 8 + v.byteOffset;
        assert.deepEqual(
          await samplePNG(glb.subarray(offset, offset + v.byteLength), [
            [384, 384],
            [78, 151],
            [550, 600],
          ]),
          [pixels[i], [255, 255, 255, 255], [16, 16, 32, 255]],
        );
      }
      await select("format", "HTML");
      const html = await save();
      const offline = await b.newPage({ reducedMotion: "reduce" });
      offline.on("pageerror", (e) => errors.push(e.message));
      await offline.context().setOffline(true);
      if (temp) {
        const file = path.join(temp, "cu-offline.html");
        fs.writeFileSync(file, html);
        await offline.goto(require("node:url").pathToFileURL(file).href);
      } else await offline.setContent(html.toString());
      await offline.waitForFunction(
        () => document.querySelector("canvas").getContext("2d").getImageData(360, 360, 1, 1).data[3] > 0,
        null,
        { timeout: 5000 },
      );
      const output = async () => offline.locator("canvas").evaluate((c) => c.toDataURL());
      const first = await output();
      await offline.locator("canvas").press("ArrowLeft");
      assert.notEqual(first, await output());
      await offline.close();
      for (const type of ["GIF", "MP4", "WebM"]) {
        await select("format", type);
        await select("fps", "12");
        const buf = await save();
        assert.deepEqual(await decode(buf, type), [480, 480, true], type);
      }
      for (const width of [1200, 850, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 860 });
        for (const lang of ["es", "zh", "en"]) {
          await select("lang", lang);
          for (const k of ["face", "design", "motion", "save"]) {
            await p.locator('[data-tab="' + k + '"]').evaluate((el) => el.click());
            assert.equal(
              await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
              0,
              width + " " + lang,
            );
          }
        }
      }
      await p.setViewportSize({ width: 1520, height: 1130 });
      console.log(
        "Passed all six faces, imports, edits, drag, GLB, net, offline HTML, PNG, animated GIF, MP4, WebM and layout checks",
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
