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

    const q = (id) => p.locator("#cal-" + id);
    const tab = (id) => p.locator('[data-tab="' + id + '"]').click();

    async function save(id) {
      const [download] = await Promise.all([p.waitForEvent("download", { timeout: 10000 }), q(id).click()]);
      return fs.readFileSync(await download.path());
    }

    p.on("dialog", (d) => d.accept());
    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      await p.setViewportSize({ width: 1390, height: 1110 });
      await p.goto(location);
      await q("status").filter({ hasText: "ready" }).waitFor();
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "cal-preview.png") });
      await q("add").click();
      assert.equal(await q("pick").locator("option").count(), 1);
      assert.equal(await q("title").inputValue(), "");
      assert(await q("download").isDisabled());
      await q("preset").selectOption("workshop");
      await q("title").fill("StudioFixture 🎨");
      await q("zone").selectOption("America/New_York");
      await q("compare").selectOption("Asia/Dhaka");
      await q("date").fill("2027-03-07");
      await q("start").fill("10:00");
      assert.equal(await q("endDate").inputValue(), "2027-03-07");
      assert.match(await q("there").innerText(), /21:00/);
      assert.match(await q("status").innerText(), /4 events ready/);
      const ics = (await save("download")).toString();
      assert.match(ics, /DTSTART:20270307T150000Z/);
      assert.match(ics, /DTSTART:20270314T140000Z/);
      assert.equal(ics.match(/BEGIN:VEVENT/g).length, 4);
      assert.match(ics, /StudioFixture 🎨/);
      await tab("agenda");
      assert.equal(await q("rows").locator("button").count(), 4);
      await q("duplicate").click();
      assert.match(await q("status").innerText(), /overlapping/);
      await q("remove").click();
      await q("date").fill("2027-03-14");
      await q("start").fill("02:15");
      assert(await q("download").isDisabled());
      assert.match(await q("status").innerText(), /does not exist/);
      await q("allDay").check();
      assert(!(await q("start").isVisible()));
      const all = (await save("download")).toString();
      assert.match(all, /DTEND;VALUE=DATE:20270315/);
      const project = await save("save");
      await q("add").click();
      await q("title").fill("Another");
      await q("input").setInputFiles({ name: "project.json", mimeType: "application/json", buffer: project });
      await q("feedback").filter({ hasText: "Imported" }).waitFor();
      assert.equal(await q("title").inputValue(), "StudioFixture 🎨");
      const csv = await save("sample");
      await q("input").setInputFiles({ name: "test.csv", mimeType: "text/csv", buffer: csv });
      await q("feedback").filter({ hasText: "Imported 2" }).waitFor();
      assert.equal(await q("rows").locator("button").count(), 4);
      assert.equal(await q("location").inputValue(), "Gallery, Room 4");
      await p.evaluate(() => {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File(["title,date,start,end\nx,2027-02-30,10:00,11:00"], "bad.csv"));
        document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true }));
      });
      await q("feedback").filter({ hasText: "Check the calendar date" }).waitFor();
      assert.equal(await q("pick").locator("option").count(), 2);
      await tab("preview");
      await q("next").click();
      await q("grid").locator("button").nth(3).click();
      assert((await q("date").inputValue()).endsWith("-04"));
      await q("title").fill("<img src='https://studiofixture.test/'> " + "X".repeat(100));
      for (const width of [320, 390, 768, 831, 1040, 1440]) {
        await p.setViewportSize({ width, height: 850 });
        for (const id of ["preview", "agenda"]) {
          await tab(id);
          const metrics = await p.evaluate(() => [
            document.documentElement.scrollWidth,
            innerWidth,
            document.querySelector("#lm").scrollWidth,
            document.querySelector("#lm").clientWidth,
          ]);
          assert(metrics[0] <= metrics[1] + 1 && metrics[2] <= metrics[3] + 1, id + " " + metrics);
        }
      }
      console.log(location, "passed");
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
