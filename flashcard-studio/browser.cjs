const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.FS_OUT;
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
      if (u.href === site && process.env.FS_SITE) return r.fulfill({ path: process.env.FS_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#fs-" + id),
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
      await p.waitForFunction(() => document.querySelector("#fs-summary")?.textContent.includes("card"));
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "fs-screen.png") });

    async function upload(name, buffer) {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles({ name, mimeType: "", buffer: Buffer.from(buffer) });
      await wait();
    }
    async function check() {
      assert.match(await q("stage").innerText(), /La biblioteca/);
      await p.keyboard.press("s");
      await select("filter", "star");
      await p.locator(".fs-prompt").click();
      assert.match(await q("stage").innerText(), /Library/);
      await p.reload();
      await q("grades").waitFor();
      await p.keyboard.press("3");
      assert.match(await q("stage").innerText(), /Review complete/);
      await select("filter", "due");
      assert.match(await q("stage").innerText(), /El cuaderno/);
      await click("choice");
      await p.locator("[data-option]").filter({ hasText: "Notebook" }).click();
      assert.match(await q("stage").innerText(), /Correct/);
      await click("nextcard");
      await p.reload();
      assert.match(await q("stage").innerText(), /La ventana/);
      await click("new");
      await q("subject").fill("Music");
      await click("confirm");
      await q("front").fill("First note");
      await q("back").fill("Do");
      await click("add");
      await click("paste");
      await q("source").fill("Second note\tRe\nThird note\tMi");
      await q("append").check();
      await click("confirm");
      assert.match(await q("summary").innerText(), /3 cards/);
      await click("write");
      for (const a of ["do", "miss", " MI "]) {
        await q("input").fill(a);
        await q("input").press("Enter");
        await click("nextcard");
      }
      assert.match(await q("stage").innerText(), /2 of 3 correct/);
      await click("retry");
      assert.match(await q("stage").innerText(), /Second note/);
      await click("pass");
      await click("nextcard");
      assert.match(await q("stage").innerText(), /0 of 1 correct/);
      const backup = await save();
      assert.equal(JSON.parse(backup).decks.length, 3);
      await click("manage");
      assert.match((await save("csv")).toString(), /Third note/);
      await q("search").fill("Second");
      assert.equal(await p.locator("[data-edit]").count(), 1);
      await p.locator("[data-edit]").click();
      await q("front").fill("Chorus");
      await click("add");
      await click("delete");
      await click("confirm");
      await upload("study.json", backup);
      await click("confirm");
      await click("manage");
      assert.match(await q("list").innerText(), /Second note/);
      await upload("bad.json", "{}");
      assert.match(await q("message").innerText(), /Import failed/);
      await upload("French.csv", "Question,Answer\nBonjour,Hello\nAu revoir,Goodbye");
      await click("confirm");
      await click("study");
      assert.match(await q("stage").innerText(), /Bonjour/);
      await p.evaluate(() => {
        const dt = new DataTransfer();
        dt.items.add(new File(["<b>hello</b>\tworld"], "test.tsv"));
        document.getElementById("lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
      });
      await click("confirm");
      assert.match(await q("stage").innerText(), /<b>hello/);
      await click("study");
      await click("flip");
      await click("flip");
      await click("choice");
      await q("input").fill("world");
      await q("input").press("Enter");
      assert.match(await q("stage").innerText(), /Correct/);
      await click("manage");
      for (const width of [1440, 1100, 900, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        for (const mode of ["manage", "study", "write", "choice"]) {
          await click(mode);
          const overflow = await p.evaluate(() =>
            Math.max(
              document.documentElement.scrollWidth - innerWidth,
              ...[...document.querySelectorAll("#lm,#fs-stage,#fs-editor,#fs-panel,.lm-bar")].map(
                (e) => e.scrollWidth - e.clientWidth,
              ),
            ),
          );
          assert.ok(overflow <= 1, width + " " + mode + " overflow " + overflow);
        }
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      assert.deepEqual(errors, []);
      console.log(p.url(), "OK");
    }
    await check();
    if (process.env.FS_SITE) {
      await load(site);
      await check();
    }
    await p.addInitScript(() =>
      Object.defineProperty(window, "localStorage", {
        get() {
          throw Error("storage blocked");
        },
      }),
    );
    await load(url);
    assert.match(await q("summary").innerText(), /Unsaved/);
    await click("flip");
    assert.match(await q("stage").innerText(), /Library/);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
