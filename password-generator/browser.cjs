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
    p.setDefaultTimeout(6000);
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
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (value) => {
            if (window.deny) throw Error("blocked");
            window.testCopy = value;
          },
        },
      });
    });
    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      block = false;
      await p.setViewportSize({ width: 1320, height: 1000 });
      await p.goto(location);
      const frame = location === site ? p.frameLocator("#pw-frame") : p;
      const q = (id) => frame.locator("#pw-" + id),
        mode = (id) => frame.locator('[data-mode="' + id + '"]').click();
      await q("status").filter({ hasText: "starts hidden" }).waitFor();
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(300);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "pw-preview.png") });
      block = true;
      await q("generate").click();
      assert.match(await q("result").innerText(), /•/);
      await q("show").click();
      const secret = await q("result").innerText();
      assert.equal(secret.length, 24);
      if (location === site)
        assert(await p.evaluate(() => document.getElementById("pw-frame").contentDocument === null));
      await q("copy").click();
      assert(await q("result").evaluate((el, s) => window.testCopy === s, secret));
      assert.match(await q("result").innerText(), /•/);
      await q("after").check();
      assert(await q("copy").isDisabled());
      await q("generate").click();
      await q("copy").click();
      await q("status").filter({ hasText: "Copied. Result cleared" }).waitFor();
      await q("length").fill("5");
      assert(await q("generate").isDisabled());
      await q("slider").press("ArrowRight");
      await q("length").fill("32");
      await q("first").check();
      await frame.locator("#lm summary").click();
      await q("symbols").fill("!");
      await q("generate").click();
      await q("show").click();
      const custom = await q("result").innerText();
      assert(custom.length === 32 && custom.includes("!") && /^[a-zA-Z]/.test(custom));
      await p.keyboard.press("Escape");
      assert(await q("show").isDisabled());
      for (const width of [320, 375, 780, 800, 1024, 1440]) {
        await p.setViewportSize({ width, height: 880 });
        await p.waitForTimeout(130);
        assert(
          await q("result").evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          "panel overflow " + width,
        );
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          "overflow " + width,
        );
      }
      await mode("phrase");
      await q("separator").selectOption("-");
      await q("generate").click();
      await q("show").click();
      assert.equal((await q("result").innerText()).split("-").length, 6);
      await mode("pin");
      await q("nozero").check();
      await q("generate").click();
      await q("show").click();
      assert.match(await q("result").innerText(), /^[1-9]\d{5}$/);
      await q("result").evaluate(() => {
        window.deny = true;
      });
      await q("copy").click();
      await q("status").filter({ hasText: "Clipboard blocked" }).waitFor();
      await q("result").evaluate(() => {
        Object.defineProperty(document, "hidden", { value: true, configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
        delete document.hidden;
      });
      assert(await q("show").isDisabled());
      await q("reset").click();
      await q("generate").click();
      await q("result").evaluate(() => {
        const now = Date.now();
        Date.now = () => now + 61000;
      });
      await q("status").filter({ hasText: "Result cleared" }).waitFor();
      assert(await q("result").evaluate(() => !localStorage.length && !sessionStorage.length));
      console.log("Passed masked generation, copy, timeout, tab hiding, rules and widths", location);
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
