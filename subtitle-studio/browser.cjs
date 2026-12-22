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
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [];
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.href.startsWith(origin)) {
        const file = path.resolve(dir, "..", "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""));
        if (file.startsWith(path.dirname(dir) + path.sep) && fs.existsSync(file)) {
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (u.href === site && process.env.PO_SITE) return r.fulfill({ path: process.env.PO_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({ body: "", contentType: "application/javascript" });
      console.log("Unexpected", u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#ss-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        console.log("Testing", id);
        const [d] = await Promise.all([
          p.waitForEvent("download", { timeout: 60000 }).catch(async (e) => {
            throw Error(e.message + " " + (await value("status")));
          }),
          click(id),
        ]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());
    async function check(location) {
      await p.setViewportSize({ width: 1440, height: 1230 });
      await p.goto(location, { waitUntil: "domcontentloaded", timeout: 60000 });

      const ready = async () =>
        p.waitForFunction(() => !document.querySelector("#ss-play").disabled, null, { timeout: 35000 });
      await ready();
      await p.waitForTimeout(800);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "subtitle.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1440]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#ss-left,#ss-work,#ss-tools,#ss-stage,#ss-tabs"),
            ]
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.id || el.tagName),
          ),
          [],
          String(width),
        );
      }
      const upload = async (id, files) => {
        const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click(id)]);
        await chooser.setFiles(files);
      };
      const slider = async (k, v) =>
        q(k).evaluate((e, v) => {
          e.value = v;
          e.dispatchEvent(new Event("input", { bubbles: true }));
        }, v);

      const draw = async (x0, y0, x1, y1) => {
        const box = await q("board").boundingBox();
        const [w, h] = await q("board").evaluate((c) => [c.width, c.height]);
        const k = Math.min(box.width / w, box.height / h);
        const pt = (x, y) => [
          box.x + box.width / 2 + (x - 0.5) * w * k,
          box.y + box.height / 2 + (y - 0.5) * h * k,
        ];
        await p.mouse.move(...pt(x0, y0));
        await p.mouse.down();
        await p.mouse.move(...pt(x1, y1), { steps: 5 });
        await p.mouse.up();
      };

      async function change(k, v) {
        await q(k).fill(String(v));
        await q(k).press("Tab");
      }
      async function inspect(data) {
        return p.evaluate(async (raw) => {
          const bytes = Uint8Array.from(atob(raw), (v) => v.charCodeAt(0));
          const M = ReframeMedia,
            input = new M.Input({ source: new M.BlobSource(new Blob([bytes])), formats: M.ALL_FORMATS });
          const video = await input.getPrimaryVideoTrack(),
            audio = await input.getPrimaryAudioTrack();
          const c = document.createElement("canvas");
          c.width = c.height = 32;
          const g = c.getContext("2d", { willReadFrequently: true });
          const bands = [],
            timing = [];
          for await (const sample of new M.VideoSampleSink(video).samples()) {
            sample.draw(g, 0, 0, 32, 32);
            const pixels = g.getImageData(13, 15, 6, 2).data;
            let sum = 0;
            for (let i = 0; i < pixels.length; i += 4) sum += pixels[i + 1] - pixels[i];
            bands.push(sum / 12 < 120);
            timing.push(sample.timestamp);
            sample.close();
          }
          let audible = false,
            begin = null,
            end = null;
          if (audio)
            for await (const sample of new M.AudioSampleSink(audio).samples()) {
              if (begin === null) begin = sample.timestamp;
              const pcm = sample.toAudioBuffer().getChannelData(0);
              if (pcm.some((x) => Math.abs(x) > 0.03)) audible = true;
              end = sample.timestamp + sample.duration;
              sample.close();
            }
          const res = {
            width: await video.getDisplayWidth(),
            height: await video.getDisplayHeight(),
            duration: await video.computeDuration(),
            count: bands.length,
            burned: timing.filter((t, i) => bands[i]),
            audible,
            begin,
            end,
            hasAudio: !!audio,
          };
          input.dispose();
          return res;
        }, data.toString("base64"));
      }
      const encode = async (f) => {
        await q("format").selectOption(f);
        const buf = await save("download");
        const info = await inspect(buf);
        console.log(f, info.width, info.height, info.count, "frames", info.audible ? "with audio" : "silent");
        return info;
      };

      const tab = (i) => q("tabs").locator("button").nth(i).click();
      const rows = q("list").locator("button");
      assert.equal(await rows.count(), 6);
      await click("play");
      await p.waitForTimeout(390);
      await click("play");
      assert.notEqual(await value("clock"), "00:00:00.000");
      await slider("scrub", 1250);
      await click("split");
      assert.equal(await rows.count(), 7);
      await rows.first().click();
      await click("merge");
      assert.equal(await rows.count(), 6);
      await click("undo");
      assert.equal(await rows.count(), 7);
      await click("redo");
      await click("forward");
      assert.equal(await q("start").inputValue(), "0.1");
      await click("back");
      await change("end", 0);
      assert.equal(await q("end").inputValue(), "2.4");
      await click("hide");
      assert.equal(await value("badge"), "Captions hidden");
      await click("hide");
      await tab(1);
      await q("preset").selectOption({ index: 2 });
      await draw(0.5, 0.85, 0.5, 0.35);
      assert(Math.abs(Number(await q("position").inputValue()) - 35) < 2);
      await q("preset").selectOption({ index: 0 });
      await tab(2);
      await change("offset", 500);
      await change("scale", 110);
      await click("apply");
      assert.equal(await q("start").inputValue(), "0.5");
      assert.equal(await q("end").inputValue(), "3.14");
      await click("clear");
      await q("script").fill("First line\nSecond line");
      await click("insert");
      assert.equal(await rows.count(), 2);
      await q("text").fill("The opening");
      await q("search").fill("opening");
      assert.equal(await rows.count(), 1);
      await click("remove");
      await click("add");
      await click("issues");
      assert((await value("list")).includes("Empty"));
      await tab(3);
      await click("srt");
      assert.match(await value("status"), /empty/);
      assert.equal(await q("cloud").isVisible(), location === site);
      const sub = (text, name = "text.srt") => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
      await upload("import", sub("1\n00:00:00,500 --> 00:00:01,000\nCITY LIGHTS\n"));
      await q("status").filter({ hasText: "Loaded text" }).waitFor();
      assert(await q("play").isDisabled());
      assert.equal(await q("text").inputValue(), "CITY LIGHTS");
      await upload("import", sub("broken"));
      await q("status").filter({ hasText: "UTF-8" }).waitFor();
      assert.equal(await rows.count(), 1);
      await tab(3);
      assert.match((await save("srt")).toString(), /00:00:00,500 --> 00:00:01,000/);
      assert.match((await save("vtt")).toString(), /WEBVTT\n\n00:00:00.500 --> 00:00:01.000/);
      assert.equal((await save("txt")).toString(), "CITY LIGHTS\n");
      await upload("open", { name: "broken.mp4", mimeType: "video/mp4", buffer: Buffer.from("not a video") });
      await q("status").filter({ hasText: "Try another" }).waitFor();
      assert(await q("download").isDisabled());
      if (temp) {
        await upload("open", path.join(temp, "reframe-audio.webm"));
        await ready();
        await tab(1);
        await slider("position", 50);
        await slider("opacity", 100);
        await slider("size", 10);
        await tab(3);
        await q("edge").selectOption("480");
        await change("from", 0.25);
        await change("to", 1.25);
        const info = await encode("webm");
        assert(info.audible && Math.abs(info.end - 1) < 0.06 && Math.abs(info.begin) < 0.06);
        assert.equal(info.width, 480);
        assert.equal(info.height, 270);
        assert.equal(info.count, 24);
        assert(Math.abs(info.duration - 1) < 0.045);
        assert.equal(info.burned.length, 12);
        assert(Math.abs(info.burned[0] - 0.25) < 0.002 && Math.abs(info.burned.at(-1) - 0.708) < 0.002);
        if (
          await p.evaluate(() =>
            ReframeMedia.canEncodeAudio("aac", { numberOfChannels: 1, sampleRate: 48000, bitrate: 96000 }),
          )
        ) {
          const sound = await encode("mp4");
          assert(sound.audible && Math.abs(sound.end - 1) < 0.06);
          assert.equal(sound.burned.length, 12);
        }
        await q("audio").selectOption("mute");
        const cut = await encode("mp4");
        assert.equal(cut.burned.length, 12);
        assert(!cut.hasAudio);
        if (location === site) {
          await p.evaluate(
            () =>
              (window.PZCCloudSave = { save: async ([{ name, blob }]) => (window.saved = [name, blob.size]) }),
          );
          await click("cloud");
          await p.waitForFunction(() => window.saved);
          assert((await p.evaluate(() => window.saved))[0].endsWith("-captioned.mp4"));
        }
        await p.evaluate(() => {
          document.querySelector("#ss-download").click();
          document.querySelector("#ss-cancel").click();
        });
        await q("status").filter({ hasText: "Export canceled" }).waitFor();
        await upload("open", path.join(temp, "upright.mp4"));
        await ready();
        const landscape = await encode("webm");
        assert.equal(landscape.width, 270);
        assert.equal(landscape.height, 480);
        const data = fs.readFileSync(path.join(temp, "vfr4k.webm")).toString("base64");
        await p.evaluate((s) => {
          const dt = new DataTransfer();
          dt.items.add(
            new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], "drop.webm", { type: "video/webm" }),
          );
          document.dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
        }, data);
        await ready();
        assert.match(await value("name"), /drop.webm/);
        await q("edge").selectOption("480");
        const vfr = await encode("webm");
        assert.equal(vfr.count, 6);
        assert(Math.abs(vfr.duration - 1.05) < 0.05);
        await click("close");
        assert(await q("download").isDisabled());
        await upload(
          "import",
          sub("WEBVTT\n\nintro\n00:01.123 --> 00:02.001 align:start\n<v Host>Hello 🌍\n", "words.vtt"),
        );
        await q("status").filter({ hasText: "Loaded words" }).waitFor();
        assert.equal(await q("text").inputValue(), "Hello 🌍");
        await upload("import", sub("A\n".repeat(81), "pages.txt"));
        await q("status").filter({ hasText: "Loaded pages" }).waitFor();
        assert.equal(await rows.count(), 40);
        await click("next");
        await click("next");
        assert.equal(await rows.count(), 1);
        await click("prev");
        await click("clear");
        assert.equal(await rows.count(), 0);
        await click("undo");
        assert.equal(await rows.count(), 40);
      }
      console.log(location, "passed", b.version());
    }
    await check(url);
    if (process.env.PO_SITE) await check(site);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
