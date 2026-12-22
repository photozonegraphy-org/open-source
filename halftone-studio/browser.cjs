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
    const context = await b.newContext(),
      p = await context.newPage(),
      errors = [];
    p.setDefaultTimeout(30000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (r.request().method() !== "GET" || decodeURIComponent(u.href).includes("PRIVATE_CONTENT"))
        errors.push(u.hostname);
      if (u.href.startsWith(origin)) {
        const file = path.resolve(dir, "..", "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""));
        if (file.startsWith(path.dirname(dir) + path.sep) && fs.existsSync(file)) {
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (u.href === site && process.env.PO_SITE) return r.fulfill({ path: process.env.PO_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({
          body: u.pathname.endsWith("cloud-save.js")
            ? "window.PZCCloudSave={save:async ([x],options)=>window.saved=[x.name,x.blob.type,options.folder]}"
            : "",
          contentType: "application/javascript",
        });
      errors.push(u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#ht-" + id),
      click = (id) => q(id).click(),
      val = (id) => q(id).innerText(),
      sel = (id, value) => q(id).selectOption(value),
      panel = (name) => p.locator('[data-panel="' + name + '"]').click();
    const slide = (id, value) =>
      q(id).evaluate((el, n) => {
        el.value = n;
        el.dispatchEvent(new Event("input"));
        el.dispatchEvent(new Event("change"));
      }, value);
    const pause = (ms = 300) => p.waitForTimeout(ms);
    async function save(id = "download") {
      const [file] = await Promise.all([p.waitForEvent("download", { timeout: 60000 }), click(id)]).catch(
        async (e) => {
          throw Error((await val("message")) + " " + e.message);
        },
      );
      return fs.readFileSync(await file.path());
    }

    await p.setViewportSize({ width: 1440, height: 1030 });
    async function open(page) {
      await p.goto(page, { waitUntil: "domcontentloaded" });
      await q("message").filter({ hasText: "Photo ready" }).waitFor();
      await pause();
    }
    await open(url);
    if (temp) await p.screenshot({ path: path.join(temp, "ht-preview.png"), timeout: 60000 });
    const pixels = async () =>
      q("view").evaluate((c) => {
        const data = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let k = 0;
        for (let i = 0; i < data.length; i += 31) k = (k * 31 + data[i]) | 0;
        return k;
      });
    const original = await pixels();

    assert.match(await val("summary"), /4 inks/);
    await slide("density", 46);
    assert.notEqual(await pixels(), original);
    await click("undo");
    assert.equal(await q("density").inputValue(), "74");
    await click("redo");
    assert.equal(await q("density").inputValue(), "46");
    await sel("mode", "mono");
    assert.equal(await p.locator("[data-plate]").count(), 2);
    await sel("mode", "duo");
    assert.equal(await p.locator("[data-plate]").count(), 3);
    await sel("shape", "diamond");
    const baseHash = await pixels();
    await p.locator('[data-view="split"]').click();
    await slide("split", 65);
    assert.notEqual(await pixels(), baseHash);
    await p.locator('[data-view="art"]').click();
    await sel("zoom", "4");
    const detail = await pixels();
    assert.notEqual(detail, baseHash);
    await q("view").press("ArrowLeft");
    assert.notEqual(await pixels(), detail);
    await sel("zoom", "1");
    await click("expand");
    await p.keyboard.press("Escape");
    const styles = new Set();
    for (const look of await p.locator("#ht-looks button").all()) {
      await look.click();
      styles.add(await pixels());
    }
    assert.equal(styles.size, 8);
    await panel("tone");
    await slide("contrast", 153);
    await click("invert");
    await panel("inks");
    await slide("angle0", 72);
    await click("clear");
    await panel("screen");
    const buf = await save("recipe"),
      saved = JSON.parse(buf),
      style = await pixels();
    assert.equal(saved.options.angle0, 72);
    await click("reset");
    const settings = async (b) =>
      q("json").setInputFiles({ name: "file.json", mimeType: "application/json", buffer: b });
    await settings(buf);
    await pause();
    assert.equal(await pixels(), style);
    saved.options.ink0 = '"><image/>';
    await settings(Buffer.from(JSON.stringify(saved)));
    await pause();
    assert.match(await val("message"), /Invalid/);
    assert.equal(await pixels(), style);
    await panel("output");
    await sel("format", "svg");
    await sel("size", "1920");
    const vector = (await save()).toString();
    assert(!vector.includes("<image") && !vector.includes("data:"));

    assert(vector.includes("<path") && vector.includes("rotate(72)"));
    await click("reset");
    await p.locator('[data-plate="1"]').click();
    const plate = (await save()).toString();
    assert(plate.includes('id="Magenta"') && plate.includes('fill="#000000"') && !plate.includes('id="Cyan"'));
    await sel("format", "zip");
    const zip = await require("../business-card-maker/vendor/jszip.min.js").loadAsync(await save());
    assert.equal(Object.keys(zip.files).length, 6);
    assert.equal(await zip.file("2-Magenta.svg").async("string"), plate);
    const composite = await zip.file("composite.svg").async("string");
    assert.equal(
      await p.evaluate(
        (svg) => new DOMParser().parseFromString(svg, "image/svg+xml").querySelectorAll("g").length,
        composite,
      ),
      4,
    );
    await p.locator('[data-plate="-1"]').click();
    for (const format of ["png", "jpeg", "webp"]) {
      await sel("format", format);
      const bytes = await save();
      const dims = await p.evaluate(async (src) => {
        const file = await (await fetch("data:application/octet-stream;base64," + src)).blob();
        const img = await createImageBitmap(file);
        return Math.max(img.width, img.height);
      }, bytes.toString("base64"));
      assert.equal(dims, 1920);
    }
    console.log("Passed screen interactions, styles, JSON round trip, SVG paths and 3 raster exports");

    const sample = path.join(dir, "../focus-stacking/assets/butterfly.jpg");
    for (const i of ["1", "2", "3", "0"]) {
      await sel("example", i);
      await q("name")
        .filter({ hasText: ["Butterfly", "Moraine", "Delicate", "Grand"][+i] })
        .waitFor();
      await pause(100);
      assert(await pixels());
    }
    await q("file").setInputFiles({
      name: "PRIVATE_CONTENT.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("invalid"),
    });
    await p.waitForSelector("#ht-message.ht-error");
    assert.equal(await pixels(), original);
    await q("file").setInputFiles(process.env.PO_PORTRAIT || sample);
    await q("name")
      .filter({ hasText: process.env.PO_PORTRAIT ? "webp" : "butterfly.jpg" })
      .waitFor();
    for (const type of ["paste", "drop"]) {
      await p.evaluate(async (type) => {
        const c = document.createElement("canvas");
        c.width = 1441;
        c.height = 777;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "red";
        ctx.fillRect(0, 0, 600, 480);
        const dt = new DataTransfer();
        dt.items.add(new File([await new Promise((r) => c.toBlob(r))], type + ".png", { type: "image/png" }));
        document
          .querySelector("#lm")
          .dispatchEvent(
            type === "paste"
              ? new ClipboardEvent(type, { clipboardData: dt, bubbles: true })
              : new DragEvent(type, { dataTransfer: dt, bubbles: true }),
          );
      }, type);
      await q("name")
        .filter({ hasText: type + ".png" })
        .waitFor();
    }
    await panel("inks");
    await click("clear");
    await panel("output");
    await sel("size", "0");
    await sel("format", "png");
    const cutout = await save();
    assert.deepEqual(
      await p.evaluate(async (src) => {
        const b = await createImageBitmap(await (await fetch("data:image/png;base64," + src)).blob());
        const c = document.createElement("canvas"),
          ctx = c.getContext("2d");
        c.width = b.width;
        c.height = b.height;
        ctx.drawImage(b, 0, 0);
        return [b.width, b.height, ctx.getImageData(1100, 705, 1, 1).data[3]];
      }, cutout.toString("base64")),
      [1441, 777, 0],
    );
    for (const width of [320, 375, 768, 1024, 1366]) {
      await p.setViewportSize({ width, height: 860 });
      for (const name of ["screen", "tone", "inks", "output"]) {
        await panel(name);
        assert(
          await p.evaluate(
            () =>
              document.documentElement.scrollWidth <= innerWidth + 1 &&
              document.querySelector("#lm").scrollWidth <= document.querySelector("#lm").clientWidth + 1,
          ),
          "Layout " + width + " " + name,
        );
      }
    }
    if (process.env.PO_SITE) {
      await p.addInitScript(() => {
        window.createImageBitmap = undefined;
      });
      await open(site);
      await click("cloud");
      await p.waitForFunction(() => window.saved);
      assert.deepEqual(await p.evaluate(() => window.saved), [
        "Butterfly-halftone.png",
        "image/png",
        "Tools/Halftone Studio",
      ]);
    }
    console.log("Passed photos, invalid input, paste, drop, alpha, layout and optional website fixture");
    assert.deepEqual(errors, []);
    console.log("Passed", b.version());
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
