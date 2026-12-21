const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.ND_OUT;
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
      if (u.href === site && process.env.ND_SITE) return r.fulfill({ path: process.env.ND_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#nd-" + id),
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
      await p.waitForFunction(() => document.querySelector("#nd-summary")?.textContent.includes("s"));
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "nd-screen.png") });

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
        [0x829a, 1, 125],
        [0x8827, 400, 1],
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
      t.writeUInt16LE(3, 54);
      t.writeUInt32LE(400, 60);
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
      assert.equal(await read("summary"), "34.133 s");
      assert.equal(await read("clock"), "00:00:34.133");
      await q("extra").fill("2");
      assert.equal(await read("summary"), "2m 16.5s");
      await click("link");
      await q("toN").fill("16");
      await q("toISO").fill("400");
      assert.equal(await read("summary"), "2m 16.5s");
      await click("none");
      assert.ok(await q("start").isDisabled());
      await q("base").fill("1/0");
      assert.ok(await q("csv").isDisabled());
      await click("reset");
      await select("unit", "density");
      await q("nd").fill("3");
      assert.equal(await read("summary"), "33.333 s");
      await click("apply");
      assert.equal(await read("summary"), "34.133 s");
      await click("pin");
      await click("none");
      assert.match(await read("saved"), /34.133/);
      await q("base").fill("1");
      await select("delay", "2");
      await click("sound");
      await click("start");
      assert.equal(await read("phase"), "Get ready");
      await click("stop");
      assert.equal(await read("phase"), "Ready");
      await select("delay", "0");
      await click("start");
      await q("base").fill("30");
      await p.waitForFunction(
        () => document.querySelector("#nd-phase").textContent.includes("Time up"),
        null,
        { timeout: 4000 },
      );
      assert.equal(await read("summary"), "30 s");
      await click("reset");
      const { jpeg, base } = await photo();
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles({ name: "known.jpg", mimeType: "image/jpeg", buffer: jpeg });
      await wait();
      assert.match(await read("message"), /shutter, aperture, ISO/);
      assert.equal(await q("base").inputValue(), "1/125");
      assert.equal(await q("fromN").inputValue(), "2.8");
      assert.equal(await q("fromISO").inputValue(), "400");
      assert.equal(await read("summary"), "8.192 s");
      await p.evaluate(
        (bytes) => {
          const dt = new DataTransfer();
          dt.items.add(new File([new Uint8Array(bytes)], "blank.jpg", { type: "image/jpeg" }));
          document.getElementById("lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
        },
        [...base],
      );
      await wait();
      assert.match(await read("message"), /No usable/);
      assert.equal(await q("base").inputValue(), "1/125");
      const png = await save();
      assert.equal(png.readUInt32BE(16), 1440);
      assert.equal(png.readUInt32BE(20), 1100);
      assert.match((await save("csv")).toString(), /2.8,400,2.8,400,0,10,1024/);
      for (const width of [1440, 1100, 900, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        for (const example of ["coast", "falls", "city", "cloud"]) {
          await select("example", example);
          const overflow = await p.evaluate(() =>
            Math.max(
              document.documentElement.scrollWidth - innerWidth,
              ...[...document.querySelectorAll("#lm,#nd-main,#nd-panel,#nd-compare,#nd-zone,.lm-bar")].map(
                (e) => e.scrollWidth - e.clientWidth,
              ),
            ),
          );
          assert.ok(overflow <= 1, width + " " + example + " overflow " + overflow);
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
    if (process.env.ND_SITE) {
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
