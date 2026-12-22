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

    const q = (id) => p.locator("#da-" + id);
    const tab = (id) => p.locator('[data-tab="' + id + '"]').click();
    const stats = () => q("metrics").locator("strong").allTextContents();
    async function save(fmt) {
      await q("format").selectOption(fmt);
      const [download] = await Promise.all([p.waitForEvent("download"), q("export").click()]);
      return fs.readFileSync(await download.path(), "utf8");
    }
    const record = (n, dkim, spf, disp = "none") =>
      "<record><row><source_ip>2001:db8::1</source_ip><count>" +
      n +
      "</count><policy_evaluated><dkim>" +
      dkim +
      "</dkim><spf>" +
      spf +
      "</spf><disposition>" +
      disp +
      "</disposition></policy_evaluated></row><identifiers><header_from>mailfixture.org</header_from></identifiers><auth_results><dkim><domain>other.example</domain><result>pass</result><selector>sel1</selector></dkim></auth_results></record>";
    const report = (id, body, namespace = false) =>
      "<feedback" +
      (namespace ? ' xmlns="urn:ietf:params:xml:ns:dmarc-2.0"' : "") +
      "><report_metadata><org_name>=mailfixture</org_name><report_id>" +
      id +
      "</report_id><date_range><begin>1704067200</begin><end>1704153599</end></date_range></report_metadata><policy_published><domain>mailfixture.org</domain><p>reject</p></policy_published>" +
      body +
      "</feedback>";
    const xml = report("raw", record(40, "pass", "fail") + record(9, "fail", "fail", "reject"));
    const gzip = require("node:zlib").gzipSync(report("gzip", record(50, "fail", "pass", "pass"), true));
    const archive = new JSZip();
    archive.file("nested/a.xml", report("zip", record(1, "", "fail")));
    const zip = await archive.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    const file = (name, data) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.from(data) });
    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      await p.setViewportSize({ width: 1390, height: 1060 });
      await p.goto(location);
      await q("status").filter({ hasText: "Sample" }).waitFor();
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "da-preview.png") });
      await tab("records");
      await q("next").click();
      assert.match(await q("page").innerText(), /2 of 2/);
      await q("file").setInputFiles([
        file("test.xml", xml),
        file("copy.xml", xml),
        file("test.gz", gzip),
        file("bundle.zip", zip),
      ]);
      await q("status").filter({ hasText: "3 added · 1 duplicate" }).waitFor();
      assert.deepEqual(await stats(), ["100", "90.0%", "9", "1"]);
      assert.match(await q("issues").innerText(), /Overlapping/);
      const data = JSON.parse(await save("json"));
      assert.equal(data.summary.unknown, 1);
      assert.equal(data.summary.raw, 9);
      assert.equal(data.summary.reject, 9);
      assert.equal(data.summary.dkim, 40);
      assert.equal(data.summary.spf, 50);
      await q("result").selectOption("raw");
      assert.equal((await stats())[0], "9");
      await q("table").getByText("Records", { exact: true }).click();
      await q("table").getByText("Inspect").click();
      assert.match(await q("detail").innerText(), /other.example/);
      await p.keyboard.press("Escape");
      assert((await save("csv")).includes("'=mailfixture"));
      await q("reset").click();
      await q("start").fill("2024-01-02");
      assert.equal((await stats())[0], "0");
      assert(await q("export").isDisabled());
      await q("reset").click();
      await q("query").fill("sel1");
      assert.equal((await stats())[0], "100");
      await tab("reports");
      await q("reports").getByText("Remove").first().click();
      assert.equal((await stats())[0], "51");
      await q("clear").click();
      for (const bad of [
        "<!DOCTYPE feedback><feedback/>",
        report("invalid", record("-1", "pass", "pass")),
        "<bad/>",
      ]) {
        await q("paste").click();
        await q("xml").fill(bad);
        await q("read").click();
        await q("status").filter({ hasText: "0 added" }).waitFor();
        assert(await q("issues").isVisible());
        assert.equal((await stats())[0], "0");
      }
      await q("xml").fill(xml);
      await q("read").click();
      await q("status").filter({ hasText: "1 added" }).waitFor();
      assert.match(await save("txt"), /Messages 49/);
      await p.evaluate(
        (xml) => {
          const dt = new DataTransfer();
          dt.items.add(new File([xml], "drag.xml", { type: "application/xml" }));
          document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true }));
        },
        report("drop", record(2, "pass", "pass")),
      );
      await q("status").filter({ hasText: "2 loaded" }).waitFor();
      assert.equal((await stats())[0], "51");
      for (const view of ["sources", "records", "timeline", "reports"]) {
        await tab(view);
        for (const width of [320, 390, 768, 1024, 1440]) {
          await p.setViewportSize({ width, height: 900 });
          assert(
            await p.evaluate(
              () =>
                document.documentElement.scrollWidth <= innerWidth + 1 &&
                document.querySelector("#lm").scrollWidth <= document.querySelector("#lm").clientWidth + 1,
            ),
            view + " " + width,
          );
        }
      }
      console.log("Passed reports, uploads, errors, filters, records, privacy, downloads, layouts", location);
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
