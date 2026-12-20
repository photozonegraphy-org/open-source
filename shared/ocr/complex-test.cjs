const { run } = require("./chrome.cjs");
run(async ({ origin, p, fs, path, assert, assets, errors, temp }) => {
  p.setDefaultTimeout(45000);
  p.on("dialog", (d) => d.accept());
  const q = (id) => p.locator("#ot-" + id),
    click = (id) => q(id).click();
  const ready = () =>
    p.waitForFunction(
      () =>
        document.querySelector("#ot")?.getAttribute("aria-busy") === "false" &&
        document.querySelector("#ot").dataset.ready === "true",
      null,
      { timeout: 180000 },
    );
  await p.goto(origin + "image-to-text/");
  await ready();
  assert(!assets.has("detect.onnx") && !assets.has("english.onnx"));
  const fixtures = await p.evaluate(async () => {
    function fixture(index = 0) {
      const out = document.createElement("canvas"),
        w = (out.width = 2100),
        h = (out.height = 1500),
        ctx = out.getContext("2d");
      ctx.fillStyle = "#f2f2f0";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#68552f";
      ctx.lineWidth = 2;
      for (const d of [26, 35, 78, 84]) ctx.strokeRect(d, d, w - d * 2, h - d * 2);
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate([0, w, w, 0][i], [0, 0, h, h][i]);
        ctx.rotate((i * Math.PI) / 2);
        for (let x = 48; x < (i % 2 ? h : w) - 48; x += 18) {
          ctx.beginPath();
          ctx.ellipse(x, 56, 29, 16, Math.PI / 5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(x, 56, 29, 16, -Math.PI / 5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
      const rule = (x, y, x1, y1) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      };
      ctx.strokeStyle = "#b3a88840";
      ctx.lineWidth = 1;
      for (let k = 0; k < 8; k++)
        for (let j = 0; j < 75; j++) {
          ctx.beginPath();
          ctx.ellipse(270 + k * 230, 890, 168, 84, j * 0.11, 0, 2 * Math.PI);
          ctx.stroke();
        }
      const lines = [];
      const put = (s, x, y, f = "italic 42px Georgia", center = false) => {
        lines.push(s);
        ctx.font = f;
        ctx.fillStyle = "#14121a";
        ctx.textAlign = center ? "center" : "left";
        ctx.fillText(s, x, y);
      };
      put("NORTH VALLEY INSTITUTE OF TECHNOLOGY", 1050, 177, "bold 54px Arial", true);
      put("EDUCATION BOARD", 1050, 247, "bold 48px Arial", true);
      ctx.strokeStyle = "#0e2c60";
      ctx.lineWidth = 4;
      for (const r of [51, 56, 76, 84]) {
        ctx.beginPath();
        ctx.arc(1050, 348, r, 0, 2 * Math.PI);
        ctx.stroke();
      }
      for (let a = 0; a < 28; a++) rule(1050, 348, 1050 + 51 * Math.sin(a), 348 + 51 * Math.cos(a));
      put("Serial No. SB 01304", 200, 322, "bold 35px Arial");
      put("Registration No. 20143861/2025-26", 1275, 382, "italic 36px Arial");
      put("Date of issue: 18 December 2025", 174, 414, "italic bold 34px Arial");
      ctx.strokeStyle = "#333";
      ctx.lineWidth = 8;
      ctx.strokeRect(578, 465, 944, 82);
      put("COURSE CERTIFICATE", 1050, 522, "bold 48px Arial", true);
      put("HIGHER EDUCATION EXAMINATION - 2025", 1050, 620, "bold 46px Arial", true);
      put("Group Science", 1050, 686, "italic bold 42px Georgia", true);
      ctx.lineWidth = 1.7;
      rule(941, 703, 1320, 703);
      put("This is to certify that", 139, 779);
      put("Meera Wilson", 600, 779, "bold italic 44px Georgia");
      rule(555, 795, 1820, 795);
      put("of West Park Academy", 135, 863);
      rule(200, 882, 1820, 882);
      put("Bearing Roll", 135, 952);
      put("342781", 532, 952, "bold 44px Georgia");
      put("District", 1100, 952);
      put("North Valley", 1400, 952);
      rule(415, 969, 898, 969);
      rule(1312, 969, 1820, 969);
      put("has passed the final examination in June 2025", 142, 1044);
      put("Grade Point Average", 142, 1137);
      put("4.83", 713, 1137, "bold italic 46px Georgia");
      put("on a scale of 5.00", 985, 1137);
      rule(627, 1152, 860, 1152);
      ctx.beginPath();
      ctx.moveTo(1500, 1250);
      ctx.bezierCurveTo(1790, 931, 1490, 1440, 1850, 1211);
      ctx.stroke();
      rule(1430, 1282, 1910, 1282);
      put("Director of Studies", 1492, 1334, "bold 36px Arial");
      put("Note: Valid only with the original seal.", 140, 1376, "italic bold 30px Arial");
      put("Verify the issue date before use.", 1050, 1490, "28px Arial", true);
      return { out, lines };
    }
    async function scan(i) {
      const { out, lines } = fixture(i);
      const w = [2100, 1500, 960, 1750, 1260, 1880][i],
        h = Math.round((w * 5) / 7);
      const photo = document.createElement("canvas");
      photo.width = w;
      photo.height = h;
      const c = photo.getContext("2d");
      c.fillStyle = "white";
      c.fillRect(0, 0, w, h);
      if (i === 3 || i === 5) {
        c.translate(w / 2, h / 2);
        c.rotate(i === 3 ? 0.018 : -0.043);
        c.scale(0.91, 0.91);
        c.translate(-w / 2, -h / 2);
      }
      c.drawImage(out, 0, 0, w, h);
      c.resetTransform();
      if (i) {
        const bmp = await createImageBitmap(
          await new Promise((ok) => photo.toBlob(ok, "image/jpeg", 0.59 + i * 0.048)),
        );
        c.drawImage(bmp, 0, 0);
        bmp.close();
      }
      return { out: photo, lines };
    }
    function table() {
      const out = document.createElement("canvas");
      out.width = 1650;
      out.height = 1330;
      const c = out.getContext("2d");
      c.fillStyle = "#fff";
      c.fillRect(0, 0, 1650, 1330);
      const lines = [];
      const put = (text, x, y, bold = false) => {
        lines.push(text);
        c.fillStyle = "#152335";
        c.font = (bold ? "bold " : "") + "33px Arial";
        c.fillText(text, x, y);
      };
      put("PRODUCT DELIVERY REPORT", 106, 87, true);
      put("Reference 2014586", 1030, 87);
      c.strokeStyle = "#789";
      c.lineWidth = 2;
      for (let n = 0; n < 12; n++) {
        const y = 169 + n * 87;
        c.fillStyle = n === 0 ? "#c9dceb" : n % 2 === 0 ? "#f2f5fa" : "#fff";
        c.fillRect(98, y, 1410, 87);
        for (const [i, x] of [98, 375, 930, 1200].entries()) {
          c.strokeRect(x, y, [277, 555, 270, 308][i], 87);
          const fields = n
            ? [
                "BK-" + (4000 + n),
                ["Camera strap", "Lens cover", "Protective bag", "Tripod mount"][n % 4],
                String(20 + n),
                100 + n + ".50",
              ]
            : ["Item code", "Description", "Quantity", "Amount"];
          put(fields[i], x + 25, y + 55, n === 0);
        }
      }
      put("End of delivery report", 100, 1285);
      return { out, lines };
    }
    function columns() {
      const out = document.createElement("canvas");
      out.width = 1740;
      out.height = 1010;
      const c = out.getContext("2d");
      c.fillStyle = "#fff";
      c.fillRect(0, 0, 1740, 1010);
      c.fillStyle = "#101723";
      c.font = "bold 45px Georgia";
      c.fillText("Field notes and observations", 530, 94);
      const lines = ["Field notes and observations"];
      for (let i = 0; i < 2; i++) {
        c.font = "36px Georgia";
        for (let j = 0; j < 12; j++) {
          const s = (i ? "Forest survey " : "Shoreline study ") + (i * 12 + j + 1);
          c.fillText(s, 90 + i * 825, 180 + j * 65);
          lines.push(s);
        }
      }
      return { out, lines };
    }
    const files = [];
    for (let i = 0; i < 8; i++) {
      const { out, lines } = i < 6 ? await scan(i) : i === 6 ? table() : columns();
      files.push({ lines, png: out.toDataURL().split(",")[1] });
    }
    return files;
  });
  const norm = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
  async function download() {
    const [d] = await Promise.all([p.waitForEvent("download"), click("download")]);
    await ready();
    return fs.readFileSync(await d.path(), "utf8");
  }
  const load = async (files) => {
    await q("file").setInputFiles(files);
    await ready();
  };
  const run = async () => {
    await click("run");
    await ready();
    console.log(await q("status").innerText());
  };
  const verify = (i, text) => {
    const { lines } = fixtures[i];
    const missing = lines.filter((l) => !norm(text).includes(norm(l)));
    console.log(
      "Case",
      i,
      "matched",
      lines.length - missing.length,
      "/",
      lines.length,
      JSON.stringify(missing),
    );
    if (missing.length || norm(text) !== norm(lines.join(" "))) console.log(JSON.stringify(text));
    return norm(text) === norm(lines.join(" "));
  };
  const files = fixtures.map(({ png }, i) => ({
    name: "example" + i + ".png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  }));
  await load(files.slice(0, 6));
  assert.equal(await q("tier").inputValue(), "document");
  await run();
  assert(assets.has("detect.onnx") && assets.has("english.onnx"));

  const save = p.locator('[data-tab="save"]');
  await save.click();
  await q("format").selectOption("json");
  const records = JSON.parse(await download());
  const matches = records.map(({ text }, i) => verify(i, text));
  assert.equal(records.length, 6);
  for (const { readings } of records) {
    const r = readings.at(-1);
    assert(r.words.length > 35 && r.words.every((w) => w.box.every((n) => n >= 0 && n <= 1)));
  }
  for (const i of [6, 7]) {
    await load([files[i]]);
    await q("layout").selectOption(i === 6 ? "table" : "columns");
    await run();
    const text = await q("output").inputValue();
    matches.push(verify(i, text));
    if (i === 6) assert(text.includes("BK-4002\tProtective bag\t22\t102.50"));
  }
  await q("language").selectOption("ben");
  assert.equal(await q("tier").inputValue(), "best");
  await q("language").selectOption("eng");
  assert.equal(await q("tier").inputValue(), "document");
  await click("release");
  const pdfLib = require("../../passport-photo/vendor/pdf-lib.min.js");
  const doc = await pdfLib.PDFDocument.create();
  doc.addPage().drawText("Preserve this original page.", { x: 55, y: 305, size: 22 });
  for (const i of [0, 3, 5]) {
    const img = await doc.embedPng(files[i].buffer);
    doc.addPage([792, 566]).drawImage(img, { x: 0, y: 0, width: 792, height: 566 });
  }
  await p.goto(
    process.env.OCR_SITE ? "https://photozonegraphy.com/tools/pdf-to-text" : origin + "pdf-to-text/",
  );
  await ready();
  await load({
    name: "mixed-example.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  assert.equal(await q("scope").inputValue(), "pending");
  await run();
  await save.click();
  await q("format").selectOption("json");
  const pages = JSON.parse(await download());
  assert.equal(pages[0].text, "Preserve this original page.");
  for (const [i, n] of [0, 3, 5].entries()) matches.push(verify(n, pages[i + 1].text));
  assert.equal(await q("scope").inputValue(), "current");
  await p.locator('[data-tab="read"]').click();
  await q("page").selectOption("1");
  await ready();
  if (temp) await p.screenshot({ path: path.join(temp, "ocr-certificate.png") });
  await q("frame").uncheck();
  await run();
  assert.equal(await q("version").locator("option").count(), 3);
  await q("version").selectOption("1");
  assert((await q("output").inputValue()).includes("Meera Wilson"));
  assert.deepEqual(errors, []);
  assert(matches.every(Boolean), "Printed content, field order and border checks");
  console.log("All complex document checks passed");
});
