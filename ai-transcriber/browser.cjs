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
    let downloadCount = 0;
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
      if (r.request().method() !== "GET" || decodeURIComponent(u.href).includes("PRIVATE_CONTENT"))
        errors.push(u.hostname);
      if (u.hostname === "huggingface.co") {
        downloadCount++;
        return r.abort();
      }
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

    const q = (id) => p.locator("#tr-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        console.log("Testing", id);
        const [d] = await Promise.all([
          p.waitForEvent("download", { timeout: 60000 }).catch(async (e) => {
            throw Error(e.message + " " + (await value("message")));
          }),
          click(id),
        ]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());
    async function check(location) {
      await p.setViewportSize({ width: 1440, height: 1230 });
      await p.goto(location, { waitUntil: "domcontentloaded", timeout: 60000 });

      await q("modelInfo").filter({ hasText: "Fastest" }).waitFor();
      await p.waitForTimeout(800);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "transcriber-empty.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1440]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#tr-grid,#tr-left,#tr-settings,#tr-editor,#tr-wave"),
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

      const ready = async () => q("message").filter({ hasText: "Audio ready" }).waitFor();
      const seek = (v) =>
        q("seek").evaluate((e, v) => {
          e.value = v;
          e.dispatchEvent(new Event("input"));
        }, v);
      const file = async (silent = false) => ({
        name: "meeting.wav",
        mimeType: "audio/wav",
        buffer: Buffer.from(
          await p.evaluate((silent) => {
            const pcm = new Float32Array(64000);
            if (!silent) for (let i = 0; i < pcm.length; i++) pcm[i] = Math.sin(0.4 * i) * 0.35;
            return Array.from(new Uint8Array(Transcriber.wav(pcm)));
          }, silent),
        ),
      });
      const before = downloadCount;
      await upload("open", await file(true));
      await ready();
      await click("run");
      assert.match(await value("message"), /silence threshold/);
      assert.equal(downloadCount, before);
      await upload("open", await file());
      await ready();
      assert.equal((await save("wav")).length, 128044);
      await click("play");
      await p
        .waitForFunction(() => +document.querySelector("#tr-seek").value > 140, null, { timeout: 7000 })
        .catch(async (e) => {
          console.log(
            await p.evaluate(() => {
              const el = document.querySelector("#tr-audio");
              return [
                el.readyState,
                el.paused,
                el.currentTime,
                el.duration,
                el.error?.message,
                document.querySelector("#tr-message").innerText,
              ];
            }),
          );
          throw e;
        });
      await click("play");
      assert.notEqual(await q("seek").inputValue(), "0");
      await seek(0);
      await click("add");
      const rows = q("list").locator("textarea");
      await rows.first().fill("PRIVATE_CONTENT hello world");
      await seek(1200);
      await q("list").getByText("Split", { exact: true }).click();
      assert.equal(await rows.count(), 2);
      await q("list").getByText("Merge", { exact: true }).first().click();
      assert.equal(await rows.count(), 1);
      await click("undo");
      assert.equal(await rows.count(), 2);
      await click("redo");
      assert.equal(await rows.count(), 1);
      await click("undo");
      await q("query").fill("hello");
      assert.equal(await rows.count(), 1);
      await q("query").fill("");
      await click("review");
      await click("review");
      await q("list").locator(".tr-time").first().fill("-2");
      await q("list").locator(".tr-time").first().press("Tab");
      assert.match(await value("message"), /start and end/);
      const files = {};
      for (const format of ["srt", "vtt", "json", "txt", "timed"]) {
        await q("format").selectOption(format);
        files[format] = (await save("download")).toString();
        assert(files[format].includes("PRIVATE_CONTENT"));
      }
      const items = JSON.parse(files.json);
      for (const kind of ["srt", "vtt"])
        assert.deepEqual(await p.evaluate((text) => Subtitles.parse(text), files[kind]), items);
      assert.match(files.timed, /\[00:00:00.000\]/);
      await seek(2400);
      await click("in");
      await seek(1700);
      await click("out");
      await click("run");
      assert.match(await value("message"), /Select at least/);
      await click("all");
      assert.equal(downloadCount, before);
      await p.evaluate(() => {
        document.querySelector("#tr-run").click();
        document.querySelector("#tr-cancel").click();
      });
      assert.match(await value("message"), /Canceled/);
      await click("run");
      await q("message").filter({ hasText: "Recognition failed" }).waitFor();
      assert(downloadCount > before);
      assert.equal(await rows.count(), 2);
      await upload("open", { name: "bad.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("Corrupt file") });
      await q("message").filter({ hasText: "No playable" }).waitFor();
      assert.equal(await rows.count(), 2);
      await click("clear");
      assert(await q("run").isDisabled());

      await p.addScriptTag({ url: origin + "video-reframe/vendor/media.js" });
      for (const kind of ["webm", "mp4"]) {
        const loaded = await p.evaluate(async (kind) => {
          const lib = ReframeMedia,
            mp4 = kind === "mp4";
          if (
            mp4 &&
            !(await lib.canEncodeAudio("aac", { numberOfChannels: 1, sampleRate: 48000, bitrate: 96000 }))
          )
            return false;
          const c = document.createElement("canvas");
          c.width = 320;
          c.height = 240;
          const output = new lib.Output({
            format: mp4 ? new lib.Mp4OutputFormat() : new lib.WebMOutputFormat(),
            target: new lib.BufferTarget(),
          });
          const video = new lib.CanvasSource(c, { codec: mp4 ? "avc" : "vp8", bitrate: 400000 });
          const sound = new lib.AudioBufferSource({ codec: mp4 ? "aac" : "opus", bitrate: 96000 });
          output.addVideoTrack(video, { frameRate: 12 });
          output.addAudioTrack(sound);
          await output.start();
          const a = new AudioBuffer({ numberOfChannels: 1, length: 48000, sampleRate: 48000 });
          const pcm = a.getChannelData(0);
          for (let i = 0; i < 48000; i++) pcm[i] = 0.45 * Math.sin((i * 440 * 2 * Math.PI) / 48000);
          await sound.add(a);
          for (let i = 0; i < 12; i++) await video.add(i / 12, 1 / 12);
          await output.finalize();
          const dt = new DataTransfer();
          dt.items.add(new File([output.target.buffer], "clip." + kind, { type: "video/" + kind }));
          document.dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
          return true;
        }, kind);
        if (!loaded) continue;
        await ready();
        const track = await save("wav");
        assert(track.length > 29000 && track.length < 36000);
        assert(track.subarray(80).some((v) => v > 50));
        console.log(kind, "audio decoded", track.length);
        await click("clear");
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
