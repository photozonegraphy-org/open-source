const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.DM_OUT;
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
      if (u.href === site && process.env.DM_SITE) return r.fulfill({ path: process.env.DM_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#dm-" + id),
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
      await p.waitForFunction(() => document.querySelector("#dm-summary")?.textContent.includes("change"));
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "dm-screen.png") });

    const source = (name, text) => ({ name, mimeType: "", buffer: Buffer.from(text) });
    const upload = async (id, files) => {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
      await chooser.setFiles(files);
      await wait();
    };
    async function testUI() {
      assert.match(await q("summary").textContent(), /4 changes/);
      assert.ok((await q("display").locator("mark").count()) > 0);
      await click("a");
      await click("next");
      await click("both");
      await cmd("pane", "result");
      assert.match(await q("preview").inputValue(), /version: 1.4/);
      assert.match(await q("preview").inputValue(), /format: jpeg[\s\S]*format: webp/);
      await cmd("pane", "compare");
      await click("undo");
      await click("redo");
      await select("all", "a");
      await cmd("pane", "patch");
      assert.ok(await q("download").isDisabled());
      await click("clear");
      await q("input0").fill("North\nold\nend\n");
      await q("input1").fill("north\nnew\nend\n");
      await wait();
      await q("fold").check();
      await cmd("pane", "compare");
      assert.equal((await save()).toString(), "North\nnew\nend\n");
      await click("both");
      assert.equal((await save()).toString(), "North\nold\nnew\nend\n");
      await q("fold").uncheck();
      const a = source("example.txt", "1\r\nbefore\r\n3\r\n");
      const b = source("new.txt", "1\nafter\n3\n");
      await upload("open", [a, b]);
      assert.equal((await save()).toString(), "1\r\nafter\r\n3\r\n");
      await cmd("pane", "patch");
      const patch = (await save()).toString();
      assert.match(patch, /--- a\/example.txt\n\+\+\+ b\/example.txt/);
      assert.match(patch, /-before\n\+after\n/);
      await click("options");
      await select("eol", "lf");
      await q("unified").check();
      await cmd("pane", "compare");
      assert.equal((await save()).toString(), "1\nafter\n3\n");
      await upload("open1", [source("binary.bin", "\0\0")]);
      assert.match(await q("alert").innerText(), /Binary/);
      assert.equal((await save()).toString(), "1\nafter\n3\n");
      await q("files")
        .locator("[data-side='1']")
        .evaluate((e) => {
          const transfer = new DataTransfer();
          transfer.items.add(new File(["<script>test</script>"], "drop.txt"));
          e.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, cancelable: true, bubbles: true }));
        });
      await wait();
      assert.equal((await save()).toString(), "<script>test</script>");
      assert.equal(await q("display").locator("script").count(), 0);
      await click("clear");
      await upload("open0", [a]);
      await upload("open1", [b]);
      await click("swap");
      assert.equal((await save()).toString(), "1\nbefore\n3\n");
      await q("unified").uncheck();
      await click("options");
      await click("example");
    }
    await testUI();
    if (process.env.DM_SITE) {
      await load(site);
      await testUI();
    }
    for (const width of [1440, 1100, 900, 390, 320]) {
      await p.setViewportSize({ width, height: 900 });
      for (const tab of ["compare", "edit", "result", "patch"]) {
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
      "Picker, drop, change selection, history, patch, CRLF, invalid files, escaping and five widths passed",
    );
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
