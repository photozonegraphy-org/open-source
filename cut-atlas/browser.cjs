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

    const q = (id) => p.locator("#ca-" + id),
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
      const ready = async () =>
        p.waitForFunction(
          () =>
            !document.querySelector("#ca-csv").disabled &&
            document.querySelector("#ca-board").readyState >= 2,
          null,
          { timeout: 45000 },
        );
      await ready();
      await p.waitForTimeout(1100);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "cut-atlas.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1440]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#ca-left,#ca-work,#ca-tools,#ca-stage,#ca-tabs"),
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

      const rows = () => q("shots").locator("button");
      async function boundaries(expected) {
        const actual = await rows().locator("small").allInnerTexts();
        assert.equal(actual.length, expected.length);
        const delta = actual.map((v, i) => Math.abs(Number(v.slice(6, 12)) - expected[i]));
        assert(Math.max(...delta) < 0.055, JSON.stringify(delta));
        console.log(actual.length, "shots, max offset", Math.round(Math.max(...delta) * 1000), "ms");
      }
      await boundaries([0, 2.5, 4.25, 6.5, 8, 10.25]);
      assert.match(await value("mean"), /2\.00 s/);
      await rows().nth(1).click();
      await click("star");
      await q("note").fill('=Clip <img onerror=alert(1)> "Title"');
      await click("later");
      assert.equal(await q("star").isChecked(), true);
      await click("earlier");
      await click("mid");
      await click("split");
      assert.equal(await rows().count(), 7);
      await click("merge");
      assert.equal(await rows().count(), 6);
      await click("undo");
      assert.equal(await rows().count(), 7);
      await click("redo");
      assert.equal(await rows().count(), 6);
      await click("scanTab");
      await slider("gap", 4);
      assert((await rows().count()) < 6);
      await p.locator("#ca-shots").getByText(/★/).first().waitFor();
      await click("undo");
      assert.equal(await rows().count(), 6);
      await click("filter");
      assert.equal(await rows().count(), 1);
      await click("filter");
      await click("next");
      await click("loop");
      await p.waitForTimeout(300);
      assert(await q("board").evaluate((e) => !e.paused));
      await click("loop");
      await slider("scrub", 1.3);
      await click("saveTab");
      const png = await save("frame");
      assert.equal(png.readUInt32BE(16), 960);
      assert.equal(png.readUInt32BE(20), 540);
      const strip = await save("strip");
      assert.equal(strip.readUInt32BE(16), 3600);
      await q("look").selectOption("mean");
      assert(!(await save("strip")).equals(strip));
      const csv = (await save("csv")).toString();
      assert.equal(csv.split("\r\n").length, 7);
      assert(csv.includes("'=Clip"));
      const vtt = (await save("vtt")).toString();
      assert(vtt.startsWith("WEBVTT") && vtt.includes("&lt;img"));
      const html = (await save("html")).toString();
      const offline = await b.newPage();
      await offline.context().setOffline(true);
      await offline.setContent(html);
      assert.equal(await offline.locator("article").count(), 6);
      assert.equal(await offline.locator("img").count(), 6);
      assert(await offline.evaluate(() => Array.from(document.images).every((e) => e.naturalWidth > 0)));
      await offline.close();
      await click("only");
      const sheet = await save("png");
      assert.equal(sheet.readUInt32BE(16), 520);
      assert.equal((await save("csv")).toString().split("\r\n").length, 2);
      if (location === site) {
        await p.evaluate(
          () => (window.PZCCloudSave = { save: async (files) => (window.saved = files[0].blob.type) }),
        );
        await click("cloud");
        await p.waitForFunction(() => window.saved === "image/png");
      } else assert(await q("cloud").isHidden());
      await click("scanTab");
      await click("scan");
      await click("cancel");
      await q("status")
        .filter({ hasText: /cancelled/ })
        .waitFor();
      assert.equal(await rows().count(), 6);
      await upload("open", { name: "broken.mp4", mimeType: "video/mp4", buffer: Buffer.from("bad video") });
      await q("status")
        .filter({ hasText: /decode/ })
        .waitFor();
      assert.equal(await rows().count(), 6);
      if (temp && fs.existsSync(path.join(temp, "vertical.mp4"))) {
        await upload("open", path.join(temp, "vertical.mp4"));
        await q("name").filter({ hasText: "vertical.mp4" }).waitFor({ timeout: 40000 });
        await ready();
        await boundaries([0, 29 / 24, 67 / 24, 112 / 24]);
        const shot = await save("frame");
        assert.equal(shot.readUInt32BE(16), 360);
        assert.equal(shot.readUInt32BE(20), 640);
        const data = fs.readFileSync(path.join(temp, "vertical.webm")).toString("base64");
        await p.evaluate((s) => {
          const dt = new DataTransfer();
          dt.items.add(
            new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], "flash.webm", {
              type: "video/webm",
            }),
          );
          document.dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
        }, data);
        await q("name").filter({ hasText: "flash.webm" }).waitFor({ timeout: 40000 });
        await ready();
        await boundaries([0]);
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
