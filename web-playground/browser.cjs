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
    let hosted;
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
      if (u.hostname === "site.test") {
        const key = u.pathname.split("/").at(-1);
        if (!hosted?.file(key)) return r.abort();
        return r.fulfill({
          body: await hosted.file(key).async("nodebuffer"),
          contentType: { html: "text/html", css: "text/css", js: "text/javascript", png: "image/png" }[
            key.split(".").at(-1)
          ],
        });
      }
      if (u.hostname === "blocked.test") errors.push("network escaped preview policy");
      if (u.href.startsWith(origin)) {
        const file = path.resolve(dir, "..", "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""));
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

    const q = (id) => p.locator("#wp-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        console.log("Testing", id);
        const [d] = await Promise.all([
          p.waitForEvent("download", { timeout: 60000 }).catch(async (e) => {
            throw Error(e.message + " " + (await value("state")));
          }),
          click(id),
        ]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());
    async function check(location) {
      await p.setViewportSize({ width: 1440, height: 1030 });
      await p.goto(location, { waitUntil: "domcontentloaded", timeout: 60000 });

      await q("state").filter({ hasText: "Preview updated" }).waitFor();
      await p.waitForTimeout(800);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "playground.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1440]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#wp-top,#wp-actions,#wp-code,#wp-preview,#wp-work"),
            ]
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.id || el.tagName),
          ),
          [],
          String(width),
        );
      }

      const frame = p.frameLocator("#wp-stage iframe");
      const title = async (text) => frame.locator("h1").filter({ hasText: text }).waitFor();
      const tab = (name) => q("tabs").getByText(name, { exact: true }).click();
      const write = async (text) => {
        await p.locator(".cm-content").click();
        await p.keyboard.press("Control+a");
        await p.keyboard.insertText(text);
      };
      const restore = async (buffer) =>
        q("input").setInputFiles({ name: "project.json", mimeType: "application/json", buffer });
      await title("Blue hour");
      await tab("about.html");
      await title("Field Notes");
      await tab("index.html");
      await title("Blue hour");
      assert.equal(await q("stage").locator("iframe").getAttribute("sandbox"), "allow-scripts");
      await frame.locator("button").click();
      await title("Autumn pass");
      await click("console");
      assert.match(await value("log"), /Autumn pass/);
      await click("console");
      await frame.locator("a").click();
      await title("Field Notes");
      await frame.locator("a").click();
      await title("Blue hour");
      await q("device").selectOption("390x844");
      assert.equal(await frame.locator("body").evaluate(() => innerWidth), 390);
      await click("rotate");
      assert.equal(await frame.locator("body").evaluate(() => innerWidth), 844);
      await q("device").selectOption("fit");
      await click("expand");
      await click("expand");
      await click("settings");
      await click("dark");
      await click("wrap");
      await click("close");
      await click("find");
      await p.locator(".cm-search").waitFor();
      await p.locator(".cm-search button[name=close]").click();
      await q("divider").press("ArrowRight");
      assert.equal(await q("divider").getAttribute("aria-valuenow"), "53");
      await q("layout").getByText("Code").click();
      assert(!(await q("preview").isVisible()));
      await q("layout").getByText("Split").click();
      await click("host");
      await click("close");
      hosted = await JSZip.loadAsync(await save("zip"));
      assert.deepEqual(Object.keys(hosted.files).sort(), ["about.html", "index.html", "script.js", "styles.css"]);
      const exported = await hosted.file("index.html").async("string");
      assert(!/sandbox|postMessage|Content-Security-Policy/.test(exported));
      const live = await p.context().newPage();
      await live.goto("https://site.test/upload/index.html");
      await live.locator("button").click();
      assert.equal(await live.locator("h1").innerText(), "Autumn pass");
      await live.locator("a").click();
      assert.equal(await live.locator("h1").innerText(), "Field Notes");
      await live.close();
      await q("examples").selectOption("blank");
      await title("Hello, world!");
      await write('<h1 id="demo">Local page</h1>');
      await title("Local page");
      await click("checks");
      assert.match(await value("log"), /page title/);
      await click("checks");
      await tab("styles.css");
      await write("h1{color:rgb(111,22,33)}");
      await p.waitForFunction(() => document.querySelector("#wp-stage iframe").srcdoc.includes("111"));
      await p.waitForTimeout(400);
      assert.equal(await frame.locator("h1").evaluate((e) => getComputedStyle(e).color), "rgb(111, 22, 33)");
      await click("format");
      await p.waitForFunction(() => document.querySelector(".cm-content").textContent.includes("color: "));
      await tab("script.js");
      await write('document.querySelector("h1").textContent="Changed by JS";console.log("hello console");');
      await title("Changed by JS");
      hosted = await JSZip.loadAsync(await save("zip"));
      const autoPage = await hosted.file("index.html").async("string");
      assert.match(autoPage, /href="styles.css"/);
      assert.match(autoPage, /src="script.js"/);
      await click("scripts");
      await title("Local page");
      await click("scripts");
      await title("Changed by JS");
      await click("live");
      await write('throw Error("test runtime error")');
      assert.equal(await frame.locator("h1").innerText(), "Changed by JS");
      await click("run");
      await q("log").filter({ hasText: "test runtime error" }).waitFor();
      await click("undo");
      await click("run");
      await title("Changed by JS");
      await click("stop");
      assert.equal(await p.locator("#wp-stage iframe").count(), 0);
      await q("name").fill("My project");
      const project = await save("save");
      assert.equal(JSON.parse(project).name, "My project");
      await restore(project);
      await q("state").filter({ hasText: "Paused" }).waitFor();
      assert.equal(await p.locator("#wp-stage iframe").count(), 0);
      await click("run");
      await title("Changed by JS");
      await click("settings");
      await click("draft");
      await click("close");
      await q("examples").selectOption("list");
      await title("Shot list");
      await click("settings");
      await click("restore");
      assert.equal(await q("name").inputValue(), "My project");
      await click("settings");
      await click("forget");
      await click("close");
      await click("files");
      await q("new").fill("contact.html");
      await click("create");
      assert.match(await value("tabs"), /contact.html/);
      await q("page").selectOption("contact.html");
      await click("run");
      await title("Changed by JS");
      const image = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aLskAAAAASUVORK5CYII=",
        "base64",
      );
      await q("input").setInputFiles([
        {
          name: "index.html",
          mimeType: "text/html",
          buffer: Buffer.from('<h1>Assets</h1><img src="a.png"><img src="https://blocked.test/network.png">'),
        },
        { name: "a.png", mimeType: "image/png", buffer: image },
      ]);
      await q("state").filter({ hasText: "Paused" }).waitFor();
      await click("run");
      await title("Assets");
      await p.waitForTimeout(260);
      assert.equal(
        await frame
          .locator("img")
          .first()
          .evaluate((e) => e.naturalWidth),
        1,
      );
      hosted = await JSZip.loadAsync(await save("zip"));
      assert.deepEqual(await hosted.file("a.png").async("nodebuffer"), image);
      await restore(Buffer.from('{"version":1,"name":"bad","files":{"index.html":"ok","../x.js":"no"}}'));
      await q("state").filter({ hasText: "simple file names" }).waitFor();
      await title("Assets");
      console.log(location, "passed", b.version());
    }
    await check(url);
    if (process.env.PO_SITE) await check(site);
    // The preview deliberately throws once in each edition. No other errors are expected.
    assert.deepEqual(errors, Array(process.env.PO_SITE ? 2 : 1).fill("test runtime error"));
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
