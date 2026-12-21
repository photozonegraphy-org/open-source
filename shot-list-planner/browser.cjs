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

    const q = (id) => p.locator("#sp-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        const [d] = await Promise.all([p.waitForEvent("download"), click(id)]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    async function check(location) {
      await p.setViewportSize({ width: 1530, height: 1060 });
      await p.goto(location);

      await q("rows").locator("article").first().waitFor();
      const rows = q("rows").locator("article");
      const upload = async (id, f) => {
        const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
        await chooser.setFiles(f);
      };
      const data = async () => JSON.parse(await save("save"));
      assert.equal(await rows.count(), 8);
      assert.equal(await value("time"), "16:00 – 17:20");
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "shoot.png") });
      for (const width of [320, 390, 768, 951, 1040, 1200, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        const overflow = await p.evaluate(() =>
          [
            document.documentElement,
            ...document.querySelectorAll("#lm,#sp-meta,#sp-band,#sp-columns,#sp-side,#sp-list,#sp-rows"),
          ].map((e) => e.scrollWidth - e.clientWidth),
        );
        assert.ok(
          overflow.every((n) => n <= 1),
          width + " overflow " + overflow,
        );
      }
      await q("start").fill("23:50");
      await q("date").fill("2028-02-29");
      await q("minutes").fill("20");
      assert.equal(await value("time"), "23:50 – 01:20 +1d");
      await q("title").fill('=3,"Bridal"');
      await q("notes").fill("Blue hour\nWith light");
      await click("down");
      assert.equal(await q("title").inputValue(), '=3,"Bridal"');
      await click("duplicate");
      assert.equal(await rows.count(), 9);
      await click("delete");
      await click("undo");
      assert.equal(await rows.count(), 9);
      await click("redo");
      await rows.nth(1).locator(".sp-select").click();
      await click("up");
      await q("priority").uncheck();
      const images = await p.evaluate(() =>
        ["image/png", "image/jpeg", "image/webp"].map((type) => {
          const c = document.createElement("canvas");
          c.width = 1600;
          c.height = 800;
          const ctx = c.getContext("2d");
          ctx.fillStyle = "#ff0000";
          ctx.fillRect(0, 0, 800, 800);
          ctx.fillStyle = "#0055ff";
          ctx.fillRect(800, 0, 800, 800);
          return c.toDataURL(type).split(",")[1];
        }),
      );
      for (const [i, ext] of ["png", "jpeg", "webp"].entries()) {
        await upload("attach", {
          name: "sample." + ext,
          mimeType: "image/" + ext,
          buffer: Buffer.from(images[i], "base64"),
        });
        await q("status")
          .filter({ hasText: /Reference attached/ })
          .waitFor();
        await click("zoom");
        const size = await q("large").evaluate(async (img) => {
          await img.decode();
          return [img.naturalWidth, img.naturalHeight];
        });
        assert.deepEqual(size, [720, 360]);
        await click("close");
        if (i < 2) await click("detach");
      }
      await upload("attach", { name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("broken") });
      await q("status")
        .filter({ hasText: /Cannot read/ })
        .waitFor();
      assert.ok(await q("zoom").isVisible());
      await click("field");
      assert.ok(await q("editor").isHidden());
      await rows.first().locator("input").check();
      assert.equal(await value("count"), "1 / 8");
      await q("filter").selectOption("must");
      assert.equal(await rows.count(), 5);
      await q("query").fill("open shade");
      assert.equal(await rows.count(), 2);
      const project = await data();
      assert.equal(project.items[0].done, true);
      assert.match(project.items[0].ref, /^data:image\/jpeg/);
      const csv = await save("csv");
      assert.ok(csv.toString().includes("'=3,"));
      assert.ok(csv.toString().includes("Check focus"));
      if (temp && location === url) {
        fs.writeFileSync(path.join(temp, "shoot.csv"), csv);
        fs.writeFileSync(path.join(temp, "shoot.json"), JSON.stringify(project));
      }
      await p.emulateMedia({ media: "print" });
      await p.evaluate(
        () =>
          (window.print = () => {
            const a = document.querySelector("#sp-paper");
            window.printed = [
              a.querySelectorAll("section").length,
              a.querySelector("img").naturalWidth,
              getComputedStyle(a).display,
            ];
          }),
      );
      await q("print").evaluate((b) => b.click());
      await p.waitForFunction(() => window.printed);
      assert.deepEqual(await p.evaluate(() => window.printed), [8, 720, "block"]);
      const pdf = await p.pdf({ format: "A4" });
      assert.ok(pdf.length > 10000);
      if (temp && location === url) fs.writeFileSync(path.join(temp, "shot-list.pdf"), pdf);
      await p.emulateMedia({ media: "screen" });
      await click("new");
      await click("bulk");
      await q("paste").fill("Headshot\nLocation portrait\nFull team");
      await click("insert");
      assert.equal(await rows.count(), 3);
      await click("add");
      await q("title").fill("Break");
      await q("type").selectOption("Break");
      await q("minutes").fill("0");
      await q("minutes").blur();
      assert.equal(await q("minutes").inputValue(), "10");
      const loadPlan = (plan) =>
        upload("open", {
          name: "shoot.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(plan)),
        });
      await loadPlan({ ...project, start: "99:99" });
      await q("status")
        .filter({ hasText: /Unable to open/ })
        .waitFor();
      assert.equal(await rows.count(), 4);
      await loadPlan(project);
      await q("zoom").waitFor();
      assert.deepEqual(await data(), project);
      await click("clear");
      assert.equal(await value("count"), "0 / 8");
      await p.setViewportSize({ width: 390, height: 850 });
      await rows.nth(2).locator(".sp-select").click();
      assert.equal(await q("title").inputValue(), project.items[2].title);
      await click("back");
      await click("field");
      await rows.first().locator(".sp-select").click();
      assert.equal(await value("count"), "1 / 8");
      await click("field");
      await click("save");
      for (const opt of (await q("preset").locator("option").allTextContents()).slice(1)) {
        await q("preset").selectOption(opt);
        assert.ok((await rows.count()) > 4);
      }
      await click("new");
      await click("bulk");
      await q("paste").fill(Array.from({ length: 300 }, (_, i) => "Scene " + (i + 1)).join("\n"));
      await click("insert");
      assert.equal(await rows.count(), 300);
      assert.ok(await q("add").isDisabled());
      await q("query").fill("Scene 300");
      assert.equal(await rows.count(), 1);
      await rows.first().locator(".sp-select").click();
      await q("minutes").fill("720");
      assert.equal((await data()).items[299].minutes, 720);
      await q("drop").evaluate(
        (el, bytes) => {
          const dt = new DataTransfer();
          dt.items.add(
            new File([Uint8Array.from(atob(bytes), (x) => x.charCodeAt(0))], "ref.png", {
              type: "image/png",
            }),
          );
          el.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: dt }));
        },
        fs.readFileSync(path.join(dir, "preview.png")).toString("base64"),
      );
      await q("zoom").waitFor();
      assert.ok((await data()).items[299].ref.startsWith("data:image/jpeg;"));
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
