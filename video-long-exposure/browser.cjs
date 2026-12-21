const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.PO_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  const url = origin + slug + "/";
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [];
    p.setDefaultTimeout(15000);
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

    const q = (id) => p.locator("#le-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        console.log("Testing", id);
        const [d] = await Promise.all([
          p.waitForEvent("download", { timeout: 20000 }).catch(async (e) => {
            throw Error(e.message + " " + (await value("status")));
          }),
          click(id),
        ]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());
    async function check(location) {
      await p.setViewportSize({ width: 1440, height: 1230 });
      await p.goto(location);

      const ready = async () =>
        p.waitForFunction(() => !document.querySelector("#le-download").disabled, null, { timeout: 35000 });
      await ready();
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "exposure.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1440]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#le-left,#le-work,#le-tools,#le-stage,#le-tabs"),
            ]
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.id || el.tagName),
          ),
          [],
          String(width),
        );
      }
      const upload = async (id, files) => {
        const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
        await chooser.setFiles(files);
      };
      const slider = async (k, v) =>
        q(k).evaluate((e, v) => {
          e.value = v;
          e.dispatchEvent(new Event("input", { bubbles: true }));
        }, v);

      const png = async (w, h) => {
        const buf = await save("download");
        assert.equal(buf.readUInt32BE(16), w);
        assert.equal(buf.readUInt32BE(20), h);
        return buf;
      };
      const sample = async (buf) =>
        p.evaluate(async (raw) => {
          const im = new Image();
          im.src = "data:image/png;base64," + raw;
          await im.decode();
          const c = document.createElement("canvas");
          c.width = c.height = 1;
          const ctx = c.getContext("2d");
          ctx.drawImage(im, 0, 0);
          return Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3);
        }, buf.toString("base64"));
      const preview = () => q("board").evaluate((c) => c.toDataURL());
      assert.equal(await value("state"), "72 / 72 frames");
      assert.equal(await q("cloud").isVisible(), location === site);
      const orig = await preview();
      await click("source");
      const still = await preview();
      assert.notEqual(still, orig);
      await click("result");
      await slider("amount", 0);
      assert.equal(await preview(), still);
      await slider("amount", 100);
      assert.equal(await preview(), orig);
      await click("split");
      await slider("wipe", 100);
      assert.equal(await preview(), still);
      const a = await png(1152, 648);
      await click("result");
      assert(a.equals(await png(1152, 648)));
      await click("freeze");
      const box = await q("board").boundingBox();
      await p.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.3);
      await p.mouse.down();
      await p.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.96);
      await p.mouse.up();
      assert(await q("feather").isVisible());
      assert.notEqual(await preview(), orig);
      await click("unfreeze");
      assert.equal(await preview(), orig);
      await click("watch");
      await q("movie").evaluate(async (v) => {
        v.currentTime = 1;
        await new Promise((r) => (v.onseeked = r));
      });
      await click("in");
      assert.equal(await q("startN").inputValue(), "25");
      await click("result");
      await slider("stop", 64);
      await q("limit").selectOption("8");
      await q("ref").selectOption("middle");
      await ready();
      assert.equal(await value("state"), "8 / 40 frames");
      await q("start").evaluate((el) => {
        for (const v of [14, 17, 50, 24, 43]) {
          el.value = v;
          el.dispatchEvent(new Event("input"));
        }
      });
      await ready();
      assert.equal(await value("state"), "8 / 22 frames");
      await q("mode").selectOption("linear");
      await q("cancel").evaluate((b) => b.click());
      assert(await q("download").isDisabled());
      await click("retry");
      await ready();
      await click("reset");
      await ready();
      assert.equal(await preview(), orig);
      await q("size").selectOption("720");
      await png(720, 405);
      await q("format").selectOption("jpeg");
      await slider("quality", 98);
      assert.equal((await save("download")).readUInt16BE(), 0xffd8);
      await q("format").selectOption("webp");
      assert.equal((await save("download")).subarray(8, 12).toString(), "WEBP");
      await q("format").selectOption("png");
      if (location === site) {
        await p.evaluate(
          () =>
            (window.PZCCloudSave = {
              save: async ([{ name, blob }]) => (window.testSave = [name, blob.size]),
            }),
        );
        await click("cloud");
        await p.waitForFunction(() => window.testSave);
        assert((await p.evaluate(() => window.testSave))[0].endsWith("light-1-72.png"));
      }
      await upload("open", { name: "broken.mp4", mimeType: "video/mp4", buffer: Buffer.from("bad video") });
      await q("status").filter({ hasText: "Try another" }).waitFor();
      assert(await q("download").isDisabled());
      if (temp) {
        await upload("open", path.join(temp, "upright.mp4"));
        await ready();
        for (const [mode, rgb] of [
          ["light", [255, 255, 0]],
          ["dark", [0, 0, 255]],
          ["max", [255, 255, 255]],
          ["mean", [127, 127, 127]],
          ["linear", [188, 188, 188]],
        ]) {
          await q("mode").selectOption(mode);
          await ready();
          const color = await sample(await png(360, 640));
          assert(
            color.every((n, i) => Math.abs(n - rgb[i]) <= 8),
            mode + " " + color,
          );
        }
        const data = fs.readFileSync(path.join(temp, "upright.webm")).toString("base64");
        await p.evaluate((s) => {
          const dt = new DataTransfer();
          dt.items.add(
            new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], "drop.webm", { type: "video/webm" }),
          );
          document.dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
        }, data);
        await ready();
        assert.equal(await value("name"), "drop.webm");
        await png(360, 640);
        await q("file").evaluate((el) =>
          el.addEventListener(
            "change",
            () => {
              window.testFile = el.files[0];
            },
            { capture: true, once: true },
          ),
        );
        await upload("open", path.join(temp, "vfr4k.webm"));
        await q("name").filter({ hasText: "vfr4k.webm" }).waitFor();
        await ready();
        assert.equal(await value("state"), "6 / 6 frames");
        await q("mode").selectOption("mean");
        await ready();
        const weighted = await sample(await png(3840, 2160));
        // Use the actual compressed colors. VP8 can shift the RGB values of synthetic primaries.
        const expected = await p.evaluate(async () => {
          const M = ExposureMedia;
          const input = new M.Input({ source: new M.BlobSource(window.testFile), formats: M.ALL_FORMATS });
          const sink = new M.VideoSampleSink(await input.getPrimaryVideoTrack());
          const c = document.createElement("canvas");
          c.width = 3840;
          c.height = 2160;
          const g = c.getContext("2d", { alpha: false, willReadFrequently: true });
          const durations = [125, 250, 100, 400, 125, 50],
            sum = [0, 0, 0];
          let i = 0;
          for await (const frame of sink.samples()) {
            frame.draw(g, 0, 0);
            frame.close();
            const rgba = g.getImageData(0, 0, 1, 1).data;
            for (let j = 0; j < 3; j++) sum[j] += (rgba[j] * durations[i]) / 1050;
            i++;
          }
          input.dispose();
          return sum;
        });
        console.log("4K weighted RGB", weighted, "expected", expected.map(Math.round));
        assert(
          weighted.every((v, i) => Math.abs(v - expected[i]) < 1),
          "4K weighted " + weighted,
        );
        await click("clear");
        assert(await q("download").isDisabled());
      }
      console.log(location, "passed", b.version());
    }
    await check(url);
    if (process.env.PO_SITE) await check(site);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
