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
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [];
    let downloadCount = 0;
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (r.request().method() !== "GET" || decodeURIComponent(u.href).includes("PRIVATE_CONTENT"))
        errors.push(u.hostname);
      if (u.hostname === "huggingface.co") {
        downloadCount++;
        return r.abort();
      }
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

    const q = (id) => p.locator("#ac-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        console.log("Testing", id);
        const [d] = await Promise.all([
          p.waitForEvent("download", { timeout: 60000 }).catch(async (e) => {
            throw Error(e.message + " " + (await value("status")));
          }),
          click(id),
        ]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());
    async function check(location) {
      await p.setViewportSize({ width: 1440, height: 1230 });
      await p.goto(location, { waitUntil: "domcontentloaded", timeout: 60000 });

      await q("load").filter({ hasText: "542 MB" }).waitFor();
      await p.waitForTimeout(800);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "chat.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1440]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#ac-grid,#ac-main,#ac-options,#ac-form,#ac-tabs"),
            ]
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.id || el.tagName),
          ),
          [],
          String(width),
        );
      }
      const upload = async (id, files) => {
        const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
        await chooser.setFiles(files);
      };

      const ask = async (text) => {
        await q("question").fill(text);
        await q("question").press("Enter");
        return p.locator(".ac-a").last().innerText();
      };
      const before = downloadCount;
      assert.match(await ask("What is 15% of 240?"), /36$/);
      assert.match(await ask("Convert 5 km to m"), /5000 m/);
      assert.match(await ask("What is the weather today?"), /live information/);
      await click("notesTab");
      const source = 'PRIVATE_CONTENT <img src=x onerror="window.injected=1"> alligator';
      await upload("import", {
        name: "notes.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Monday\n" + source),
      });
      await q("sourceStatus").filter({ hasText: "2 lines" }).waitFor();
      assert.match(await ask("alligator"), /Line 2/);
      assert.equal(await p.locator("#ac-thread img").count(), 0);
      assert.match(await ask("crocodile"), /couldn’t find/);
      assert((await save("export")).toString().includes(source));
      await click("clear");
      assert.equal(await q("notes").inputValue(), "");
      assert.equal(await p.locator(".ac-turn").count(), 0);
      await click("try");
      await click("send");
      assert.match(await value("thread"), /Friday/);
      await click("chat");
      await q("model").selectOption("1");
      assert.match(await value("load"), /1.61 GB/);
      await q("model").selectOption("0");
      await q("question").fill("Draft a message PRIVATE_CONTENT");
      await click("send");
      assert.match(await value("load"), /Load & send/);
      assert.equal(downloadCount, before);
      await click("load");
      await q("status").filter({ hasText: "could not run" }).waitFor({ timeout: 40000 });
      assert.equal(await q("question").inputValue(), "Draft a message PRIVATE_CONTENT");
      assert(downloadCount > before);
      assert.match(await ask("2+2"), /4$/);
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
