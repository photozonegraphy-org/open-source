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
    p.setDefaultTimeout(30000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 170));
    });

    await p.context().route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (r.request().method() !== "GET" || decodeURIComponent(u.href).includes("PRIVATE_CONTENT"))
        errors.push(u.hostname);
      if (u.href.startsWith(origin)) {
        const file = path.resolve(dir, "..", "." + u.pathname + (u.pathname.endsWith("/") ? "index.html" : ""));
        if (file.startsWith(path.dirname(dir) + path.sep) && fs.existsSync(file)) {
          return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
        }
      }
      if (u.href === site && process.env.PO_SITE) return r.fulfill({ path: process.env.PO_SITE });
      if (u.hostname === "cdn.photozonegraphy.com")
        return r.fulfill({
          body: u.pathname.endsWith("cloud-save.js")
            ? "window.PZCCloudSave={save:async ([x],options)=>window.saved=[x.name,x.blob.type,options.folder]}"
            : "",
          contentType: "application/javascript",
        });
      errors.push(u.href);
      return r.abort();
    });

    const q = (id) => p.locator("#rf-" + id),
      click = (id) => q(id).click(),
      val = (id) => q(id).innerText(),
      sel = (id, value) => q(id).selectOption(value),
      panel = (name) => p.locator('[data-panel="' + name + '"]').click();
    const slide = (id, value) =>
      q(id).evaluate((el, n) => {
        el.value = n;
        el.dispatchEvent(new Event("input"));
        el.dispatchEvent(new Event("change"));
      }, value);
    const pause = (ms = 300) => p.waitForTimeout(ms);
    async function save(id = "download") {
      const [file] = await Promise.all([p.waitForEvent("download", { timeout: 60000 }), click(id)]).catch(
        async (e) => {
          throw Error((await val("message")) + " " + e.message);
        },
      );
      return fs.readFileSync(await file.path());
    }
    const pixels = () =>
      q("view").evaluate((c) => {
        const ctx = c.getContext("2d"),
          { width: w, height: h } = c;
        return [0.12, 0.46, 0.81, 0.91].map((y) =>
          Array.from(ctx.getImageData(0, Math.floor(h * y), w, 1).data).slice(100, 360),
        );
      });
    async function preview(target) {
      await p.setViewportSize({ width: 1440, height: 1040 });
      await p.goto(target, { waitUntil: "domcontentloaded" });
      await q("name").filter({ hasText: "Moraine Lake" }).waitFor();
      await pause(500);
      assert.equal(await q("looks").locator("button").count(), 8);
      if (temp && target === url) await p.screenshot({ path: path.join(temp, "rf-preview.png"), timeout: 60000 });
      const start = await pixels();
      await click("before");
      await pause();
      const original = await pixels();
      assert.deepEqual(start[0], original[0]);
      assert.notDeepEqual(start[2], original[2]);
      await click("before");
      await slide("time", 370);
      await pause();
      const mid = await pixels();
      assert.notDeepEqual(start[2], mid[2]);
      await slide("time", 1000);
      await pause();
      assert.deepEqual(await pixels(), start);
      await click("play");
      await pause(500);
      assert.equal(await val("play"), "Pause");
      await click("play");
      await pause();
      const rect = await q("view").boundingBox();
      const at = (x, y) => [rect.x + x * rect.width, rect.y + y * rect.height];
      await p.mouse.move(...at(0.5, 0.66));
      await p.mouse.down();
      await p.mouse.move(...at(0.5, 0.55), { steps: 3 });
      await p.mouse.up();
      assert.equal(await q("line").inputValue(), "55");
      await click("undo");
      assert.equal(await q("line").inputValue(), "66");
      await click("redo");
      assert.equal(await q("line").inputValue(), "55");
      await click("reset");
      await click("protect");
      await slide("diameter", 30);
      await p.mouse.click(...at(0.05, 0.81));
      await pause();
      assert.deepEqual((await pixels())[2], original[2]);
      await click("erase");
      await p.mouse.click(...at(0.05, 0.81));
      await pause();
      assert.deepEqual((await pixels())[2], start[2]);
      await click("move");
      await click("reset");
      await panel("waves");
      await slide("amount", 64);
      await panel("setup");
      await p.locator("#rf-setup summary").click();
      const recipe = await save("recipe");
      assert.equal(JSON.parse(recipe).values.amount, 64);
      await click("reset");
      await q("settings").setInputFiles({ name: "style.json", mimeType: "application/json", buffer: recipe });
      await q("message").filter({ hasText: "Recipe loaded" }).waitFor();
      assert.equal(await q("amount").inputValue(), "64");
      await q("settings").setInputFiles({
        name: "bad.json",
        mimeType: "application/json",
        buffer: Buffer.from("{}"),
      });
      await p.locator("#rf-message.rf-error").waitFor({ timeout: 4000 });
      await click("reset");
      for (const width of [320, 390, 610, 810, 930, 1240, 1440]) {
        await p.setViewportSize({ width, height: 920 });
        await pause(70);
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "layout " + width);
      }
      console.log(target, "preview, mask, timeline, history, recipes and responsive layouts passed");
    }

    async function uploads() {
      const fixture = await p.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 80;
        c.height = 60;
        const ctx = c.getContext("2d");
        for (let y = 0; y < 60; y++)
          for (let x = 0; x < 80; x++) {
            ctx.fillStyle = "rgb(" + x * 3 + "," + y * 4 + ",105)";
            ctx.fillRect(x, y, 1, 1);
          }
        ctx.clearRect(0, 0, 5, 5);
        ctx.clearRect(0, 0, 80, 2);
        ctx.clearRect(0, 57, 80, 3);
        return c.toDataURL().split(",")[1];
      });
      const png = Buffer.from(fixture, "base64");
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("open")]);
      await chooser.setFiles({ name: "PRIVATE_CONTENT.png", mimeType: "image/png", buffer: png });
      await q("name").filter({ hasText: "80 × 60" }).waitFor();
      await q("looks").getByRole("button", { name: "Mirror", exact: true }).click();
      await sel("layout", "extend");
      for (const side of ["bottom", "top", "left", "right"]) {
        await sel("side", side);
        const buf = await save();
        const size = await p.evaluate(async (encoded) => {
          const bitmap = await createImageBitmap(
            new Blob([Uint8Array.from(atob(encoded), (x) => x.charCodeAt(0))], { type: "image/png" }),
          );
          const c = document.createElement("canvas");
          c.width = bitmap.width;
          c.height = bitmap.height;
          const ctx = c.getContext("2d");
          ctx.drawImage(bitmap, 0, 0);
          const { width: w, height: h } = bitmap;
          const data = ctx.getImageData(0, 0, w, h).data;
          let differences = 0,
            transparent = 0;
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              const a = 4 * (y * w + x),
                b = 4 * (w === 80 ? (h - y - 1) * w + x : y * w + w - x - 1);
              if (!data[a + 3]) transparent++;
              for (let i = 0; i < 4; i++) if (data[a + i] !== data[b + i]) differences++;
            }
          return [w, h, differences, transparent];
        }, buf.toString("base64"));
        assert.deepEqual(size, ["left", "right"].includes(side) ? [160, 60, 0, 830] : [80, 120, 0, 830]);
      }
      await click("trim");
      assert.match(await val("summary"), /160 × 55/);
      await click("undo");
      assert.match(await val("summary"), /160 × 60/);
      await click("redo");
      assert.match(await val("summary"), /160 × 55/);
      await click("reset");
      assert.match(await val("summary"), /80 × 60/);
      await q("file").setInputFiles({
        name: "broken.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from("not a photo"),
      });
      await p.locator("#rf-message.rf-error").waitFor();
      assert.match(await val("name"), /80 × 60/);
      for (const event of ["paste", "drop"]) {
        await p.evaluate(
          ({ event, src }) => {
            const transfer = new DataTransfer();
            transfer.items.add(
              new File([Uint8Array.from(atob(src), (x) => x.charCodeAt(0))], event + ".png", {
                type: "image/png",
              }),
            );
            const ev =
              event === "paste"
                ? new ClipboardEvent("paste", { clipboardData: transfer, bubbles: true })
                : new DragEvent("drop", { dataTransfer: transfer, bubbles: true });
            document.getElementById("lm").dispatchEvent(ev);
          },
          { event, src: fixture },
        );
        await q("name")
          .filter({ hasText: event + ".png" })
          .waitFor();
      }
      await click("reset");
      for (const [i, name] of [
        [0, "Butterfly"],
        [2, "Delicate Arch"],
        [3, "Grand Central"],
      ]) {
        await sel("example", String(i));
        await q("name").filter({ hasText: name }).waitFor();
        await pause();
        const first = await pixels();
        await q("looks").getByRole("button", { name: "Sunset", exact: true }).click();
        await pause();
        const second = await pixels();
        assert.notDeepEqual(first[3], second[3]);
        await click("reset");
      }
      console.log(
        "File picker, invalid data, paste, drop, 4 samples and exact transparent mirror exports passed",
      );
    }
    async function exportsTest() {
      await panel("waves");
      await slide("duration", 2);
      await panel("output");
      for (const f of ["jpeg", "webp", "png", "gif", "webm", "mp4"]) {
        await sel("format", f);
        const video = ["mp4", "webm"].includes(f);
        if (video || f === "gif") await sel("fps", "10");
        await sel("size", video ? "480" : f === "gif" ? "256" : "512");
        if (
          video &&
          !(await p.evaluate(async (f) => {
            const lib =
              await import("https://opensource.photozonegraphy.com/depth-motion-studio/vendor/encoder.mjs");
            for (const codec of f === "mp4" ? ["avc"] : ["vp9", "vp8"])
              if (await lib.canEncodeVideo(codec, { width: 480, height: 320, bitrate: 800000 })) return true;
            return false;
          }, f))
        ) {
          console.log(f, "unsupported on this browser");
          continue;
        }
        const bytes = await save("save");
        assert(bytes.length > 500);
        if (video) {
          const result = await p.evaluate(
            async ({ data, f }) => {
              const v = document.createElement("video");
              v.src = "data:video/" + f + ";base64," + data;
              await new Promise((ok, bad) => {
                v.onloadeddata = ok;
                v.onerror = () => bad(Error("Video decode failed"));
              });
              return [Math.max(v.videoWidth, v.videoHeight), v.duration];
            },
            { data: bytes.toString("base64"), f },
          );
          assert.equal(result[0], 480);
          assert(Math.abs(result[1] - 2) < 0.15);
        } else if (f === "gif") {
          assert.equal(bytes.subarray(0, 3).toString(), "GIF");
          const frames = await p.evaluate(async (s) => {
            const reader = new ImageDecoder({
              data: Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
              type: "image/gif",
            });
            await reader.tracks.ready;
            const last = await reader.decode({ frameIndex: 19 });
            return [
              reader.tracks.selectedTrack.frameCount,
              Math.max(last.image.displayWidth, last.image.displayHeight),
            ];
          }, bytes.toString("base64"));
          assert.deepEqual(frames, [20, 256]);
        } else {
          const edge = await p.evaluate(
            async (src) => {
              const img = new Image();
              img.src = src;
              await img.decode();
              return Math.max(img.naturalWidth, img.naturalHeight);
            },
            "data:image/" + f + ";base64," + bytes.toString("base64"),
          );
          assert.equal(edge, 512);
        }
        console.log(f, "decoded", bytes.length);
      }
      await sel("format", "gif");
      await click("download");
      await click("stop");
      await q("message")
        .filter({ hasText: /canceled/i })
        .waitFor();
      await sel("format", "png");
    }
    await preview(url);
    await uploads();
    await exportsTest();
    if (process.env.PO_SITE) {
      await preview(site);
      await panel("output");
      await sel("size", "512");
      await click("cloud");
      await p.waitForFunction(() => window.saved);
      assert.deepEqual((await p.evaluate(() => window.saved)).slice(1), ["image/png", "Tools/Reflection Studio"]);
      console.log("Cloud handoff passed with stub");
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
