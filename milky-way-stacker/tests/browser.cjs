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
    // Observe the real pipeline without replacing the worker or its replies.
    await p.addInitScript(() => {
      const post = Worker.prototype.postMessage;
      window.jobs = [];
      Worker.prototype.postMessage = function (data, ...args) {
        if (data.action)
          window.jobs.push({
            action: data.action,
            ref: data.ref,
            ev: data.ev,
            sigma: data.sigma,
            hasMask: !!data.mask,
          });
        return post.call(this, data, ...args);
      };
    });
    const jobs = (action) =>
      p.evaluate((action) => window.jobs.filter((j) => j.action === action).length, action);
    await go(url);
    assert.equal(await p.locator("#run,#reload").count(), 0);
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
    await view("Stack");
    const zoomed = await p.locator("#badge").innerText();
    const imageKey = () =>
      p.locator("#viewport").evaluate((canvas) => {
        const ctx = canvas.getContext("2d");
        const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let code = 1;
        for (let i = 0; i < d.length; i += 148) code = (Math.imul(code, 31) + d[i]) | 0;
        return code;
      });
    const first = await imageKey();
    await set("sigma", 1.5);
    assert(await p.locator("#save").isDisabled());
    await ready();
    assert.notEqual(await imageKey(), first);
    assert.equal(await p.locator("#badge").innerText(), zoomed);
    assert.equal(await p.inputValue("#split"), "70");
    assert(!(await p.evaluate(() => window.jobs.at(-1).hasMask)));
    const beforeEdits = await jobs("run");
    await p.evaluate(() => {
      const slider = document.querySelector("#sigma");
      for (let i = 0; i < 80; i++) {
        slider.value = 1.5 + (i % 40) / 10;
        slider.dispatchEvent(new Event("input"));
      }
    });
    await ready();
    assert.equal(await jobs("run"), beforeEdits + 1);
    assert.equal(await p.evaluate(() => window.jobs.at(-1).sigma), 5.4);
    // Keep changing a slider until a real intermediate stack is painted.
    const inFlight = await p.evaluate(async () => {
      const slider = document.querySelector("#sigma");
      let painted = false;
      for (let i = 0; i < 130; i++) {
        slider.value = 2 + (i % 12) / 10;
        slider.dispatchEvent(new Event("input"));
        await new Promise((done) => setTimeout(done, 35));
        if (document.querySelector("#badge").textContent.includes("Preview")) {
          painted = document.querySelector("#save").disabled;
          break;
        }
      }
      return painted;
    });
    assert(inFlight);
    await ready();
    assert.doesNotMatch(await p.locator("#badge").textContent(), /Preview/);
    const completed = await jobs("run");
    await set("threshold", 4);
    await p.waitForFunction((n) => window.jobs.filter((x) => x.action === "run").length > n, completed);
    assert(await p.locator("#threshold").isEnabled());
    await set("threshold", 5);
    await set("sigma", 3.2);
    await ready();
    assert.equal(await imageKey(), first);
    console.log("Automatic stacking, zoom, cache reuse and rapid edits passed");
    await click("fit");
    await click("expand");
    await p.keyboard.press("Escape");
    await tab("sky");
    await set("radius", 29);
    assert(await p.locator(".mw-brush").isVisible());
    await p.click("[data-brush=land]");
    await p.locator("#viewport").click();
    await p.waitForFunction(() => !document.querySelector("#undo").disabled);
    await ready();
    assert.match(await p.locator("#metrics").textContent(), /brush/);
    await click("undo");
    await ready();
    assert.doesNotMatch(await p.locator("#metrics").textContent(), /brush/);
    await set("horizon", 78);
    await set("feather", 6);
    await select("ground", "reference");
    await ready();
    assert.match(await p.locator("#metrics").textContent(), /78%/);
    assert.equal(await p.locator("[data-view=Mask]").getAttribute("aria-pressed"), "true");
    await tab("combine");
    await select("method", "median");
    await p.locator("#rows input").first().uncheck();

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
    const runs = await jobs("run");
    await set("ev", 1);
    await p.waitForTimeout(250);
    await ready();
    assert((await sample()) > initial);
    assert.equal(await jobs("run"), runs);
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
    await p.locator("#lights").setInputFiles(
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
    await tab("inputs");
    const loads = await jobs("load");
    await click("darksClear");
    await ready();
    assert.equal(await jobs("load"), loads + 1);
    const corrected = p.waitForEvent("download");
    await click("save");
    const biasOnly = await require("../src/codec.js")().decode(
      new Blob([fs.readFileSync(await (await corrected).path())]),
    );
    assert.equal(biasOnly.src[0], 4903);
    await p.locator("#rows input").first().uncheck();
    await p.waitForFunction(() => document.querySelector("#status").classList.contains("problem"));
    assert(await p.locator("#save").isDisabled());
    await p.locator("#rows input").first().check();
    await ready();
    assert.equal(await p.locator("#quality").textContent(), "2 of 2 usable");
    console.log("Automatic recovery after excluding too many frames passed");
    await select("limit", "900");
    await ready();
    assert.equal(await jobs("load"), loads + 2);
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
      assert.match(await p.locator("#metrics").innerText(), /AI/);
      assert(assets.has("skyseg-u8.onnx"));
      console.log("AI", await status());

      await ready();
      console.log("With mask", await p.locator("#metrics").innerText());
      assert.equal(await jobs("sky"), 1);
      await set("skyEV", 1.25);
      await ready();
      assert.equal(await jobs("sky"), 2);
      await p.click("[data-brush=land]");
      await p.locator("#viewport").click();
      await ready();
      await set("edgeOffset", -1);
      await set("feather", 3);
      await ready();
      assert.equal(await jobs("sky"), 2);
      await tab("combine");
      await select("ref", "5");
      await ready();
      assert.equal(await jobs("sky"), 3);
      assert.match(await p.locator("#metrics").textContent(), /AI \+ brush/);
      await tab("sky");
      await click("detect");
      await ready();
      assert.doesNotMatch(await p.locator("#metrics").textContent(), /AI/);
      console.log("AI tracks exposure and reference automatically and preserves brush strokes");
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
