const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.CM_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(12000);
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
      if (u.href === site && process.env.CM_SITE) return r.fulfill({ path: process.env.CM_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#cm-" + id),
      click = (id) => q(id).click(),
      select = (id, v) => q(id).selectOption(v);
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
      await p.goto(location, { waitUntil: "domcontentloaded" });
      await p.waitForFunction(() => document.querySelector("#cm-summary")?.textContent.length > 0);
      await wait();
    };
    await load(url);
    await click("demo");
    await q("rows").locator(".cm-row").first().waitFor();
    await wait();
    if (temp) await p.screenshot({ path: path.join(temp, "cm-screen.png") });

    const JSZip = require("../exif-photo-border/vendor/jszip/jszip.min.js");
    const Proofs = require("../photo-proof-gallery/engine.js");
    const lake = fs.readFileSync(path.resolve(dir, "../saliency-map-generator/assets/lake.jpg"));
    const hash = require("node:crypto").createHash("sha256").update(lake).digest("hex");
    const response = JSON.stringify({
      version: "photozone-proofs-v1",
      photos: [
        { id: hash, pick: true, rating: 5, note: 'Edit "eyes", please\nKeep color' },
        { id: "0".repeat(64), pick: false, rating: 1, note: "no" },
      ],
    });
    const feedback = Proofs.csv(
      [
        { name: "IMG_0021.JPG", id: hash },
        { name: "IMG_0022.JPG", id: "0".repeat(64) },
      ],
      Proofs.validate(response, [hash, "0".repeat(64)]),
    );
    const pick = async (action, files) => {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(action)]);
      await chooser.setFiles(files);
      await wait();
    };
    const entry = (name, buffer, mimeType = "application/octet-stream") => ({ name, buffer, mimeType });
    const row = q("rows").locator(".cm-row");
    const num = async (k, n) => assert.equal(await q(k).innerText(), String(n), k);
    async function check() {
      await num("ready", 2);
      await num("choose", 1);
      await num("missing", 1);
      await num("repeat", 1);
      const before = await JSZip.loadAsync(await save("zip"), { checkCRC32: true });
      assert.equal(Object.keys(before.files).length, 3);
      assert.ok(lake.equals(await before.file("0001/IMG_0421.JPG").async("nodebuffer")));
      const retry = (await save("unresolved")).toString();
      assert.match(retry, /0422/);
      assert.match(retry, /0424/);
      assert.doesNotMatch(retry, /0421/);
      await q("rows").locator("select").selectOption({ index: 2 });
      await num("ready", 3);
      await num("choose", 0);
      await select("filter", "Repeat");
      assert.equal(await row.count(), 1);
      const csv = (await save("csv")).toString();
      assert.match(csv, /Card B\/IMG_0422.JPG/);
      assert.match(csv, /Missing/);
      await click("clear");
      const raw = Buffer.alloc(4194500, 70);
      await pick("open", [
        entry("IMG_0021.CR3", raw),
        entry("IMG_0021.CR3.xmp", Buffer.from("xmp")),
        entry("IMG_0022.NEF", raw),
        entry("notes.txt", Buffer.from("ignore")),
      ]);
      assert.ok(await q("skip").isVisible());
      await pick("returned", entry("IMG_0021.jpg", lake, "image/jpeg"));
      await num("ready", 1);
      assert.equal((await save("names")).toString(), "IMG_0021");
      await value("picks", "Proof-IMG_0021-web.jpg");
      await num("missing", 1);
      await value("prefix", "Proof-");
      await value("suffix", "-web");
      await num("ready", 1);
      await value("picks", "21, 22");
      await num("missing", 2);
      await click("numbers");
      await num("ready", 2);
      await pick("import", entry("proof-feedback.csv", Buffer.from(feedback), "text/csv"));
      assert.equal(await row.count(), 1);
      await num("ready", 1);
      assert.match(await row.innerText(), /Keep color/);
      await click("sidecar");
      assert.equal(Object.keys((await JSZip.loadAsync(await save("zip"))).files).length, 1);
      await click("sidecar");
      await pick("import", entry("photo-shortlist.json", Buffer.from(response), "application/json"));
      await num("missing", 1);
      assert.ok(await q("zip").isDisabled());
      await pick("open", [entry("IMG_0021.JPG", lake, "image/jpeg")]);
      await click("scan");
      await q("ready").filter({ hasText: "1" }).waitFor();
      assert.match(await row.innerText(), /Fingerprint/);
      await select("kind", "raw");
      assert.match(await row.innerText(), /Proof → stem/);
      const z = await JSZip.loadAsync(await save("zip"), { checkCRC32: true });
      assert.equal(Object.keys(z.files).length, 2);
      assert.ok(raw.equals(await z.file("0001/IMG_0021.CR3").async("nodebuffer")));
      assert.equal(await z.file("0001/IMG_0021.CR3.xmp").async("string"), "xmp");
      await click("clear");
      await pick("folder", path.resolve(dir, "../lens-correction/assets"));
      await value("picks", "station");
      await num("ready", 1);
      await click("clear");
      await p.evaluate(() => {
        const dt = new DataTransfer();
        for (let i = 1; i <= 32; i++) dt.items.add(new File(["test"], "DSC" + i + ".NEF"));
        document.querySelector("#lm").dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
      });
      await value("picks", Array.from({ length: 32 }, (_, i) => "DSC" + (i + 1)).join("\n"));
      await num("ready", 32);
      assert.equal(await row.count(), 25);
      await click("next");
      assert.equal(await row.count(), 7);
      await value("search", "DSC21");
      assert.equal(await row.count(), 1);
      await value("search", "");
      for (const width of [1440, 1100, 945, 900, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 850 });
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
      }
      await p.setViewportSize({ width: 1530, height: 1060 });
      await click("clear");
      console.log(
        p.url(),
        "passed demo, folder, picker, drag/drop, CSV, proof hashes, RAW, ZIP bytes, duplicate review and mobile sizes",
      );
    }
    await check();
    if (process.env.CM_SITE) {
      await load(site);
      await click("demo");
      await row.first().waitFor();
      await wait();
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
