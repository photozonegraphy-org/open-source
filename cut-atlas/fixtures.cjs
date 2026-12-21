const fs = require("node:fs"),
  path = require("node:path"),
  { chromium } = require("playwright-core");
async function fixtures() {
  const origin = "https://opensource.photozonegraphy.com/";
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage();
    await p.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.href === origin) return r.fulfill({ contentType: "text/html", body: "<html></html>" });
      const target = path.resolve(__dirname, "..", "." + u.pathname);
      if (!target.startsWith(path.dirname(__dirname) + path.sep) || !fs.existsSync(target)) return r.abort();
      return r.fulfill({ path: target });
    });
    await p.goto(origin);
    for (const [format, portrait] of [
      ["webm", false],
      ["mp4", true],
      ["webm", true],
    ]) {
      const data = await p.evaluate(
        async ([format, portrait]) => {
          const lib = await import("/depth-motion-studio/vendor/encoder.mjs");
          const frames = await Promise.all(
            [
              "depth-motion-studio/assets/lake.jpg",
              "sensor-dust-remover/assets/arch.jpg",
              "lens-correction/assets/station.jpg",
              "focus-stacking/assets/butterfly.jpg",
              "depth-motion-studio/assets/earthrise.jpg",
            ].map(async (f) => {
              const im = new Image();
              im.src = "/" + f;
              await im.decode();
              return im;
            }),
          );
          const c = document.createElement("canvas"),
            g = c.getContext("2d");
          const w = (c.width = portrait ? 360 : 960),
            h = (c.height = portrait ? 640 : 540),
            mp4 = format === "mp4",
            fps = 24;
          const output = new lib.Output({
            format: mp4 ? new lib.Mp4OutputFormat({ fastStart: "in-memory" }) : new lib.WebMOutputFormat(),
            target: new lib.BufferTarget(),
          });
          const source = new lib.CanvasSource(c, {
            codec: mp4 ? "avc" : "vp8",
            bitrate: portrait ? 800000 : 1900000,
            keyFrameInterval: 1,
          });
          output.addVideoTrack(source, { frameRate: fps });
          await output.start();
          let t = 0;
          const scenes = portrait
            ? mp4
              ? [
                  [2, 29],
                  [0, 38],
                  [3, 45],
                  [1, 32],
                ]
              : [[1, 120]]
            : [
                [0, 60],
                [1, 42],
                [2, 54],
                [3, 36],
                [4, 54],
                [0, 42],
              ];
          for (const [index, len] of scenes) {
            const im = frames[index];
            for (let j = 0; j < len; j++, t++) {
              const a = j / len,
                k = Math.max(w / im.width, h / im.height) * (1.03 + 0.09 * a);
              g.drawImage(
                im,
                (w - im.width * k) * (0.42 + 0.15 * a),
                (h - im.height * k) * 0.5,
                im.width * k,
                im.height * k,
              );
              if (portrait && !mp4 && t === 60) {
                g.fillStyle = "#fff";
                g.fillRect(0, 0, w, h);
              }
              await source.add(t / fps, 1 / fps);
            }
          }
          await output.finalize();
          const bytes = new Uint8Array(output.target.buffer);
          let s = "";
          for (let i = 0; i < bytes.length; i += 16000)
            s += String.fromCharCode(...bytes.subarray(i, i + 16000));
          return btoa(s);
        },
        [format, portrait],
      );
      const file = portrait
        ? path.join(process.env.PO_OUT, "vertical." + format)
        : path.join(__dirname, "example.webm");
      fs.writeFileSync(file, Buffer.from(data, "base64"));
      console.log(path.basename(file), fs.statSync(file).size);
    }
  } finally {
    await b.close();
  }
}
fixtures().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
