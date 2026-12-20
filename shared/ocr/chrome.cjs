const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = path.resolve(__dirname, "../../"),
  origin = "https://opensource.photozonegraphy.com/",
  temp = process.env.OCR_DATA;
async function test(check) {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1020 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(22000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });
    await p.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.pathname === "/test-ocr")
        return r.fulfill({
          contentType: "text/html",
          body: "<!DOCTYPE html><html lang=en><body></body></html>",
        });
      if (u.href.startsWith(origin)) {
        const file = path.resolve(dir, "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""));
        if (file.startsWith(dir + path.sep) && fs.existsSync(file)) {
          assets.add(path.basename(file));
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (
        u.hostname === "photozonegraphy.com" &&
        process.env.OCR_SITE &&
        /^\/tools\/(pdf-to-text|image-to-text)$/.test(u.pathname)
      )
        return r.fulfill({ path: path.join(process.env.OCR_SITE, path.basename(u.pathname) + ".html") });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });
    await check({ fs, path, assert, dir, origin, temp, p, errors, assets });
  } finally {
    await b.close();
  }
}
exports.run = (check) =>
  test(check).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
