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

    const q = (id) => p.locator("#cg-" + id),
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
      await p.goto(location);

      const ready = async () =>
        p.waitForFunction(() => !document.querySelector("#cg-play").disabled, null, { timeout: 35000 });
      await ready();
      await q("scrub").evaluate((e) => {
        e.value = 2;
        e.dispatchEvent(new Event("input"));
      });
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "cinema.png") });
      for (const width of [320, 390, 651, 768, 901, 1050, 1440]) {
        await p.setViewportSize({ width, height: 1060 });
        assert.deepEqual(
          await p.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll("#lm,#cg-left,#cg-work,#cg-tools,#cg-stage,#cg-tabs"),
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
      let returnSize;
      const encode = async (format, expectedCount, expectMovement = false) => {
        await q("format").selectOption(format);
        const file = await save("download");
        assert(file.length > 300);
        if (temp) fs.writeFileSync(path.join(temp, "cinema-test." + format), file);
        const result = await p.evaluate(
          async ([raw, type]) => {
            const data = Uint8Array.from(atob(raw), (ch) => ch.charCodeAt(0));
            const c = document.createElement("canvas");
            const g = c.getContext("2d", { willReadFrequently: true });
            const samples = [];
            const measure = () => {
              const color = (x) =>
                Array.from(
                  g.getImageData(Math.round(c.width * x), Math.round(c.height * 0.1), 1, 1).data,
                ).slice(0, 3);
              samples.push([color(0.2), color(0.8)]);
            };
            if (type === "gif") {
              const decoder = new ImageDecoder({ data, type: "image/gif" });
              await decoder.tracks.ready;
              const track = decoder.tracks.selectedTrack;
              for (let i = 0; i < track.frameCount; i++) {
                const { image } = await decoder.decode({ frameIndex: i });
                c.width = image.displayWidth;
                c.height = image.displayHeight;
                g.drawImage(image, 0, 0);
                image.close();
                measure();
              }
              decoder.close();
            } else {
              const M = CinemaMedia;
              const input = new M.Input({ source: new M.BlobSource(new Blob([data])), formats: M.ALL_FORMATS });
              const track = await input.getPrimaryVideoTrack();
              c.width = await track.getDisplayWidth();
              c.height = await track.getDisplayHeight();
              for await (const sample of new M.VideoSampleSink(track).samples()) {
                sample.draw(g, 0, 0);
                sample.close();
                measure();
              }
              input.dispose();
            }
            const diff = (side) =>
              Math.max(
                ...samples.flatMap((pair) => pair[side].map((x, i) => Math.abs(x - samples[0][side][i]))),
              );
            return [c.width, c.height, samples.length, diff(0), diff(1)];
          },
          [file.toString("base64"), format],
        );
        console.log(format, result);
        assert.equal(result[2], expectedCount);
        returnSize = result.slice(0, 2);
        if (expectMovement) {
          assert.deepEqual(result.slice(0, 2), [270, 480]);
          assert(result[3] < 16 && result[4] > 150);
        }
      };
      assert.equal(await q("cloud").isVisible(), location === site);
      await click("mask");
      await click("source");
      await click("result");
      await click("pin");
      await click("next");
      assert((await value("still")).includes("00:00:00.100"));
      await click("empty");
      assert(await q("download").isDisabled());
      await click("undo");
      assert(await q("download").isEnabled());
      await click("redo");
      await click("oval");
      await draw(0.3, 0.1, 0.8, 0.9);
      assert(await q("download").isEnabled());
      await click("brush");
      await click("erase");
      await draw(0.4, 0.5, 0.6, 0.5);
      await click("invert");
      await click("empty");
      await click("fill");
      await q("size").selectOption("480");
      await slider("duration", 0.6);
      await ready();
      await q("mode").selectOption("bounce");
      assert((await value("state")).includes("/ 22 frames"));
      await q("mode").selectOption("fade");
      await slider("fade", 25);
      await encode("webm", 9);
      await q("mode").selectOption("reverse");
      await q("speed").selectOption("1.25");
      await encode("mp4", 12);
      if (location === site) {
        await p.evaluate(
          () =>
            (window.PZCCloudSave = { save: async ([{ name, blob }]) => (window.saved = [name, blob.size]) }),
        );
        await click("cloud");
        await p.waitForFunction(() => window.saved);
        assert((await p.evaluate(() => window.saved))[0].endsWith("-loop.mp4"));
      }
      await upload("open", { name: "broken.mp4", mimeType: "video/mp4", buffer: Buffer.from("bad video") });
      await q("status").filter({ hasText: "Try another" }).waitFor();
      assert(await q("download").isDisabled());
      if (temp) {
        await upload("open", path.join(temp, "upright.mp4"));
        await ready();
        assert(await q("download").isDisabled());
        await slider("start", 0.25);
        await slider("duration", 0.5);
        await q("fps").selectOption("12");
        await ready();
        await click("rect");
        await draw(0.5, 0, 0.99, 0.98);
        await q("size").selectOption("480");
        await slider("feather", 0);
        await encode("mp4", 6, true);
        await encode("webm", 6, true);
        await q("mode").selectOption("bounce");
        await encode("gif", 10, true);
        await click("empty");
        await click("brush");
        await draw(0.2, 0.2, 0.8, 0.8);
        assert(await q("download").isEnabled());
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
        await click("fill");
        await q("size").selectOption("480");
        await encode("webm", 21);
        await q("size").selectOption("1920");
        await p.evaluate(() => {
          document.querySelector("#cg-download").click();
          document.querySelector("#cg-cancel").click();
        });
        await q("status").filter({ hasText: "Export canceled" }).waitFor();
        await slider("duration", 0.5);
        await ready();
        await encode("mp4", 10);
        assert.deepEqual(returnSize, [1920, 1080]);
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
