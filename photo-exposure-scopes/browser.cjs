const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.ES_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(30000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });
    p.on("worker", () => workers++);
    let workers = 0;
    await p.context().route("**/*", (r) => {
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
      if (u.href === site && process.env.ES_SITE) return r.fulfill({ path: process.env.ES_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#es-" + id),
      click = (id) => q(id).click(),
      select = (id, v) => q(id).selectOption(v);
    const wait = () => p.waitForTimeout(320);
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
      await p.goto(location, { waitUntil: "domcontentloaded" });
      await p.waitForFunction(() =>
        document.querySelector("#es-status")?.textContent.includes("Full-resolution"),
      );
      await wait();
    };
    await load(url);

    if (temp) await p.screenshot({ path: path.join(temp, "es-screen.png") });
    const idle = () =>
      p.waitForFunction(
        () => !document.querySelector("#es-save").disabled && !document.querySelector("#lm").inert,
      );
    const pick = async (files, id = "open") => {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
      await chooser.setFiles(files);
      await wait();
      await idle();
    };

    const content = (id) => q(id).textContent();
    const fixture = async (type) => ({
      name: "test." + type,
      mimeType: "image/" + type,
      buffer: Buffer.from(
        await p.evaluate((type) => {
          const c = document.createElement("canvas");
          c.width = 400;
          c.height = 200;
          const ctx = c.getContext("2d");
          for (const [i, fill] of ["#000", "#fff", "#f00", "#808080"].entries()) {
            ctx.fillStyle = fill;
            ctx.fillRect(i * 100, 0, 100, 200);
          }
          return c.toDataURL("image/" + type).split(",")[1];
        }, type),
        "base64",
      ),
    });
    const exportFile = async (type) => {
      await select("format", type);
      await idle();
      return save("save");
    };
    const controls = async (k, v) => {
      await value(k, v);
      await idle();
    };
    const readPixels = async (bytes) =>
      p.evaluate(
        async (data) => {
          const blob = new Blob([Uint8Array.from(data)], { type: "image/png" });
          const pic = await createImageBitmap(blob),
            c = document.createElement("canvas");
          c.width = pic.width;
          c.height = pic.height;
          const ctx = c.getContext("2d");
          ctx.drawImage(pic, 0, 0);
          return [
            pic.width,
            pic.height,
            ...[50, 150, 250, 350].map((x) => [...ctx.getImageData(x, 50, 1, 1).data]),
          ];
        },
        [...bytes],
      );
    async function check() {
      assert.match(await content("region"), /2048 × 1536/);
      for (const i of ["1", "2", "3"]) {
        await select("example", i);
        await p.waitForFunction(
          (i) =>
            document.querySelector("#es-name").textContent ===
            ["", "Butterfly", "Delicate Arch", "Grand Central"][i],
          i,
        );
        await idle();
      }
      const png = await fixture("png");
      await pick([png]);
      await click("exact");
      await idle();
      assert.equal(await content("stat0"), "25.00%");
      assert.equal(await content("stat1"), "25.00%");
      await select("rule", "any");
      await idle();
      assert.equal(await content("stat0"), "50.00%");
      assert.equal(await content("stat1"), "50.00%");
      assert.match(await content("status"), /20,000 pixels at both/);
      const csv = (await exportFile("csv")).toString().trim().split("\r\n");
      assert.equal(csv.length, 257);
      assert.deepEqual(csv[1].split(",").slice(0, 5), ["0", "20000", "20000", "40000", "40000"]);
      assert.equal(csv[256].split(",")[2], "40000");
      await select("scope", "parade");
      assert.equal(await content("scope-title"), "RGB parade");
      await select("channel", "0");
      await click("log");
      await controls("opacity", 100);
      const overlay = await readPixels(await exportFile("overlay"));
      assert.deepEqual(overlay[4], [255, 35, 255, 255]);
      await controls("ev", 1);
      const adjusted = await readPixels(await exportFile("clean"));
      assert.deepEqual(adjusted[5], [176, 176, 176, 255]);
      await click("original");
      await idle();
      assert.deepEqual((await readPixels(await exportFile("clean")))[5], [128, 128, 128, 255]);
      await click("original");
      await idle();
      await click("zero");
      await idle();
      await click("expand");
      await wait();
      const c = await q("photo").boundingBox();
      await p.mouse.move(c.x + 0.3 * c.width, c.y + 0.15 * c.height);
      await p.mouse.down();
      await p.mouse.move(c.x + 0.43 * c.width, c.y + 0.6 * c.height, { steps: 5 });
      await p.mouse.up();
      await idle();
      assert.match(await content("region"), /Area/);
      assert.equal(await content("stat1"), "100.00%");
      assert.equal(await content("stat0"), "0.00%");
      const jpeg = await exportFile("jpeg");
      assert.equal(jpeg.readUInt16BE(0), 0xffd8);
      assert.deepEqual((await readPixels(await exportFile("clean"))).slice(0, 2), [400, 200]);
      const report = await exportFile("report");
      assert.deepEqual([report.readUInt32BE(16), report.readUInt32BE(20)], [1800, 1210]);
      await click("expand");
      await click("area");
      await idle();
      await q("photo").click();
      await q("photo").press("ArrowRight");
      assert.match(await content("xy"), /locked/);
      for (const mode of ["zebra", "false", "gray", "adjusted", "warnings"])
        await p.locator('[data-view="' + mode + '"]').click();
      await click("reset");
      await idle();
      await click("clear");
      assert.ok(await q("save").isDisabled());
      const bad = { name: "bad.jpg", buffer: Buffer.from("invalid"), mimeType: "image/jpeg" };
      await q("file").setInputFiles(bad);
      await wait();
      assert.ok(await q("save").isDisabled());
      for (const kind of ["drop", "paste"]) {
        const data = await fixture(kind === "drop" ? "webp" : "jpeg");
        await p.evaluate(
          ({ kind, type, bytes }) => {
            const dt = new DataTransfer();
            dt.items.add(new File([Uint8Array.from(bytes)], "frame." + type, { type: "image/" + type }));
            document
              .querySelector("#lm")
              .dispatchEvent(
                kind === "paste"
                  ? new ClipboardEvent("paste", { clipboardData: dt, bubbles: true })
                  : new DragEvent("drop", { dataTransfer: dt }),
              );
          },
          { kind, type: kind === "drop" ? "webp" : "jpeg", bytes: [...data.buffer] },
        );
        await idle();
        assert.match(await content("region"), /400 × 200/);
        await click("clear");
      }
      await pick([png]);
      await value("ev", 2);
      await value("ev", -1);
      await value("ev", 0);
      await idle();
      assert.equal(await content("stat1"), "25.00%");
      for (const width of [1440, 1024, 980, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 890 });
        await p.waitForTimeout(80);
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      console.log("Passed", p.url());
    }
    await check();
    if (process.env.ES_SITE) {
      await load(site);
      await check();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
