const { run } = require("./chrome.cjs");
run(async ({ fs, path, assert, dir, origin, temp, p, errors, assets }) => {
  await p.goto("https://photozonegraphy.com/test-ocr");
  for (const name of ["reader", "engine"])
    await p.addScriptTag({ url: origin + "shared/ocr/" + name + ".js" });
  p.on("console", (m) => {
    if (m.type() === "log") console.log(m.text());
  });
  const results = await p.evaluate(async (url) => {
    const E = textEngine(),
      r = new PhotoZoneReader(url),
      out = [];
    for (const tier of ["fast", "best"]) {
      await r.prepare(tier, ["eng"]);
      let exact = 0,
        tokens = 0,
        matched = 0,
        aligned = 0,
        amounts = 0;
      for (let i = 0; i < 60; i++) {
        const c = document.createElement("canvas"),
          w = (c.width = 900),
          h = (c.height = 365),
          ctx = c.getContext("2d", { willReadFrequently: true });
        const items = [
          "PhotoZone Print Lab",
          "Ticket " + (2200 + i),
          "Paper size A4",
          "Balance " + (140 + i) + ".50",
        ];
        const angle = [-5, -3, 0, 2, 4][i % 5];
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, "#afaeac");
        g.addColorStop(1, "#f8f8f8");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate((angle * Math.PI) / 180);
        ctx.font = 25 + (i % 8) + "px " + ["Georgia", "Arial", "Verdana", "Times New Roman"][i % 4];
        ctx.fillStyle = "#2a3235";
        ctx.filter = "blur(" + 0.3 * (i % 4) + "px)";
        for (const [n, line] of items.entries()) ctx.fillText(line, -285, -90 + 65 * n);
        ctx.restore();
        const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.35 + 0.12 * (i % 5)));
        const bmp = await createImageBitmap(blob);
        ctx.drawImage(bmp, 0, 0);
        const tilt = E.level(ctx.getImageData(0, 0, w, h));
        if (Math.abs(tilt + angle) < 0.55) aligned++;
        ctx.fillStyle = "#ddd";
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate((tilt * Math.PI) / 180);
        ctx.drawImage(bmp, -w / 2, -h / 2);
        ctx.restore();
        bmp.close();
        E.maskPadding(ctx, (tilt * Math.PI) / 180, w, h);
        ctx.putImageData(E.filter(ctx.getImageData(0, 0, w, h), { mode: "adaptive" }), 0, 0);
        const z = await r.read(c, "6");
        if (z.text.includes(140 + i + ".50")) amounts++;
        const got = z.text.split(/\s+/),
          want = items.join(" ").split(/\s+/);
        if (got.join(" ") === want.join(" ")) exact++;
        tokens += want.length;
        matched += want.filter((a, k) => got[k] === a).length;
      }
      console.log(JSON.stringify({ tier, exact, amounts, aligned, matched, tokens }));
      out.push({ exact, aligned });
    }
    r.release();
    return out;
  }, origin + "shared/ocr/");
  for (const trial of results) {
    assert(trial.exact >= 35);
    assert(trial.aligned >= 48);
  }
  assert.deepEqual(errors, []);
});
