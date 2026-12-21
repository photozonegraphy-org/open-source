const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.CS_OUT;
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
      if (u.href === site && process.env.CS_SITE) return r.fulfill({ path: process.env.CS_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#cs-" + id),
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
      await p.waitForFunction(() => document.querySelector("#cs-summary")?.textContent.includes("photos"));
      await wait();
    };
    await load(url);
    await click("demo");
    await q("download").waitFor();
    await p.waitForFunction(() => document.querySelector("#cs-summary").textContent.startsWith("6 photos"));
    if (temp) await p.screenshot({ path: path.join(temp, "cs-screen.png") });

    const E = require("./engine.js"),
      Zip = require("../exif-photo-border/vendor/jszip/jszip.min.js");
    const read = (id) => q(id).innerText();
    async function check() {
      assert.match(await read("offset"), /02:17/);
      const names = await p.locator(".cs-thumb span").allTextContents();
      assert.ok(names[1].startsWith("B_0102"));
      await select("order", "recorded");
      assert.ok((await p.locator(".cs-thumb span").allTextContents())[1].startsWith("A_0103"));
      const csv = (await save("csv")).toString();
      assert.ok(csv.includes("2026-05-20 17:42:09"));
      const zip = await Zip.loadAsync(await save(), { checkCRC32: true });
      const jpgs = Object.keys(zip.files)
        .filter((n) => n.endsWith(".jpg"))
        .sort();
      assert.equal(jpgs.length, 6);
      const first = await zip.file(jpgs[0]).async("nodebuffer");
      const second = await zip.file(jpgs[1]).async("nodebuffer");
      assert.equal(E.inspect(second).time - E.inspect(first).time, 9);
      const reader = require("../exif-photo-border/vendor/exif-reader.js");
      assert.equal(
        reader.load(second, { expanded: true }).exif.DateTimeOriginal.description,
        "2026:05:20 17:42:09",
      );
      await click("reference");
      assert.match(await read("offset"), /02:17/);
      await q("first-copy").selectOption({ index: 1 });
      assert.match(await read("offset"), /02:26/);
      await click("drift");
      await q("last-date").fill("2026-05-20T17:42:38");
      assert.match(await read("offset"), /02:24/);
      await q("last-date").fill("2026-05-20T17:41:00");
      assert.ok(await q("download").isDisabled());
      await click("reset");
      await click("clear");
      await click("confirm");
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles([
        { name: "first.jpg", mimeType: "image/jpeg", buffer: first },
        { name: "broken.jpg", mimeType: "image/jpeg", buffer: Buffer.from("Bad file") },
      ]);
      await wait();
      assert.match(await read("message"), /1 added · 1 skipped/);
      await q("seconds").fill("86400");
      await click("add");
      await p.evaluate(
        (bytes) => {
          const dt = new DataTransfer();
          dt.items.add(new File([new Uint8Array(bytes)], "second.jpg", { type: "image/jpeg" }));
          document.getElementById("lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
        },
        [...second],
      );
      await wait();
      assert.match(await read("summary"), /2 photos/);
      await select("order", "corrected");
      const end = await Zip.loadAsync(await save());
      const moved = await end
        .file(Object.keys(end.files).find((k) => k.includes("first.jpg")))
        .async("nodebuffer");
      assert.equal(E.inspect(moved).time, E.inspect(first).time + 86400);
      assert.deepEqual(moved, Buffer.from(E.patch(first, 86400)));
      assert.ok(
        await p.evaluate(
          async (pair) => {
            const bitmaps = await Promise.all(
              pair.map((bytes) =>
                createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/jpeg" })),
              ),
            );
            const frames = bitmaps.map((image) => {
              const c = document.createElement("canvas");
              c.width = image.width;
              c.height = image.height;
              const g = c.getContext("2d");
              g.drawImage(image, 0, 0);
              return g.getImageData(0, 0, c.width, c.height).data;
            });
            return frames[0].every((v, i) => v === frames[1][i]);
          },
          [[...first], [...moved]],
        ),
      );
      await p.locator(".cs-thumb").first().click();
      await click("confirm");
      assert.ok(await q("first-date").isVisible());
      for (const width of [1440, 1100, 900, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        for (const mode of ["manual", "reference"]) {
          await click(mode);
          const overflow = await p.evaluate(() =>
            Math.max(
              document.documentElement.scrollWidth - innerWidth,
              ...[...document.querySelectorAll("#lm,#cs-main,#cs-panel,#cs-table,.cs-row,.lm-bar")].map(
                (e) => e.scrollWidth - e.clientWidth,
              ),
            ),
          );
          assert.ok(overflow <= 1, width + " " + mode + " overflow " + overflow);
        }
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      assert.deepEqual(errors, []);
      console.log(p.url(), "passed");
    }
    await check();
    if (process.env.CS_SITE) {
      await load(site);
      await click("demo");
      await wait();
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
