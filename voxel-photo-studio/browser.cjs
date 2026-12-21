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
    const p = await b.newPage({ viewport: { width: 1520, height: 1130 } }),
      errors = [];
    p.setDefaultTimeout(12000);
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

    const q = (id) => p.locator("#vx-" + id),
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
      await p.waitForFunction(() => document.querySelector("#vx-dims").textContent);
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "vx.png") });

    async function check() {
      const chooser = async (id, file) => {
        const [fc] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
        await fc.setFiles(file);
      };
      const fixture = (name) => path.join(dir, "../depth-motion-studio/assets", name);
      assert.equal(await q("mode").inputValue(), "map");
      assert.match(await q("dims").innerText(), /80 × 64 × 14/);
      await click("front");
      assert.equal(await q("yaw").inputValue(), "0");
      await q("preview").press("ArrowRight");
      assert.equal(await q("yaw").inputValue(), "5");
      await q("preview").hover();
      const box = await q("preview").boundingBox();
      await p.mouse.down();
      await p.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.34, { steps: 4 });
      await p.mouse.up();
      assert.ok(+(await q("yaw").inputValue()) > 20);
      await click("play");
      const a = await q("yaw").inputValue();
      await wait();
      await click("play");
      assert.notEqual(await q("yaw").inputValue(), a);
      await click("source");
      assert.equal(await q("source").getAttribute("aria-pressed"), "true");
      await click("angle");
      await click("close");
      assert(await q("save").isDisabled());
      await chooser("open", fixture("lake.jpg"));
      await p.waitForFunction(() => document.querySelector("#vx-name").textContent === "lake.jpg");
      assert.equal(await q("mode").inputValue(), "light");
      await chooser("add", fixture("lake-depth.png"));
      await p.waitForFunction(() => document.querySelector("#vx-mode").value === "map");
      await value("grid", 128);
      await value("layers", 48);
      await value("colors", 255);
      assert.match(await q("dims").innerText(), /^128/);
      const glb = await save("save");
      assert.equal(glb.toString("ascii", 0, 4), "glTF");
      assert.equal(glb.readUInt32LE(8), glb.length);
      await select("mode", "flat");
      assert.match(await q("dims").innerText(), /× 48$/);
      await select("format", "VOX");
      const vox = await save("save");
      assert.equal(vox.toString("ascii", 0, 4), "VOX ");
      assert.equal(vox.readUInt32LE(32), 128);
      assert.equal(vox.readUInt32LE(36), 48);
      assert.equal(vox.readUInt32LE(56), 128 * 48 * vox.readUInt32LE(40));
      await click("example");
      await select("format", "PNG");
      await q("transparent").check();
      const png = await save("save");
      assert.equal(png.readUInt32BE(16), 2048);
      assert.equal(png[25], 6);
      await chooser("open", { name: "sprite.png", mimeType: "image/png", buffer: png });
      await p.waitForFunction(() => document.querySelector("#vx-name").textContent === "sprite.png");
      await chooser("add", fixture("lake-depth.png"));
      await p.waitForFunction(() => document.querySelector("#vx-notice").textContent.includes("proportions"));
      assert.equal(await q("mode").inputValue(), "light");
      await click("reset");
      await select("format", "GIF");
      const gif = await save("save");
      assert.equal(gif.toString("ascii", 0, 3), "GIF");
      assert.equal(gif.readUInt16LE(6), 480);
      const frames = await p.evaluate(async (base) => {
        const decoder = new ImageDecoder({
          type: "image/gif",
          data: Uint8Array.from(atob(base), (c) => c.charCodeAt(0)),
        });
        await decoder.tracks.ready;
        const { image } = await decoder.decode({ frameIndex: 35 });
        image.close();
        return decoder.tracks.selectedTrack.frameCount;
      }, gif.toString("base64"));
      assert.equal(frames, 36);
      await chooser("open", { name: "bad.png", mimeType: "image/png", buffer: Buffer.from("bad") });
      await p.waitForFunction(() => document.querySelector("#vx-notice").textContent.includes("valid"));
      assert.equal(await q("name").innerText(), "sprite.png");
      await click("lake");
      await p.waitForFunction(() => document.querySelector("#vx-name").textContent === "Lake");
      await p.setViewportSize({ width: 375, height: 820 });
      for (const language of ["Español", "简体中文", "English"]) {
        await select("lang", language);
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert(await p.locator("#vox").evaluate((e) => e.scrollWidth <= e.clientWidth));
      }
      await p.setViewportSize({ width: 1520, height: 1130 });
      console.log(p.url(), { glb: glb.length, vox: vox.length, png: png.length, gif: gif.length, frames });
    }
    await check();
    if (process.env.PO_SITE) {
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
