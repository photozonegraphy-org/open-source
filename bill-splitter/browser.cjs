const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.PO_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [];
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.href.startsWith(origin)) {
        const file = path.resolve(
          dir,
          "..",
          "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""),
        );
        if (file.startsWith(path.dirname(dir) + path.sep) && fs.existsSync(file)) {
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (u.href === site && process.env.PO_SITE) return r.fulfill({ path: process.env.PO_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#bs-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        const [d] = await Promise.all([p.waitForEvent("download"), click(id)]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    async function check(location) {
      await p.setViewportSize({ width: 1530, height: 1060 });
      await p.goto(location);
      await q("total").waitFor();
      assert.equal(await value("total"), "103.60");
      assert.equal(await q("payments").locator("div").count(), 3);
      const csv = await save("csv"),
        json = await save("save");
      assert.match(csv.toString(), /Shared plates.*73\.60/);
      assert.equal(JSON.parse(json).items.length, 3);
      if (temp && location === url) {
        fs.writeFileSync(path.join(temp, "bill.csv"), csv);
        fs.writeFileSync(path.join(temp, "bill.json"), json);
        await p.screenshot({ path: path.join(temp, "bill.png") });
      }
      await click("copy");
      assert.match(await p.evaluate(() => navigator.clipboard.readText()), /Noah → Maya · USD 6.40/);
      await p.evaluate(() => {
        window.print = () => (window.printed = document.querySelector("#bs-details").open);
      });
      await click("print");
      await p.emulateMedia({ media: "print" });
      assert.ok(await q("work").isHidden());
      assert.ok(await q("balances").isVisible());
      await p.emulateMedia({ media: "screen" });
      assert.ok(await p.evaluate(() => window.printed));
      for (const width of [320, 390, 768, 1040, 1120, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        if (width === 390) {
          await q("mobile").locator("a").click();
          assert.ok(await q("output").isVisible());
        }
        const overflow = await p.evaluate(() =>
          [document.documentElement, ...document.querySelectorAll("#lm,#bs-work")].map(
            (e) => e.scrollWidth - e.clientWidth,
          ),
        );
        assert.ok(
          overflow.every((n) => n <= 1),
          width + " overflow " + overflow,
        );
      }
      await click("new");
      assert.ok(await q("csv").isDisabled());
      await q("amount").fill("20");
      await q("payer").selectOption("1");
      await click("addperson");
      await q("people").locator("input").last().fill("Renée");
      await q("shares").locator("button").last().click();
      assert.match(await value("payments"), /10.00/);
      await click("every");
      await q("mode").selectOption("weights");
      await q("shares").locator("input").first().fill("2");
      assert.match(await value("balances"), /10.00/);
      await q("mode").selectOption("exact");
      const first = q("shares").locator("input").first();
      assert.equal(await first.inputValue(), "10.00");
      await first.fill("11");
      assert.ok(await q("output").isHidden());
      await first.fill("10");
      if (!(await q("discount").isVisible())) await q("extras").locator("summary").click();
      await q("discountkind").selectOption("fixed");
      await q("discount").fill("2");
      await q("tax").fill("10");
      await q("tip").fill("5");
      assert.equal(await value("total"), "20.70");
      await click("duplicate");
      assert.equal(await value("total"), "41.40");
      await click("delete");
      await click("undo");
      assert.equal(await value("total"), "41.40");
      await click("redo");
      assert.equal(await value("total"), "20.70");
      await click("add");
      await q("amount").fill("3,51");
      assert.equal(await value("total"), "24.21");
      await q("currency").selectOption("JPY");
      assert.ok(await q("save").isDisabled());
      await q("currency").selectOption("KWD");
      assert.equal(await value("total"), "24.210");
      await q("people").locator("button").nth(1).click();
      assert.match(await value("status"), /Reassign/);
      await q("example").selectOption("home");
      assert.equal(await value("total"), "1,832.00");
      await q("example").selectOption("trip");
      assert.equal(await value("total"), "559.50");
      async function upload(buffer) {
        const [f] = await Promise.all([p.waitForEvent("filechooser"), click("load")]);
        await f.setFiles({ name: "bill.json", mimeType: "application/json", buffer });
      }
      await upload(Buffer.from("{}"));
      await q("status")
        .filter({ hasText: /Unable to open/ })
        .waitFor();
      assert.equal(await value("total"), "559.50");
      await upload(json);
      await p.getByText("103.60", { exact: true }).first().waitFor();
      assert.deepEqual(await save("csv"), csv);
      const unsafe = JSON.parse(json);
      unsafe.people[0] = "<b>Guest</b>";
      unsafe.unrelated = "omit";
      await upload(Buffer.from(JSON.stringify(unsafe)));
      await q("balances").getByText("<b>Guest</b>", { exact: true }).waitFor();
      assert.ok(!("unrelated" in JSON.parse(await save("save"))));
      await q("shares").locator("button").last().click();
      await q("people").locator("button").last().click();
      assert.equal(await q("people").locator("input").count(), 3);
      await q("example").selectOption("meal");
      await q("mode").selectOption("weights");
      await q("shares").locator("input").first().fill("0");
      assert.match(await value("balances"), /Maya/);
      console.log(location, "passed", b.version());
    }
    await check(url);
    if (process.env.PO_SITE) await check(site);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
