const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.JW_OUT;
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
      if (u.href === site && process.env.JW_SITE) return r.fulfill({ path: process.env.JW_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#jw-" + id),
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
      await p.waitForFunction(() => document.querySelector("#jw-valid")?.textContent.includes("Valid"));
      await wait();
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "jw-screen.png") });

    const put = async (s) => {
      await q("input").fill(s);
      await wait();
    };
    const text = () => q("display").innerText();
    const picker = async (files) => {
      const [dialog] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await dialog.setFiles(files);
      await wait();
    };
    const payload = (name, s) => ({ name, mimeType: "", buffer: Buffer.from(s) });
    const check = async () => {
      assert.match(await text(), /9321084291132456789/);
      await cmd("mode", "diff");
      assert.equal(JSON.parse((await save()).toString()).length, 4);
      await click("swap");
      assert.match(await text(), /9321084291132456790/);
      await click("example");
      await q("mask").check();
      assert.ok(!(await text()).includes("avery@example.com"));
      await cmd("mode", "tree");
      await p.locator(".jw-node").filter({ hasText: "orders" }).click();
      assert.equal(await q("path").inputValue(), "/orders");
      await cmd("mode", "csv");
      assert.match((await save()).toString(), /Photo book/);
      await cmd("mode", "types");
      assert.match(await text(), /export type Payload = Array/);
      await cmd("mode", "lines");
      assert.equal((await text()).trim().split("\n").length, 2);
      await click("parent");
      assert.equal(await q("path").inputValue(), "");
      await click("clear");
      const a = payload("numbers.json", '{"id":9223372036854775807,"value":false}');
      const b = payload("other.json", '{"id":9223372036854775807,"value":true}');
      await picker([a, b]);
      assert.deepEqual(JSON.parse((await save()).toString()), [
        { op: "replace", path: "/value", value: true },
      ]);
      await picker([a]);
      await cmd("mode", "json");
      await select("indent", "0");
      assert.equal((await save()).toString(), a.buffer.toString());
      await picker([payload("events.ndjson", '{"name":"Lucy"}\n{"name":"Jay"}\n')]);
      assert.equal(await q("format").inputValue(), "lines");
      assert.deepEqual(JSON.parse(await text()), [{ name: "Lucy" }, { name: "Jay" }]);
      await q("input").evaluate((el) => {
        const dt = new DataTransfer();
        dt.items.add(new File(['{"x":"<svg onload=oops>"}'], "demo.json"));
        el.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
      });
      await wait();
      assert.match(await text(), /svg onload/);
      assert.equal(await q("display").locator("svg").count(), 0);
      await put('{"x":true,\n"x":3}');
      assert.ok(await q("download").isDisabled());
      await click("locate");
      assert.equal(await q("input").evaluate((el) => el.selectionStart), 11);
      await put('{"data":[1,2,3]}');
      await q("path").fill("/data/2");
      assert.equal(await text(), "3");
      await click("root");
      await put('{"date":"2026-12-20","name":"test","Api-Key":"hidden"}');
      await q("mask").check();
      assert.doesNotMatch((await save()).toString(), /hidden/);
      await click("clear");
      assert.equal(await q("input").inputValue(), "");
      assert.ok(await q("copy").isDisabled());
    };
    await check();
    if (process.env.JW_SITE) {
      await load(site);
      await check();
    }
    await click("example");
    for (const width of [1440, 1100, 900, 390, 320]) {
      await p.setViewportSize({ width, height: 900 });
      for (const tab of ["json", "diff", "types", "tree", "csv", "lines"]) {
        await cmd("mode", tab);
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          width + " " + tab,
        );
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      "File picker, drop, validation, precision, redaction, tree, patch, exports and responsive views passed",
    );
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
