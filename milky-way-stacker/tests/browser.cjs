const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = path.resolve(__dirname, ".."),
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.MW_TEST_DATA;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1000 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(40000);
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
      if (u.href === site && process.env.MW_SITE) return r.fulfill({ path: process.env.MW_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });
    const status = () => p.locator("#status").innerText(),
      ready = async () => {
        await p.waitForFunction(() => !document.querySelector("#milky").classList.contains("busy"));
        const s = await status();
        if (await p.locator("#save").isDisabled()) throw Error(s);
      };
    const go = async (url) => {
      await p.goto(url);
      await ready();
      assert.equal(await p.locator("#rows tr").count(), 9);
      console.log(url, await p.locator("#metrics").innerText());
    };
    const click = (id) => p.locator("#" + id).click();
    await go(url);
    assert(!assets.has("skyseg-u8.onnx"));
    if (temp) {
      await p.screenshot({ path: path.join(temp, "mw.png") });
      await p.screenshot({
        path: path.join(temp, "mw-preview.png"),
        clip: { x: 30, y: 50, width: 1380, height: 720 },
      });
    }

    const select = async (id, value) => p.locator("#" + id).selectOption(value);
    const set = async (id, value) =>
      p.locator("#" + id).evaluate((el, v) => {
        el.value = v;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }, value);
    const view = async (key) => p.click("[data-view=" + key + "]");
    const tab = async (key) => p.click("[data-tab=" + key + "]");
    await p.locator("#viewport").scrollIntoViewIfNeeded();
    for (const key of ["Reference", "Stack", "Coverage", "Reject", "Stars", "Compare"]) {
      await view(key);
      assert.equal(await p.locator("[data-view=" + key + "]").getAttribute("aria-pressed"), "true");
    }
    const box = await p.locator("#viewport").boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + 100);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width * 0.7, box.y + 140);
    await p.mouse.up();
    assert.equal(await p.inputValue("#split"), "70");
    await click("actual");
    await click("fit");
    await click("expand");
    await p.keyboard.press("Escape");
    await tab("sky");
    await p.click("[data-brush=land]");
    await p.locator("#viewport").click();
    await p.waitForFunction(() => !document.querySelector("#undo").disabled);
    await click("undo");
    await tab("combine");
    await select("method", "median");
    await p.locator("#rows input").first().uncheck();
    await click("run");
    await ready();
    assert.equal(await p.locator("#quality").textContent(), "8 of 9 usable");
    await p.locator("#rows button").nth(2).click();
    await ready();
    assert.match(await p.locator("#badge").textContent(), /Night pass 03/);
    await select("ref", "3");
    await ready();
    await tab("adjust");
    const sample = () =>
      p
        .locator("#viewport")
        .evaluate(
          (c) =>
            c.getContext("2d").getImageData(Math.floor(c.width * 0.5), Math.floor(c.height * 0.4), 1, 1)
              .data[0],
        );
    await view("Stack");
    const initial = await sample();
    await set("ev", 1);
    await p.waitForTimeout(250);
    await ready();
    assert((await sample()) > initial);
    for (const type of ["png16", "jpg", "png", "csv"]) {
      if (type !== "csv") await select("format", type);
      const promise = p.waitForEvent("download");
      await click(type === "csv" ? "csv" : "save");
      const file = await promise,
        bytes = fs.readFileSync(await file.path());
      if (type === "csv") assert.match(bytes.toString(), /RMS px/);
      else if (type === "jpg") assert.equal(bytes[0], 255);
      else {
        assert.equal(bytes[24], type === "png" ? 8 : 16);
        assert.equal(bytes.readUInt32BE(16), 1080);
        if (type === "png16") {
          const decoded = await require("../src/codec.js")().decode(new Blob([bytes]));
          assert.equal(decoded.h, 720);
          assert(decoded.src.some((v) => v % 257));
        }
      }
    }
    await p.setViewportSize({ width: 390, height: 844 });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.setViewportSize({ width: 1440, height: 1000 });
    await click("clear");
    await p
      .locator("#lights")
      .setInputFiles(
        ["a", "b"].map((name) => ({
          name: name + ".png",
          mimeType: "image/png",
          buffer: Buffer.from("bad-data"),
        })),
      );
    await p.waitForFunction(() => document.querySelector("#status").classList.contains("problem"));
    assert(await p.locator("#save").isDisabled());
    if (process.env.MW_SITE) {
      await go(site);
      assert(await p.locator("#cloud").isVisible());
      await p.evaluate(() => {
        window.PZCCloudSave = {
          save: (files) => {
            window.uploaded = files[0].blob.size;
          },
        };
      });
      await click("cloud");
      await p.waitForFunction(() => window.uploaded > 1000);
    }
    console.log("Browser interactions, downloads and invalid inputs passed");

    const high = async (w, h, name, fill) => {
      const d = new Uint16Array(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        const x = i % w,
          y = Math.floor(i / w);
        const star = x % 27 === 8 && y % 23 === 7;
        const near = Math.abs((x % 27) - 8) + Math.abs((y % 23) - 7) === 1;
        const v = fill ?? (star ? 42000 : near ? 15111 : 5003);
        d.set([v, v, v, 65535], 4 * i);
      }
      const file = await require("../src/codec.js")().encode(d, w, h);
      return { name: name + ".png", mimeType: "image/png", buffer: Buffer.from(await file.arrayBuffer()) };
    };
    const add = async (id, list) => p.locator("#" + id).setInputFiles(list);
    const input = await high(160, 128, "light");
    await add("lights", [input, await high(160, 130, "different")]);
    await p.waitForFunction(() =>
      document.querySelector("#status").textContent.includes("identical dimensions"),
    );
    await add("darks", [await high(160, 128, "dark", 300)]);
    await add("bias", [await high(160, 128, "bias", 100)]);
    await add("flats", [await high(160, 128, "flat", 32000)]);
    await add("lights", [input, await high(160, 128, "light2")]);
    await ready();
    await select("format", "png16");
    const saved = p.waitForEvent("download");
    await click("save");
    const calibrated = await require("../src/codec.js")().decode(
      new Blob([fs.readFileSync(await (await saved).path())]),
    );
    assert.equal(calibrated.src[0], 4703);
    await click("clear");
    console.log("Matched masters, dimensions and 16-bit round trip passed");

    if (temp) {
      const photos = fs
        .readdirSync(path.join(temp, "mw"))
        .filter((n) => n.endsWith(".jpg"))
        .sort()
        .slice(36, 49)
        .map((n) => path.join(temp, "mw", n));
      await p.locator("#lights").setInputFiles(photos);
      await p.waitForFunction(() => !document.querySelector("#milky").classList.contains("busy"));
      console.log("Sequence", await status(), await p.locator("#quality").innerText());
      await p.click("[data-tab=sky]");
      await click("detect");
      await p.waitForFunction(() => !document.querySelector("#milky").classList.contains("busy"));
      assert.match(await status(), /AI boundary ready/);
      assert(assets.has("skyseg-u8.onnx"));
      console.log("AI", await status());
      await click("run");
      await ready();
      console.log("With mask", await p.locator("#metrics").innerText());
      if (fs.existsSync(path.join(temp, "canon.cr2"))) {
        await tab("inputs");
        await select("limit", "900");
        const raw = path.join(temp, "canon.cr2");
        await p.locator("#lights").setInputFiles([raw, raw]);
        await p.waitForFunction(() => !document.querySelector("#milky").classList.contains("busy"), null, {
          timeout: 95000,
        });
        assert.match(await p.locator("#sourceInfo").textContent(), /LibRaw RGB16/);
        console.log("RAW", await status(), await p.locator("#sourceInfo").textContent());
      }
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
