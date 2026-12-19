const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = path.resolve(__dirname, ".."),
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.FILM_TEST_DATA;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1020 } }),
      errors = [],
      assets = new Set();
    p.setDefaultTimeout(14000);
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
      if (u.href === site && process.env.FILM_SITE) return r.fulfill({ path: process.env.FILM_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });
    const status = () => p.locator("#status").innerText(),
      ready = async () => {
        await p.waitForFunction(() => !document.querySelector("#filmLab").classList.contains("busy"));
        if (await p.locator("#download").isDisabled()) throw Error(await status());
      };
    const go = async (url) => {
      await p.goto(url);
      await ready();
      console.log(url, await p.locator("#filename").innerText());
    };
    const click = (id) => p.locator("#" + id).click();
    await go(url);
    if (temp) {
      await p.screenshot({ path: path.join(temp, "studio.png") });
      await p.screenshot({
        path: path.join(temp, "preview.png"),
        clip: { x: 28, y: 54, width: 1384, height: 724 },
      });
    }
    const view = async (v) => {
      await p.click('[data-view="' + v + '"]');
      await ready();
    };
    const tab = async (v) => {
      await p.click('[data-tab="' + v + '"]');
      await ready();
    };
    const select = async (id, v) => {
      await p.selectOption("#" + id, v);
      await ready();
    };
    const set = async (id, value) =>
      p.locator("#" + id).evaluate((el, v) => {
        el.value = v;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }, value);
    const save = async (id) => {
      const ev = p.waitForEvent("download");
      await click(id);
      return fs.readFileSync(await (await ev).path());
    };
    const input = p.locator("#file");
    const hash = () =>
      p.locator("#viewport").evaluate((canvas) => {
        const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
        let hash = 0;
        for (let k = 0; k < data.length; k += 452) hash = (Math.imul(31, hash) + data[k]) | 0;
        return hash;
      });
    const ref = await p.evaluate(async () => {
      const f = await filmCodec().decode(await (await fetch("assets/iris.jpg")).blob()),
        src = new Uint8ClampedArray(4 * 540 * 470),
        target = src.slice();
      for (let j = 0; j < 470; j++) {
        const start = j * 4 * f.w;
        src.set(f.src.subarray(start, start + 2160), j * 2160);
        target.set(f.src.subarray(start + 1084 * 4, start + 1084 * 4 + 2160), j * 2160);
      }
      const E = filmEngine(),
        source = { src, w: 540, h: 470 },
        g = { turn: 0, flip: false, spots: [], crop: [0, 0, 540, 470] },
        o = E.defaults(),
        auto = E.analyze(source, g.crop, o);
      const result = {};
      for (const mode of ["color", "simple"]) {
        const data = E.render(source, g, { ...o, mode }, auto).src;
        let sum = 0;
        for (let i = 0; i < data.length; i++) if (i % 4 !== 3) sum += (data[i] - target[i]) ** 2;
        result[mode] = Math.sqrt(sum / (data.length * 0.75));
      }
      return result;
    });
    console.log("Iris reference RMSE", ref);
    assert(ref.color < ref.simple);
    if (temp) {
      await view("positive");
      for (const file of fs.readdirSync(temp).filter((n) => /^scan-.*\.png$|^real\.jpg$/.test(n))) {
        await input.setInputFiles(path.join(temp, file));
        await ready();
        if (file.startsWith("scan-")) await select("mode", "print");
        await view("positive");
        const vals = await p.locator("#levels").innerText();
        console.log(file.slice(0, 16), vals, await p.innerText("#filename"));
        await p.locator("#viewport").screenshot({ path: path.join(temp, "out-" + file + ".jpg") });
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
