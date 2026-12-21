const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.MB_OUT;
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
      if (u.href === site && process.env.MB_SITE) return r.fulfill({ path: process.env.MB_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#mb-" + id),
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
      await p.waitForFunction(() => document.querySelector("#mb-summary")?.textContent.length > 0);
      await wait();
    };
    await load(url);
    await wait();
    if (temp) await p.screenshot({ path: path.join(temp, "mb-screen.png") });

    async function input(data) {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles(data);
      await wait();
    }
    const bytes = async (fmt) => {
      await select("format", fmt);
      return save();
    };
    async function check() {
      const wav = await bytes("wav");
      assert.equal(wav.toString("ascii", 0, 4), "RIFF");
      assert.equal(wav.readUInt32LE(24), 44100);
      const wavInfo = await p.evaluate(async (data) => {
        const context = new OfflineAudioContext(1, 44100, 44100);
        const decoded = await context.decodeAudioData(
          Uint8Array.from(atob(data), (x) => x.charCodeAt(0)).buffer,
        );
        return [decoded.duration, decoded.getChannelData(0).some((x) => Math.abs(x) > 0.1)];
      }, wav.toString("base64"));
      assert.deepEqual(wavInfo, [10, true]);
      const midi = await bytes("mid");
      assert.equal(midi.toString("ascii", 0, 4), "MThd");
      const png = await bytes("png");
      assert.equal(png.readUInt32BE(16), 1800);
      assert.equal(png.readUInt32BE(20), 1600);
      await click("play");
      await p.waitForFunction(() => Number(document.getElementById("mb-seek").value) > 15);
      await value("tempo", 120);
      await value("seek", 450);
      await wait();
      assert.ok(Number(await q("seek").inputValue()) > 450);
      await click("play");
      const pos = await q("seek").inputValue();
      await wait();
      assert.equal(await q("seek").inputValue(), pos);
      await click("stop");
      assert.equal(await q("seek").inputValue(), "0");
      await click("reset");
      await value("band", 40);
      assert.equal(await q("region").evaluate((e) => e.style.height), "40%");
      await select("direction", "up");
      assert.equal(await q("region").evaluate((e) => e.style.width), "40%");
      await q("view").click({ position: { x: 40, y: 35 } });
      assert.ok(Number(await q("position").inputValue()) < 40);
      await click("reset");
      await q("roll").click({ position: { x: 48, y: 27 } });
      assert.ok(!(await bytes("mid")).equals(midi));
      await click("undo");
      assert.ok((await bytes("mid")).equals(midi));
      await q("roll").press("ArrowRight");
      await q("roll").press("Enter");
      assert.ok(await q("revert").isEnabled());
      await click("revert");
      assert.ok((await bytes("mid")).equals(midi));
      await select("preset", "After dark");
      await select("steps", "64");
      await value("density", 100);
      assert.match(await q("message").innerText(), /64 melody/);
      await click("random");
      await click("reset");
      await select("steps", "16");
      await value("tempo", 180);
      await click("loop");
      await value("seek", 940);
      await click("play");
      await p.waitForFunction(
        () =>
          document.getElementById("mb-seek").value === "0" &&
          document.getElementById("mb-label").textContent === "Play",
      );
      await input(path.resolve(dir, "../focus-stacking/assets/butterfly.jpg"));
      assert.match(await q("name").innerText(), /butterfly.jpg/i);
      await input({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("invalid") });
      assert.match(await q("message").innerText(), /decode/);
      assert.match(await q("name").innerText(), /butterfly.jpg/i);
      await p.evaluate(async () => {
        const dt = new DataTransfer(),
          c = document.createElement("canvas");
        dt.items.add(new File([await new Promise((r) => c.toBlob(r))], "tiny.png", { type: "image/png" }));
        document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
      });
      await q("name").filter({ hasText: "tiny.png" }).waitFor();
      await click("reset");
      const tracks = new Set();
      for (const i of ["1", "2", "3", "0"]) {
        await select("example", i);
        await q("name")
          .filter({ hasText: ["Moraine Lake", "Butterfly", "Delicate Arch", "Grand Central"][i] })
          .waitFor();
        tracks.add((await bytes("mid")).toString("base64"));
      }
      assert.equal(tracks.size, 4);
      for (const width of [1440, 1100, 901, 900, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 850 });
        await p.waitForTimeout(100);
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      console.log(
        p.url(),
        "passed audio decoding, playback, seeking, edits, controls, WAV/MIDI/PNG, upload, drag/drop and responsive layout",
      );
    }
    await check();
    if (process.env.MB_SITE) {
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
