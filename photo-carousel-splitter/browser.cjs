const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.SC_OUT;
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
      if (u.href === site && process.env.SC_SITE) return r.fulfill({ path: process.env.SC_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#sc-" + id),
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
      await p.goto(location);
      await p.waitForFunction(() => document.querySelector("#sc-grid")?.children.length === 3);
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "sc-screen.png") });

    const zip = require("../exif-photo-border/vendor/jszip/jszip.min.js");
    const seams = await p.evaluate(async () => {
      const image = await createImageBitmap(
        await (await fetch("../saliency-map-generator/assets/lake.jpg")).blob(),
      );
      let differences = 0,
        pixels = 0,
        worst = 0,
        edge = 0;
      const c = document.createElement("canvas"),
        t = document.createElement("canvas");
      c.getContext("2d", { willReadFrequently: true });
      for (let turns = 0; turns < 4; turns++)
        for (const fit of ["cover", "contain"]) {
          const f = Carousel.frame(image.width, image.height, {
            cols: 3,
            rows: 2,
            width: 321,
            ratio: "4:5",
            turns,
            x: -13.4,
            y: 31.2,
            zoom: 129.3,
            flip: turns % 2,
            fit,
          });
          const renderer = Carousel.exporter(image, f, "#ffffff");
          const raw = Carousel.draw(c, image, f, { width: f.W, height: f.H }, "#ffffff").getImageData(
            0,
            0,
            c.width,
            c.height,
          ).data;
          for (let i = 0; i < 6; i++) {
            const a = Carousel.tile(f, i);
            const out = renderer.render(t, i, false).getImageData(0, 0, a.width, a.height).data;
            for (let j = 0; j < out.length; j += 4) {
              const x = (j / 4) % a.width,
                y = Math.floor(j / 4 / a.width),
                k = 4 * ((a.top + y) * c.width + a.left + x);
              const d = Math.max(
                Math.abs(out[j] - raw[k]),
                Math.abs(out[j + 1] - raw[k + 1]),
                Math.abs(out[j + 2] - raw[k + 2]),
              );
              if (d) {
                differences++;
                worst = Math.max(worst, d);
                if (!x || !y || x === a.width - 1 || y === a.height - 1) edge++;
              }
              pixels++;
            }
          }
          renderer.close();
        }
      image.close();
      return { differences, pixels, worst, edge };
    });
    console.log("Transformed photo", seams);
    assert.equal(seams.differences, 0);
    async function check() {
      assert.equal(await q("grid").locator("button").count(), 3);
      assert.match(await q("summary").innerText(), /Moraine/);
      await select("ratio", "free");
      await wait();
      assert.equal(await q("width").inputValue(), "960");
      assert.equal(await q("height").inputValue(), "2160");
      await click("reset");
      await click("preview");
      await p.keyboard.press("ArrowRight");
      assert.equal(await q("index").innerText(), "Tile 2 of 3");
      await click("edit");
      await value("zoom", "180");
      await wait();
      const bounds = await q("canvas").boundingBox();
      await p.mouse.move(bounds.x + 100, bounds.y + 44);
      await p.mouse.down();
      await p.mouse.move(bounds.x + 156, bounds.y + 74, { steps: 3 });
      await p.mouse.up();
      assert(+(await q("x").inputValue()) > 0);
      await click("rotate");
      await click("flip");
      const jpg = await save("single");
      assert.equal(jpg[0], 255);
      assert.equal(jpg[1], 216);
      await click("reset");
      const bytes = await p.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 3 * 173;
        c.height = 3 * 173;
        const ctx = c.getContext("2d"),
          data = ctx.createImageData(c.width, c.height);
        for (let i = 0; i < data.data.length; i += 4) {
          const n = i / 4,
            x = n % c.width,
            y = Math.floor(n / c.width);
          data.data.set([x % 256, y % 256, (x ^ y) % 256, 255], i);
        }
        ctx.putImageData(data, 0, 0);
        return c.toDataURL().split(",")[1];
      });
      const [picker] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await picker.setFiles({
        name: "coordinates.png",
        mimeType: "image/png",
        buffer: Buffer.from(bytes, "base64"),
      });
      await q("summary").filter({ hasText: "coordinates.png" }).waitFor();
      await p.locator('[data-set="3,3,1:1"]').click();
      await value("width", "173");
      await select("format", "png");
      await click("reverse");
      const archive = await zip.loadAsync(await save());
      assert.equal(Object.keys(archive.files).length, 9);
      const tiles = await Promise.all(
        Array.from({ length: 9 }, (_, i) => archive.file("carousel-0" + (i + 1) + ".png").async("base64")),
      );
      const mismatches = await p.evaluate(async (tiles) => {
        const c = document.createElement("canvas");
        c.width = 519;
        c.height = 519;
        const ctx = c.getContext("2d");
        for (const [i, b] of tiles.entries()) {
          const img = new Image();
          img.src = "data:image/png;base64," + b;
          await img.decode();
          if (img.width !== 173 || img.height !== 173) throw Error("Size mismatch");
          const index = 8 - i;
          ctx.drawImage(img, (index % 3) * 173, Math.floor(index / 3) * 173);
        }
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        let errors = 0;
        for (let i = 0; i < data.length; i += 4) {
          const n = i / 4,
            x = n % c.width,
            y = Math.floor(n / c.width);
          if (
            data[i] !== x % 256 ||
            data[i + 1] !== y % 256 ||
            data[i + 2] !== (x ^ y) % 256 ||
            data[i + 3] !== 255
          )
            errors++;
        }
        return errors;
      }, tiles);
      assert.equal(mismatches, 0, "reassembled PNG pixels");
      await select("format", "webp");
      assert.equal((await save("single")).toString("ascii", 8, 12), "WEBP");
      await value("width", "99");
      await wait();
      assert(await q("download").isDisabled());
      await value("width", "320");
      await select("rows", "1");
      await select("cols", "20");
      await wait();
      assert.equal(await q("grid").locator("button").count(), 20);
      await select("fit", "contain");
      await select("bg", "transparent");
      await p.waitForSelector("#sc-color:disabled");
      assert.equal(await q("color").isDisabled(), true);
      await click("suggest");
      await wait();
      assert.equal(await q("cols").inputValue(), "2");
      await click("reset");
      await q("file").setInputFiles(path.resolve(dir, "../lens-correction/assets/station.jpg"));
      await q("summary").filter({ hasText: "station.jpg" }).waitFor();
      await select("ratio", "custom");
      await value("width", "480");
      await value("height", "360");
      await wait();
      assert.match(await q("dim").innerText(), /1440 × 360/);
      await q("file").setInputFiles({
        name: "corrupt.png",
        mimeType: "image/png",
        buffer: Buffer.from("invalid"),
      });
      await q("message").filter({ hasText: "decode" }).waitFor();
      assert.match(await q("summary").innerText(), /station/);
      await click("clear");
      assert(await q("single").isDisabled());
      await click("demo");
      await q("summary").filter({ hasText: "Moraine" }).waitFor();
      for (const width of [1440, 1100, 900, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        await wait();
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      assert.deepEqual(errors, []);
      console.log(
        "Passed",
        p.url(),
        "picker, framing, swipe, invalid file, 20 tiles, ZIP, JPEG, WebP, 269361 exact PNG pixels and five widths",
      );
    }
    await check();
    if (process.env.SC_SITE) {
      await load(site);
      await check();
    }
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
