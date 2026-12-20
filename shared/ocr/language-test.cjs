const { run } = require("./chrome.cjs");
run(async ({ fs, path, assert, dir, origin, temp, p, errors, assets }) => {
  await p.goto("https://photozonegraphy.com/test-ocr");
  await p.addScriptTag({ url: origin + "shared/ocr/reader.js" });
  p.on("console", (m) => {
    if (m.type() === "log") console.log(m.text());
  });
  await p.evaluate(async (url) => {
    const r = new PhotoZoneReader(url);
    const c = document.createElement("canvas");
    c.width = 920;
    c.height = 112;
    const ctx = c.getContext("2d");
    for (const tier of ["fast", "best"])
      for (const list of [
        ["eng", "ben"],
        ["ben", "eng"],
      ]) {
        await r.prepare(tier, list);
        for (const line of [
          "বাংলা PhotoZone 2026",
          "বাংলা ভাষা 2026",
          "Invoice বাংলাদেশ 12345",
          "PhotoZone 2026",
          "বাংলাদেশ ফটো গ্রাফি",
        ]) {
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, 920, 112);
          ctx.fillStyle = "black";
          ctx.font = "48px Arial";
          ctx.fillText(line, 28, 68);
          const z = await r.read(c, "7");
          console.log(tier + " " + list[0] + " " + z.confidence + " " + z.text);
        }
      }
    r.release();
  }, origin + "shared/ocr/");
  assert.deepEqual(errors, []);
});
