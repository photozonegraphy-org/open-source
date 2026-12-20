const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.MP_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 }, timezoneId: "Asia/Dhaka" }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(45000);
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
      if (u.href === site && process.env.MP_SITE) return r.fulfill({ path: process.env.MP_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#mp-" + id),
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
      await p.waitForFunction(() => document.querySelector("#mp-summary")?.textContent.includes("locations"));
      await wait();
    };
    await p.addInitScript(() => {
      Object.defineProperty(window.navigator, "clipboard", {
        value: {
          writeText: async (s) => {
            window.clip = s;
          },
        },
      });
    });
    await load(url);
    await value("date", "2027-01-12");
    await value("time", "17:00");
    await q("time").dispatchEvent("change");
    await wait();
    if (temp) await p.screenshot({ path: path.join(temp, "mp-screen.png") });

    const edit = async (k, v) => {
      await value(k, v);
      await q(k).dispatchEvent("change");
    };
    async function check() {
      await edit("date", "2027-01-12");
      await edit("time", "17:00");
      assert.equal(await q("utc").textContent(), "2027-01-12 11:00 UTC");
      await q("search").fill("Nepal");
      await q("search").press("Enter");
      assert.equal(await q("summary").innerText(), "5 locations");
      assert.match(await q("rows").innerText(), /16:45/);
      await q("rows").locator(".mp-remove").last().click();
      await select("base", "2");
      assert.equal(await q("utc").textContent(), "2027-01-12 11:00 UTC");
      await edit("date", "2026-03-08");
      await edit("time", "02:30");
      assert.ok(await q("calendar").isDisabled());
      assert.match(await q("alert").innerText(), /skipped/);
      await edit("date", "2026-11-01");
      await edit("time", "01:30");
      assert.ok(await q("fold").isVisible());
      await q("fold").selectOption({ index: 1 });
      assert.equal(await q("utc").innerText(), "2026-11-01 06:30 UTC");
      assert.equal(await q("slider").getAttribute("max"), "1499");
      await q("duration").fill("0");
      assert.ok(await q("calendar").isDisabled());
      await q("duration").fill("45");
      assert.ok(await q("calendar").isEnabled());
      await q("title").fill("Private title");
      await p.locator("#mp-options summary").click();
      await q("location").fill("Private room");
      await q("notes").fill("Private notes, test");
      const data = (await save("calendar")).toString();
      assert.match(data, /DTSTART:20261101T063000Z/);
      assert.match(data, /DTEND:20261101T071500Z/);
      assert.match(data, /SUMMARY:Private title/);
      const summary = (await save("export")).toString();
      assert.match(summary, /Private notes, test/);
      await click("copy");
      assert.equal(await p.evaluate(() => window.clip), summary);
      await click("clock");
      assert.match(await q("rows").innerText(), /1:30 am/);
      await click("find");
      assert.equal(await q("results").locator("button").count(), 4);
      await q("results").locator("button").first().click();
      const row = q("rows").locator(".mp-row").first();
      await row.locator(".mp-place button").first().click();
      await row.locator(".mp-hours input").first().fill("21:00");
      await row.locator(".mp-hours input").first().dispatchEvent("change");
      await row.locator(".mp-days button").first().click();
      await click("link");
      const link = await p.evaluate(() => window.clip);
      assert.ok(!decodeURIComponent(link).includes("Private"));
      const expected = await q("utc").textContent();
      await p.goto(link);
      await wait();
      assert.equal(await q("utc").textContent(), expected);
      assert.equal(await q("notes").inputValue(), "");
      assert.equal(await q("duration").inputValue(), "45");
      assert.match(await q("rows").innerText(), /9:00 pm|21:00/);
      await click("reset");
      assert.equal(await q("duration").inputValue(), "30");
      assert.equal(await q("now").getAttribute("aria-pressed"), "true");
    }
    await check();
    if (process.env.MP_SITE) {
      await load(site);
      await check();
    }
    await click("find");
    for (const width of [1440, 1100, 900, 390, 320]) {
      await p.setViewportSize({ width, height: 900 });
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        0,
        "width " + width,
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      "City search, clock changes, settings, share links, notes exclusion, calendar, summary and five widths passed",
    );
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
