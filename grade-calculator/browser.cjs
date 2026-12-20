const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.GC_OUT;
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
    p.setDefaultTimeout(8000);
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
      if (u.href === site && process.env.GC_SITE) return r.fulfill({ path: process.env.GC_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#gc-" + id),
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
      await p.waitForFunction(() => document.querySelector("#gc-summary")?.textContent.includes("%"));
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "gc-screen.png") });

    async function upload(name, buffer) {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles({ name, mimeType: "", buffer: Buffer.from(buffer) });
      await wait();
    }
    const read = (id) => q(id).innerText();
    async function check() {
      assert.equal(await read("summary"), "81%");
      await click("quick");
      await q("current").fill("80");
      await q("exam").fill("60");
      assert.equal(await read("summary"), "96.67%");
      assert.match(await read("marks"), /58 out of 60/);
      await value("estimate", "100");
      assert.equal(await read("projection"), "86%");
      await q("target").fill("90");
      assert.equal(await read("summary"), "Out of reach");
      await q("target").fill("50");
      assert.equal(await read("summary"), "Already met");
      await q("target").fill("80");
      await click("weighted");
      await click("add");
      assert.ok(await q("message").isVisible());
      await p.getByLabel("Weight (%) 4", { exact: true }).fill("10");
      assert.equal(await read("weight"), "20%");
      assert.equal(await read("missing"), "10%");
      await p.getByLabel("Remove item 4").click();
      await click("points");
      await click("paste");
      await q("source").fill("Test\t70\t80\nEssay\t\t20");
      await click("confirm");
      await q("pending").fill("75");
      await q("exam").fill("50");
      assert.equal(await read("summary"), "70%");
      await q("remember").check();
      await p.reload();
      await wait();
      assert.equal(await read("summary"), "70%");
      assert.ok(await q("remember").isChecked());
      const backup = await save();
      assert.equal(JSON.parse(backup).rows.length, 2);
      assert.match((await save("csv")).toString(), /80%,70%,35,50/);
      await click("clear");
      await click("confirm");
      assert.ok(await q("message").isVisible());
      await upload("example.csv", "Item,Earned,Possible,Weight\nCourse,8,10,70");
      await click("confirm");
      assert.equal(await read("weight"), "30%");
      await upload("bad.csv", "Test,1,0");
      assert.match(await read("note"), /Import failed/);
      await upload("plan.json", backup);
      await click("confirm");
      assert.equal(await read("summary"), "70%");
      await q("remember").uncheck();
      assert.equal(await p.evaluate(() => localStorage.getItem("pz.grade-plan.v1")), null);
      await click("sample");
      await click("confirm");
      for (const width of [1440, 1100, 985, 900, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        for (const mode of ["weighted", "points", "quick"]) {
          await click(mode);
          const overflow = await p.evaluate(() =>
            Math.max(
              document.documentElement.scrollWidth - innerWidth,
              ...[...document.querySelectorAll("#lm,#gc-inputs,#gc-results,.gc-row,.lm-bar")].map(
                (e) => e.scrollWidth - e.clientWidth,
              ),
            ),
          );
          assert.ok(overflow <= 1, width + " " + mode + " overflow " + overflow);
        }
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      await click("weighted");
      await p.emulateMedia({ media: "print" });
      assert.ok(await q("summary").isVisible());
      assert.ok((await p.pdf({ format: "A4" })).length > 10000);
      await p.emulateMedia({ media: "screen" });
      assert.deepEqual(errors, []);
      console.log(p.url(), "passed");
    }
    await check();
    if (process.env.GC_SITE) {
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
