const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.LU_OUT;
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
      if (u.href === site && process.env.LU_SITE) return r.fulfill({ path: process.env.LU_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#lu-" + id),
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
      await p.waitForFunction(() => document.querySelector("#lu-stat0")?.textContent === "240");
      await wait();
    };
    await load(url);

    if (temp) await p.screenshot({ path: path.join(temp, "lu-screen.png") });
    const idle = () => p.waitForFunction(() => !document.querySelector("#lu-work").inert);
    const pick = async (files, id = "open") => {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
      await chooser.setFiles(files);
      await wait();
      await idle();
    };

    const px = require("../exif-extractor/vendor/piexif.js");
    const lake = fs.readFileSync(path.resolve(dir, "../saliency-map-generator/assets/lake.jpg"));
    const tiny = Buffer.from(
      await p.evaluate(() => document.createElement("canvas").toDataURL("image/jpeg").split(",")[1]),
      "base64",
    );
    const photo = (n, mm, day, eq = 0) => {
      const tags = px.dump({
        "0th": { 271: "Fujifilm", 272: "Mock", 315: "Private author" },
        Exif: {
          33434: [1, 125],
          33437: [28, 10],
          34855: 800,
          36867: "2025:11:" + day + " 00:12:09",
          37386: [mm, 1],
          41989: eq,
          42036: "XF 16-55mm",
          42033: "Secret SN",
        },
        GPS: {
          1: "N",
          2: [
            [23, 1],
            [48, 1],
            [12, 1],
          ],
        },
      });
      return {
        name: n + ".jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from(px.insert(tags, tiny.toString("binary")), "binary"),
      };
    };
    const content = (id) => q(id).textContent();
    const basics = [
      photo("first", 45, 24, 68),
      photo("second", 55, 25, 83),
      photo("third", 50, 24),
      { name: "untagged.jpg", buffer: tiny, mimeType: "image/jpeg" },
      { name: "bad.jpg", buffer: Buffer.from("oops"), mimeType: "image/jpeg" },
    ];
    async function check() {
      assert.equal(await content("stat1"), "35 mm");
      await click("next");
      assert.match(await content("page"), /^21/);
      for (const tab of ["aperture", "iso", "shutter", "hour", "mm"]) {
        await p.locator('[data-key="' + tab + '"]').click();
        assert.equal(await content("chart-count"), "240 of 240 files");
      }
      await q("bars").locator(".lu-high").first().click();
      assert.equal((await save("csv")).toString().trim().split("\r\n").length, 94);
      await click("show");
      for (const width of [1440, 1100, 981, 930, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 880 });
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
        assert.equal(await q("bars").evaluate((el) => el.scrollWidth - el.clientWidth), 0, String(width));
        if (temp && width === 390) await q("bars").screenshot({ path: path.join(temp, "lu-small.png") });
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      await pick(basics);
      assert.equal(await content("stat0"), "5");
      assert.equal(await content("chart-count"), "3 of 5 files");
      assert.match(await content("range"), /3 of 3/);
      await value("kit", "45,50");
      assert.match(await content("kitnote"), /^3 of 3/);
      await value("tolerance", 0);
      await click("outside");
      assert.match(await content("rows"), /second.jpg/);
      assert.doesNotMatch(await content("rows"), /first.jpg|third.jpg|bad.jpg/);
      await click("show");
      const csv = (await save("csv")).toString();
      assert.match(csv, /Fujifilm Mock/);
      assert.match(csv, /XF 16-55mm/);
      assert.doesNotMatch(csv, /Private author|Secret SN|GPS/);
      assert.match(csv, /No shooting tags/);
      assert.match(csv, /Unreadable/);
      await select("basis", "equiv");
      assert.equal(await content("chart-count"), "2 of 5 files");
      await select("basis", "custom");
      await value("crop", 2);
      assert.equal(await content("stat1"), "90 mm");
      await select("camera", "Fujifilm Mock");
      assert.equal(await content("stat0"), "3");
      await select("lens", "XF 16-55mm");
      await value("start", "2025-11-25");
      assert.equal(await content("stat0"), "1");
      assert.equal(await content("stat1"), "110 mm");
      await value("end", "2025-11-23");
      assert.ok(await q("report").isDisabled());
      await click("reset");
      await select("filter", "missing");
      assert.equal(await q("rows").locator("tr").count(), 2);
      await value("search", "bad.jpg");
      assert.equal(await q("rows").locator("tr").count(), 1);
      const report = await save("report");
      assert.deepEqual([report.readUInt32BE(16), report.readUInt32BE(20)], [1800, 1410]);
      await click("clear");
      await pick(path.resolve(dir, "../saliency-map-generator/assets"), "folder");
      assert.match(await content("rows"), /Canon PowerShot A70/);
      assert.match(await content("rows"), /5.406 mm/);
      await click("clear");
      await p.evaluate(
        (bytes) => {
          const dt = new DataTransfer();
          dt.items.add(new File([Uint8Array.from(bytes)], "test.jpg", { type: "image/jpeg" }));
          document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
        },
        [...basics[0].buffer],
      );
      await idle();
      assert.equal(await content("stat1"), "45 mm");
      await p.evaluate(
        (bytes) => {
          const dt = new DataTransfer();
          const blob = new Blob([Uint8Array.from(bytes)]);
          for (let i = 0; i < 200; i++) dt.items.add(new File([blob], "test-" + i + ".jpg"));
          document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
          document.querySelector("#lu-stop").click();
        },
        [...basics[1].buffer],
      );
      await idle();
      assert.equal(await content("stat0"), "1");
      if (p.url() === url) {
        await click("clear");
        await p.evaluate(
          (bytes) => {
            const dt = new DataTransfer(),
              blob = new Blob([Uint8Array.from(bytes)]);
            for (let i = 0; i < 5000; i++) dt.items.add(new File([blob], "shoot-" + i + ".jpg"));
            document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
          },
          [...basics[1].buffer],
        );
        await p.waitForFunction(() => !document.querySelector("#lu-work").inert, null, { timeout: 90000 });
        assert.equal(await content("stat0"), "5000");
        assert.equal(await content("chart-count"), "5000 of 5000 files");
        assert.equal(await content("stat1"), "55 mm");
        await pick([basics[0]]);
        assert.match(await content("status"), /5,000/);
        assert.equal((await save("csv")).toString().trim().split("\r\n").length, 5001);
        console.log("5,000 JPEG import and CSV passed");
      }
      console.log("Passed", p.url());
    }
    await check();
    if (process.env.LU_SITE) {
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
