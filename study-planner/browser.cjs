const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.SP_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({
        viewport: { width: 1530, height: 1060 },
        timezoneId: "Asia/Dhaka",
        permissions: ["clipboard-read", "clipboard-write"],
      }),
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
      if (u.href === site && process.env.SP_SITE) return r.fulfill({ path: process.env.SP_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#sp-" + id),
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
      await p.waitForFunction(() => document.querySelector("#sp-summary")?.textContent.includes("sessions"));
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "sp-screen.png") });

    async function upload(name, buffer) {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles({ name, mimeType: "", buffer: Buffer.from(buffer) });
      await wait();
    }
    const read = (id) => q(id).innerText();
    async function check() {
      assert.equal(await read("summary"), "24 sessions");
      await p.locator("[data-done]").first().click();
      assert.equal(await read("summary"), "23 sessions");
      await p.locator("[data-skip]").first().click();
      assert.equal(await read("summary"), "23 sessions");
      await click("history");
      assert.equal(await p.locator("[data-undo]").count(), 2);
      await p.locator("[data-undo]").first().click();
      await click("hours");
      await click("block");
      assert.equal(await p.locator("[data-off]").count(), 1);
      await p.locator("[data-off]").first().click();
      await select("pace", "early");
      await q("clock").fill("23:55");
      assert.match(await read("message"), /midnight/);
      assert.ok(await q("download").isDisabled());
      await q("clock").fill("14:00");
      await q("duration").fill("25");
      await q("remember").check();
      await p.reload();
      await wait();
      assert.equal(await read("summary"), "23 sessions");
      assert.ok(await q("remember").isChecked());
      const backup = await save();
      assert.equal(JSON.parse(backup).duration, 25);
      assert.equal((await save("ics")).toString().match(/BEGIN:VEVENT/g).length, 23);
      assert.equal((await save("csv")).toString().trim().split("\r\n").length, 24);
      await click("next");
      await click("prev");
      await click("new");
      await click("confirm");
      await click("add");
      await p.getByLabel("Topic 2", { exact: true }).fill("Chemistry");
      await q("list").locator('input[type="number"]').last().fill("100");
      assert.match(await read("message"), /Chemistry/);
      await p.getByLabel("Remove topic 2").click();
      await click("confirm");
      await upload("bad.json", '{"version":1}');
      assert.match(await read("note"), /Could not read/);
      await upload("plan.json", backup);
      await click("confirm");
      assert.equal(await read("summary"), "23 sessions");
      await q("remember").uncheck();
      assert.equal(await p.evaluate(() => localStorage.getItem("pz.study.v1")), null);
      await click("all");
      assert.equal(await p.locator("#sp-schedule section").count(), 14);
      await click("agenda");
      for (const width of [1440, 1100, 985, 900, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        for (const mode of ["topics", "hours", "history"]) {
          await click(mode);
          const overflow = await p.evaluate(() =>
            Math.max(
              document.documentElement.scrollWidth - innerWidth,
              ...[...document.querySelectorAll("#lm,#sp-main,#sp-panel,.sp-item,#sp-days,.lm-bar")].map(
                (e) => e.scrollWidth - e.clientWidth,
              ),
            ),
          );
          assert.ok(overflow <= 1, width + " " + mode + " overflow " + overflow);
        }
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      await click("all");
      await p.emulateMedia({ media: "print" });
      assert.ok(await q("summary").isVisible());
      assert.ok((await p.pdf({ format: "A4" })).length > 10000);
      await p.emulateMedia({ media: "screen" });
      assert.deepEqual(errors, []);
      console.log(p.url(), "passed");
    }
    await check();
    if (process.env.SP_SITE) {
      await load(site);
      await check();
    }
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
