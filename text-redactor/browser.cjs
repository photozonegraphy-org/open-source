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

    const f = p.frameLocator("#text-editor");
    const q = (id) => f.locator("#" + id),
      click = (id) => q(id).click(),
      wait = () => p.waitForTimeout(320);
    const load = async (location) => {
      await p.goto(location);
      await q("preview").getByText("EMAIL_1", { exact: false }).first().waitFor();
      await wait();
      console.log(location, await q("summary").textContent());
    };
    await load(url);
    if (temp) await p.screenshot({ path: path.join(temp, "tr.png") });

    const input = () => q("input");
    const preview = () => q("preview").textContent();
    async function check() {
      const requests = [];
      const monitor = (r) => requests.push(r.url());
      p.on("request", monitor);
      assert(await p.evaluate(() => document.querySelector("iframe#text-editor").contentDocument === null));
      const sample = await preview();
      assert(!/Jordan|Atlas|example|555|192\.0/.test(sample));
      assert.equal(sample.match(/\[EMAIL_1\]/g).length, 2);
      assert(sample.includes("Ticket [NUMBER_1]"));
      assert(await q("save").isDisabled());
      await click("toggle");
      assert((await preview()).includes("80641295"));
      await click("restore");
      assert.equal(await preview(), sample);
      await click("hide");
      assert(!(await input().isVisible()));
      assert(!(await q("terms").isVisible()));
      await click("hide");
      await click("clear");
      assert.equal(await input().inputValue(), "");
      const mixed =
        "Ticket from Lee\nEmail: test+dev@example.org\n\n<img src=https://example.org/a>\n\nLee called 202-555-0111";
      await input().fill(mixed);
      await wait();
      assert.equal(await q("preview").locator("img").count(), 0);
      await input().evaluate((e) => {
        e.focus();
        e.setSelectionRange(12, 15);
        e.dispatchEvent(new Event("select"));
      });
      await click("mark");
      const clean = await preview();
      assert(!/Lee|example|555|test\+dev/.test(clean), clean);
      await click("approve");
      await click("copy");
      console.log(await q("status").textContent());
      const [d] = await Promise.all([p.waitForEvent("download"), click("save")]);
      assert.equal(d.suggestedFilename(), "redacted.txt");
      assert.equal(fs.readFileSync(await d.path(), "utf8"), clean);
      await q("mode").selectOption("plain");
      assert(await q("save").isDisabled());
      assert((await preview()).includes("[REDACTED]"));
      await q("mode").selectOption("blocks");
      assert((await preview()).includes("████"));
      await q("mode").selectOption("remove");
      assert(!(await preview()).includes("Lee"));
      await click("type-email");
      assert((await preview()).includes("test+dev@example.org"));
      await click("all");
      assert(!(await preview()).includes("example"));
      await q("terms").fill("x".repeat(257));
      await wait();
      assert.equal(await preview(), "");
      assert(await q("save").isDisabled());
      const pick = async (buffer) => {
        const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
        await chooser.setFiles({ name: "original.log", mimeType: "text/plain", buffer });
        await wait();
      };
      await pick(Buffer.from("Hello 世界\r\n192.0.2.5\r\npassWord = sample only"));
      assert.equal(await preview(), "Hello 世界\n[IP_1]\n[SECRET_1]");
      await pick(Buffer.from([0, 255, 1]));
      assert.match(await q("status").textContent(), /Could not open/);
      await click("clear");
      assert.equal(await preview(), "");
      await input().press("Control+z");
      assert.equal(await input().inputValue(), "");
      await click("demo");
      for (const width of [320, 390, 680, 800, 1120, 1530]) {
        await p.setViewportSize({ width, height: 900 });
        await wait();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width));
        const metrics = await q("lm").evaluate((e) => [
          e.scrollWidth,
          e.clientWidth,
          document.body.offsetHeight,
          innerHeight,
        ]);
        assert(
          metrics[0] <= metrics[1] + 1 && metrics[2] <= metrics[3] + 3,
          JSON.stringify([width, metrics]),
        );
      }
      p.off("request", monitor);
      assert.deepEqual(requests, []);
      console.log(
        "Passed local review, manual terms, exports, UTF-8, input clearing, isolation and viewport tests",
      );
    }
    await check();
    if (process.env.PO_SITE) {
      await load(site);
      await check();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
