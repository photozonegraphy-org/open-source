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

    const q = (id) => p.locator("#pn-" + id),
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
      await ready(/regions/);
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(240);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "paint.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#pn-center,#pn-work,#pn-controls,#pn-stage,#pn-tabs"),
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

      const done = () => p.waitForFunction(() => !document.querySelector("#pn-save").disabled);
      const result = async () => {
        await done();
        await p.waitForTimeout(120);
        assert(
          await q("board").evaluate((b) => {
            if (b.width < 120 || b.height < 120) return false;
            const a = b.getContext("2d").getImageData(0, 0, b.width, b.height).data;
            let hi = 0,
              lo = 255;
            for (let i = 0; i < a.length; i += 64) {
              hi = Math.max(hi, a[i]);
              lo = Math.min(lo, a[i]);
            }
            return hi - lo > 40;
          }),
        );
      };
      await result();
      const n = parseInt(await value("state"));
      assert(n > 10);
      await p.locator('[data-view="sheet"]').click();
      await p.waitForTimeout(160);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "paint-sheet.png") });
      await click("toneTab");
      await click("assist");
      await q("board").click();
      assert.equal(parseInt(await value("stat")), 1);
      await click("undo");
      assert.equal(parseInt(await value("stat")), 0);
      await click("redo");
      assert.equal(parseInt(await value("stat")), 1);
      await click("erase");
      await q("board").click();
      assert.equal(parseInt(await value("stat")), 0);
      await q("presets").locator("button").first().click();
      await click("find");
      await click("fill");
      assert(parseInt(await value("stat")) > 0);
      await click("fit");
      await q("color").evaluate((el) => {
        el.value = "#ea1324";
        for (const name of ["input", "change"]) el.dispatchEvent(new Event(name));
      });
      assert.match(await value("summary"), /EA1324/);
      await click("exportTab");
      await q("kind").selectOption("sheet");
      const csv = (await save("csv")).toString().trim().split("\r\n").slice(1);
      assert(csv[0].includes("#ea1324"));
      assert.equal(
        csv.reduce((n, l) => n + Number(l.split(",")[5]), 0),
        n,
      );
      const svg = (await save("svg")).toString();
      assert.equal(svg.split("<path ").length - 1, n);
      assert.equal(svg.split("<text ").length - 1, n);
      const counts = await p.evaluate((str) => {
        const xml = new DOMParser().parseFromString(str, "image/svg+xml");
        if (xml.querySelector("parsererror")) throw Error("Bad XML");
        const c = document.createElement("canvas").getContext("2d");
        const paths = xml.querySelectorAll("path");
        const count = [];
        xml.querySelectorAll("text").forEach((item, i) => {
          const x = +item.getAttribute("x"),
            y = +item.getAttribute("y") - 0.34 * Number(item.getAttribute("font-size"));
          if (!c.isPointInPath(new Path2D(paths[i].getAttribute("d")), x, y, "evenodd"))
            throw Error("Label outside region " + i);
          const j = Number(item.textContent) - 1;
          count[j] = (count[j] || 0) + 1;
        });
        return count;
      }, svg);
      assert.deepEqual(
        counts,
        csv.map((l) => Number(l.split(",")[5])),
      );
      const offline = await save("html");
      const off = await b.newPage();
      await off.context().setOffline(true);
      off.on("pageerror", (e) => errors.push(e.message));
      await off.setContent(offline.toString());
      assert.equal(await off.locator("path").count(), n);
      const before = parseInt(await off.innerText("#count"));
      assert(before > 0);
      await off.check("#assist");
      await off.locator('path[data-filled="0"]').first().dispatchEvent("click");
      assert.equal(parseInt(await off.innerText("#count")), before + 1);
      const [saved] = await Promise.all([off.waitForEvent("download"), off.click("#save")]);
      const copy = fs.readFileSync(await saved.path(), "utf8");
      await off.goto("about:blank");
      await off.setContent(copy);
      assert.equal(parseInt(await off.innerText("#count")), before + 1);
      await off.close();
      await q("kind").selectOption("paint");
      await q("res").selectOption("1600");
      const png = await save("png");
      assert.equal(png.readUInt32BE(16), 1600);
      await click("typeTab");
      await click("reset");
      await result();
      const pdf = await save("save");
      assert.equal(pdf.slice(0, 4).toString(), "%PDF");
      if (temp && location === url) fs.writeFileSync(path.join(temp, "kit.pdf"), pdf);
      await click("fine");
      await slider("colors", 24);
      await slider("detail", 240);
      await result();
      await click("exportTab");
      await q("paper").selectOption("Letter");
      const letter = await save("pdf");
      if (temp && location === url) fs.writeFileSync(path.join(temp, "kit-letter.pdf"), letter);
      await click("typeTab");
      await click("easy");
      await result();
      for (const f of [...real, process.env.PO_PORTRAIT].filter(Boolean)) {
        await upload("open", f);
        await q("name")
          .filter({ hasText: path.parse(f).name })
          .waitFor();
        await result();
      }
      if (temp && location === url && process.env.PO_PORTRAIT) {
        await click("exportTab");
        await q("paper").selectOption("A3");
        const portraitKit = await save("pdf");
        fs.writeFileSync(path.join(temp, "kit-portrait.pdf"), portraitKit);
      }
      await upload("open", real[1]);
      await q("name")
        .filter({ hasText: /butterfly/ })
        .waitFor();
      await result();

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

      await result();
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
