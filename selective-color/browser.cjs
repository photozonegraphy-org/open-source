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

    const q = (id) => p.locator("#sc-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        const [d] = await Promise.all([p.waitForEvent("download"), click(id)]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());

    async function check(location) {
      await p.setViewportSize({ width: 1530, height: 1060 });
      await p.goto(location);
      const pixels = () =>
        q("canvas").evaluate((c) =>
          Array.from(
            c.getContext("2d").getImageData(Math.floor(c.width / 4), Math.floor(c.height / 2), 1, 1).data,
          ),
        );
      const wait = () =>
        p.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
        );
      const slider = (k, n) =>
        q(k).evaluate((e, n) => {
          e.value = n;
          e.dispatchEvent(new Event("input"));
          e.dispatchEvent(new Event("change"));
        }, n);
      const view = (k) => q("views").getByText(k, { exact: true }).click();
      const tool = (k) => q("tools").getByText(k, { exact: true }).click();
      const upload = async (id, f) => {
        const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
        await chooser.setFiles(f);
      };
      await q("status")
        .filter({ hasText: /Example edit/ })
        .waitFor();
      await wait();
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "color.png") });
      for (const width of [320, 390, 768, 851, 960, 1120, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        await wait();
        const sizes = await p.evaluate(() =>
          [document.documentElement, ...document.querySelectorAll("#lm,#sc-left,#sc-panel,#sc-stage")].map(
            (e) => e.scrollWidth - e.clientWidth,
          ),
        );
        assert.ok(
          sizes.every((n) => n <= 1),
          width + " overflow " + sizes,
        );
      }
      for (const name of ["Moraine Lake", "Grand Central", "Delicate Arch", "Butterfly"]) {
        await q("example").selectOption(name);
        await q("name").filter({ hasText: name }).waitFor();
        await wait();
        await view("Original");
        await wait();
        const bytes = () => q("canvas").evaluate((c) => c.toDataURL("image/jpeg", 0.6));
        const original = await bytes();
        await view("Result");
        await wait();
        assert.ok((await bytes()) !== original, name + " example grade");
        await click("reset");
        await wait();
        assert.ok((await bytes()) === original, name + " reset");
      }
      const fixture = await p.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 2000;
        c.height = 960;
        const g = c.getContext("2d");
        g.fillStyle = "red";
        g.fillRect(0, 0, 1000, 960);
        g.fillStyle = "blue";
        g.fillRect(1000, 0, 700, 960);
        return ["image/png", "image/jpeg", "image/webp"].map((m) => c.toDataURL(m, 1).split(",")[1]);
      });
      const files = fixture.map((s, i) => ({
        name: "color." + ["png", "jpg", "webp"][i],
        mimeType: ["image/png", "image/jpeg", "image/webp"][i],
        buffer: Buffer.from(s, "base64"),
      }));
      await p.evaluate((s) => {
        const dt = new DataTransfer();
        dt.items.add(
          new File([Uint8Array.from(atob(s), (x) => x.charCodeAt(0))], "drop.jpg", { type: "image/jpeg" }),
        );
        document
          .querySelector("#lm")
          .dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: dt }));
      }, fixture[1]);
      await q("name").filter({ hasText: "drop.jpg" }).waitFor();
      await p.evaluate((s) => {
        const dt = new DataTransfer();
        dt.items.add(
          new File([Uint8Array.from(atob(s), (x) => x.charCodeAt(0))], "paste.webp", { type: "image/webp" }),
        );
        document.body.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, clipboardData: dt }));
      }, fixture[2]);
      await q("name").filter({ hasText: "paste.webp" }).waitFor();
      await upload("open", files[0]);
      await q("name").filter({ hasText: "color.png" }).waitFor();
      await wait();
      assert.deepEqual(await pixels(), [255, 0, 0, 255]);
      await upload("open", { ...files[0], buffer: Buffer.from("error") });
      await q("status")
        .filter({ hasText: /Choose a still/ })
        .waitFor();
      assert.deepEqual(await pixels(), [255, 0, 0, 255]);
      const tap = async (x, y) => {
        const r = await q("canvas").boundingBox();
        await p.mouse.click(r.x + x * r.width, r.y + y * r.height);
        await wait();
      };
      await tap(0.25, 0.5);
      assert.equal(await value("current"), "Sample · 0°");
      await slider("hue", 120);
      await wait();
      assert.deepEqual(await pixels(), [0, 255, 0, 255]);
      await q("zoom").selectOption("2");
      await slider("light", -50);
      await wait();
      assert.equal(await q("zoom").inputValue(), "2");
      await q("zoom").selectOption("1");
      await click("undo");
      await wait();
      assert.deepEqual(await pixels(), [0, 255, 0, 255]);
      await click("redo");
      await wait();
      assert.equal((await pixels())[1], 128);
      await click("undo");
      await view("Mask");
      await wait();
      assert.deepEqual(await pixels(), [255, 255, 255, 255]);
      await view("Split");
      await slider("split", 70);
      await wait();
      assert.deepEqual(await pixels(), [255, 0, 0, 255]);
      const preset = await save("write");
      await click("reset");
      await upload("read", { name: "test.json", mimeType: "application/json", buffer: preset });
      await q("status").filter({ hasText: "Preset applied" }).waitFor();
      await wait();
      assert.deepEqual(await pixels(), [0, 255, 0, 255]);
      await tool("Protect");
      await tap(0.25, 0.5);
      await q("overlay").uncheck();
      await wait();
      assert.deepEqual(await pixels(), [255, 0, 0, 255]);
      await tool("Restore");
      await tap(0.25, 0.5);
      assert.deepEqual(await pixels(), [0, 255, 0, 255]);
      await click("undo");
      await wait();
      assert.deepEqual(await pixels(), [255, 0, 0, 255]);
      await view("Mask");
      for (const format of ["png", "jpeg", "webp"]) {
        await click("save");
        await q("format").selectOption(format);
        const output = await save("download");
        if (temp && location === url) fs.writeFileSync(path.join(temp, "grade." + format), output);
        const read = await p.evaluate(async (bytes) => {
          const b = await createImageBitmap(new Blob([Uint8Array.from(atob(bytes), (x) => x.charCodeAt(0))]));
          const c = document.createElement("canvas");
          c.width = b.width;
          c.height = b.height;
          const g = c.getContext("2d");
          g.drawImage(b, 0, 0);
          return [
            b.width,
            b.height,
            ...[500, 200, 1333, 1850].map((x) => Array.from(g.getImageData(x, 480, 1, 1).data)),
          ];
        }, output.toString("base64"));
        assert.deepEqual(read.slice(0, 2), [2000, 960]);
        for (const [i, expected] of [
          [255, 0, 0, 255],
          [0, 255, 0, 255],
          [0, 0, 255, 255],
          format === "jpeg" ? [255, 255, 255, 255] : [0, 0, 0, 0],
        ].entries()) {
          assert.ok(
            expected.every((n, k) => Math.abs(n - read[i + 2][k]) <= (format === "png" ? 0 : 5)),
            format + JSON.stringify(read),
          );
        }
      }
      await click("clear");
      await q("only").check();
      await wait();
      await click("expand");
      await p.keyboard.press("Escape");
      assert.equal(await value("expand"), "Expand");
      for (const opt of (await q("look").locator("option").allTextContents()).slice(1)) {
        await q("look").selectOption(opt);
        await wait();
      }
      await p.setViewportSize({ width: 390, height: 810 });
      await q("center").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await wait();
      const stage = await q("stage").boundingBox();
      assert.ok(stage.y >= 0 && stage.y + stage.height < 390, "mobile preview " + JSON.stringify(stage));
      await q("hue").focus();
      await p.keyboard.press("ArrowRight");
      await wait();
      await p.setViewportSize({ width: 1530, height: 1060 });
      await p.evaluate(() => window.scrollTo(0, 0));
      await q("zoom").selectOption("1");
      await p.evaluate(() => {
        window.createImageBitmap = undefined;
      });
      await upload("open", files[1]);
      await q("name").filter({ hasText: "color.jpg" }).waitFor();
      assert.match(await value("name"), /2000 × 960/);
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
