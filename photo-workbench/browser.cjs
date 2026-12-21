const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.PO_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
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

    const q = (id) => p.locator("#pw-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        const [d] = await Promise.all([p.waitForEvent("download"), click(id)]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());

    async function check(location) {
      await p.setViewportSize({ width: 1530, height: 1060 });
      await p.goto(location);

      const wait = () =>
        p.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
        );
      const tool = async (id) => {
        await p.evaluate((id) => {
          const key = Workbench.tools[id].group;
          const btn = [...document.querySelectorAll(".pw-cat")].find((e) => e.firstChild.data === key);
          if (btn.getAttribute("aria-expanded") === "false") btn.click();
          document.querySelector('[data-tool="' + id + '"]').click();
        }, id);
        await wait();
      };
      await q("status")
        .filter({ hasText: /Example crop/ })
        .waitFor();
      await wait();
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "work.png") });
      for (const width of [320, 390, 768, 1001, 1150, 1340, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        await wait();
        const sizes = await p.evaluate(() =>
          [document.documentElement, ...document.querySelectorAll("#lm,#pw-grid,#pw-options,#pw-stage")].map(
            (e) => e.scrollWidth - e.clientWidth,
          ),
        );
        assert.ok(
          sizes.every((n) => n <= 1),
          width + " overflow " + sizes,
        );
      }
      const tested = await p.evaluate(() => {
        const w = 192,
          h = 128,
          src = StudioRender.make(w, h),
          c = src.getContext("2d");
        const g = c.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, "#6191bb");
        g.addColorStop(0.5, "#deb06a");
        g.addColorStop(1, "#19443c");
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        c.fillStyle = "#e69145";
        c.fillRect(12, 30, 28, 40);
        c.fillStyle = "#333";
        c.fillRect(75, 60, 96, 54);
        const mask = StudioRender.make(w, h);
        mask.getContext("2d").fillRect(50, 20, 71, 86);
        const d = c.getImageData(0, 0, w, h).data,
          fail = [];
        for (const id of Workbench.keys) {
          if (id === "compress") continue;
          const o = Workbench.create(id, w, h);
          if (id === "crop" || id === "resize") {
            o.w = 101;
            o.h = 98;
          }
          if (o.paths)
            o.paths = [
              [
                [0.1, 0.1],
                [0.8, 0.8],
              ],
            ];
          o.logo = src;
          o.mask = mask;
          try {
            const out = StudioRender.render(src, o, w, h);
            const image = out.getContext("2d").getImageData(0, 0, out.width, out.height).data;
            if (image.length === d.length && !image.some((v, i) => v !== d[i])) fail.push(id + " unchanged");
            if (!image.some((v, i) => i % 4 === 3 && v)) fail.push(id + " blank");
          } catch (e) {
            fail.push(id + " " + e.message);
          }
        }
        return [Workbench.keys.length, ...fail];
      });
      assert.deepEqual(tested, [100]);
      console.log("All 99 canvas operations changed test pixels");

      const panelErrors = await p.evaluate(() => {
        const failures = [];
        for (const def of Object.values(Workbench.tools)) {
          const header = [...document.querySelectorAll(".pw-cat")].find(
            (e) => e.firstChild.data === def.group,
          );
          if (header.getAttribute("aria-expanded") === "false") header.click();
          document.querySelector('[data-tool="' + def.id + '"]').click();
          if (document.getElementById("pw-heading").textContent !== def.title) failures.push(def.id);
          for (const field of Object.keys(def.controls))
            if (!document.getElementById("pw-v-" + field)) failures.push(def.id + "." + field);
        }
        return failures;
      });
      assert.deepEqual(panelErrors, []);
      await click("discard");
      await click("pan");
      assert.equal(await q("zoom").inputValue(), "2");
      await click("pan");
      await q("zoom").selectOption("1");

      const upload = async (f) => {
        const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
        await chooser.setFiles(f);
      };
      await upload(path.resolve(dir, "../focus-stacking/assets/butterfly.jpg"));
      await q("name").filter({ hasText: "butterfly.jpg" }).waitFor();
      await upload({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("x") });
      await q("status")
        .filter({ hasText: /Choose a still/ })
        .waitFor();
      assert.match(await value("name"), /butterfly/);
      await click("discard");
      async function draw() {
        await q("canvas").scrollIntoViewIfNeeded();
        const r = await q("canvas").boundingBox();
        await p.mouse.move(r.x + r.width * 0.12, r.y + r.height * 0.13);
        await p.mouse.down();
        await p.mouse.move(r.x + r.width * 0.8, r.y + r.height * 0.85, { steps: 5 });
        await p.mouse.up();
        await wait();
      }
      await draw();
      assert.ok(+(await q("v-w").inputValue()) < 1210);
      await q("ratio").selectOption("1:1");
      await click("apply");
      await wait();
      assert.equal(await value("dims"), "848 × 848 px");
      await tool("resize");
      await q("v-w").fill("640");
      await wait();
      assert.equal(await q("v-h").inputValue(), "640");
      await click("apply");
      await wait();
      await click("undo");
      await wait();
      assert.equal(await value("dims"), "848 × 848 px");
      await click("redo");
      await wait();
      assert.equal(await value("dims"), "640 × 640 px");
      await tool("paint");
      await draw();
      await click("apply");
      await tool("text");
      await q("v-text").fill("Photo Shoot");
      await q("v-font").selectOption("alex-brush");
      await p.waitForFunction(
        () =>
          document.fonts.check('20px "pw-alex-brush"') &&
          Array.from(document.fonts).some((f) => f.family.includes("alex-brush")),
      );
      await click("apply");
      await tool("compress");
      await click("apply");
      await q("target").fill("1");
      await q("report")
        .filter({ hasText: /increase the target/ })
        .waitFor();
      assert.ok(await q("download").isDisabled());
      await q("target").fill("36");
      const jpg = await save("download");
      assert.ok(jpg.length <= 36 * 1024 && jpg[0] === 255 && jpg[1] === 216);
      await q("format").selectOption("png");
      const png = await save("download");
      assert.equal(png.readUInt32BE(16), 640);
      assert.equal(png.readUInt32BE(20), 640);
      await q("format").selectOption("webp");
      const webp = await save("download");
      assert.equal(webp.toString("ascii", 8, 12), "WEBP");
      assert.ok(webp.length <= 36 * 1024);
      if (temp && location === url)
        for (const [ext, data] of Object.entries({ jpg, png, webp }))
          fs.writeFileSync(path.join(temp, "work-export." + ext), data);
      await click("close");
      await click("reset");
      await p.setViewportSize({ width: 390, height: 820 });
      await click("browse");
      await q("search").fill("warmth");
      await p.locator("[data-tool=warmth]").click();
      assert.equal(await value("heading"), "Warmth");
      await click("apply");
      await p.setViewportSize({ width: 1530, height: 1060 });
      await q("search").fill("");
      console.log("Crop, linked resize, history, brush, font, target size and exports passed");

      await q("ex").selectOption("Butterfly");
      await q("name")
        .filter({ hasText: /^Butterfly ·/ })
        .waitFor();
      await p.waitForFunction(() => !document.querySelector("#pw-grid").inert);
      await tool("cut");
      for (const model of ["u2netp", "modnet"]) {
        await q("model").selectOption(model);
        await click("run");
        await p.waitForFunction(
          () => document.getElementById("pw-run").textContent === "Run on device",
          null,
          { timeout: 60000 },
        );
        console.log(model, await value("status"));
        assert.match(await value("status"), /Subject detected/);
        await wait();
        const span = await q("canvas").evaluate((c) => {
          const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
          let lo = 255,
            hi = 0;
          for (let i = 3; i < d.length; i += 4) {
            lo = Math.min(lo, d[i]);
            hi = Math.max(hi, d[i]);
          }
          return hi - lo;
        });
        assert.ok(span > 20, "AI returned flat alpha");
      }

      await click("apply");
      await click("export");
      await q("format").selectOption("png");
      const cutout = await save("download");
      assert.equal(cutout.readUInt32BE(16), 1280);
      if (temp && location === url) fs.writeFileSync(path.join(temp, "work-cutout.png"), cutout);
      await click("close");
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
