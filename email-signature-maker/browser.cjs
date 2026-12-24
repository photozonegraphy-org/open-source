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

    const q = (id) => p.locator("#es-" + id);
    const tab = (id) => p.locator('[data-tab="' + id + '"]').click();

    async function save(id) {
      const [download] = await Promise.all([p.waitForEvent("download", { timeout: 10000 }), q(id).click()]);
      return fs.readFileSync(await download.path());
    }
    const file = (name, buffer) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.from(buffer) });
    const doc = p.frameLocator("#es-frame").locator("body");
    await p.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          write: async ([item]) => {
            window.contents = await Promise.all(
              ["text/html", "text/plain"].map(async (t) => (await item.getType(t)).text()),
            );
          },
          writeText: async (txt) => (window.contents = txt),
        },
      });
    });
    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      await p.setViewportSize({ width: 1410, height: 1030 });
      await p.goto(location);
      await q("status").filter({ hasText: "Ready" }).waitFor();
      await doc.filter({ hasText: "Maya Ellis" }).waitFor();
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "es-preview.png") });
      await q("name").fill("AliceFixture & Jo");
      await q("email").fill("alicefixture@example.com");
      await q("copy").click();
      await p.waitForFunction(() => window.contents);
      const [html, txt] = await p.evaluate(() => window.contents);
      assert(html.includes("AliceFixture &amp; Jo") && txt.includes("AliceFixture & Jo"));
      await tab("design");
      for (const b of await p.locator("[data-layout]").all()) {
        await b.click();
        assert(await q("copy").isEnabled());
      }
      await q("mobile").click();
      await q("dark").click();
      await tab("links");
      await q("link").fill("javascript:alert(0)");
      assert(await q("copy").isDisabled());
      await q("link").fill("example.org/contact");
      await tab("logo");
      await q("mark").selectOption("url");
      await q("remoteurl").fill("https://alicefixture.example.org/avatar.png");
      await p.waitForTimeout(200);
      assert.equal(await doc.locator("img").count(), 0);
      const hosted = (await save("download")).toString();
      assert(hosted.includes("https://alicefixture.example.org/avatar.png"));
      const fixture = path.resolve(__dirname, "../focus-stacking/assets/butterfly.jpg");
      await q("image").setInputFiles(fixture);
      await q("crop").waitFor();
      const before = await q("canvas").evaluate((c) => c.toDataURL());
      await q("circle").check();
      assert.notEqual(before, await q("canvas").evaluate((c) => c.toDataURL()));
      assert.equal(await q("canvas").evaluate((c) => c.getContext("2d").getImageData(0, 0, 1, 1).data[3]), 0);
      await doc.locator("img").waitFor();
      assert((await save("png")).readUInt32BE(16) === 240);
      const project = await save("save");
      assert(JSON.parse(project).image.startsWith("data:image/png;base64,"));
      await q("delete").click();
      await q("json").setInputFiles(file("reload.json", project));
      await q("status").filter({ hasText: "Project opened" }).waitFor();
      await doc.locator("img").waitFor();
      await tab("logo");
      await q("mark").selectOption("initials");
      for (const kind of ["drop", "paste"]) {
        const previous = await q("canvas").evaluate((c) => c.toDataURL());
        await p.evaluate(async (kind) => {
          const c = document.createElement("canvas");
          const ctx = c.getContext("2d");
          ctx.fillStyle = kind === "drop" ? "#5cd875" : "#1d557f";
          ctx.fillRect(0, 0, c.width, c.height);
          const dt = new DataTransfer();
          dt.items.add(new File([await new Promise((r) => c.toBlob(r))], kind + ".png", { type: "image/png" }));
          document
            .querySelector("#lm")
            .dispatchEvent(
              kind === "drop"
                ? new DragEvent(kind, { dataTransfer: dt, bubbles: true })
                : new ClipboardEvent(kind, { clipboardData: dt, bubbles: true }),
            );
        }, kind);
        await p.waitForFunction((last) => document.querySelector("#es-canvas").toDataURL() !== last, previous);
        assert.equal(await q("mark").inputValue(), "image");
      }
      await q("mark").selectOption("initials");
      await tab("team");
      const data = await save("sample");
      await q("csv").setInputFiles(file("people.csv", data));
      await q("person").waitFor();
      await q("person").selectOption("1");
      await doc.filter({ hasText: "Leo Reed" }).waitFor();
      const zip = await JSZip.loadAsync(await save("zip"));
      assert.equal(Object.keys(zip.files).length, 6);
      const second = await zip.file("002-Leo_Reed.html").async("string");
      assert(second.includes("Leo Reed") && !second.includes("AliceFixture") && !second.includes("tel:"));
      await q("forget").click();
      await doc.filter({ hasText: "AliceFixture" }).waitFor();
      await q("format").selectOption("vcf");
      assert((await save("download")).toString().includes("EMAIL:alicefixture@example.com"));
      for (const w of [320, 375, 768, 930, 1410]) {
        await p.setViewportSize({ width: w, height: 900 });
        for (const t of ["contact", "design", "links", "team", "logo"]) {
          await tab(t);
          assert(
            await p.evaluate(
              () =>
                document.documentElement.scrollWidth <= innerWidth + 1 &&
                document.querySelector("#lm").scrollWidth <= document.querySelector("#lm").clientWidth + 1,
            ),
            w + " " + t,
          );
        }
      }
      console.log(
        "Passed rich payload, remote image privacy, validation, local crop, projects, batch, layout",
        location,
      );
    }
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
