const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.DF_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({
        viewport: { width: 1530, height: 1060 },
        timezoneId: "Asia/Dhaka",
        permissions: ["clipboard-read", "clipboard-write"],
      }),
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
      if (u.href === site && process.env.DF_SITE) return r.fulfill({ path: process.env.DF_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#df-" + id),
      click = (id) => q(id).click(),
      select = (id, v) => q(id).selectOption(v),
      cmd = (k, v) => p.locator("[data-" + k + "=" + v + "]").click();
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
      await p.waitForFunction(() => document.querySelector("#df-summary")?.textContent.includes("m"));
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "df-screen.png") });

    // Generate a small JPEG with a TIFF EXIF subdirectory and three rational tags.
    async function photo() {
      const base = Buffer.from(
        await p.evaluate(() => document.createElement("canvas").toDataURL("image/jpeg").split(",")[1]),
        "base64",
      );
      const t = Buffer.alloc(92);
      t.write("II");
      t.writeUInt16LE(42, 2);
      t.writeUInt32LE(8, 4);
      t.writeUInt16LE(1, 8);
      t.writeUInt16LE(0x8769, 10);
      t.writeUInt16LE(4, 12);
      t.writeUInt32LE(1, 14);
      t.writeUInt32LE(26, 18);
      t.writeUInt16LE(3, 26);
      [
        [0x829d, 28, 10],
        [0x9206, 7, 2],
        [0x920a, 85, 1],
      ].forEach(([id, n, d], i) => {
        const off = 28 + i * 12,
          v = 68 + 8 * i;
        t.writeUInt16LE(id, off);
        t.writeUInt16LE(5, off + 2);
        t.writeUInt32LE(1, off + 4);
        t.writeUInt32LE(v, off + 8);
        t.writeUInt32LE(n, v);
        t.writeUInt32LE(d, v + 4);
      });
      const jpeg = Buffer.concat([
        base.subarray(0, 2),
        Buffer.from([255, 225, 0, t.length + 8]),
        Buffer.from("Exif\0\0"),
        t,
        base.subarray(2),
      ]);
      return { base, jpeg };
    }
    const read = (id) => q(id).innerText();
    async function check() {
      assert.equal(await read("summary"), "3.364 m");
      await p
        .locator("#df-flowers")
        .evaluate((el) => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
      assert.equal(await q("distance").inputValue(), "2");
      await click("reset");
      await click("hyper");
      assert.match(await read("stats"), /∞/);
      await click("inf");
      assert.ok(await q("distance").isDisabled());
      await click("inf");
      assert.equal(await q("distance").inputValue(), "5");
      await select("unit", "ft");
      assert.match(await read("summary"), /ft/);
      await select("unit", "m");
      assert.equal(await q("distance").inputValue(), "5");
      await click("apply");
      assert.equal(await q("fnumber").inputValue(), "11");
      assert.equal(await q("distance").inputValue(), "4");
      await value("aperture", "7");
      assert.equal(await q("fnumber").inputValue(), "2.8");
      await click("lock");
      await click("horizon");
      await q("far").fill("1");
      assert.ok(await q("apply").isDisabled());
      await q("far").fill("10");
      await click("apply");
      assert.ok(await q("pin").isVisible());
      await select("format", "custom");
      await q("width").fill("0");
      assert.ok(await q("csv").isDisabled());
      await q("width").fill("23.5");
      await select("preset", "portrait");
      await p.locator("[data-sub]").first().click();
      assert.equal(await q("distance").inputValue(), "2.15");
      await q("distance").fill("0.04");
      assert.match(await read("error"), /Distance/);
      await click("reset");
      const { jpeg, base } = await photo();
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles({ name: "known.jpg", mimeType: "image/jpeg", buffer: jpeg });
      await wait();
      assert.match(await read("message"), /subject distance/);
      assert.equal(await q("focal").inputValue(), "85");
      assert.equal(await q("fnumber").inputValue(), "2.8");
      assert.equal(await q("distance").inputValue(), "3.5");
      await p.evaluate(
        (bytes) => {
          const dt = new DataTransfer();
          dt.items.add(new File([new Uint8Array(bytes)], "blank.jpg", { type: "image/jpeg" }));
          document.getElementById("lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
        },
        [...base],
      );
      await wait();
      assert.match(await read("message"), /No usable|Could not read/);
      assert.equal(await q("focal").inputValue(), "85");
      const png = await save();
      assert.equal(png.readUInt32BE(16), 1440);
      assert.equal(png.readUInt32BE(20), 960);
      assert.match((await save("csv")).toString(), /m,85,2.8,36,24/);
      for (const width of [1440, 1100, 900, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        for (const preset of ["land", "tele", "portrait"]) {
          await select("preset", preset);
          const overflow = await p.evaluate(() =>
            Math.max(
              document.documentElement.scrollWidth - innerWidth,
              ...[...document.querySelectorAll("#lm,#df-main,#df-panel,#df-compare,#df-zone,.lm-bar")].map(
                (e) => e.scrollWidth - e.clientWidth,
              ),
            ),
          );
          if (width < 870) assert.ok(await q("live").isVisible());
          assert.ok(overflow <= 1, width + " " + preset + " overflow " + overflow);
        }
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      await p.emulateMedia({ media: "print" });
      assert.ok(await q("summary").isVisible());
      assert.ok((await p.pdf({ format: "A4" })).length > 10000);
      await p.emulateMedia({ media: "screen" });
      assert.deepEqual(errors, []);
      console.log(p.url(), "passed");
    }
    await check();
    if (process.env.DF_SITE) {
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
