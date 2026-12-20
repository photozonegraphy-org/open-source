const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.SS_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1520, height: 1060 } }),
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
      if (u.href === site && process.env.SS_SITE) return r.fulfill({ path: process.env.SS_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#ss-" + id),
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
    if (temp) await p.screenshot({ path: path.join(temp, "ss-screen.png") });

    const status = () => p.locator("#lm-status").innerText();
    const upload = async (files) => {
      await q("file").setInputFiles(files);
      await wait();
      console.log(await status());
    };
    const pixels = async (buf, pts) =>
      p.evaluate(
        async ([uri, pts]) => {
          const im = await createImageBitmap(await (await fetch(uri)).blob());
          const c = document.createElement("canvas");
          c.width = im.width;
          c.height = im.height;
          const g = c.getContext("2d", { willReadFrequently: true });
          g.drawImage(im, 0, 0);
          im.close();
          return pts.map(([x, y]) => Array.from(g.getImageData(x, y, 1, 1).data));
        },
        ["data:image/png;base64," + buf.toString("base64"), pts],
      );
    const png = async (pts) => {
      await click("export");
      await select("format", "png");
      return pixels(await save(), pts);
    };
    const files = (
      await p.evaluate(() =>
        [3, 1, 2, 0].map((j) => {
          let c = document.createElement("canvas");
          c.width = 96;
          c.height = 64;
          const g = c.getContext("2d"),
            d = g.createImageData(96, 64);
          for (let x = 0; x < 96; x++)
            for (let y = 0; y < 64; y++) d.data.set([10 + j * 50, x * 2, y * 3, 255], 4 * (96 * y + x));
          g.putImageData(d, 0, 0);
          return c.toDataURL().split(",")[1];
        }),
      )
    ).map((data, i) => ({
      name: "shot" + [10, 2, 9, 1][i] + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(data, "base64"),
    }));
    await upload(files);
    await click("blend");
    const xs = [
        [0, 0],
        [24, 7],
        [48, 20],
        [95, 63],
      ],
      ys = [
        [12, 0],
        [0, 16],
        [95, 32],
        [54, 63],
      ];
    assert.deepEqual(
      await png(xs),
      xs.map(([x, y], i) => [10 + 50 * i, 96, y * 3, 255]),
    );
    await cmd("pane", "scan");
    await select("axis", "y");
    assert.deepEqual(
      await png(ys),
      ys.map(([x], i) => [10 + 50 * i, x * 2, 96, 255]),
    );
    await cmd("pane", "scan");
    await cmd("mode", "slice");
    const preset = await save("preset");
    await cmd("pane", "timing");
    await click("reverse");
    assert.deepEqual(
      await png(ys),
      ys.map(([x, y], i) => [160 - 50 * i, x * 2, y * 3, 255]),
    );
    await click("undo");
    assert.equal(await q("reverse").isChecked(), false);
    await click("redo");
    assert.equal(await q("reverse").isChecked(), true);
    await q("json").setInputFiles({ name: "test.json", mimeType: "application/json", buffer: preset });
    await wait();
    assert.deepEqual(
      await png(ys),
      ys.map(([x, y], i) => [10 + 50 * i, x * 2, y * 3, 255]),
    );
    await select("format", "csv");
    const csv = (await save()).toString().split("\r\n");
    assert.equal(csv.length, 65);
    assert.ok(csv[17].startsWith("17,y,17,2,2,0."));
    for (const [fmt, sig] of [
      ["jpeg", "ffd8ff"],
      ["webp", "52494646"],
    ]) {
      await select("format", fmt);
      assert.ok((await save()).toString("hex").startsWith(sig));
    }
    await cmd("pane", "scan");
    await cmd("mode", "sweep");
    await value("wave", 32);
    await cmd("mode", "draw");
    await q("graph").click({ position: { x: 135, y: 35 } });
    await q("graph").press("ArrowDown");
    assert.equal(JSON.parse((await save("preset")).toString()).settings.mode, "draw");
    for (const v of ["map", "split", "source", "result"]) await cmd("view", v);
    await click("play");
    await p.waitForTimeout(320);
    await click("play");
    await cmd("pane", "look");
    await cmd("grade", "mono");
    const [[r, g, bv]] = await png(xs);
    assert.equal(r, g);
    assert.equal(g, bv);
    await upload(files.slice(0, 1));
    assert.match(await status(), /2–300/);
    assert.equal(await q("download").isEnabled(), true);
    console.log("Burst pixel, timing, settings, export and recovery checks passed");

    for (const codec of ["vp8", "avc"]) {
      const data = await p.evaluate(async (codec) => {
        const lib = await import("../depth-motion-studio/vendor/encoder.mjs");
        const c = document.createElement("canvas");
        c.width = 320;
        c.height = 180;
        const output = new lib.Output({
          format:
            codec === "vp8"
              ? new lib.WebMOutputFormat()
              : new lib.Mp4OutputFormat({ fastStart: "in-memory" }),
          target: new lib.BufferTarget(),
        });
        const source = new lib.CanvasSource(c, { codec, bitrate: 1000000, keyFrameInterval: 1 });
        output.addVideoTrack(source, { frameRate: 4 });
        await output.start();
        const g = c.getContext("2d");
        for (let i = 0; i < 8; i++) {
          const k = i * 25 + 20;
          g.fillStyle = "rgb(" + [k, k, k].join(",") + ")";
          g.fillRect(0, 0, 320, 180);
          await source.add(i / 4, 1 / 4);
        }
        await output.finalize();
        return btoa(Array.from(new Uint8Array(output.target.buffer), (v) => String.fromCharCode(v)).join(""));
      }, codec);
      const ext = codec === "vp8" ? "webm" : "mp4";
      await upload([{ name: "test." + ext, mimeType: "video/" + ext, buffer: Buffer.from(data, "base64") }]);
      assert.match(await status(), /Video sampled/);
      await cmd("pane", "timing");
      await q("samples").fill("8");
      await click("resample");
      await wait();
      assert.equal(await q("counter").textContent(), "1 / 8");
      const vals = (await png(Array.from({ length: 8 }, (_, i) => [20 + i * 40, 90]))).map((t) => t[0]);
      console.log(ext, vals);
      assert.ok(vals.every((v, i) => Math.abs(v - (20 + i * 25)) <= 5));
    }
    await click("clear");
    assert.equal(await q("open").isEnabled(), true);
    assert.equal(await q("download").isEnabled(), false);
    if (process.env.SS_SITE) {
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
      assert.ok(await p.evaluate(() => window.saved > 1000));
    }
    for (const width of [1440, 1100, 900, 390, 320]) {
      await p.setViewportSize({ width, height: 840 });
      for (const pane of ["scan", "timing", "look", "save"]) {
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
