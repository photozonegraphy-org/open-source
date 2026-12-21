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

    const q = (id) => p.locator("#fx-" + id),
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
    p.on("dialog", (d) => d.accept());
    async function check(location) {
      await p.setViewportSize({ width: 1440, height: 1230 });
      await p.goto(location);

      const ready = async (n) =>
        p.waitForFunction(
          (n) =>
            !document.querySelector("#fx-download").disabled &&
            (!n || document.querySelector("#fx-state").textContent.startsWith("Frame " + n + " /")),
          n,
        );
      const strip = async () =>
        q("best").evaluate((e) => e.disabled)
          ? p.waitForFunction(() => !document.querySelector("#fx-best").disabled)
          : null;
      const jump = async (n) => {
        await q("number").fill(String(n));
        await q("number").press("Enter");
        await ready(n);
      };
      const time = async (t, n) => {
        await q("time").fill(t);
        await q("time").press("Enter");
        await ready(n);
      };
      await ready(1);
      await strip();
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "frame.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1440]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#fx-left,#fx-work,#fx-tools,#fx-stage,#fx-tabs"),
            ]
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.id || el.tagName),
          ),
          [],
          String(width),
        );
      }
      const upload = async (id, files) => {
        const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
        await chooser.setFiles(files);
      };
      const slider = async (k, v) =>
        q(k).evaluate((e, v) => {
          e.value = v;
          e.dispatchEvent(new Event("input", { bubbles: true }));
        }, v);
      const pixels = async (png, w, h, color) => {
        assert.equal(png.readUInt32BE(16), w);
        assert.equal(png.readUInt32BE(20), h);
        const result = await p.evaluate(async (raw) => {
          const img = new Image();
          img.src = "data:image/png;base64," + raw;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0);
          const rgba = (x) => x.getImageData(0, 0, c.width, c.height).data;
          const a = rgba(ctx),
            b = rgba(document.querySelector("#fx-board").getContext("2d"));
          for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return { mismatch: i };
          return { pixel: [...a.slice(0, 3)] };
        }, png.toString("base64"));
        assert.equal(result.mismatch, undefined);
        if (color)
          assert.deepEqual(
            result.pixel.map((n) => Number(n > 128)),
            color,
          );
      };
      assert.equal(await q("cloud").isVisible(), location === site);
      assert.equal(await q("strip").locator("button").count(), 7);
      await q("scrub").evaluate((el) => {
        for (const n of [20, 0, 143, 287, 81, 13]) {
          el.value = n;
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
      });
      await ready(14);
      await strip();
      await jump(60);
      const last = await save("download");
      await pixels(last, 960, 540);
      await click("next");
      await ready(61);
      await q("zoom").selectOption("4");
      const first = await save("download");
      await pixels(first, 960, 540);
      assert(!first.equals(last));
      await q("zoom").selectOption("0");
      await time("00:00:02.500", 61);
      await click("prev");
      await ready(60);
      await q("view").focus();
      await p.keyboard.press("Shift+ArrowRight");
      await ready(70);
      await slider("scrub", 287);
      await ready(288);
      assert(await q("next").isDisabled());
      await jump(61);
      await strip();
      await q("strip").locator("button").first().click();
      await ready(58);
      await strip();
      await click("best");
      await ready();
      await click("play");
      await p.waitForTimeout(460);
      await click("play");
      await ready();
      await jump(61);
      await click("burst");
      const zip = await save("zip");
      const names = await p.evaluate(async (b) => {
        const files = (await JSZip.loadAsync(b, { base64: true, checkCRC32: true })).files;
        return Promise.all(
          Object.keys(files).map(async (f) => [f, (await files[f].async("uint8array")).length]),
        );
      }, zip.toString("base64"));
      assert.equal(names.length, 7);
      assert(names[0][0].includes("f000058"));
      assert(names[6][0].includes("f000064"));
      assert(names.every(([, n]) => n > 10000));
      await click("empty");
      assert(await q("zip").isDisabled());
      await click("mark");
      await click("next");
      await ready(62);
      await q("picks").locator("button").click();
      await ready(61);
      await q("format").selectOption("jpeg");
      await slider("quality", 98);
      assert.equal((await save("download")).readUInt16BE(), 0xffd8);
      await q("format").selectOption("webp");
      assert.equal((await save("download")).subarray(8, 12).toString(), "WEBP");
      await q("format").selectOption("png");
      if (location === site) {
        await p.evaluate(
          () =>
            (window.PZCCloudSave = {
              save: async ([{ name, blob }]) => (window.testSave = [name, blob.size]),
            }),
        );
        await click("cloud");
        await p.waitForFunction(() => window.testSave);
        assert((await p.evaluate(() => window.testSave))[0].includes("f000061"));
      }
      await upload("open", { name: "broken.mp4", mimeType: "video/mp4", buffer: Buffer.from("bad video") });
      await q("status").filter({ hasText: "Try another" }).waitFor();
      assert(await q("download").isDisabled());
      if (temp) {
        await upload("open", path.join(temp, "upright.mp4"));
        await ready(1);
        await jump(48);
        await pixels(await save("download"), 360, 640, [0, 1, 1]);
        const data = fs.readFileSync(path.join(temp, "upright.webm")).toString("base64");
        await p.evaluate((s) => {
          const dt = new DataTransfer();
          dt.items.add(
            new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], "drop.webm", { type: "video/webm" }),
          );
          document.dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
        }, data);
        await ready(1);
        await jump(5);
        await pixels(await save("download"), 360, 640, [1, 0, 1]);
        await upload("open", path.join(temp, "vfr4k.webm"));
        await q("name").filter({ hasText: "vfr4k.webm" }).waitFor();
        await ready(1);
        await strip();
        assert.equal(await value("state"), "Frame 1 / 6");
        await time("0.124", 1);
        await time("0.125", 2);
        await time("0.374", 2);
        await time("0.375", 3);
        await q("zoom").selectOption("2");
        await pixels(await save("download"), 3840, 2160, [0, 0, 1]);
        await time("0.874", 4);
        await time("0.875", 5);
        await time("1", 6);
        await pixels(await save("download"), 3840, 2160, [0, 1, 1]);
        await click("burst");
        assert.equal(await q("picks").locator("button").count(), 6);
        await click("clear");
        assert(await q("download").isDisabled());
      }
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
