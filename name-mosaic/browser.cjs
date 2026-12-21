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

    const q = (id) => p.locator("#nm-" + id),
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
      await ready(/repetitions/);
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(240);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "mosaic.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#nm-center,#nm-work,#nm-controls,#nm-stage,#nm-tabs"),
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

      const done = () => p.waitForFunction(() => !document.querySelector("#nm-save").disabled);
      const name = async (v) => {
        await q("text").fill(v);
        await done();
      };
      await q("text").fill("  ");
      await ready(/Waiting/);
      assert(await q("save").isDisabled());
      await name("Alymo Laiba");
      await slider("rows", 180);
      await done();
      await ready("180 rows");
      await click("read");
      await p.waitForFunction(() => parseFloat(document.querySelector("#nm-level").textContent) > 1);
      const z = await value("level");
      await click("toneTab");
      await slider("exposure", 8);
      await done();
      assert.equal(await value("level"), z);
      await click("undo");
      await done();
      assert.equal(await q("exposure").inputValue(), "1");
      await click("redo");
      await done();
      assert.equal(await q("exposure").inputValue(), "8");
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "mosaic-zoom.png") });
      await q("board").press("ArrowRight");
      await click("fit");
      await q("board").hover();
      await p.mouse.wheel(0, -300);
      await p.waitForFunction(() => parseFloat(document.querySelector("#nm-level").textContent) > 1);
      await p.mouse.down();
      await p.mouse.move(570, 590, { steps: 3 });
      await p.mouse.up();
      await click("fit");
      await p.locator('[data-view="split"]').click();
      await slider("split", 32);
      await p.locator('[data-view="original"]').click();
      await p.locator('[data-view="art"]').click();
      await click("exportTab");
      await q("res").selectOption("2048");
      const svg = (await save("save")).toString();
      assert(!/<image|data:image/.test(svg));
      const count = Number((await value("state")).split(" ")[0].replaceAll(",", ""));
      assert.equal(svg.split(">Alymo Laiba</text>").length - 1, count);
      assert.match(svg, /data:font/);
      const raster = await save("png");
      assert.equal(raster.slice(1, 4).toString(), "PNG");
      assert.equal(raster.readUInt32BE(16), 2048);
      assert.equal((await save("webp")).slice(8, 12).toString(), "WEBP");
      const im = await p.evaluate(async (str) => {
        const i = new Image();
        i.src = URL.createObjectURL(new Blob([str], { type: "image/svg+xml" }));
        await i.decode();
        const c = document.createElement("canvas");
        c.width = 1024;
        c.height = 678;
        c.getContext("2d").drawImage(i, 0, 0, 1024, 678);
        URL.revokeObjectURL(i.src);
        return c.toDataURL().split(",")[1];
      }, svg);
      if (temp && location === url) {
        fs.writeFileSync(path.join(temp, "mosaic-raster.png"), raster);
        fs.writeFileSync(path.join(temp, "mosaic-svg.png"), Buffer.from(im, "base64"));
      }
      await click("typeTab");
      await name("A&B </script><b>Ren");
      await click("exportTab");
      const html = (await save("html")).toString();
      assert(!/data:image|<b>Ren/.test(html));
      const off = await b.newPage();
      await off.context().setOffline(true);
      off.on("pageerror", (e) => errors.push(e.message));
      off.on("request", (r) => {
        if (/^http/.test(r.url())) errors.push(r.url());
      });
      await off.setContent(html);
      await off.waitForFunction(() => document.getElementById("nm-level").textContent);
      await off.click("#nm-read");
      await off.waitForFunction(() => parseFloat(document.getElementById("nm-level").textContent) > 1);
      assert.equal(await off.evaluate(() => art.text), "A&B </script><b>Ren");
      await off.close();
      await click("typeTab");
      await name("A");
      await slider("rows", 360);
      await done();
      assert(parseInt((await value("state")).replaceAll(",", "")) > 70000);
      await slider("rows", 60);
      await done();
      await name("Istiak Ahmed");
      for (const opt of await q("font")
        .locator("option")
        .evaluateAll((els) => els.map((v) => v.value))) {
        await q("font").selectOption(opt);
        await done();
      }
      await q("font").selectOption("archivo-black");
      for (const [who, label] of [
        ["ইশতিয়াক", "Baloo"],
        ["علي", "Amiri"],
      ]) {
        await name(who);
        assert((await value("auto")).includes(label));
        assert((await save("save")).toString().includes(">" + who.normalize("NFC") + "</text>"));
      }
      await name("PhotoZone");
      for (const f of [...real, process.env.PO_PORTRAIT].filter(Boolean)) {
        await upload("open", f);
        await q("name")
          .filter({ hasText: path.parse(f).name })
          .waitFor();
        await done();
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
      await click("toneTab");
      await click("clear");
      await done();
      await click("exportTab");
      const alpha = await save("png");
      const coverage = await p.evaluate(async (s) => {
        const i = new Image();
        i.src = "data:image/png;base64," + s;
        await i.decode();
        const c = document.createElement("canvas");
        c.width = i.width;
        c.height = i.height;
        const ctx = c.getContext("2d");
        ctx.drawImage(i, 0, 0);
        const a = ctx.getImageData(0, 0, c.width, c.height).data;
        let ink = 0;
        for (let j = 3; j < a.length; j += 4) if (a[j] > 0) ink++;
        return ink / (a.length / 4);
      }, alpha.toString("base64"));
      assert(coverage > 0.05 && coverage < 0.85);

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
