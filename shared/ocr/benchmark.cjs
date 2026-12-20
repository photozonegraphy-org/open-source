const { run } = require("./chrome.cjs");
run(async ({ fs, path, assert, dir, origin, temp, p, errors, assets }) => {
  await p.goto("https://photozonegraphy.com/test-ocr");
  await p.addScriptTag({ url: origin + "shared/ocr/reader.js" });
  p.on("console", (m) => {
    if (m.type() === "log") console.log(m.text());
  });
  const outcome = await p.evaluate(async (url) => {
    const r = new PhotoZoneReader(url);
    const canvas = document.createElement("canvas");
    canvas.width = 1260;
    canvas.height = 105;
    const ctx = canvas.getContext("2d");
    const phrases = {
      eng: "English text",
      ben: "বাংলা ভাষা",
      hin: "हिन्दी भाषा",
      ara: "اللغة العربية",
      fra: "Une belle journée",
      deu: "Schöne Grüße",
      spa: "Información pública",
      por: "Uma nova edição",
      rus: "Добрый день",
      jpn: "日本語の文章",
      chi_sim: "中文文字",
      urd: "اردو زبان",
    };
    const out = [];
    function print(text, size = 48, font = "Arial", blur = 0) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = size + "px " + font;
      ctx.fillStyle = "#172533";
      ctx.filter = "blur(" + blur + "px)";
      ctx.fillText(text, 28, 68);
      ctx.filter = "none";
    }
    for (const tier of ["fast", "best"]) {
      await r.prepare(tier, ["eng"]);
      let matches = 0,
        tokens = 0,
        words = 0,
        boxes = 0;
      for (let i = 0; i < 120; i++) {
        const text =
          [
            "Field report",
            "January invoice",
            "Photo archive",
            "Budget review",
            "Summer camp",
            "Street address",
          ][i % 6] +
          " " +
          (1200 + i) +
          "  Page " +
          (i + 1);
        print(
          text,
          26 + (i % 9) * 3,
          ["Arial", "Georgia", "Times New Roman", "Verdana", "Calibri"][i % 5],
          (i % 3) * 0.35,
        );
        const result = await r.read(canvas, "7");
        const got = result.text.split(/\s+/),
          expected = text.split(/\s+/);
        if (got.join(" ") === expected.join(" ")) matches++;
        tokens += expected.length;
        words += expected.filter((w, k) => w === got[k]).length;
        boxes += result.words.length;
      }
      console.log(JSON.stringify({ tier, matches, tokens, words, boxes }));
      out.push({ matches, tokens, words, boxes });
      for (const [lang, example] of Object.entries(phrases)) {
        await r.prepare(tier, [lang]);
        print(example + " 2026");
        const sample = await r.read(canvas, "7");
        console.log(tier + " " + lang + " " + sample.confidence + " " + sample.text);
      }
    }
    await r.prepare("fast", ["ben", "eng"]);
    print("বাংলা PhotoZone 2026");
    console.log("Mixed " + (await r.read(canvas, "7")).text);
    r.release();
    return out;
  }, origin + "shared/ocr/");
  for (const trial of outcome) {
    assert(trial.boxes > 0);
    assert(trial.matches >= 95);
  }
  assert.deepEqual(errors, []);
});
