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
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (
        block &&
        u.protocol !== "blob:" &&
        !u.pathname.endsWith("/worker.js") &&
        !u.pathname.endsWith("/engine.js")
      )
        errors.push("request after load to " + u.hostname);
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

    const engine = require("./engine.js");
    function fixture(name, v) {
      const track = new Float32Array(48000).fill(v);
      const clip = { key: 1, from: 0, to: 48000, length: 48000, mode: "cut", ms: 0, gain: 0 };
      const { buffer } = engine.render([clip], new Map([[1, [track]]]), { mono: true });
      return { name: name + ".wav", mimeType: "audio/wav", buffer: Buffer.from(buffer) };
    }
    const files = [fixture("studiofixture", 0.2), fixture("second", -0.3)];
    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      block = false;
      await p.setViewportSize({ width: 1380, height: 1020 });
      await p.goto(location);
      const frame = location === site ? p.frameLocator("#aj-frame") : p;
      const q = (id) => frame.locator("#aj-" + id),
        tab = (id) => frame.locator('[data-tab="' + id + '"]').click();
      const wait = async () => q("status").filter({ hasText: "Ready" }).waitFor({ timeout: 6500 });
      const length = async (time) => {
        await wait();
        assert((await q("summary").innerText()).includes(time), await q("summary").innerText());
      };
      const download = async (id) => {
        const [d] = await Promise.all([p.waitForEvent("download"), q(id).click()]);
        return fs.readFileSync(await d.path());
      };
      await length("00:10.250");
      await p.waitForTimeout(400);
      block = true;
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "aj-preview.png") });
      console.log(location, await q("status").innerText());
      await q("file").setInputFiles(files);
      await q("list").filter({ hasText: "studiofixture" }).waitFor();
      await length("00:02.000");
      await q("mode").selectOption("linear");
      await q("ms").fill("200");
      await length("00:01.800");
      const wav = await download("save");
      assert.equal(wav.readUInt32LE(40), 86400 * 4);
      assert(Math.abs(wav.readInt16LE(44) - 6553) <= 1);
      assert(Math.abs(wav.readInt16LE(44 + 4 * 47999) + 9830) <= 1);
      assert.equal((await download("chapters")).toString(), "00:00.000\tstudiofixture\n00:00.800\tsecond\n");
      await q("hear").click();
      await p.waitForTimeout(240);
      assert(await q("audio").evaluate((el) => el.currentTime > 0));
      await q("mode").selectOption("gap");
      await length("00:02.200");
      await q("list").getByRole("button", { name: "Move clip 1 later" }).click();
      await length("00:02.000");
      await q("undo").click();
      await length("00:02.200");
      await q("redo").click();
      await length("00:02.000");
      const rows = q("list").locator("li");
      await rows.nth(1).dragTo(rows.nth(0));
      await length("00:02.200");
      await q("to").fill("0.5");
      await length("00:01.700");
      await q("from").fill("0.8");
      assert(await q("save").isDisabled());
      await q("full").click();
      await length("00:02.200");
      await q("audio").evaluate(async (el) => {
        await el.play();
        el.pause();
        el.currentTime = 0.25;
      });
      await q("split").click();
      await length("00:02.200");
      assert.equal(await rows.count(), 3);
      await q("duplicate").click();
      await length("00:03.150");
      await q("remove").click();
      await length("00:02.200");
      await q("name").fill("<em>Title</em>");
      await wait();
      assert.equal(await q("list").locator("em").count(), 0);
      await tab("output");
      await q("mono").check();
      await q("bits").selectOption("24");
      await q("level").selectOption("match");
      await q("in").fill("100");
      await wait();
      const out = await download("save");
      assert.equal(out.readUInt16LE(22), 1);
      assert.equal(out.readUInt16LE(34), 24);
      assert.equal(out.readUInt32LE(40), 105600 * 3);
      assert.equal(out.readIntLE(44, 3), 0);
      assert.equal(out.readIntLE(44 + 50000 * 3, 3), 0);
      await q("file").setInputFiles({ ...files[0], buffer: Buffer.from("bad") });
      await q("warning").filter({ hasText: "Could not decode" }).waitFor();
      await length("00:02.200");
      for (const event of ["drop", "paste"]) {
        await q("wave").evaluate(
          (el, { event, base }) => {
            const dt = new DataTransfer();
            dt.items.add(
              new File([Uint8Array.from(atob(base), (x) => x.charCodeAt(0))], event + ".wav", {
                type: "audio/wav",
              }),
            );
            el.dispatchEvent(
              event === "drop"
                ? new DragEvent(event, { dataTransfer: dt, bubbles: true })
                : new ClipboardEvent(event, { clipboardData: dt, bubbles: true }),
            );
          },
          { event, base: files[0].buffer.toString("base64") },
        );
        await q("list").filter({ hasText: event }).waitFor();
        await wait();
      }
      await length("00:04.200");
      for (const width of [320, 390, 768, 980, 1400]) {
        await p.setViewportSize({ width, height: 880 });
        await p.waitForTimeout(120);
        assert(
          await q("wave").evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          String(width),
        );
        if (location === site) assert(await p.locator("#aj-frame").evaluate((el) => el.clientHeight >= 200));
      }
      console.log(
        "Passed multi-file import, fades, chapters, playback, drag, undo, split, 24-bit WAV, drop, paste and mobile layouts",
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
