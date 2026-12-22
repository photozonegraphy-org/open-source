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

    const q = (id) => p.locator("#tt-" + id);
    const tab = (id) => p.locator('[data-tab="' + id + '"]').click();

    async function save(id) {
      const [download] = await Promise.all([p.waitForEvent("download", { timeout: 30000 }), q(id).click()]);
      return fs.readFileSync(await download.path());
    }

    p.on("dialog", (d) => d.accept());

    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      p.setDefaultTimeout(6500);
      await p.setViewportSize({ width: 1390, height: 1050 });
      await p.goto(location);
      await q("status").filter({ hasText: "Sample" }).waitFor();
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "tt-preview.png") });
      assert.equal(await q("total").innerText(), "10:00:00");
      await q("summary-label").click();
      await q("breakdown").locator("button").first().click();
      assert.equal(await q("total").innerText(), "09:15:00");
      await q("reset").click();
      await tab("manual");
      await q("task").fill("studiofixture <b>shoot</b>");
      await q("client").fill("Juniper");
      await q("project").fill("Summer");
      await q("rate").fill("65.45");
      await q("kind").selectOption("range");
      await q("start").fill("22:30");
      await q("end").fill("01:30");
      await q("break").fill("30");
      await q("action").click();
      assert.equal(
        await q("projects")
          .locator("option")
          .first()
          .evaluate((el) => el.value),
        "Summer",
      );
      assert.equal(await q("breakdown").locator("button").count(), 1);
      assert.equal(await q("total").innerText(), "02:30:00");
      assert.equal(await q("open").innerText(), "USD 163.63");
      assert.equal(await q("list").locator("b").count(), 0);
      const csv = (await save("csv")).toString();
      assert(csv.includes("163.63") && csv.includes("studiofixture"));
      const draft = await save("draft"),
        backup = await save("save");
      assert.equal(JSON.parse(draft).document.items[0].rate, "163.63");
      await q("list").getByText("Mark billed").click();
      assert(await q("draft").isDisabled());
      await q("undo").click();
      await q("list").getByText("Edit").click();
      await q("duration").fill("01:15:15");
      await q("action").click();
      assert.equal(await q("hours").innerText(), "01:15:15");
      await q("filter").selectOption("done");
      assert.equal(await q("total").innerText(), "00:00:00");
      await q("reset").click();
      await q("list").getByText("Delete").click();
      await q("file").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: backup });
      await q("list")
        .getByText(/studiofixture/)
        .waitFor();
      await q("list").getByText("Repeat").click();
      assert.equal(await p.evaluate(() => localStorage.getItem("photozone.time-tracker.v1")), null);
      await q("remember").check();
      await q("action").click();
      await p.waitForTimeout(1200);
      await q("pause").click();
      const paused = await q("clock").innerText();
      assert.notEqual(paused, "00:00:00");
      await p.reload();
      await p.waitForTimeout(1100);
      assert.equal(await q("clock").innerText(), paused);
      await q("pause").click();
      await q("action").click();
      assert.equal(await q("count").innerText(), "2 of 2 entries");
      await tab("manual");
      for (const width of [320, 390, 768, 935, 1100, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        const bad = await p.evaluate(() =>
          [...document.querySelectorAll("#lm, #lm div, #lm label, html")]
            .filter((e) => e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0)
            .map((e) => e.id || e.className || e.tagName),
        );
        assert.deepEqual(bad, [], "Overflow at " + width + " " + JSON.stringify(bad));
      }
      const second = await context.newPage();
      await second.goto(location);
      await second.locator("#tt-count").filter({ hasText: "2 of 2" }).waitFor({ timeout: 5000 });
      await q("remember").uncheck();
      await second.locator("#tt-error").filter({ hasText: "another tab" }).waitFor({ timeout: 5000 });
      assert.equal(await second.locator("#tt-remember").isChecked(), false);
      await second.close();
      await q("new").click();
      await p.goto(origin + "invoice-maker/");
      await p
        .locator("#iv-file")
        .setInputFiles({ name: "draft.json", mimeType: "application/json", buffer: draft });
      await p.waitForFunction(() => document.querySelector("#iv-client")?.value === "Juniper", null, {
        timeout: 6000,
      });
      assert.match(await p.locator("#iv-total").innerText(), /163\.63/);
      console.log("Tracker and draft passed", location);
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
