const { run } = require("./chrome.cjs");
run(async ({ fs, path, assert, dir, origin, temp, p, errors, assets }) => {
  await p.goto("https://photozonegraphy.com/test-ocr");
  await p.addScriptTag({ url: origin + "shared/ocr/reader.js" });
  const demo = await p.evaluate(async (base) => {
    const c = document.createElement("canvas");
    c.width = 1400;
    c.height = 1600;
    const a = c.getContext("2d");
    a.fillStyle = "white";
    a.fillRect(0, 0, c.width, c.height);
    const text = (s, x, y, size = 49, weight = 400, color = "#182f41") => {
      a.font = weight + " " + size + "px Arial";
      a.fillStyle = color;
      a.fillText(s, x, y);
    };
    const rule = (y, h = 3) => {
      a.fillStyle = "#14816d";
      a.fillRect(110, y, 1180, h);
    };
    rule(92, 17);
    text("PhotoZone Print Lab", 110, 260, 93, 700);
    text("Production ticket", 110, 366, 61, 600, "#006953");
    text("Studio order 2048", 110, 507);
    text("12 June 2026", 110, 598);
    rule(682);
    text("Print specifications", 110, 807, 58, 700);
    text("Paper type: Matte", 110, 920);
    text("Print size: 12 x 18 inches", 110, 1011);
    text("Quantity: 24 prints", 110, 1102);
    rule(1207);
    text("Please inspect every print before delivery.", 110, 1357, 51);
    text("Keep the corners flat during transport.", 110, 1447, 51);
    const r = new PhotoZoneReader(base);
    await r.prepare("fast", ["eng"]);
    const data = await r.read(c, "6");
    r.release();
    return { png: c.toDataURL().split(",")[1], data };
  }, origin + "shared/ocr/");
  const folder = __dirname;
  console.log(demo.data.text, demo.data.confidence, demo.data.words.length);
  assert(demo.data.text.includes("2048"));
  const png = Buffer.from(demo.png, "base64");
  fs.writeFileSync(path.join(folder, "sample.png"), png);
  fs.writeFileSync(path.join(folder, "sample.json"), JSON.stringify(demo.data));
  const { PDFDocument, StandardFonts, rgb } = require("../../passport-photo/vendor/pdf-lib.min.js");
  const pdf = await PDFDocument.create();
  pdf.setTitle("PhotoZone field notes");
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const dark = rgb(0.08, 0.17, 0.25),
    green = rgb(0, 0.42, 0.32);
  const page = pdf.addPage([560, 640]);
  const put = (title, y, size = 18, font = normal, color = dark, x = 44) =>
    page.drawText(title, { x, y: 640 - y, size, font, color });
  const rule = (y, height = 1) => page.drawRectangle({ x: 44, y: 640 - y, width: 472, height, color: green });
  rule(46, 6);
  put("PhotoZone Graphy", 91, 18, bold, green);
  put("Field notes", 166, 47, bold);
  put("Moraine Lake   /   12 June 2026", 206, 18, normal, green);
  rule(237);
  put("Morning session", 285, 23, bold);
  put("We reached the lake before sunrise. A light wind", 328);
  put("moved across the water as the clouds cleared.", 356);
  put("The best frame came just after the first light.", 384);
  put("Camera settings", 449, 23, bold);
  put("Aperture", 495, 15, bold);
  put("Shutter speed", 495, 15, bold, dark, 205);
  put("Sensitivity", 495, 15, bold, dark, 387);
  put("f/8", 527);
  put("1/250 s", 527, 18, normal, dark, 205);
  put("ISO 200", 527, 18, normal, dark, 387);
  rule(565);
  put("Studio archive", 598, 15, normal, green);
  const scan = pdf.addPage([560, 640]);
  scan.drawImage(await pdf.embedPng(png), { x: 0, y: 0, width: 560, height: 640 });
  const two = pdf.addPage([560, 640]);
  two.drawText("Location checklist", { x: 44, y: 550, size: 32, font: bold, color: dark });
  const copy = [
    "Pack the camera bag",
    "Charge both batteries",
    "Clean the lens",
    "Check the forecast",
    "Set up the tripod",
    "Focus on the ridge",
    "Take three exposures",
    "Back up the files",
  ];
  for (const i of [0, 1, 2, 3])
    for (const j of [0, 1])
      two.drawText(copy[i + 4 * j], {
        x: 44 + j * 248,
        y: 470 - i * 55,
        size: 17,
        font: normal,
        color: dark,
      });
  fs.writeFileSync(path.join(folder, "sample.pdf"), await pdf.save());
  assert.deepEqual(errors, []);
});
