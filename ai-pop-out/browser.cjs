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
    p.setDefaultTimeout(8000);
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

    const q = (id) => p.locator("#po-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        const [d] = await Promise.all([p.waitForEvent("download", { timeout: 45000 }), click(id)]);
        return fs.readFileSync(await d.path());
      };
    let modelRequests = 0;
    p.on("request", (r) => {
      if (/\.onnx|\.wasm($|\?)/.test(r.url())) modelRequests++;
    });
    p.on("dialog", (d) => d.accept());

    async function check(location) {
      await p.setViewportSize({ width: 1530, height: 1060 });
      const prior = modelRequests;
      await p.goto(location);

      const ready = async (text) => q("state").filter({ hasText: text }).waitFor({ timeout: 25000 });
      await ready("Example · U²-NetP");
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(240);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "popout.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#po-center,#po-work,#po-controls,#po-stage,#po-tabs"),
            ]
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.id || el.tagName),
          ),
          [],
          String(width),
        );
      }

      assert.equal(modelRequests, prior);
      const upload = async (id, files) => {
        const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
        await chooser.setFiles(files);
      };
      const slider = async (k, v) =>
        q(k).evaluate((e, v) => {
          e.value = v;
          e.dispatchEvent(new Event("input", { bubbles: true }));
        }, v);

      const real = [
        "sensor-dust-remover/assets/arch.jpg",
        "focus-stacking/assets/butterfly.jpg",
        "lens-correction/assets/station.jpg",
      ].map((f) => path.resolve(dir, "..", f));
      const wait = async (re) => {
        await q("job").waitFor({ state: "hidden", timeout: 145000 });
        assert.match(await value("state"), re, await value("status"));
      };
      const show = (key) =>
        q("views")
          .locator('[data-view="' + key + '"]')
          .click();
      const readBoard = () =>
        q("board").evaluate(async (c) => {
          await new Promise((r) => requestAnimationFrame(r));
          return c.toDataURL("image/jpeg", 0.6);
        });
      const drag = async (a, b) => {
        await q("board").scrollIntoViewIfNeeded();
        const r = await q("board").boundingBox();
        await p.mouse.move(r.x + r.width * a, r.y + r.height * 0.5);
        await p.mouse.down();
        await p.mouse.move(r.x + r.width * b, r.y + r.height * 0.5, { steps: 5 });
        await p.mouse.up();
      };
      for (const [preset, shape] of Object.entries({
        Instant: "instant",
        Orbit: "ellipse",
        Arch: "arch",
        Cinema: "rect",
        Prism: "hex",
        Portal: "perspective",
        Clear: "round",
        Gallery: "round",
      })) {
        await q("presets").getByText(preset, { exact: true }).click();
        assert.equal(await q("shape").inputValue(), shape);
      }
      const plain = await readBoard();
      await q("direction").selectOption("left");
      assert.notEqual(await readBoard(), plain);
      await q("direction").selectOption("all");
      await click("fit");
      assert.notEqual(await readBoard(), plain);
      await click("reset");
      assert.equal(await readBoard(), plain);
      await q("drag").selectOption("move");
      await drag(0.32, 0.58);
      assert.notEqual(await readBoard(), plain);
      await click("undo");
      assert.equal(await readBoard(), plain);
      await q("drag").selectOption("frame");
      const start = await readBoard();
      await drag(0.6, 0.23);
      const moved = await readBoard();
      assert.notEqual(start, moved);
      await click("undo");
      assert.equal(await readBoard(), start);
      await click("redo");
      assert.equal(await readBoard(), moved);
      await click("reset");
      await click("sceneTab");
      await slider("saturation", 0);
      await slider("dim", 30);
      await click("exportTab");
      await q("res").selectOption("800");
      const layers = {};
      for (const n of ["save", "cutout", "frameOnly", "background", "saveMask"]) {
        const bytes = await save(n);
        assert.equal(bytes.slice(1, 4).toString(), "PNG");
        if (temp) fs.writeFileSync(path.join(temp, "popout-" + n + ".png"), bytes);
        layers[n] = bytes.toString("base64");
      }
      const check = await p.evaluate(async (layers) => {
        const load = async (k) => {
          const img = new Image();
          img.src = "data:image/png;base64," + layers[k];
          await img.decode();
          return img;
        };
        const canvas = document.createElement("canvas");
        canvas.width = 800;
        canvas.height = 530;
        const g = canvas.getContext("2d", { willReadFrequently: true });
        async function stack(keys) {
          g.clearRect(0, 0, 800, 530);
          for (const key of keys) {
            const im = await load(key);
            if (im.width !== 800 || im.height !== 530) throw Error("Layer dimensions");
            g.drawImage(im, 0, 0);
          }
          return g.getImageData(0, 0, 800, 530).data;
        }
        const ref = await stack(["save"]),
          out = await stack(["background", "frameOnly", "cutout"]);
        let maxAlpha = 0,
          sum = 0,
          area = 0;
        for (let i = 0; i < out.length; i += 4) {
          maxAlpha = Math.max(maxAlpha, Math.abs(ref[i + 3] - out[i + 3]));
          area += ref[i + 3] > 0;
          for (let j = 0; j < 3; j++)
            sum += Math.abs(ref[i + j] * ref[i + 3] - out[i + j] * out[i + 3]) / 255;
        }
        return { maxAlpha, area, error: sum / out.length };
      }, layers);
      console.log("Reassembled PNGs", check);
      assert(check.area === 424000 && check.maxAlpha < 4 && check.error < 1);
      await click("sceneTab");
      await q("ratio").selectOption("1:1");
      await upload("upload", real[2]);
      await q("status").filter({ hasText: "Backdrop loaded" }).waitFor();
      await click("exportTab");
      assert.equal(await value("size"), "800 × 800 px");
      await q("format").selectOption("jpeg");
      const jpg = await save("save");
      assert.equal(jpg[0], 255);
      if (temp) fs.writeFileSync(path.join(temp, "popout-station.jpg"), jpg);
      await q("format").selectOption("png");
      await q("res").selectOption("0");
      await upload("open", real[1]);
      await ready(/isolate a subject/);
      assert(await q("cutout").isDisabled());

      await click("maskRun");
      await wait(/U²-NetP/);
      await show("split");
      await slider("split", 12);
      await show("original");
      await show("edit");
      await click("exportTab");
      const matte = await save("saveMask");
      if (temp) fs.writeFileSync(path.join(temp, "popout-butterfly.png"), await save("save"));
      await click("cutTab");
      await click("clean");
      assert.equal(await q("edge").inputValue(), "-6");
      await click("soft");
      assert.equal(await q("edge").inputValue(), "0");
      await click("erase");
      await drag(0.17, 0.87);
      await click("finish");
      await click("exportTab");
      assert(!(await save("saveMask")).equals(matte));
      await click("cutTab");
      await click("clearMask");
      assert(await q("cutout").isDisabled());
      await upload("import", { name: "alpha.png", mimeType: "image/png", buffer: matte });
      await ready("Imported mask");
      await click("exportTab");
      assert((await save("saveMask")).equals(matte));

      await upload("open", { name: "invalid.jpg", mimeType: "image/jpeg", buffer: Buffer.from("bad") });
      await q("status")
        .filter({ hasText: /Choose a JPEG/ })
        .waitFor();
      assert.match(await value("name"), /butterfly/);
      const send = async (type, format) =>
        p.evaluate(
          async ([type, format]) => {
            const dt = new DataTransfer(),
              c = document.createElement("canvas");
            c.width = 900;
            c.height = 480;
            const ctx = c.getContext("2d");
            ctx.fillStyle = "#858585";
            ctx.fillRect(100, 0, 800, 480);
            dt.items.add(
              new File([await new Promise((r) => c.toBlob(r, "image/" + format))], type + "." + format, {
                type: "image/" + format,
              }),
            );
            document.dispatchEvent(
              type === "paste"
                ? new ClipboardEvent(type, { clipboardData: dt })
                : new DragEvent(type, { dataTransfer: dt }),
            );
          },
          [type, format],
        );
      await send("paste", "webp");
      await q("name").filter({ hasText: /paste/ }).waitFor();
      await send("drop", "png");
      await q("name").filter({ hasText: /drop/ }).waitFor();
      await ready("Original transparency");
      await click("sceneTab");
      await q("back").selectOption("transparent");
      await click("exportTab");
      await q("format").selectOption("webp");
      assert.equal((await save("save")).slice(8, 12).toString(), "WEBP");
      await p.evaluate(() => {
        document.querySelector("#po-save").click();
        document.querySelector("#po-cancel").click();
      });
      await q("status")
        .filter({ hasText: /Cancelled/ })
        .waitFor();
      if (location === site) {
        await p.evaluate(
          () => (window.PZCCloudSave = { save: async (f) => (window.saved = f.map((a) => a.blob.type)) }),
        );
        await click("cloud");
        await p.waitForFunction(() => window.saved);
        assert.deepEqual(await p.evaluate(() => window.saved), ["image/webp"]);
      } else assert(await q("cloud").isHidden());
      await upload("open", real[0]);
      await ready(/isolate a subject/);
      await p.evaluate(() => {
        document.querySelector("#po-maskRun").click();
        document.querySelector("#po-cancel").click();
      });
      await q("status")
        .filter({ hasText: /Cancelled/ })
        .waitFor();
      await click("paint");
      await drag(0.4, 0.7);
      await click("finish");
      assert(await q("save").isEnabled());
      if (location === url) {
        const portrait = process.env.PO_PORTRAIT;
        if (portrait) {
          await upload("open", portrait);
          await ready(/isolate a subject/);
          await click("cutTab");
          await q("maskModel").selectOption("portrait");
          await click("maskRun");
          await wait(/MODNet/);
          assert.equal(await q("direction").inputValue(), "top");
          const portraitResult = await readBoard();
          await click("undo");
          assert.notEqual(await readBoard(), portraitResult);
          await click("redo");
          assert.equal(await readBoard(), portraitResult);
          await click("exportTab");
          assert((await save("saveMask")).length > 1000);
          console.log("Portrait model passed");
        }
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
