const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.MO_OUT;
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
      if (u.href === site && process.env.MO_SITE) return r.fulfill({ path: process.env.MO_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#dx-" + id),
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
    await p.waitForTimeout(800);
    if (temp) await p.screenshot({ path: path.join(temp, "dx-screen.png") });

    const choose = async (id, files) => {
      const [picker] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
      await picker.setFiles(files);
      await wait();
    };
    async function fixture(color, name, type = "image/png") {
      const raw = await p.evaluate(
        ([color, type]) => {
          const c = document.createElement("canvas");
          c.width = 900;
          c.height = 800;
          const g = c.getContext("2d");
          g.fillStyle = color;
          g.fillRect(0, 0, c.width, c.height);
          return c.toDataURL(type).split(",")[1];
        },
        [color, type],
      );
      return { name, mimeType: type, buffer: Buffer.from(raw, "base64") };
    }
    async function pixel(file = null, x = 450, y = 400) {
      return p.evaluate(
        async ([url, x, y]) => {
          let c = document.querySelector("#dx-screen");
          if (url) {
            const img = new Image();
            img.src = url;
            await img.decode();
            c = document.createElement("canvas");
            c.width = img.width;
            c.height = img.height;
            c.getContext("2d").drawImage(img, 0, 0);
          }
          return [...c.getContext("2d").getImageData(x, y, 1, 1).data];
        },
        [file ? "data:image/png;base64," + file.toString("base64") : null, x, y],
      );
    }
    const red = await fixture("#ff0000", "red.png"),
      blue = await fixture("#0000ff", "blue.png"),
      webp = await fixture("#00ff00", "green.webp", "image/webp");
    const send = async (type, file) => {
      await p.evaluate(
        ([type, data, name, mime]) => {
          const dt = new DataTransfer();
          dt.items.add(new File([Uint8Array.from(atob(data), (s) => s.charCodeAt(0))], name, { type: mime }));
          const event =
            type === "paste"
              ? new ClipboardEvent(type, { clipboardData: dt, bubbles: true })
              : new DragEvent(type, { dataTransfer: dt, bubbles: true });
          document.querySelector("#dx-screen").dispatchEvent(event);
        },
        [type, file.buffer.toString("base64"), file.name, file.mimeType],
      );
      await wait();
    };
    await click("clear");
    await choose("open", [red]);
    assert.deepEqual(await pixel(), [255, 0, 0, 255]);
    await choose("open", [red]);
    assert.equal(await q("name0").innerText(), "red.png");
    await send("drop", blue);
    assert.deepEqual(await pixel(), [255, 0, 255, 255]);
    await send("paste", webp);
    assert.equal(await q("name1").textContent(), "green.webp");
    await choose("open", [red, blue]);
    await choose("add", [{ ...blue, buffer: Buffer.from("broken") }]);
    assert.match(await p.locator("#lm-status").innerText(), /Cannot decode/);
    assert.deepEqual(await pixel(), [255, 0, 255, 255]);
    await click("swap");
    assert.equal(await q("name0").textContent(), "blue.png");
    await click("undo");
    await click("brush");
    await q("screen").click();
    await wait();
    assert.deepEqual(await pixel(), [255, 0, 0, 255]);
    await click("undo");
    await wait();
    assert.deepEqual(await pixel(), [255, 0, 255, 255]);
    await click("redo");
    await click("export");
    const mask = await save("maskFile");
    assert.deepEqual(await pixel(mask), [0, 0, 0, 255]);
    assert.deepEqual(await pixel(mask, 5, 5), [255, 255, 255, 255]);
    await click("reset");
    await cmd("pane", "paint");
    await select("mask", "left");
    await cmd("pane", "blend");
    for (const v of await q("mode")
      .locator("option")
      .evaluateAll((list) => list.map((o) => o.value))) {
      await select("mode", v);
      await p.waitForTimeout(80);
      assert.equal(
        await p.evaluate((v) => {
          const c = document.createElement("canvas").getContext("2d");
          c.globalCompositeOperation = v;
          return c.globalCompositeOperation;
        }, v),
        v,
      );
    }
    await select("mode", "screen");
    await value("opacity", 70);
    await click("export");
    const result = await save();
    for (const y of [5, 400, 511, 512, 780])
      for (const x of [5, 400, 870]) {
        assert.deepEqual(await pixel(result, x, y), await pixel(null, x, y));
      }
    for (const format of ["jpeg", "webp"]) {
      await select("format", format);
      const file = await save();
      assert.equal(
        format === "jpeg" ? file.readUInt16BE(0) : file.toString("ascii", 8, 12),
        format === "jpeg" ? 0xffd8 : "WEBP",
      );
    }
    console.log(
      "Picker, reselect, paste, drop, corrupt input, brush, swap, history, all modes, mask and 3 formats passed",
    );
    if (temp) {
      const photos = fs
        .readdirSync(temp)
        .filter((f) => /^eso-.*\.jpg$/.test(f))
        .map((f) => path.join(temp, f));
      for (let i = 0; i < photos.length; i += 2) {
        const pair = [photos[i], photos[(i + 1) % photos.length]];
        await choose("open", pair);
        for (let j = 0; j < 2; j++) assert.equal(await q("name" + j).textContent(), path.basename(pair[j]));
        if (i < 4) {
          await click("export");
          assert.ok((await save()).length > 2000);
        }
      }
      console.log(photos.length, "extra photos opened");
    }
    if (process.env.MO_SITE) {
      await load(site);
      await p.evaluate(() => {
        window.PZCCloudSave = {
          save: (files) => {
            window.saved = files[0].blob.size;
          },
        };
        window.createImageBitmap = undefined;
      });
      await choose("open", [
        { ...red, mimeType: "" },
        { ...blue, mimeType: "" },
      ]);
      assert.deepEqual(await pixel(), [255, 0, 255, 255]);
      await click("export");
      await click("cloud");
      await wait();
      assert.ok(await p.evaluate(() => window.saved > 1000));
    }
    for (const width of [1440, 1100, 900, 390, 320]) {
      await p.setViewportSize({ width, height: 900 });
      for (const tab of ["blend", "place", "paint", "save"]) {
        await cmd("pane", tab);
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          width + " " + tab,
        );
      }
    }
    assert.deepEqual(errors, []);
    console.log("Five widths passed");
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
