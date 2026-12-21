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

    const q = (id) => p.locator("#sa-" + id),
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
      await ready(/lines ·/);
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(240);
      const inspectBoard = async () => {
        await p.waitForFunction(() => {
          const b = document.querySelector("#sa-board");
          return b.width >= 250 && b.height === b.width;
        });
        const span = await q("board").evaluate((b) => {
          const ctx = b.getContext("2d");
          const a = ctx.getImageData(0, 0, b.width, b.height).data;
          let low = 255,
            high = 0;
          for (let i = 0; i < a.length; i += 128) {
            low = Math.min(low, a[i]);
            high = Math.max(high, a[i]);
          }
          return high - low;
        });
        assert(span > 60);
      };
      await inspectBoard();
      assert(await q("tonePane").isHidden());
      assert(await q("exportPane").isHidden());

      if (temp && location === url) await p.screenshot({ path: path.join(temp, "string.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#sa-center,#sa-work,#sa-controls,#sa-stage,#sa-tabs"),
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

      const done = () => p.waitForFunction(() => !document.querySelector("#sa-save").disabled);
      await done();
      const n = Number((await value("state")).split(" ")[0].replace(",", ""));
      assert(n > 100 && n <= 3500);
      await click("exportTab");
      await click("start");
      assert.match(await value("move"), /Pin 1 → /);
      await click("next");
      assert.equal(await q("step").inputValue(), "1");
      await click("back");
      await click("read");
      await p.waitForFunction(() => Number(document.querySelector("#sa-step").value) > 5);
      await click("read");
      await click("end");
      await click("plus");
      await p.waitForFunction(() => parseFloat(document.querySelector("#sa-level").textContent) > 1);
      await click("fit");
      await p.locator('[data-view="split"]').click();
      await slider("split", 31);
      const svg = (await save("save")).toString();
      assert.equal(svg.split("<path ").length - 1, n);
      assert(!svg.includes("<image"));
      const steps = (await save("csv")).toString().split("\r\n").slice(1);
      assert.equal(steps.length, n);
      let at = 1,
        m = 0;
      for (const l of steps) {
        const [, a, b, len] = l.split(",").map(Number);
        assert.equal(a, at);
        at = b;
        m += len / 1000;
      }
      assert(Math.abs(m - parseFloat(await value("size"))) < 0.1);
      const html = (await save("html")).toString();
      const off = await b.newPage();
      await off.context().setOffline(true);
      off.on("pageerror", (e) => errors.push(e.message));
      await off.setContent(html);
      assert.equal(await off.innerText("#move"), "Pin 1 → " + steps[0].split(",")[2]);
      await off.click("#next");
      assert.equal(await off.inputValue("#step"), "1");
      await off.fill("#step", String(n));
      await off.locator("#step").blur();
      assert.equal(await off.innerText("#move"), "Finish at pin " + at);
      await off.close();
      await slider("diameter", 550);
      await done();
      const sheet = (await save("template")).toString();
      assert(sheet.includes('width="590mm"'));
      assert.equal(sheet.split("<circle ").length - 1, 241);
      await q("res").selectOption("1024");
      const png = await save("png");
      assert.equal(png.readUInt32BE(16), 1024);
      if (temp && location === url) fs.writeFileSync(path.join(temp, "thread.png"), png);
      await click("typeTab");
      await slider("pins", 128);
      await slider("lines", 800);
      await slider("crop", 155);
      await slider("x", 80);
      await done();
      assert.match(await value("state"), /128 pins/);
      await click("undo");
      await done();
      assert.equal(await q("x").inputValue(), "50");
      await click("redo");
      await done();
      assert.equal(await q("x").inputValue(), "80");
      await click("toneTab");
      await click("invert");
      await done();
      await q("presets").getByText("Graphite").click();
      await done();
      await click("clear");
      await done();
      assert(!(await save("save")).toString().includes("<rect"));
      await click("reset");
      await done();
      for (const f of [...real, process.env.PO_PORTRAIT].filter(Boolean)) {
        await upload("open", f);
        await q("name")
          .filter({ hasText: path.parse(f).name })
          .waitFor();
        await done();
        await p.waitForTimeout(100);
        await inspectBoard();
      }
      await upload("open", real[1]);
      await q("name")
        .filter({ hasText: /butterfly/ })
        .waitFor();
      await done();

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
            ctx.fillRect(10, 100, 8, 8);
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

      await done();
      if (location === site) {
        await p.evaluate(
          () => (window.PZCCloudSave = { save: async (f) => (window.saved = f.map((a) => a.blob.type)) }),
        );
        await click("cloud");
        await p.waitForFunction(() => window.saved);
        assert.deepEqual(await p.evaluate(() => window.saved), ["image/png"]);
      } else assert(await q("cloud").isHidden());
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
