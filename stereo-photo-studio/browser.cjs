const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.ST_OUT;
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
      if (u.href === site && process.env.ST_SITE) return r.fulfill({ path: process.env.ST_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#st-" + id),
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
    if (temp) await p.screenshot({ path: path.join(temp, "st-screen.png") });

    const status = () => p.locator("#lm-status").innerText();
    const upload = async (files) => {
      await q("file").setInputFiles(files);
      await wait();
    };
    const fixture = async (mode, w = 192, h = 128) => ({
      name: mode + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(
        await p.evaluate(
          ([mode, w, h]) => {
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            const g = c.getContext("2d"),
              d = g.createImageData(w, h);
            let seed = 118;
            for (let y = 0; y < h; y++)
              for (let x = 0; x < w; x++) {
                const L = [180, 40, 20, 255],
                  R = [12, 125, 219, 255];
                const i = x + (mode === "offset" ? 7 : 0),
                  j = y + (mode === "offset" ? 4 : 0);
                seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
                const rgb =
                  mode === "noise" || mode === "offset"
                    ? [seed >>> 24, seed >>> 24, seed >>> 24, 255]
                    : mode === "left" || (mode === "pair" && x < w / 2) || (mode === "vertical" && y < h / 2)
                      ? L
                      : R;
                if (i < w && j < h) d.data.set(rgb, 4 * (j * w + i));
              }
            g.putImageData(d, 0, 0);
            return c.toDataURL().split(",")[1];
          },
          [mode, w, h],
        ),
        "base64",
      ),
    });
    const left = await fixture("left"),
      right = await fixture("right");
    await upload([left, right]);
    const pixels = async (buf, pts) =>
      p.evaluate(
        async ([url, pts]) => {
          const im = await createImageBitmap(await (await fetch(url)).blob());
          const c = document.createElement("canvas");
          c.width = im.width;
          c.height = im.height;
          const g = c.getContext("2d", { willReadFrequently: true });
          g.drawImage(im, 0, 0);
          im.close();
          return [
            c.width,
            c.height,
            ...pts.map(([x, y]) => Array.from(g.getImageData(x, y, 1, 1).data).slice(0, 3)),
          ];
        },
        ["data:image/png;base64," + buf.toString("base64"), pts],
      );
    const choose = async (mode) => {
      await cmd("pane", "studio");
      await cmd("mode", mode);
    };
    const exportMode = async (mode, pts) => {
      await choose(mode);
      await click("export");
      return pixels(await save(), pts);
    };
    const L = [180, 40, 20],
      R = [12, 125, 219];
    assert.deepEqual(await exportMode("red", [[40, 39]]), [192, 128, [180, 125, 219]]);
    assert.deepEqual(await exportMode("amber", [[0, 0]]), [192, 128, [180, 40, 219]]);
    assert.deepEqual(await exportMode("green", [[5, 5]]), [192, 128, [12, 40, 219]]);
    assert.deepEqual(
      await exportMode("parallel", [
        [6, 6],
        [195, 6],
      ]),
      [384, 128, L, R],
    );
    assert.deepEqual(
      await exportMode("cross", [
        [6, 6],
        [195, 6],
      ]),
      [384, 128, R, L],
    );
    assert.deepEqual(
      await exportMode("vertical", [
        [4, 4],
        [4, 130],
      ]),
      [192, 256, L, R],
    );
    assert.deepEqual(
      await exportMode("rows", [
        [1, 0],
        [1, 1],
      ]),
      [192, 128, L, R],
    );
    assert.deepEqual(
      await exportMode("columns", [
        [0, 1],
        [1, 1],
      ]),
      [192, 128, L, R],
    );
    for (const [fmt, sig] of [
      ["jpeg", "ffd8ff"],
      ["webp", "52494646"],
    ]) {
      await select("format", fmt);
      assert.ok((await save()).toString("hex").startsWith(sig));
    }
    await select("format", "png");
    console.log("Channels, frame dimensions, stereo order and interlacing passed");
    await choose("wiggle");
    await value("delay", 410);
    await click("export");
    const gif = await save();
    assert.equal(gif.toString("ascii", 0, 6), "GIF89a");
    const decoded = await p.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const d = new ImageDecoder({ data: bytes, type: "image/gif" });
      await d.tracks.ready;
      const info = [d.tracks.selectedTrack.frameCount];
      for (let i = 0; i < 2; i++) {
        const { image } = await d.decode({ frameIndex: i });
        const g = document.createElement("canvas").getContext("2d");
        g.drawImage(image, 0, 0);
        info.push([image.duration, ...g.getImageData(0, 0, 1, 1).data.slice(0, 3)]);
        image.close();
      }
      d.close();
      return info;
    }, gif.toString("base64"));
    assert.equal(decoded[0], 2);
    for (const [i, color] of [L, R].entries()) {
      assert.equal(decoded[i + 1][0], 410000);
      assert.ok(color.every((v, k) => Math.abs(decoded[i + 1][1 + k] - v) < 10));
    }
    console.log("Two GIF frames and delays verified");
    const splitFile = async (file, order) => {
      await click("single");
      await select("inputLayout", order);
      const [picker] = await Promise.all([p.waitForEvent("filechooser"), click("split")]);
      await picker.setFiles(file);
      await wait();
    };
    await splitFile(await fixture("pair", 384), "rl");
    assert.deepEqual(await exportMode("red", [[10, 10]]), [192, 128, [12, 40, 20]]);
    await click("swap");
    assert.deepEqual(await exportMode("red", [[10, 10]]), [192, 128, [180, 125, 219]]);
    await splitFile(await fixture("vertical", 192, 256), "tb");
    assert.deepEqual(await exportMode("red", [[10, 10]]), [192, 128, [180, 125, 219]]);
    await upload([left, await fixture("right", 200)]);
    assert.match(await status(), /identical/);
    await cmd("pane", "align");
    await click("auto");
    await wait();
    assert.match(await status(), /No reliable/);
    await upload([await fixture("noise"), await fixture("offset")]);
    await click("center");
    await wait();
    assert.ok(Math.abs(+(await q("x").inputValue()) * 1.92 + 7) < 0.25);
    assert.ok(Math.abs(+(await q("y").inputValue()) * 1.28 + 4) < 0.25);
    await click("undo");
    assert.equal(await q("x").inputValue(), "0");
    await click("redo");
    await cmd("pane", "frame");
    await select("ratio", "square");
    const preset = await save("preset");
    await click("reset");
    await q("json").setInputFiles({ name: "preset.json", mimeType: "application/json", buffer: preset });
    await wait();
    assert.equal(await q("ratio").inputValue(), "square");
    await click("reset");
    await cmd("pane", "align");
    await click("correspond");
    const box = await q("screen").boundingBox();
    await q("screen").click({ position: { x: box.width * 0.5, y: box.height * 0.5 } });
    await p.waitForTimeout(100);
    await q("screen").click({ position: { x: box.width * 0.55, y: box.height * 0.5 } });
    assert.ok(+(await q("x").inputValue()) < -4);
    await click("guide");
    await click("clear");
    assert.equal(await q("download").isEnabled(), false);
    console.log("Split pairs, swap, rejection, point matching, automatic alignment and presets passed");
    if (process.env.ST_SITE) {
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
      for (const pane of ["studio", "align", "frame", "save"]) {
        await cmd("pane", pane);
        const moves = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(moves <= 1, width + "/" + pane + " overflow " + moves);
      }
    }
    assert.deepEqual(errors, []);
    console.log("Browser tests passed");
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
