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
      if (r.request().method() !== "GET" || decodeURIComponent(u.href).includes("alicefixture"))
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

    const q = (id) => p.locator("#em-" + id);
    const tab = (id) => p.locator('[data-tab="' + id + '"]').click();

    async function save(id) {
      const [download] = await Promise.all([p.waitForEvent("download", { timeout: 10000 }), q(id).click()]);
      return fs.readFileSync(await download.path());
    }

    const fixture = require("./test.cjs");
    let dialogs = 0,
      workers = 0;
    p.on("dialog", (d) => {
      dialogs++;
      d.accept();
    });
    p.on("worker", () => workers++);
    const file = (name, body) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.from(body) });
    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      await p.setViewportSize({ width: 1390, height: 1040 });
      await p.goto(location);
      await q("status").filter({ hasText: "Sample" }).waitFor();
      assert.equal(await q("list").locator("button").count(), 4);
      await p.evaluate(() => {
        window.mainParses = 0;
        const parse = EML.parse;
        EML.parse = (...args) => {
          window.mainParses++;
          return parse(...args);
        };
      });
      if (temp && location === url)
        await p.screenshot({ path: path.join(temp, "em-preview.png"), timeout: 60000 });
      await q("next").click();
      assert.match(await q("subject").textContent(), /booking/);
      await q("prev").click();
      await q("input").setInputFiles([file("bad.eml", "broken")]);
      await q("errors").filter({ hasText: "headers" }).waitFor();
      assert.equal(await q("list").locator("button").count(), 4);
      await q("input").setInputFiles([
        file("proof.eml", fixture),
        file(
          "other.eml",
          "From: Friend\nSubject: Other\nContent-Type: text/html\n\n<p>Team meeting</p><img src='https://alicefixture.test/'>",
        ),
      ]);
      await q("status").filter({ hasText: "2 open" }).waitFor();
      assert.equal(await q("subject").innerText(), "Café proofs");
      assert.equal(await q("message").locator("b").innerText(), "Read HTML");
      assert.equal(
        await q("message")
          .locator("script,a,iframe,image,img,svg,style,base,form,input,[style],[src],[href]")
          .count(),
        0,
      );
      assert.equal(await p.evaluate(() => window.bad), undefined);
      await tab("plain");
      assert.equal((await q("plain").innerText()).trim(), "Read ✓");
      await tab("headers");
      await q("find").fill("received");
      assert.equal(await q("fields").locator("dt").count(), 2);
      await tab("source");
      await q("raw").filter({ hasText: "quoted-printable" }).waitFor();
      await tab("files");
      assert.equal(await q("parts").locator("button").count(), 3);
      const [down] = await Promise.all([p.waitForEvent("download"), q("parts").locator("button").last().click()]);
      assert.equal(down.suggestedFilename(), "secret.exe.bin");
      assert.deepEqual([...fs.readFileSync(await down.path())], [65, 66, 67, 0, 255]);
      const zip = await JSZip.loadAsync(await save("zip"));
      assert.deepEqual(Object.keys(zip.files), ["proof.txt", "proof (2).txt", "secret.exe.bin"]);
      assert.deepEqual([...(await zip.file("proof (2).txt").async("uint8array"))], [65, 66, 67, 0, 255]);
      assert.equal(JSON.parse((await save("json")).toString()).attachments.length, 3);
      assert.match((await save("txt")).toString(), /Café proofs/);
      await q("search").fill("meeting");
      assert.equal(await q("subject").innerText(), "Other");
      await tab("message");
      assert.match(await q("message").innerText(), /Team meeting/);
      await q("only").check();
      assert(await q("empty").isVisible());
      await q("search").fill("");
      assert.equal(await q("count").innerText(), "1 of 2");
      await q("expand").click();
      await p.keyboard.press("Escape");
      assert.equal(await q("expand").getAttribute("aria-pressed"), "false");
      for (const width of [320, 390, 768, 851, 1050, 1440]) {
        await p.setViewportSize({ width, height: 850 });
        for (const id of ["message", "headers", "source", "files", "plain"]) {
          await tab(id);
          assert(
            await p.evaluate(
              () =>
                document.documentElement.scrollWidth <= innerWidth + 1 &&
                document.querySelector("#lm").scrollWidth <= document.querySelector("#lm").clientWidth + 1,
            ),
            id + " at " + width,
          );
        }
      }
      await q("remove").click();
      await q("only").uncheck();
      assert.equal(await q("subject").innerText(), "Other");
      await q("clear").click();
      assert.equal(await q("list").locator("button").count(), 0);
      assert(!(await p.locator("#lm").textContent()).includes("AliceFixture"));
      await p.evaluate(() => {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File(["Subject: Dropped\n\nDone"], "a.eml"));
        document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true }));
      });
      await q("subject").filter({ hasText: "Dropped" }).waitFor();
      assert.equal(await p.evaluate(() => window.mainParses), 0, "Worker should process valid files");
      await p.evaluate(() => {
        window.Worker = undefined;
      });
      await q("input").setInputFiles([file("fallback.eml", "Subject: Fallback\n\nFallback OK")]);
      await q("subject").filter({ hasText: "Fallback" }).waitFor();
      assert.equal(await p.evaluate(() => window.mainParses), 1);
      console.log(location, "passed");
    }
    assert.equal(dialogs, process.env.PO_SITE ? 4 : 2);
    assert(workers > 0);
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
