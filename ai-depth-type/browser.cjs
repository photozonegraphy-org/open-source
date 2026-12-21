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
  // Stream the large local weight file over loopback. Inlining it as a
  // base64 DevTools response can exceed the browser protocol message limit.
  const http = require("node:http");
  const modelServer = http.createServer((req, res) => {
    if (req.url !== "/depth-map-generator/vendor/full.onnx") {
      res.writeHead(404);
      res.end();
      return;
    }
    const model = path.join(dir, "../depth-map-generator/vendor/full.onnx");
    res.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Content-Length": fs.statSync(model).size,
    });
    fs.createReadStream(model).pipe(res);
  });
  await new Promise((ok, fail) => modelServer.once("error", fail).listen(0, "127.0.0.1", ok));
  const localModel =
    "http://127.0.0.1:" + modelServer.address().port + "/depth-map-generator/vendor/full.onnx";
  const localOrigin = new URL(localModel).origin + "/";
  const url = localOrigin + slug + "/";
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
      if (u.href === localModel) return r.continue();
      if (u.href.startsWith(origin) || u.href.startsWith(localOrigin)) {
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

    const q = (id) => p.locator("#dt-" + id),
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
      await ready("Example · AI depth");
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(240);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "type.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#dt-center,#dt-work,#dt-controls,#dt-stage,#dt-tabs"),
            ]
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.id || el.tagName),
          ),
          [],
          String(width),
        );
      }

      assert.equal(modelRequests, prior);
      const mock = await save("save");
      await click("typeTab");
      for (const f of await q("font").locator("option").allTextContents()) {
        await q("font").selectOption(f);
        await p.evaluate(() => document.fonts.ready);
      }
      assert.equal(
        await p.evaluate(
          () =>
            Array.from(document.fonts).filter((f) => f.family.includes("PZ ") && f.status === "loaded")
              .length,
        ),
        21,
      );
      await q("font").selectOption("Anton");
      assert.equal(mock[0], 255);
      if (temp) fs.writeFileSync(path.join(temp, "poster.jpg"), mock);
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
      await upload("open", real[1]);
      await ready("2D text");
      const wait = async (re) => {
        await q("job").waitFor({ state: "hidden", timeout: 145000 });
        assert.match(await value("state"), re, await value("status"));
      };
      await click("aiTab");
      await q("detail").selectOption("294");
      await click("depthRun");
      await wait(/V2 Quick/);
      await click("aiTab");
      await click("maskRun");
      await wait(/U²-NetP/);
      await click("exportTab");
      const depth = await save("saveDepth"),
        mask = await save("saveMask");
      if (temp) {
        fs.writeFileSync(path.join(temp, "type-depth.png"), depth);
        fs.writeFileSync(path.join(temp, "type-mask.png"), mask);
      }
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
      await show("depth");
      const z = await readBoard();
      assert((await save("saveDepth")).equals(depth));
      await show("mask");
      assert((await save("saveMask")).equals(mask));
      await show("depth");
      assert.equal(await readBoard(), z);

      await show("mask");
      assert.notEqual(z, await readBoard());
      await show("split");
      await slider("split", 15);
      await show("edit");
      await click("typeTab");
      await q("text").fill("BLOOM");
      await click("duplicate");
      await click("lower");
      await click("raise");
      await click("remove");
      assert.equal(await q("text").inputValue(), "BLOOM");
      await q("position").selectOption("front");
      const full = await readBoard();
      await slider("size", 10);
      assert.notEqual(await readBoard(), full);
      await slider("size", 25);
      assert.equal(await readBoard(), full);
      const plain = await readBoard();
      await q("position").selectOption("behind");
      assert.notEqual(plain, await readBoard());
      await q("position").selectOption("inside");
      assert.notEqual(plain, await readBoard());
      await q("position").selectOption("behind");
      const start = await readBoard();
      await drag(0.14, 0.68);
      const moved = await readBoard();
      assert.notEqual(moved, start);
      await click("undo");
      assert.equal(await readBoard(), start);
      await click("redo");
      assert.equal(await readBoard(), moved);
      await click("toneTab");

      await click("erase");
      await slider("brush", 12);
      await drag(0.2, 0.9);
      await click("finish");
      await click("exportTab");
      assert(!(await save("saveMask")).equals(mask));
      await q("format").selectOption("png");
      const result = await save("save");
      assert.equal(result.slice(1, 4).toString(), "PNG");
      if (temp) fs.writeFileSync(path.join(temp, "butterfly-type.png"), result);
      await click("toneTab");
      await click("clearMask");
      assert(await q("saveMask").isDisabled());
      await click("undo");
      assert(await q("saveMask").isEnabled());
      await click("aiTab");
      await upload("import", { name: "depth.png", mimeType: "image/png", buffer: depth });
      await ready(/Imported/);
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
      await click("reset");
      await click("toneTab");
      await click("paint");
      await slider("brush", 10);
      await drag(0.3, 0.7);
      await click("finish");
      await click("typeTab");
      await q("text").fill("TEST");
      await click("centerText");

      await click("exportTab");
      await show("original");
      const file = await save("save");
      const px = await p.evaluate(async (bytes) => {
        const im = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/png" }));
        const c = document.createElement("canvas");
        c.width = im.width;
        c.height = im.height;
        const g = c.getContext("2d");
        g.drawImage(im, 0, 0);
        return [
          c.width,
          c.height,
          ...[
            [0, 0],
            [450, 240],
            [455, 40],
          ].map(([x, y]) => Array.from(g.getImageData(x, y, 1, 1).data)),
        ];
      }, Array.from(file));
      assert.deepEqual(px.slice(0, 2), [900, 480]);
      assert.equal(px[2][3], 0);
      assert.equal(px[3][0], 133);
      const overlay = async () =>
        p.evaluate(
          async (bytes) => {
            const im = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/png" }));
            const c = document.createElement("canvas");
            c.width = im.width;
            c.height = im.height;
            const g = c.getContext("2d");
            g.drawImage(im, 0, 0);
            const data = g.getImageData(0, 0, c.width, c.height).data;
            let count = 0;
            for (let j = 3; j < data.length; j += 4) count += data[j] > 127;
            return count;
          },
          Array.from(await save("overlay")),
        );
      const masked = await overlay();
      await click("typeTab");
      await q("position").selectOption("front");
      await click("exportTab");
      const uncovered = await overlay();
      assert(uncovered > masked + 500, [uncovered, masked]);
      await click("typeTab");
      await q("position").selectOption("inside");
      await click("exportTab");
      const inside = await overlay();
      assert(inside > 500 && Math.abs(masked + inside - uncovered) < uncovered * 0.08, [
        inside,
        masked,
        uncovered,
      ]);
      console.log("Visible lettering pixels", { inside, masked, uncovered });

      await q("format").selectOption("webp");
      assert.equal((await save("save")).slice(8, 12).toString(), "WEBP");
      await p.evaluate(() => {
        document.querySelector("#dt-save").click();
        document.querySelector("#dt-cancel").click();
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
      await q("name").filter({ hasText: /arch/ }).waitFor();
      await p.evaluate(() => {
        document.querySelector("#dt-depthRun").click();
        document.querySelector("#dt-cancel").click();
      });
      await q("status")
        .filter({ hasText: /Cancelled/ })
        .waitFor();
      if (location === url) {
        await click("aiTab");
        await q("model").selectOption("full");
        await q("mirror").check();
        await click("depthRun");
        await wait(/V2 Float/);
        const portrait = process.env.PO_PORTRAIT;
        if (portrait) {
          await upload("open", portrait);
          await ready(/2D text/);
          await click("aiTab");
          await q("maskModel").selectOption("portrait");
          await click("maskRun");
          await wait(/MODNet/);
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
    modelServer.close();
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
