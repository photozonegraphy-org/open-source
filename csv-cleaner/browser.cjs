const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.CC_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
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
      if (u.href === site && process.env.CC_SITE) return r.fulfill({ path: process.env.CC_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#cc-" + id),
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
      await p.waitForFunction(() => document.querySelector("#cc-summary")?.textContent.includes("rows"));
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "cc-screen.png") });

    const f = (name, s) => ({ name, mimeType: "", buffer: Buffer.from(s) });
    async function choose(id, files) {
      const [dialog] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
      await dialog.setFiles(files);
      await wait();
    }
    const a = f(
      "contacts.csv",
      'id,email,city\r\n001,A@X,"New York"\r\n002,,"Lyon"\r\n,,\r\n003,a@x,"Paris"',
    );
    const second = f("second.tsv", "EMAIL\tid\tname\nB@x\t010\tAmy\n\t011\tDana");
    async function check() {
      assert.equal(await q("count").textContent(), "9");
      await choose("open", [a, second]);
      assert.equal(await q("count").textContent(), "5");
      assert.equal(await q("dups").textContent(), "0");
      await select("keep", "first");
      await q("keys").getByText("email", { exact: true }).click();
      await q("fold").check();
      assert.equal(await q("count").textContent(), "4");
      await cmd("view", "removed");
      assert.match(await q("display").innerText(), /Paris/);
      await cmd("pane", "columns");
      await q("title").fill("user_id");
      await click("right");
      await cmd("view", "result");
      await q("search").fill("Lyon");
      await wait();
      assert.equal(await q("display").locator("tbody tr").count(), 1);
      await click("export");
      await select("format", "json");
      const json = JSON.parse((await save()).toString());
      assert.equal(json.length, 4);
      assert.equal(json[0].user_id, "001");
      assert.deepEqual(Object.keys(json[0]), ["email", "user_id", "city", "name"]);
      assert.equal(json[2].name, "Amy");
      assert.match((await save("report")).toString(), /Paris/);
      await select("format", "tsv");
      assert.match((await save()).toString(), /email\tuser_id\tcity\tname/);
      await choose("open", [f("bad.csv", 'ID,Name\n1,"Unclosed')]);
      assert.match(await q("notice").innerText(), /Unclosed/);
      assert.equal(await q("count").textContent(), "4");
      await click("clear");
      await click("paste");
      await q("text").fill("Name\tAmount\nKim\t1\nSasha\t2");
      await click("use");
      assert.equal(await q("count").textContent(), "2");
      await choose("append", [f("more.csv", "Name,Amount\nJules,3")]);
      assert.equal(await q("count").textContent(), "3");
      await cmd("pane", "files");
      await q("list").locator("button").last().click();
      assert.equal(await q("count").textContent(), "2");
      await q("display").evaluate((el) => {
        const d = new DataTransfer();
        d.items.add(new File(["Code,Value\n007,=test\n111,<b>"], "drop.csv"));
        el.dispatchEvent(new DragEvent("drop", { dataTransfer: d, bubbles: true, cancelable: true }));
      });
      await wait();
      assert.match(await q("display").innerText(), /007/);
      assert.equal(await q("display").locator("b").count(), 0);
      await click("export");
      await select("format", "csv");
      assert.match((await save()).toString(), /007,'=test/);
      await click("example");
    }
    await check();
    if (process.env.CC_SITE) {
      await load(site);
      await check();
    }
    for (const width of [1440, 1100, 900, 390, 320]) {
      await p.setViewportSize({ width, height: 900 });
      for (const tab of ["clean", "columns", "files", "export"]) {
        await cmd("pane", tab);
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          width + " " + tab,
        );
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      "Chooser, merge, deduplication, paste, drop, recovery, edits, downloads and five widths passed",
    );
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
