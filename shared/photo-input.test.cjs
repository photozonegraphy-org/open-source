// Run with node shared/photo-input.test.cjs and Playwright Core plus Chrome.
const fs = require("node:fs"),
  path = require("node:path"),
  { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
(async () => {
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    for (const slug of [
      "starburst-filter",
      "astro-star-reduction",
      "star-trails-cleaner",
      "panorama-reframe",
      "stereo-photo-studio",
      "timelapse-deflicker",
      "slit-scan-studio",
      "photo-mosaic",
    ]) {
      const p = await browser.newPage();
      p.setDefaultTimeout(15000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.route("**/*", (route) => {
        const u = new URL(route.request().url());
        const file = path.resolve(root, "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""));
        if (u.hostname === "localhost" && file.startsWith(root + path.sep) && fs.existsSync(file))
          return route.fulfill({ path: file });
        return route.abort();
      });
      await p.addInitScript(() => {
        window.createImageBitmap = undefined;
      });
      await p.goto("http://localhost/" + slug + "/");
      const open = p.locator('button[id$="-open"]').first();
      const data = await p.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 1024;
        c.height = 512;
        const g = c.getContext("2d");
        g.fillStyle = "#184096";
        g.fillRect(0, 0, c.width, c.height);
        g.fillStyle = "#ffd360";
        g.fillRect(100, 100, 200, 200);
        return c.toDataURL("image/jpeg").split(",")[1];
      });
      await p.waitForFunction(() => document.getElementById("lm")?.getAttribute("aria-busy") !== "true");
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), open.click()]);
      const n = slug === "stereo-photo-studio" ? 2 : /timelapse|slit-scan/.test(slug) ? 3 : 1;
      const files = Array.from({ length: n }, (_, i) => ({
        name: "picked-" + i + ".jpg",
        mimeType: "",
        buffer: Buffer.from(data, "base64"),
      }));
      await chooser.setFiles(files);
      await p.waitForFunction(() => document.getElementById("lm-detail")?.textContent.includes("1024 × 512"));
      assert.deepEqual(errors, []);
      console.log(slug, "JPEG opened without bitmap decoder or MIME type");
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
