const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.TL_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1520, height: 1060 } }),
      errors = [],
      visited = new Set();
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
          visited.add(path.basename(file));
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (u.href === site && process.env.TL_SITE) return r.fulfill({ path: process.env.TL_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#tl-" + id),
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
    if (temp) await p.screenshot({ path: path.join(temp, "tl-screen.png") });

    const status = () => p.locator("#lm-status").innerText();
    assert.equal(await q("counter").innerText(), "1 / 48");
    await click("play");
    await p.waitForTimeout(440);
    await click("play");
    assert.notEqual(await q("counter").innerText(), "1 / 48");
    await click("box");
    const a = await q("screen").boundingBox();
    await p.mouse.move(a.x + a.width * 0.3, a.y + a.height * 0.3);
    await p.mouse.down();
    await p.mouse.move(a.x + a.width * 0.7, a.y + a.height * 0.65);
    await p.mouse.up();
    assert.match(await q("area").innerText(), /wide/);
    await click("undo");
    assert.match(await q("area").innerText(), /Whole/);
    await click("redo");
    await cmd("pane", "frame");
    await click("reference");
    await click("cut");
    await value("key", 0.6);
    assert.match(await q("keyOut").innerText(), /0.60/);
    await click("ignore");
    await click("reverse");
    await click("reset");
    console.log("Playback, area metering, undo, reference, scene, keyframes passed");
    const zip = require("../film-negative-converter/vendor/jszip/jszip.min.js");
    const images = await p.evaluate(() =>
      [110, 80, 140, 120, 90].map((v) => {
        const c = document.createElement("canvas");
        c.width = 320;
        c.height = 180;
        const g = c.getContext("2d");
        g.fillStyle = "rgb(" + [v, v, v].join(",") + ")";
        g.fillRect(0, 0, c.width, c.height);
        return c.toDataURL().split(",")[1];
      }),
    );
    const sequence = images.map((v, j) => ({
      name: "shot" + [10, 2, 3, 4, 5][j] + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(v, "base64"),
    }));
    await q("file").setInputFiles(sequence);
    await wait();
    assert.equal(await p.locator("#lm-name").innerText(), "shot2.png");
    await cmd("preset", "studio");
    await click("export");
    for (const f of ["png", "zip", "jpg", "still", "csv"]) {
      await select("format", f);
      const buf = await save();
      assert(buf.length > 100);
      if (f === "png" || f === "zip") {
        const archive = await zip.loadAsync(buf);
        assert.equal(Object.keys(archive.files).length, 6);
        assert.match(await archive.file("exposure.csv").async("text"), /shot10.png/);
        if (f === "png") {
          const data = await Promise.all(
            Object.keys(archive.files)
              .filter((n) => n.endsWith(".png"))
              .map((n) => archive.file(n).async("base64")),
          );
          const vals = await p.evaluate(
            async (list) =>
              Promise.all(
                list.map(async (b) => {
                  const img = await createImageBitmap(
                    new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))]),
                  );
                  const g = document.createElement("canvas").getContext("2d");
                  g.drawImage(img, 0, 0);
                  return g.getImageData(1, 1, 1, 1).data[0];
                }),
              ),
            data,
          );
          assert(
            vals.every((v) => Math.abs(v - 110) <= 1),
            JSON.stringify(vals),
          );
          console.log("Corrected PNG levels", vals);
        }
      }
      if (f === "still") assert.equal(buf.readUInt32BE(16), 320);
      if (f === "jpg") assert.equal(buf.readUInt16BE(0), 0xffd8);
    }
    await click("demo");
    await wait();
    await click("export");
    assert.equal(await q("format").inputValue(), "zip");
    await select("size", "640");
    for (const format of ["webm", "mp4"]) {
      await select("format", format);
      const buf = await save();
      const info = await p.evaluate(
        async ({ b, format }) => {
          const v = document.createElement("video");
          v.src = URL.createObjectURL(
            new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], { type: "video/" + format }),
          );
          await new Promise((resolve, reject) => {
            v.onloadeddata = resolve;
            v.onerror = () => reject(Error("decode failed"));
          });
          return [v.videoWidth, v.videoHeight, v.duration];
        },
        { b: buf.toString("base64"), format },
      );
      assert.equal(info[0], 640);
      assert.equal(info[1], 360);
      assert(Math.abs(info[2] - 2) < 0.01);
      console.log(format, info);
    }
    const photos = [
      "sensor-dust-remover/assets/arch.jpg",
      "lens-correction/assets/station.jpg",
      "saliency-map-generator/assets/lake.jpg",
      "focus-stacking/assets/butterfly.jpg",
      "film-negative-converter/assets/iris.jpg",
    ];
    await q("file").setInputFiles(photos.map((n) => path.resolve(dir, "..", n)));
    await wait();
    assert.equal(await q("counter").innerText(), "1 / 5");
    await click("export");
    await select("format", "mp4");
    await click("download");
    await wait();
    assert.match(await status(), /matching dimensions/);
    await select("format", "zip");
    assert((await save()).length > 5000);
    await q("file").setInputFiles(sequence.slice(0, 2));
    await wait();
    assert.match(await status(), /between 3 and 300/);
    assert.equal(await q("counter").innerText(), "1 / 5");
    const batch = Array.from({ length: 300 }, (_, j) => ({ ...sequence[j % 5], name: "frame" + j + ".png" }));
    await q("file").setInputFiles(batch);
    await wait();
    assert.equal(await q("counter").innerText(), "1 / 300");
    await value("position", 300);
    assert.equal(await q("counter").innerText(), "300 / 300");
    await click("export");
    await click("download");
    await click("cancel");
    await wait();
    assert.match(await status(), /cancelled/i);
    assert.equal(await q("counter").innerText(), "300 / 300");
    await select("format", "csv");
    const report = await save();
    assert.equal(report.toString().split("\n").length, 301);
    console.log("300-frame import, cancellation and CSV recovery passed");
    await click("clear");
    assert(await q("export").isDisabled());
    if (process.env.TL_SITE) {
      await load(site);
      await p.evaluate(() => {
        window.PZCCloudSave = {
          save: (files) => {
            window.saved = files[0].blob.size;
          },
        };
      });
      await click("export");
      await select("format", "csv");
      await click("cloud");
      await wait();
      assert(await p.evaluate(() => window.saved > 1000));
    }
    for (const width of [1440, 1100, 900, 390, 320]) {
      await p.setViewportSize({ width, height: 810 });
      for (const panel of ["correct", "frame", "output"]) {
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
    assert(visited.has("encoder.mjs"));
    assert.deepEqual(errors, []);
    console.log("Real JPEG imports, dimension checks, ZIP, recovery and responsive panels passed");
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
