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
    const context = await b.newContext(),
      p = await context.newPage(),
      errors = [];
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (block) errors.push("request after load to " + u.hostname);
      if (r.request().method() !== "GET" || decodeURIComponent(u.href).includes("studiofixture"))
        errors.push(u.hostname);
      if (u.href.startsWith(origin)) {
        const file = path.resolve(dir, "..", "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""));
        if (file.startsWith(path.dirname(dir) + path.sep) && fs.existsSync(file)) {
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (u.href === site && process.env.PO_SITE) return r.fulfill({ path: process.env.PO_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      errors.push(u.href);
      return r.abort();
    });

    let block = false;

    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      block = false;
      await p.setViewportSize({ width: 1380, height: 1040 });
      await p.goto(location);
      const frame = location === site ? p.frameLocator("#tp-frame") : p;
      const q = (id) => frame.locator("#tp-" + id),
        tab = (id) => frame.locator('[data-tab="' + id + '"]').click();
      await q("status").filter({ hasText: "Ready" }).waitFor();
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(340);
      block = true;
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "tp-preview.png") });
      await q("play").click();
      assert(await q("countdown").isVisible());
      await q("play").click();
      assert(await q("countdown").isHidden());
      await tab("timing");
      await q("delay").selectOption("0");
      await q("play").click();
      await p.waitForTimeout(470);
      await q("play").click();
      const paused = await q("position").inputValue();
      assert(+paused > 0);
      await p.waitForTimeout(150);
      assert.equal(await q("position").inputValue(), paused);
      await q("next").click();
      assert.equal(await q("cue").inputValue(), "1");
      await q("faster").click();
      assert.equal(await q("cue").inputValue(), "1");
      await tab("display");
      const progress = await q("position").inputValue();
      await q("size").press("ArrowRight");
      await q("mirror").check();
      await q("vertical").check();
      await p.waitForTimeout(150);
      assert.equal(await q("position").inputValue(), progress);
      assert((await q("paper").evaluate((el) => el.style.transform)).includes("-1"));
      await q("full").click();
      await q("full").filter({ hasText: "Exit view" }).waitFor();
      console.log("Native fullscreen", await q("deck").evaluate((el) => el === document.fullscreenElement));
      await q("full").click();
      await q("full").filter({ hasText: "Fullscreen" }).waitFor();
      await q("defaults").click();
      for (const width of [320, 390, 768, 1011, 1150, 1440]) {
        await p.setViewportSize({ width, height: 920 });
        await p.waitForTimeout(140);
        assert(
          await q("deck").evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          "panel overflow " + width,
        );
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          "page overflow " + width,
        );
        assert.equal(await q("cue").inputValue(), "1");
      }
      await tab("script");
      await q("text").fill("Long".repeat(125));
      await p.waitForTimeout(180);
      const shift = () => q("scroll").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
      const y = await shift();
      await q("position").evaluate((el) => {
        el.value = "9500";
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
      assert((await shift()) < y - 200);
      const draft = "This is my studiofixture.\n\n<script>alert(1)</script>";
      await q("text").fill(draft);
      assert.equal(await q("scroll").locator("script").count(), 0);
      const [download] = await Promise.all([p.waitForEvent("download"), q("save").click()]);
      assert.equal(fs.readFileSync(await download.path(), "utf8"), draft);
      const upload = async (name, text) =>
        q("file").setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
      await upload("bad.srt", "not subtitles");
      await q("status").filter({ hasText: "timestamps" }).waitFor();
      assert.equal(await q("text").inputValue(), draft);
      await upload("short.txt", "Replace?");
      await q("no").click();
      assert.equal(await q("text").inputValue(), draft);
      await upload(
        "talk.vtt",
        "WEBVTT\n\n00:01.000 --> 00:02.000\nHello there\n\n00:03.000 --> 00:04.000\nWorld again",
      );
      await q("yes").click();
      assert.equal(await q("text").inputValue(), "Hello there\n\nWorld again");
      await tab("timing");
      await q("min").fill("0");
      await q("sec").fill("3");
      await q("fit").click();
      assert.equal(await q("speed").innerText(), "120 WPM");
      await q("screen").focus();
      await p.keyboard.press("Space");
      await q("play").filter({ hasText: "Replay" }).waitFor({ timeout: 11000 });
      assert.equal(await q("position").inputValue(), "10000");
      assert.equal(await q("now").innerText(), await q("end").innerText());
      await q("reset").click();
      await q("loop").check();
      await q("play").click();
      await p.waitForTimeout(3400);
      assert.equal(await q("play").innerText(), "Pause");
      await q("screen").evaluate(() => {
        Object.defineProperty(document, "hidden", { value: true, configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
        delete document.hidden;
      });
      assert.match(await q("status").innerText(), /hidden/);
      await tab("script");
      await q("clear").click();
      await q("yes").click();
      assert(await q("play").isDisabled());
      assert(await q("text").evaluate(() => !localStorage.length && !sessionStorage.length));
      console.log("Passed transport, pacing, mirror, file and layout tests", location);
    }
    assert.deepEqual(errors, []);
    console.log("Passed", b.version());
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
