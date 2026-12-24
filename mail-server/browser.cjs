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
    p.setDefaultTimeout(30000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (r.request().method() !== "GET" || decodeURIComponent(u.href).includes("mailfixture"))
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

    const JSZip = require("../business-card-maker/vendor/jszip.min.js");
    const q = (id) => p.locator("#mx-" + id);
    async function save() {
      const [download] = await Promise.all([p.waitForEvent("download"), q("download").click()]);
      const zip = await JSZip.loadAsync(fs.readFileSync(await download.path()));
      assert.equal(
        await zip.file("setup.py").async("string"),
        fs.readFileSync(path.join(__dirname, "setup.py"), "utf8").replace(/\r\n/g, "\n"),
      );
      return zip;
    }
    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      await p.setViewportSize({ width: 1350, height: 1030 });
      await p.goto(location);
      await q("status").filter({ hasText: "No domain" }).waitFor();
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "mx-preview.png") });
      await q("os").selectOption("windows");
      assert(await q("wsl").isVisible());
      const lab = await save();
      assert.deepEqual(JSON.parse(await lab.file("plan.json").async("string")), { mode: "lab" });
      assert.match(await lab.file("Start lab.cmd").async("string"), /Ubuntu.*setup.py lab/);
      for (const mode of ["lab", "public"]) {
        await p.locator('[data-mode="' + mode + '"]').click();
        if (mode === "public") {
          assert(await q("download").isDisabled());
          await q("domain").fill("mailfixture.org");
          await q("ip").fill("100.64.1.2");
          assert.match(await q("error").innerText(), /public IPv4/);
          await q("ip").fill("8.8.8.8");
          for (let i = 0; i < 4; i++) await q("confirm" + i).check();
          assert(await q("download").isEnabled());
          await q("user").fill("bad;cmd");
          assert(await q("download").isDisabled());
          await q("user").fill("office");
          assert(await q("download").isDisabled());
          for (let i = 0; i < 4; i++) await q("confirm" + i).check();
          const kit = await save();
          assert(!kit.file("Start lab.cmd"));
          const plan = JSON.parse(await kit.file("plan.json").async("string"));
          assert.equal(plan.domain, "mailfixture.org");
          assert.match(await kit.file("START.txt").async("string"), /office@mailfixture.org/);
        }
        for (const tab of ["dns", "steps", "overview"]) {
          await p.locator('[data-tab="' + tab + '"]').click();
          assert((await q("detail").innerText()).length > 75);
          for (const width of [320, 390, 768, 991, 1440]) {
            await p.setViewportSize({ width, height: 900 });
            assert(
              await p.evaluate(
                () =>
                  document.documentElement.scrollWidth <= innerWidth + 1 &&
                  document.querySelector("#lm").scrollWidth <= document.querySelector("#lm").clientWidth + 1,
              ),
              mode + " " + tab + " " + width,
            );
          }
        }
      }
      await q("reset").click();
      assert.equal(await q("ip").inputValue(), "");
      console.log("Passed kit downloads, form validation, consent reset, layout and request checks", location);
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
