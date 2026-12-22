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
    p.setDefaultTimeout(6000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (block) errors.push("request after load to " + u.hostname);
      if (r.request().method() !== "GET" || decodeURIComponent(u.href).includes("studiofixture"))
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

    let block = false;

    const vm = require("node:vm");
    const env = { TextEncoder };
    vm.runInNewContext(fs.readFileSync(path.join(dir, "../qr-generator/vendor/qrcode.js"), "utf8"), env);
    async function qr(text, type = "image/png") {
      const m = env.QRCode.create(text).modules;
      const url = await p.evaluate(
        ({ n, bits, type }) => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 8 * (n + 8);
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "black";
          bits.forEach((b, i) => {
            if (b) ctx.fillRect(((i % n) + 4) * 8, (Math.floor(i / n) + 4) * 8, 8, 8);
          });
          return canvas.toDataURL(type);
        },
        { n: m.size, bits: Array.from(m.data), type },
      );
      return {
        name: "sample." + type.split("/")[1],
        mimeType: type,
        buffer: Buffer.from(url.split(",")[1], "base64"),
      };
    }
    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      block = false;
      await p.setViewportSize({ width: 1320, height: 970 });
      await p.goto(location);
      const frame = location === site ? p.frameLocator("#lc-frame") : p;
      const q = (id) => frame.locator("#lc-" + id);
      await q("status").filter({ hasText: "Ready" }).waitFor();
      await p.waitForTimeout(450);
      block = true;
      await frame.locator('[data-example="0"]').click();
      assert.equal(await q("host").innerText(), "other.test");
      assert.match(await q("reasons").innerText(), /Hostname mismatch/);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "lc-preview.png") });
      await frame.locator('[data-example="1"]').click();
      assert.match(await q("hosts").innerText(), /other\.test/);
      await q("address").fill("https://foo.mail.example/sign-in?token=studiofixture");
      await q("sub").check();
      await q("check").click();
      assert.match(await q("match").innerText(), /Subdomain/);
      assert(!(await frame.locator(".lc-report").innerText()).includes("studiofixture"));
      assert.equal(await frame.locator("#lm a").count(), 0);
      if (location === site)
        assert(await p.evaluate(() => document.querySelector("#lc-frame").contentDocument === null));
      await q("clear").click();
      await q("address").fill("https://mail.example/" + "x".repeat(300));
      await q("host").filter({ hasText: "mail.example" }).waitFor();
      for (const width of [320, 375, 768, 821, 1024, 1440]) {
        await p.setViewportSize({ width, height: 870 });
        await p.waitForTimeout(120);
        assert(
          await q("host").evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          "panel overflow " + width,
        );
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          "page overflow " + width,
        );
      }
      for (const type of ["image/png", "image/jpeg", "image/webp"]) {
        await q("clear").click();
        await q("file").setInputFiles(await qr("https://qr.example/?code=studiofixture", type));
        await q("status").filter({ hasText: "QR link inspected" }).waitFor();
        assert.equal(await q("host").innerText(), "qr.example");
      }
      await q("file").setInputFiles(await qr("private non URL content"));
      await q("status").filter({ hasText: "discarded" }).waitFor();
      assert.equal(await q("address").inputValue(), "");
      await q("file").setInputFiles({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("invalid") });
      await q("status").filter({ hasText: "Choose a PNG" }).waitFor();
      await q("clear").click();
      assert(await q("host").evaluate(() => !localStorage.length && !sessionStorage.length));
      console.log("Passed URL, QR uploads, local privacy and layout", location);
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
