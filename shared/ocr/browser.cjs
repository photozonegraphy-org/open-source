const { run } = require("./chrome.cjs");
run(async ({ fs, path, assert, dir, origin, temp, p, errors, assets }) => {
  const q = (id) => p.locator("#ot-" + id),
    click = (id) => q(id).click(),
    read = (id) => q(id).textContent(),
    value = (id) => q(id).inputValue(),
    sel = (id, v) => q(id).selectOption(v);
  const ready = async () => {
    await p.waitForFunction(
      () =>
        document.querySelector("#ot")?.getAttribute("aria-busy") === "false" &&
        document.querySelector("#ot").dataset.ready === "true",
      null,
      { timeout: 60000 },
    );
    await p.evaluate(
      () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))),
    );
  };
  const tab = (t) => p.locator('[data-tab="' + t + '"]').click();
  p.on("dialog", async (d) => d.accept());
  for (const slug of ["pdf-to-text", "image-to-text"]) {
    const pdf = slug === "pdf-to-text";
    assets.clear();
    await p.goto(origin + slug + "/");
    await ready();
    console.log(slug, await read("status"), await read("count"), (await value("output")).slice(0, 65));
    assert(!(await q("run").isDisabled()));
    assert(!assets.has("worker.min.js"));
    if (temp) await p.screenshot({ path: path.join(temp, slug + ".png") });

    const jszip = require("../../film-negative-converter/vendor/jszip/jszip.min.js");
    const download = async (id) => {
      const [d] = await Promise.all([p.waitForEvent("download"), click(id)]);
      await ready();
      return fs.readFileSync(await d.path());
    };
    const sizeCheck = async () => {
      const [doc, win] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert(doc <= win, "overflow " + doc + " vs " + win);
    };
    const load = async (files) => {
      await q("file").setInputFiles(files);
      await ready();
    };
    const reset = async () => {
      await click("demo");
      await ready();
    };
    const batchDir = path.join(dir, "shared/ocr");
    if (pdf) {
      assert.equal(await value("page"), "0");
      assert.match(await value("output"), /Moraine Lake/);
      await click("review");
      await ready();
      assert.equal(await value("page"), "1");
      assert.equal(await value("output"), "");
      await click("next");
      await ready();
      const automatic = await value("output");
      assert(automatic.indexOf("Check the forecast") < automatic.indexOf("Set up the tripod"));
      await sel("order", "visual");
      assert.match(await value("output"), /Pack the camera bag\tSet up the tripod/);
      await sel("order", "auto");
      await click("prev");
      await ready();
    }
    await sel("tier", "both");
    await click("run");
    await ready();
    console.log(await read("status"), await read("metrics"));
    assert.match(await value("output"), /2048/);
    assert(assets.has("eng.traineddata.gz"));
    assert.equal(await q("version").locator("option").count(), 3);
    await sel("version", "1");
    assert.match(await value("output"), /Print Lab/);
    await sel("version", "2");
    await tab("edit");
    await q("limit").focus();
    await p.keyboard.press("End");
    assert((await p.locator("#ot-words button").count()) > 0);
    await p.locator("#ot-words button").first().click();
    await click("fit");
    const text = await value("output");
    await q("find").fill("2048");
    await q("replace").fill("7854");
    await click("replaceAll");
    assert.match(await value("output"), /7854/);
    await click("undo");
    assert.equal(await value("output"), text);
    await click("redo");
    assert.match(await value("output"), /7854/);
    await q("output").fill("Edited & checked <text>\nInvoice 7854\n数字");
    await tab("save");
    for (const ext of ["txt", "json", "md", "csv", "docx", "zip"]) {
      await sel("format", ext);
      const file = await download("download");
      if (ext === "zip" || ext === "docx") {
        const zip = await jszip.loadAsync(file);
        if (ext === "zip") {
          assert.equal(Object.keys(zip.files).length, pdf ? 3 : 1);
          assert.match(await zip.file(pdf ? "page-0002.txt" : "page-0001.txt").async("string"), /数字/);
        } else {
          const xml = await zip.file("word/document.xml").async("string");
          assert.match(xml, /Edited &amp; checked &lt;text&gt;/);
          assert(
            await p.evaluate(
              (s) => !new DOMParser().parseFromString(s, "application/xml").querySelector("parsererror"),
              xml,
            ),
          );
        }
      } else {
        assert.match(file.toString(), /7854/);
        if (ext === "json")
          assert(JSON.parse(file.toString())[pdf ? 1 : 0].readings.at(-1).words.length > 10);
      }
    }

    await tab("image");
    await sel("filter", "adaptive");
    await ready();
    await sel("filter", "binary");
    await ready();
    assert.match(await read("confidence"), /Image changed/);
    await click("rotate");
    await ready();
    await click("reset");
    await ready();
    await click("region");
    const rect = await q("canvas").boundingBox();
    await p.mouse.move(rect.x + 0.12 * rect.width, rect.y + 0.08 * rect.height);
    await p.mouse.down();
    await p.mouse.move(rect.x + rect.width * 0.9, rect.y + 0.48 * rect.height, { steps: 5 });
    await p.mouse.up();
    assert(!(await q("whole").isDisabled()));
    await tab("read");
    await sel("tier", "fast");
    await click("run");
    await ready();
    assert.match(await value("output"), /2048/);
    assert(!/transport/.test(await value("output")));
    assert.equal(await q("version").locator("option").count(), 4);
    await sel("version", "2");
    assert.match(await value("output"), /7854/);
    assert.match(await q("version").locator("option:checked").textContent(), /Edited/);
    await sel("version", "3");
    await click("whole");
    await click("release");
    if (pdf) {
      const pdfLib = require("../../passport-photo/vendor/pdf-lib.min.js");
      const document = await pdfLib.PDFDocument.create();
      const font = await document.embedFont(pdfLib.StandardFonts.Helvetica);
      for (let n = 1; n <= 180; n++) {
        const page = document.addPage([350, 450]);
        page.drawText("Reference " + n, { font, x: 40, y: 400, size: 20 });
        page.drawText("Amount " + (n + 4700), { font, x: 40, y: 280, size: 16 });
        page.drawText("Read this sentence.", { font, x: 40, y: 230, size: 14 });
      }
      const testFile = {
        name: "generated.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(await document.save()),
      };
      await load(testFile);
      assert.equal(await q("page").locator("option").count(), 180);
      await tab("save");
      await sel("format", "json");
      const data = JSON.parse((await download("save")).toString());
      for (const [i, row] of data.entries())
        assert.equal(row.text, "Reference " + (i + 1) + "\nAmount " + (i + 4701) + "\nRead this sentence.");
      console.log("180 generated PDF pages matched exactly");
      await q("openrange").fill("3, 8-10, last");
      await load(testFile);
      assert.equal(await q("page").locator("option").count(), 5);
      await q("openrange").fill("");
      for (const sample of ["plain", "photo", "bleed", "team"]) {
        if (!fs.existsSync(path.join(dir, "business-card-maker/dev", sample + ".pdf"))) continue;
        await load(path.join(dir, "business-card-maker/dev", sample + ".pdf"));
        console.log(sample, await read("status"));
        assert.match(await read("filename"), new RegExp(sample));
      }
      const previous = await read("filename");
      await p.addScriptTag({ url: origin + "image-to-pdf/vendor/jspdf/jspdf.umd.min.js" });
      const locked = await p.evaluate(() => {
        const pdf = new window.jspdf.jsPDF({
          encryption: { userPassword: "hello", ownerPassword: "example-owner", userPermissions: ["copy"] },
        });
        pdf.text("PhotoZone test page", 16, 30);
        return Array.from(new Uint8Array(pdf.output("arraybuffer")));
      });
      const protectedFile = { name: "secure.pdf", mimeType: "application/pdf", buffer: Buffer.from(locked) };
      await q("file").setInputFiles(protectedFile);
      await q("password").waitFor();
      await click("skip");
      await ready();
      assert.equal(await read("filename"), previous);
      await q("file").setInputFiles(protectedFile);
      await q("password").fill("hello");
      await click("unlock");
      await ready();
      assert.match(await read("filename"), /secure/);
      assert.equal(await value("password"), "");
      await load({ name: "bad.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a document") });
      assert.match(await read("filename"), /secure/);
    } else {
      const image = fs.readFileSync(path.join(batchDir, "sample.png"));
      const files = Array.from({ length: 40 }, (_, i) => ({
        name: "print-" + i + ".png",
        mimeType: "image/png",
        buffer: image,
      }));
      const formats = await p.evaluate(async () => {
        const img = await createImageBitmap(await (await fetch("../shared/ocr/sample.png")).blob());
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        c.getContext("2d").drawImage(img, 0, 0);
        return ["image/jpeg", "image/webp"].map((m) => c.toDataURL(m, 0.76).split(",")[1]);
      });
      await load(
        formats.map((data, i) => ({
          name: "test." + (i ? "webp" : "jpg"),
          mimeType: i ? "image/webp" : "image/jpeg",
          buffer: Buffer.from(data, "base64"),
        })),
      );
      await click("run");
      await ready();
      for (let i = 0; i < 2; i++) {
        await sel("page", String(i));
        await ready();
        assert.match(await value("output"), /2048/);
      }
      await load(files);
      assert.equal(await q("page").locator("option").count(), 40);
      await click("run");
      await click("stop");
      await ready();
      assert.match(await read("status"), /Canceled/);
      await sel("scope", "custom");
      await q("range").fill("1,4");
      await click("run");
      await ready();
      assert.match(await read("metrics"), /2 with text/);
      await load({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("no image") });
      assert.equal(await q("page").locator("option").count(), 40);
    }
    if (!pdf) {
      // Simulate a high-confidence disagreement to exercise review even when
      // the same browser build recognizes the bundled receipt identically.
      await reset();
      await p.evaluate(() => {
        const read = PhotoZoneReader.prototype.read;
        PhotoZoneReader.prototype.read = async function (...args) {
          const result = await read.apply(this, args);
          if (this.key.startsWith("best/")) {
            const word = result.words.find((w) => w.text.includes("2048"));
            word.text = word.text.replace("2048", "2049");
            result.text = result.text.replace("2048", "2049");
          }
          return result;
        };
      });
      await sel("tier", "both");
      await click("run");
      await ready();
      assert.match(await read("comparisons"), /2049.*2048/);
      await p.locator("#ot-comparisons button").first().click();
      await p.waitForFunction(() => document.querySelector("#ot-pixels").textContent.includes("300%"));
    }
    await click("clear");
    assert(await q("run").isDisabled());
    await reset();
    if (process.env.OCR_SITE) {
      await p.goto("https://photozonegraphy.com/tools/" + slug);
      await ready();
      await p.evaluate(
        () => (window.PZCCloudSave = { save: async (files) => (window.testExport = files[0]) }),
      );
      await click("cloud");
      await ready();
      assert.match(await p.evaluate(() => window.testExport.name), /\.txt$/);
      await click("run");
      await ready();
      assert.match(await value("output"), /2048/);
      await p.setViewportSize({ width: 375, height: 820 });
      await ready();
      await sizeCheck();
      if (temp) await p.screenshot({ path: path.join(temp, slug + "-mobile.png") });
      for (const width of [320, 390, 700, 1024, 1280, 1440]) {
        await p.setViewportSize({ width, height: 1020 });
        await sizeCheck();
      }
    }
    console.log(slug, "exports, edits, uploads and layout tests passed");
  }
  assert.deepEqual(errors, []);
});
