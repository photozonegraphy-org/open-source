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
          const c = document.createElement("canvas"),
            g = c.getContext("2d");
          const w = (c.width = portrait ? 360 : 3840),
            h = (c.height = portrait ? 640 : 2160),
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
          output.addVideoTrack(source);
          await output.start();
          let t = 0;
          const lengths = portrait ? Array(48).fill(1 / 24) : [0.125, 0.25, 0.1, 0.4, 0.125, 0.05];
          for (const [i, duration] of lengths.entries()) {
            g.fillStyle = ["#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff", "#00ffff"][i % 6];
            g.fillRect(0, 0, w, h);
            g.fillStyle = "black";
            g.font = w / 9 + "px sans-serif";
            g.fillText("Frame " + (i + 1), w / 6, h / 2);
            await source.add(t, duration);
            t += duration;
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
      const file = path.join(process.env.PO_OUT, (portrait ? "upright." : "vfr4k.") + format);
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
