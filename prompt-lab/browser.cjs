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
    const JSZip = require("../exif-photo-border/vendor/jszip/jszip.min.js");
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (r.request().method() !== "GET" || decodeURIComponent(u.href).includes("PRIVATE_CONTENT"))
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

    const q = (id) => p.locator("#pl-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      view = (id) => p.locator('#pl [data-view="' + id + '"]').click();
    p.on("dialog", (d) => d.accept());
    async function download(id) {
      const [d] = await Promise.all([p.waitForEvent("download"), click(id)]);
      return fs.readFileSync(await d.path());
    }
    async function fit() {
      for (const width of [320, 390, 720, 930, 970, 1360]) {
        await p.setViewportSize({ width, height: 900 });
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          "overflow " + width,
        );
      }
    }
    async function check(target) {
      await p.setViewportSize({ width: 1440, height: 1040 });
      await p.goto(target, { waitUntil: "domcontentloaded" });
      await q("scoreB").filter({ hasText: "Pass" }).waitFor();
      assert(await q("runbar").isHidden());
      if (temp && target === url) await p.screenshot({ path: path.join(temp, "prompt-lab.png") });
      assert.match(await value("scoreA"), /Fail/);
      await fit();
      await view("report");
      assert.match(await value("summary"), /33% passed/);
      assert.match(await value("summary"), /100% passed/);
      assert.match(await value("pairs"), /Only B passed 2/);
      await q("filter").selectOption("Fail");
      assert.equal(await q("rows").locator("button").count(), 2);
      await view("rules");
      await q("limit").fill("4");
      await click("back");
      assert.match(await value("scoreB"), /Fail/);
      await click("reset");
      await q("promptA").fill("Note for {{client}} about {{topic}}");
      assert.equal(await q("replyA").inputValue(), "");
      assert((await q("replyB").inputValue()).includes("Maya"));
      const topic = p.locator('[data-field="topic"]');
      await topic.fill("PRIVATE_CONTENT");
      assert.match(await q("previewA").textContent(), /PRIVATE_CONTENT/);
      assert(await q("copyA").isEnabled());
      await q("replyA").fill("Maya, please download by 18 June");
      assert.match(await value("scoreA"), /Pass/);
      await click("duplicate");
      assert.equal(await topic.inputValue(), "PRIVATE_CONTENT");
      assert.equal(await q("replyA").inputValue(), "");
      await click("remove");
      await click("add");
      assert.equal(await topic.inputValue(), "");
      await q("example").selectOption("2");
      await q("replyA").fill('{"city":"Oslo","date":"3 March"}');
      assert.match(await value("scoreA"), /Pass/);
      await q("replyB").fill("Oslo");
      assert.match(await value("scoreB"), /Fail/);
      const project = await download("save");
      assert.equal(JSON.parse(project).cases[0].answers.B.text, "Oslo");
      await click("empty");
      await q("upload").setInputFiles({ name: "sample.json", mimeType: "application/json", buffer: project });
      await q("status").filter({ hasText: "Project opened" }).waitFor();
      assert.equal(await q("replyB").inputValue(), "Oslo");
      const csv = await download("csv");
      assert.match(csv.toString(), /Valid JSON/);
      const sample = await download("sample");
      assert.match(sample.toString(), /case_name/);
      await q("table").setInputFiles({
        name: "data.csv",
        mimeType: "text/csv",
        buffer: Buffer.from('case_name,input,city\n"<img src=x>",Town,Dhaka\n'),
      });
      await q("status").filter({ hasText: "Imported 1" }).waitFor();
      assert.equal(await q("cases").locator("img").count(), 0);
      await q("upload").setInputFiles({
        name: "bad.json",
        mimeType: "application/json",
        buffer: Buffer.from("{}"),
      });
      await q("status").filter({ hasText: "Use a Prompt Lab" }).waitFor();
      assert.equal(await q("name").inputValue(), "<img src=x>");
      await download("save");
      console.log(target, "passed", b.version());
    }
    await check(url);
    if (process.env.PO_SITE) await check(site);
    assert.deepEqual(errors, []);
    await context.close();
    await localTest(b, JSZip);
  } finally {
    await b.close();
  }
}
async function localTest(browser, JSZip) {
  const http = require("node:http"),
    os = require("node:os"),
    { start } = require("../local-ai-server/server/gateway.cjs");
  const root = path.join(__dirname, "../local-ai-server");
  const kit = await JSZip.loadAsync(fs.readFileSync(path.join(root, "server.zip")), { checkCRC32: true });
  for (const name of ["index.html", "engine.js", "app.js", "studio.css"]) {
    assert.equal(
      await kit.file("prompt-lab/" + name).async("text"),
      fs.readFileSync(path.join(__dirname, name), "utf8").replaceAll("\r\n", "\n"),
    );
  }
  assert(kit.file("lab.cjs") && kit.file("lab-client.js"));
  let requests = 0;
  const fixture = http.createServer(async (req, res) => {
    let body = "";
    for await (const x of req) body += x;
    if (req.url === "/api/tags") return res.end('{"models":[{"name":"qwen2.5:1.5b"}]}');
    if (req.url === "/api/show") return res.end("{}");
    assert.equal(req.url, "/api/chat");
    const payload = JSON.parse(body);
    assert.equal(payload.messages[0].role, "system");
    assert(!payload.messages[1].content.includes("{{"));
    requests++;
    setTimeout(
      () =>
        res.end(JSON.stringify({ message: { content: "Maya, download by 18 June" }, done: true, eval_count: 7 })),
      requests > 6 ? 350 : 10,
    );
  });
  await new Promise((r) => fixture.listen(0, "127.0.0.1", r));
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "pz-lab-"));
  const server = await start({
    dir: stateDir,
    apiPort: 0,
    adminPort: 0,
    runtime: "http://127.0.0.1:" + fixture.address().port,
  });
  const page = await browser.newPage();
  try {
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    page.on("dialog", (d) => d.accept());
    page.setDefaultTimeout(7000);
    const address = new URL(server.url);
    await page.route("**/*", (r) => {
      if (new URL(r.request().url()).origin !== address.origin) {
        errs.push("external");
        return r.abort();
      }
      return r.continue();
    });
    await page.goto(server.url);
    await page.locator("#runtime").filter({ hasText: "Connected" }).waitFor();
    await page.locator('a[href="/prompt-lab/"]').click();
    await page.locator("#pl-all").click();
    await page.locator("#pl-status").filter({ hasText: "Completed 6 requests" }).waitFor();
    assert.equal(requests, 6);
    assert.match(await page.locator("#pl-summary").innerText(), /33% passed/);
    await page.locator('[data-view="edit"]').click();
    await page.locator("#pl-run").click();
    await page.locator("#pl-stop").click();
    await page.locator("#pl-status").filter({ hasText: "Stopped" }).waitFor();
    assert.equal(await page.locator("#pl-replyB").inputValue(), "Maya, download by 18 June");
    assert((await fetch(address.origin + "/test", { method: "POST" })).status === 403);
    assert((await fetch(server.api + "/prompt-lab/")).status === 401);
    assert.deepEqual(errs, []);
    console.log(
      "Private dashboard, six local generations, cancellation and packaged assets passed with fixture.",
    );
  } finally {
    await page.close();
    server.close();
    fixture.close();
    fixture.closeAllConnections();
    fs.rmdirSync(stateDir);
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
