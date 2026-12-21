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

    const q = (id) => p.locator("#vr-" + id),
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
        p.waitForFunction(() => !document.querySelector("#vr-play").disabled, null, { timeout: 35000 });
      await ready();
      await p.waitForTimeout(800);
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "reframe.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1440]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#vr-left,#vr-work,#vr-tools,#vr-stage,#vr-tabs"),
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
            const rgb = Array.from(g.getImageData(16, 15, 1, 1).data).slice(0, 3);
            bands.push(rgb.indexOf(Math.max(...rgb)));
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
            bands: [bands[0], bands[Math.floor(bands.length / 2)], bands.at(-1)],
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
        console.log(f, JSON.stringify(info));
        return info;
      };
      assert.equal(await q("cloud").isVisible(), location === site);
      await click("play");
      await p.waitForTimeout(390);
      await click("play");
      assert.notEqual(await value("clock"), "00:00:00.000");
      await slider("scrub", 1.25);
      await p.waitForTimeout(170);
      await draw(0.37, 0.5, 0.52, 0.45);
      assert.equal(await q("chips").locator("button").count(), 4);
      await click("undo");
      assert.equal(await q("chips").locator("button").count(), 3);
      await click("redo");
      await click("clearKeys");
      await click("source");
      await click("result");
      await click("both");
      await q("guide").selectOption("safe");
      for (const ratio of ["1:1", "16:9", "3:2", "2.39:1", "9:16", "4:5"])
        await p.locator('[data-aspect="' + ratio + '"]').click();
      await q("size").selectOption("1350");
      const png = await save("photo");
      assert.equal(png.readUInt32BE(16), 1080);
      assert.equal(png.readUInt32BE(20), 1350);
      await click("reset");
      await change("end", 0.5);
      assert.equal(await q("end").inputValue(), "0.5");
      assert((await value("summary")).includes("0.500 s"));
      const hd = await encode("mp4");
      assert.equal(hd.width, 1080);
      assert.equal(hd.height, 1920);
      assert.equal(hd.count, 12);
      assert.equal(hd.hasAudio, false);
      await change("end", 0);
      assert.equal(await q("end").inputValue(), "0.5");
      await upload("open", { name: "broken.mp4", mimeType: "video/mp4", buffer: Buffer.from("not a video") });
      await q("status").filter({ hasText: "Try another" }).waitFor();
      assert(await q("download").isDisabled());
      if (temp) {
        await upload("open", path.join(temp, "reframe-audio.webm"));
        await ready();
        await q("size").selectOption("480");
        assert.equal(await q("audio").inputValue(), "keep");
        await slider("scrub", 0.5);
        await p.waitForTimeout(150);
        await slider("x", 16.6);
        await click("key");
        await click("in");
        await slider("scrub", 1.5);
        await p.waitForTimeout(150);
        await slider("x", 83.4);
        await click("finish");
        assert.equal(await q("chips").locator("button").count(), 2);
        await q("ease").selectOption("linear");
        const info = await encode("webm");
        assert.deepEqual(info.bands, [0, 1, 2]);
        assert(info.audible);
        assert(Math.abs(info.end - 1) < 0.06 && Math.abs(info.begin) < 0.06);
        assert.equal(info.width, 270);
        assert.equal(info.height, 480);
        assert(Math.abs(info.duration - 1) < 0.045);
        if (
          await p.evaluate(() =>
            ReframeMedia.canEncodeAudio("aac", { numberOfChannels: 1, sampleRate: 48000, bitrate: 96000 }),
          )
        ) {
          const sound = await encode("mp4");
          assert(sound.audible && Math.abs(sound.end - 1) < 0.06);
          assert.deepEqual(sound.bands, [0, 1, 2]);
        }
        await q("audio").selectOption("mute");
        await q("ease").selectOption("hold");
        const cut = await encode("mp4");
        assert.deepEqual(cut.bands, [0, 0, 0]);
        assert(!cut.hasAudio);
        if (location === site) {
          await p.evaluate(
            () =>
              (window.PZCCloudSave = { save: async ([{ name, blob }]) => (window.saved = [name, blob.size]) }),
          );
          await click("cloud");
          await p.waitForFunction(() => window.saved);
          assert((await p.evaluate(() => window.saved))[0].endsWith("-9x16.mp4"));
        }
        await p.evaluate(() => {
          document.querySelector("#vr-download").click();
          document.querySelector("#vr-cancel").click();
        });
        await q("status").filter({ hasText: "Export canceled" }).waitFor();
        await upload("open", path.join(temp, "upright.mp4"));
        await ready();
        await p.locator('[data-aspect="16:9"]').click();
        await q("size").selectOption("480");
        const landscape = await encode("webm");
        assert.equal(landscape.width, 480);
        assert.equal(landscape.height, 270);
        const data = fs.readFileSync(path.join(temp, "vfr4k.webm")).toString("base64");
        await p.evaluate((s) => {
          const dt = new DataTransfer();
          dt.items.add(
            new File([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], "drop.webm", { type: "video/webm" }),
          );
          document.dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
        }, data);
        await ready();
        assert.equal(await value("name"), "drop.webm");
        await q("size").selectOption("480");
        const vfr = await encode("webm");
        assert.equal(vfr.count, 6);
        assert(Math.abs(vfr.duration - 1.05) < 0.05);
        await click("clear");
        assert(await q("download").isDisabled());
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
