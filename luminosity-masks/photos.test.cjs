const { run } = require("../shared/ocr/chrome.cjs");
run(async ({ p, path, fs, assert, origin }) => {
  const photos = fs.readdirSync(process.env.LM_PHOTOS).filter((s) => s.toLowerCase().endsWith(".jpg"));
  assert(photos.length > 0);
  await p.goto("https://photozonegraphy.com/test-ocr");
  await p.addScriptTag({ url: origin + "luminosity-masks/engine.js" });
  await p.evaluate(() => (window.E = luminosityEngine()));
  let total = 0;
  for (let j = 0; j < photos.length; j += 10) {
    const batch = photos
      .slice(j, j + 10)
      .map((f) => fs.readFileSync(path.join(process.env.LM_PHOTOS, f)).toString("base64"));
    total += await p.evaluate(
      async ({ batch, j }) => {
        const c = document.createElement("canvas");
        c.width = 160;
        c.height = 108;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        for (const [k, s] of batch.entries()) {
          const pic = await createImageBitmap(new Blob([Uint8Array.from(atob(s), (x) => x.charCodeAt(0))]));
          ctx.drawImage(pic, 0, 0, 160, 108);
          pic.close();
          const src = ctx.getImageData(0, 0, 160, 108).data,
            frame = { w: 160, h: 108, src };
          const l = {
            ...E.layer(),
            channel: E.channels[(j + k) % 8],
            tone: E.tones[(j + k) % 5],
            power: 1 + (k % 4),
            ev: 0.8,
            gradient: ["none", "linear", "radial"][k % 3],
            saturation: -20,
          };
          const a = E.render(frame, [l], 0),
            b = E.render(frame, [l], 0, "mask", 16),
            d = E.render(frame, [l], 0, "edit", 8);
          if (!Number.isFinite(a.coverage) || a.coverage < 0 || a.coverage > 1)
            throw Error("Invalid coverage");
          for (let i = 0; i < 160 * 108; i++) {
            if (Math.abs(a.mask[i] - b.mask[i] / 257) > 0.501) throw Error("Mask mismatch");
            for (let m = 4 * i; m < 4 * i + 4; m++) {
              if (a.image[m] !== d.image[m]) throw Error("Edit mismatch");
              if (!b.mask[i] && d.image[m] !== src[m]) throw Error("Unselected pixel changed");
            }
          }
        }
        return batch.length;
      },
      { batch, j },
    );
  }
  console.log(
    total,
    "photos checked at 160 by 108. Mask quantization, preview/export agreement and unaffected pixels passed.",
  );
});
