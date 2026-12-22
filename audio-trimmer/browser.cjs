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
    const a = new Float32Array(48000 * 3),
      c = a.slice();
    for (let i = 0; i < 48000; i++) {
      a[i] = 0.3 * Math.sin(i * 0.05);
      c[i + 96000] = 0.3 * Math.cos(i * 0.07);
    }
    const buffer = Buffer.from(
      engine.render([a, c], engine.plan(engine.analyze([a, c]), { start: 0, end: a.length })).buffer,
    );
    const file = { name: "studiofixture.wav", mimeType: "audio/wav", buffer };
    for (const location of process.env.PO_SITE ? [url, site] : [url]) {
      block = false;
      await p.setViewportSize({ width: 1380, height: 1040 });
      await p.goto(location);
      const frame = location === site ? p.frameLocator("#au-frame") : p;
      const q = (id) => frame.locator("#au-" + id),
        tab = (id) => frame.locator('[data-tab="' + id + '"]').click();
      const wait = async (text) => q("status").filter({ hasText: text }).waitFor({ timeout: 9500 });
      await wait("Example");
      await p.waitForTimeout(400);
      block = true;
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "au-preview.png") });
      console.log(location, await q("status").innerText());
      await q("file").setInputFiles(file);
      await q("name").filter({ hasText: "studiofixture" }).waitFor();
      await wait("Edited");
      assert.equal(await q("length").innerText(), "2.24 s");
      await q("loop").check();
      await q("dry").click();
      await wait("Original");
      assert(await q("save").isDisabled());
      const duration = async () =>
        q("player").evaluate(async (el) => {
          await el.play();
          el.pause();
          return el.duration;
        });
      assert.equal(await duration(), 3);
      await q("wet").click();
      await wait("Edited");
      assert(Math.abs((await duration()) - 2.24) < 0.001);
      await q("tight").click();
      await wait("Edited");
      assert.equal(await q("length").innerText(), "2.1 s");
      await q("music").click();
      await wait("Edited");
      assert.equal(await q("length").innerText(), "3.0 s");
      await q("start").fill("0.25");
      await q("end").fill("2.5");
      await tab("sound");
      await q("mono").check();
      await q("bits").selectOption("24");
      await q("normalize").check();
      await wait("Gain");
      assert(await q("gain").isDisabled());
      assert(Math.abs((await duration()) - 2.25) < 0.001);
      const [download] = await Promise.all([p.waitForEvent("download"), q("save").click()]);
      const wav = fs.readFileSync(await download.path());
      assert.equal(wav.readUInt16LE(22), 1);
      assert.equal(wav.readUInt16LE(34), 24);
      assert.equal(wav.readUInt32LE(24), 48000);
      assert.equal(wav.readUInt32LE(40), 108000 * 3);
      await q("end").fill("0.1");
      assert(await q("save").isDisabled());
      await q("full").click();
      const rect = await q("canvas").boundingBox();
      await p.mouse.move(rect.x + rect.width * 0.25, rect.y + 52);
      await p.mouse.down();
      await p.mouse.move(rect.x + rect.width * 0.75, rect.y + 52, { steps: 5 });
      await p.mouse.up();
      await wait("Edited");
      assert(Math.abs(parseFloat(await q("duration").innerText()) - 1.5) < 0.02);
      await q("reset").click();
      await wait("Edited");
      await q("file").setInputFiles({ ...file, buffer: Buffer.from("not audio") });
      await q("error").filter({ hasText: "Cannot decode" }).waitFor();
      assert(await q("save").isEnabled());
      for (const event of ["drop", "paste"]) {
        await q("canvas").evaluate(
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
          { event, base: buffer.toString("base64") },
        );
        await q("name")
          .filter({ hasText: event + ".wav" })
          .waitFor();
        await wait("Edited");
      }
      // Record an oscillator directly into a compressed stream without microphone access.
      await q("file").evaluate(async (input) => {
        const audio = new AudioContext({ sampleRate: 44100 });
        try {
          await audio.resume();
          const tone = audio.createOscillator(),
            output = audio.createMediaStreamDestination();
          tone.connect(output);
          const recorder = new MediaRecorder(output.stream, { mimeType: "audio/webm;codecs=opus" });
          const chunks = [];
          recorder.ondataavailable = (e) => chunks.push(e.data);
          const done = new Promise((resolve) => (recorder.onstop = resolve));
          recorder.start();
          tone.start();
          await new Promise((resolve) => setTimeout(resolve, 690));
          tone.stop();
          recorder.stop();
          await done;
          const dt = new DataTransfer();
          dt.items.add(new File(chunks, "tone.webm", { type: "audio/webm" }));
          input.files = dt.files;
          input.dispatchEvent(new Event("change"));
        } finally {
          await audio.close();
        }
      });
      await q("name").filter({ hasText: "tone.webm" }).waitFor();
      await wait("Edited");
      assert((await duration()) > 0.2);
      console.log("WebM Opus import passed");
      await q("example").click();
      await wait("Example");
      for (const width of [320, 390, 768, 980, 1400]) {
        await p.setViewportSize({ width, height: 880 });
        await p.waitForTimeout(120);
        assert(
          await q("canvas").evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          String(width),
        );
        if (location === site) assert(await p.locator("#au-frame").evaluate((el) => el.clientHeight >= 200));
      }
      console.log(
        "Passed upload, compare, play, trim, presets, 24-bit WAV, errors, drop, paste and mobile layout",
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
