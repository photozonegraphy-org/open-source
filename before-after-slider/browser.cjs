const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  slug = path.basename(dir),
  origin = "https://opensource.photozonegraphy.com/",
  url = origin + slug + "/",
  site = "https://photozonegraphy.com/tools/" + slug,
  temp = process.env.PO_OUT;
async function test() {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1530, height: 1060 } }),
      errors = [];
    p.setDefaultTimeout(8000);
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
        const file = path.resolve(
          dir,
          "..",
          "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""),
        );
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

    const q = (id) => p.locator("#ba-" + id),
      click = (id) => q(id).click(),
      value = (id) => q(id).innerText(),
      save = async (id) => {
        const [d] = await Promise.all([p.waitForEvent("download"), click(id)]);
        return fs.readFileSync(await d.path());
      };
    p.on("dialog", (d) => d.accept());

    async function check(location) {
      await p.setViewportSize({ width: 1530, height: 1060 });
      await p.goto(location);

      await q("status")
        .filter({ hasText: /Monochrome/ })
        .waitFor();
      const wait = () =>
        p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
      await wait();
      if (temp && location === url) await p.screenshot({ path: path.join(temp, "compare.png") });
      for (const width of [320, 390, 768, 851, 1050, 1530]) {
        await p.setViewportSize({ width, height: 1060 });
        await wait();
        const sizes = await p.evaluate(() =>
          [document.documentElement, ...document.querySelectorAll("#lm,#ba-stage,#ba-grid,#ba-panel")].map(
            (e) => e.scrollWidth - e.clientWidth,
          ),
        );
        assert.ok(
          sizes.every((n) => n <= 1),
          width + " overflow " + sizes,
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
      const tap = async (x, y) => {
        await q("canvas").scrollIntoViewIfNeeded();
        const b = await q("canvas").boundingBox();
        await p.mouse.click(b.x + x * b.width, b.y + y * b.height);
      };
      const pixel = (x, y) =>
        q("canvas").evaluate(
          (c, [x, y]) =>
            Array.from(
              c.getContext("2d").getImageData(Math.floor(x * c.width), Math.floor(y * c.height), 1, 1).data,
            ),
          [x, y],
        );
      const real = ["focus-stacking/assets/butterfly.jpg", "sensor-dust-remover/assets/arch.jpg"].map((f) =>
        path.resolve(dir, "..", f),
      );
      await upload("open", real);
      await q("status")
        .filter({ hasText: /Pair ready/ })
        .waitFor();
      assert.match(await value("name1"), /arch/);
      await click("swap");
      assert.match(await value("name1"), /butterfly/);
      await upload("right", { name: "bad.png", mimeType: "image/png", buffer: Buffer.from("broken") });
      await q("status")
        .filter({ hasText: /Choose still/ })
        .waitFor();
      assert.match(await value("name1"), /butterfly/);
      await click("align");
      await click("match");
      for (const point of [
        [0.2, 0.2],
        [0.8, 0.8],
        [0.3, 0.2],
        [0.9, 0.8],
      ])
        await tap(...point);
      assert.match(await value("status"), /aligned/);
      assert.ok(Math.abs(Number(await q("x").inputValue()) + 10) < 0.6);
      await click("revert");
      assert.equal(await q("x").inputValue(), "0");
      await click("match");
      for (let i = 0; i < 4; i++) await tap(0.5, 0.5);
      assert.match(await value("status"), /farther apart/);
      const fixture = await p.evaluate(() =>
        ["red", "blue"].map((color) => {
          const c = document.createElement("canvas");
          c.width = 400;
          c.height = 300;
          const g = c.getContext("2d");
          g.fillStyle = color;
          g.fillRect(0, 0, c.width, c.height);
          return c.toDataURL().split(",")[1];
        }),
      );
      await upload(
        "open",
        fixture.map((f, i) => ({
          name: i ? "blue.png" : "red.png",
          mimeType: "image/png",
          buffer: Buffer.from(f, "base64"),
        })),
      );
      await q("name1").filter({ hasText: /blue/ }).waitFor();
      const red = [255, 0, 0, 255],
        blue = [0, 0, 255, 255];
      assert.deepEqual(await pixel(0.2, 0.5), red);
      assert.deepEqual(await pixel(0.8, 0.5), blue);
      await tap(0.27, 0.5);
      assert.deepEqual(await pixel(0.4, 0.5), blue);
      await click("center");
      await q("axis").selectOption("Horizontal");
      assert.deepEqual(await pixel(0.7, 0.2), red);
      assert.deepEqual(await pixel(0.2, 0.8), blue);
      await q("mode").selectOption("Dissolve");
      assert.ok(Math.abs((await pixel(0.5, 0.5))[0] - 128) <= 1);
      await q("mode").selectOption("Spotlight");
      assert.deepEqual(await pixel(0.5, 0.5), red);
      assert.deepEqual(await pixel(0.9, 0.75), blue);
      await click("diff");
      assert.deepEqual(await pixel(0.5, 0.5), [255, 0, 255, 255]);
      await click("result");
      await click("reset");
      await click("play");
      await p.waitForTimeout(250);
      assert.notEqual(await value("percent"), "50%");
      await click("play");
      await q("seconds").selectOption("2");
      await click("center");
      await click("style");
      await q("credit").fill("A </script> & B");
      await click("export");
      await q("edge").fill("320");
      for (const f of ["html", "png", "jpeg", "webp", "GIF", "WebM", "MP4"]) {
        await q("format").selectOption(f);
        const [file] = await Promise.all([
          p.waitForEvent("download", { timeout: 18000 }).catch(async () => {
            throw Error(f + " export failed: " + (await value("progress")));
          }),
          click("save"),
        ]);
        const data = fs.readFileSync(await file.path());
        assert.ok(data.length > 200);
        if (temp && location === url) fs.writeFileSync(path.join(temp, "ba-export." + f.toLowerCase()), data);
        if (f === "html") {
          const viewer = await b.newPage();
          const requests = [];
          viewer.on("pageerror", (e) => errors.push(e.message));
          await viewer.route("**/*", (r) => {
            requests.push(r.request().url());
            return r.abort();
          });
          await viewer.setContent(data.toString());
          await viewer.waitForSelector("input:enabled", { timeout: 3000 });
          await viewer.locator("input").evaluate((e) => {
            e.value = 0;
            e.dispatchEvent(new Event("input"));
          });
          assert.deepEqual(
            await viewer
              .locator("canvas")
              .evaluate((c) =>
                Array.from(c.getContext("2d").getImageData(60, 110, 1, 1).data).map((x) =>
                  x > 200 ? 255 : 0,
                ),
              ),
            blue,
          );
          await viewer.locator("button").click();
          assert.equal(await viewer.locator("button").innerText(), "Pause");
          assert.deepEqual(requests, []);
          await viewer.close();
        } else if (["jpeg", "png", "webp"].includes(f)) {
          const colors = await p.evaluate(async (bytes) => {
            const pic = await createImageBitmap(
              new Blob([Uint8Array.from(atob(bytes), (x) => x.charCodeAt(0))]),
            );
            const c = document.createElement("canvas");
            c.width = pic.width;
            c.height = pic.height;
            const g = c.getContext("2d");
            g.drawImage(pic, 0, 0);
            return [
              pic.width,
              pic.height,
              g.getImageData(50, 120, 1, 1).data[0],
              g.getImageData(260, 120, 1, 1).data[2],
            ];
          }, data.toString("base64"));
          assert.deepEqual(colors.slice(0, 2), [320, 240]);
          assert.ok(colors[2] > 245 && colors[3] > 245);
        }
        if (f === "WebM" || f === "MP4") {
          const result = await p.evaluate(
            async ([bytes, format]) => {
              const v = document.createElement("video");
              const url = URL.createObjectURL(
                new Blob([Uint8Array.from(atob(bytes), (x) => x.charCodeAt(0))], {
                  type: format === "MP4" ? "video/mp4" : "video/webm",
                }),
              );
              v.muted = true;
              v.preload = "auto";
              try {
                await new Promise((res, rej) => {
                  v.onloadeddata = res;
                  v.onerror = () => rej(Error("Video decode failed"));
                  v.src = url;
                  setTimeout(() => rej(Error("Decode timeout")), 6000);
                });
                const c = document.createElement("canvas");
                c.width = 320;
                c.height = 240;
                const g = c.getContext("2d"),
                  colors = [];
                for (const t of [0.05, 1, 1.95]) {
                  await new Promise((res, rej) => {
                    v.onseeked = res;
                    v.currentTime = t;
                    setTimeout(() => rej(Error("Seek timeout")), 4000);
                  });
                  g.drawImage(v, 0, 0);
                  colors.push(Array.from(g.getImageData(100, 120, 1, 1).data));
                }
                return [v.videoWidth, v.videoHeight, v.duration, colors];
              } finally {
                URL.revokeObjectURL(url);
              }
            },
            [data.toString("base64"), f],
          );
          assert.deepEqual(result.slice(0, 2), [320, 240]);
          assert.ok(Math.abs(result[2] - 2) < 0.08);
          assert.ok(
            result[3][0][2] > 230 && result[3][1][0] > 230 && result[3][2][2] > 230,
            JSON.stringify(result),
          );
        }
        console.log(f, data.length);
      }
      await click("close");
      await p.setViewportSize({ width: 390, height: 840 });
      await q("ratio").selectOption("9:16");
      await tap(0.25, 0.5);
      assert.ok(Math.abs(Number((await value("percent")).replace("%", "")) - 25) <= 1);
      await p.evaluate((img) => {
        const dt = new DataTransfer();
        dt.items.add(
          new File([Uint8Array.from(atob(img), (x) => x.charCodeAt(0))], "dropped.png", {
            type: "image/png",
          }),
        );
        document
          .querySelector("#ba-right")
          .dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: dt }));
      }, fixture[0]);
      await q("name1").filter({ hasText: "dropped.png" }).waitFor();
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
