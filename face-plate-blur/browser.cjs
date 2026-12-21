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
    await p.context().route("**/*", (r) => {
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
      if (u.href === site && process.env.PO_SITE) return r.fulfill({ path: process.env.PO_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#rr-" + id),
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
      await p.waitForFunction(() => document.querySelector("#rr-summary")?.textContent.length > 0);
      await wait();
    };
    await load(url);

    if (temp) await p.screenshot({ path: path.join(temp, "rd.png") });
    const idle = () => p.waitForFunction(() => !document.querySelector("#lm").inert);
    const pick = async (files) => {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles(files);
      await wait();
      await idle();
    };
    async function faces() {
      await pick(path.resolve(dir, "../motion-fx-studio/dev/portrait.jpg"));
      console.log(await q("summary").textContent());
      await click("detect");
      await idle();
      console.log(await q("message").textContent());
    }
    const piexif = require("../exif-extractor/vendor/piexif.js");
    const jpeg = Buffer.from(
      await p.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 320;
        c.height = 200;
        const g = c.getContext("2d");
        g.fillStyle = "#ee2211";
        g.fillRect(0, 0, 320, 200);
        return c.toDataURL("image/jpeg").split(",")[1];
      }),
      "base64",
    );
    const gps = Buffer.from(
      piexif.insert(
        piexif.dump({
          "0th": { [piexif.ImageIFD.Artist]: "Hidden artist" },
          GPS: {
            1: "N",
            2: [
              [23, 1],
              [48, 1],
              [12, 1],
            ],
          },
        }),
        jpeg.toString("binary"),
      ),
      "binary",
    );
    const count = async (n) => assert.match(await q("count").textContent(), new RegExp("^" + n + " /"));
    const drag = async (x, y, xx, yy) => {
      const box = await q("view").boundingBox(),
        cx = box.x + box.width / 2,
        cy = box.y + box.height / 2;
      await p.mouse.move(cx + x, cy + y);
      await p.mouse.down();
      await p.mouse.move(cx + xx, cy + yy, { steps: 8 });
      await p.mouse.up();
    };
    const mode = async (m) => p.locator('[data-mode="' + m + '"]').click();
    const pixels = async (b) =>
      p.evaluate(
        async (data) => {
          const img = new Image();
          img.src = "data:image/" + data.ext + ";base64," + data.src;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const g = c.getContext("2d");
          g.drawImage(img, 0, 0);
          return [
            img.width,
            img.height,
            ...[
              [160, 100],
              [4, 4],
              [60, 100],
              [260, 100],
            ].map(([x, y]) => [...g.getImageData(x, y, 1, 1).data]),
          ];
        },
        { src: b.toString("base64"), ext: await q("format").inputValue() },
      );
    const effect = async (key) => p.locator('[data-effect="' + key + '"]').click();
    const setNumber = async (id, n) => {
      await q(id).fill(String(n));
      await q(id).press("Tab");
    };
    async function privacyTests() {
      await click("demo");
      assert.equal(await q("score").innerText(), "100%");
      await effect("blur");
      await wait();
      assert.equal(await q("score").innerText(), "50%");
      const strong = parseInt(await q("loss").innerText());
      assert(strong >= 60, "Blur should visibly reduce text detail " + strong);
      await value("opacity", 15);
      await wait();
      const faint = parseInt(await q("loss").innerText());
      assert(faint < strong && faint < 25);
      await value("opacity", 100);
      await value("density", 65);
      await wait();
      await click("all");
      assert.equal(await q("score").innerText(), "0%");
      await click("review");
      await idle();
      await click("ok");
      assert(await q("download").isDisabled());
      await click("accept");
      assert(await q("download").isEnabled());
      await click("back");
      await effect("mosaic");
      await click("secure");
      assert.equal(await q("score").innerText(), "100%");
      await click("undo");
      assert.equal(await q("score").innerText(), "0%");
      await click("redo");
      await mode("Crop");
      await drag(-100, -95, 120, 118);
      assert(+(await q("cw").inputValue()) < 1440);
      await click("undo");
      assert.equal(await q("cw").inputValue(), "1440");
      await setNumber("cw", 1000);
      await setNumber("ch", 600);
      await setNumber("cx", 320);
      await setNumber("cy", 200);
      await setNumber("limit", 400);
      await click("turn");
      await click("mirror");
      await click("review");
      await idle();
      assert.match(await q("details").innerText(), /240 × 400/);
      await click("ok");
      const out = await save();
      assert.deepEqual([out.readUInt32BE(16), out.readUInt32BE(20)], [240, 400]);
      await click("back");
      const result = await p.evaluate(() => {
        const c = Privacy.canvas(250, 180),
          g = c.getContext("2d");
        const solid = { x: 48, y: 46, w: 120, h: 60, type: "Rectangle", effect: "solid", color: "#684283" };
        const crop = { x: 12, y: 11, w: 212, h: 143 };
        g.fillStyle = "#d5c740";
        g.fillRect(0, 0, 250, 180);
        const effects = ["blur", "mosaic"];
        for (const effect of effects)
          for (const opacity of [5, 50, 100])
            for (const turn of [0, 1, 2, 3]) {
              const masks = [{ ...solid, x: 20, y: 33, w: 188, h: 90, density: 18, opacity, effect }, solid];
              function encode(color) {
                g.fillStyle = color;
                g.fillRect(48, 46, 120, 60);
                const hidden = Privacy.raster(c, crop, masks);
                const p = hidden.getContext("2d").getImageData(48 - 12, 46 - 11, 120, 60).data;
                for (let i = 0; i < p.length; i += 4)
                  if (p[i] !== 104 || p[i + 1] !== 66 || p[i + 2] !== 131 || p[i + 3] !== 255)
                    throw Error("Solid mask changed");
                return Privacy.output(hidden, crop, 126, turn, turn % 2).toDataURL();
              }
              if (encode("#ff0000") !== encode("#00ff00")) return false;
            }
        return true;
      });
      assert(result);
      console.log("Masked-source independence and blur checks passed", { strong, faint });
      await click("demo");
    }

    async function check() {
      await privacyTests();
      assert.ok(!assets.has("face.onnx"));
      await count(2);
      await click("plates");
      await idle();
      console.log(await q("message").textContent());
      assert.match(await q("message").textContent(), /^\d*[1-9]\d* possible plate/);
      await click("clear");
      assert.ok(await q("review").isDisabled());
      await pick({ name: "test.jpg", buffer: gps, mimeType: "image/jpeg" });
      await count(0);
      await click("actual");
      await drag(-35, -25, 35, 25);
      await count(1);
      await click("grow");
      await click("copy");
      await count(2);
      await click("delete");
      await count(1);
      await mode("Select");
      await drag(0, 0, 10, 10);
      await q("view").press("ArrowLeft");
      await click("undo");
      await click("undo");
      await mode("Oval");
      await drag(-120, -20, -80, 20);
      await mode("Brush");
      await drag(100, -20, 100, 20);
      await count(3);
      await click("undo");
      await count(2);
      await click("redo");
      await count(3);
      for (const ext of ["png", "jpeg", "webp"]) {
        await select("format", ext);
        await click("review");
        await idle();
        assert.ok(await q("download").isDisabled());
        await click("ok");
        const output = await save();
        assert.ok(!output.includes(Buffer.from("Hidden artist")));
        if (ext === "jpeg") assert.deepEqual(piexif.load(output.toString("binary")).GPS, {});
        const [w, h, a, b, c, d] = await pixels(output);
        assert.deepEqual([w, h], [320, 200]);
        assert.ok(b[0] > 210);
        for (const px of [a, c, d]) {
          assert.ok(px[0] < 40 && px[1] < 40 && px[2] < 50 && px[3] === 255, px.join());
          if (ext === "png") assert.deepEqual(px, [0, 0, 0, 255]);
        }
        await click("back");
      }
      const png = Buffer.from(
        await p.evaluate(() => {
          const c = document.createElement("canvas");
          c.width = 2200;
          c.height = 1160;
          return c.toDataURL().split(",")[1];
        }),
        "base64",
      );
      await pick({ name: "clear.png", buffer: png, mimeType: "image/png" });
      await select("format", "png");
      await mode("Oval");
      await click("fit");
      await drag(-300, -170, 300, 170);
      await click("review");
      await idle();
      await click("ok");
      const saved = await save();
      const stats = await p.evaluate(
        async (bytes) => {
          const im = await createImageBitmap(new Blob([Uint8Array.from(bytes)], { type: "image/png" }));
          const c = document.createElement("canvas");
          c.width = im.width;
          c.height = im.height;
          const g = c.getContext("2d");
          g.drawImage(im, 0, 0);
          const a = g.getImageData(0, 0, c.width, c.height).data;
          let partial = 0,
            opaque = 0,
            white = 0;
          for (let i = 0; i < a.length; i += 4) {
            if (a[i + 3] !== 255) partial++;
            else if (a[i] >= 253 && a[i + 1] >= 253 && a[i + 2] >= 253) white++;
            else if (a[i] <= 2 && a[i + 1] <= 2 && a[i + 2] <= 2) opaque++;
            else partial++;
          }
          return { partial, opaque, white };
        },
        [...saved],
      );
      assert.equal(stats.partial, 0);
      assert.ok(stats.opaque > 500000 && stats.white > 500000);
      await click("back");
      await pick({ name: "bad.jpg", buffer: jpeg.subarray(0, -10), mimeType: "image/jpeg" });
      await count(1);
      assert.match(await q("message").textContent(), /complete still/);
      await click("clear");
      for (const event of ["paste", "drop"]) {
        await p.evaluate(
          ({ event, bytes }) => {
            const dt = new DataTransfer();
            dt.items.add(new File([Uint8Array.from(bytes)], "ticket.jpg", { type: "image/jpeg" }));
            document
              .querySelector("#lm")
              .dispatchEvent(
                event === "paste"
                  ? new ClipboardEvent("paste", { clipboardData: dt, bubbles: true })
                  : new DragEvent("drop", { dataTransfer: dt }),
              );
          },
          { event, bytes: [...jpeg] },
        );
        await idle();
        assert.match(await q("summary").textContent(), /320 × 200/);
        await click("clear");
      }
      await click("demo");
      for (const width of [1440, 1100, 931, 900, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 850 });
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      await faces();
      assert.match(await q("message").textContent(), /^[1-9]\d* new face/);
      console.log("Passed", p.url());
    }
    await check();
    if (process.env.PO_SITE) {
      assets.clear();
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
