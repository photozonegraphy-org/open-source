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

    const header = [
      "Received: from relay.test by inbox.test; Tue, 15 Dec 2026 14:03:14 +0000",
      "Authentication-Results: inbox.test; dkim=fail; spf=pass;",
      " dmarc=fail header.from=studiofixture.test",
      "Authentication-Results: relay.test; spf=softfail",
      "Received: by relay.test; Tue, 15 Dec 2026 14:02:44 +0000",
      "From: owner@studiofixture.test",
      "Reply-To: other@payments.test",
      "Subject: <img src='https://studiofixture.test'>",
      "",
      "body-should-be-excluded",
    ].join("\r\n");
    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      block = false;
      await p.setViewportSize({ width: 1370, height: 1010 });
      await p.goto(location);
      const frame = location === site ? p.frameLocator("#eh-frame") : p;
      const q = (id) => frame.locator("#eh-" + id),
        tab = (id) => frame.locator('[data-tab="' + id + '"]').click();
      await q("status").filter({ hasText: "Sample" }).waitFor();
      await p.waitForTimeout(400);
      block = true;
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "eh-preview.png") });
      await q("clear").click();
      assert(await q("report").isHidden());
      await q("file").setInputFiles({
        name: "original.eml",
        mimeType: "message/rfc822",
        buffer: Buffer.from(header + "x".repeat(280000)),
      });
      await q("domains").filter({ hasText: "studiofixture.test" }).waitFor();
      assert(!(await q("raw").inputValue()).includes("body-should"));
      assert.match(await q("notes").innerText(), /DMARC failure/);
      await q("source").selectOption("1");
      assert.match(await q("checks").textContent(), /softfail/);
      if (location === site)
        assert(await p.evaluate(() => document.querySelector("#eh-frame").contentDocument === null));
      await tab("route");
      assert.match(await q("hops").innerText(), /\+30s/);
      await tab("fields");
      await q("filter").fill("subject");
      assert.equal(await q("list").locator(":scope > div").count(), 1);
      assert(!(await frame.locator("#lm img").count()));
      const [file] = await Promise.all([p.waitForEvent("download"), q("save").click()]);
      const content = fs.readFileSync(await file.path(), "utf8");
      assert(!/studiofixture|payments|owner|@|2026/.test(content));
      assert.deepEqual(JSON.parse(content).reports[0].dkim, ["fail"]);
      await tab("overview");
      await q("expected").fill("correct.test");
      await q("notes").filter({ hasText: "Expected domain differs" }).waitFor();
      for (const width of [320, 390, 768, 921, 1050, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        await p.waitForTimeout(120);
        assert(
          await q("domains").evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          "panel overflow " + width,
        );
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          "page overflow " + width,
        );
      }
      await q("file").setInputFiles({
        name: "headers.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("From: user@test.example"),
      });
      await q("domains").filter({ hasText: "test.example" }).waitFor();
      await q("raw").fill("invalid");
      await q("status").filter({ hasText: "Expected raw" }).waitFor();
      assert(await q("report").isHidden());
      await q("raw").fill(header);
      await q("run").click();
      assert.match(await q("domains").innerText(), /studiofixture/);
      await q("clear").click();
      assert.equal(await q("raw").inputValue(), "");
      assert.equal(await q("list").textContent(), "");
      assert(await q("raw").evaluate(() => !localStorage.length && !sessionStorage.length));
      console.log("Passed EML import, report switching, timeline, redaction, filters and layout", location);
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
