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
    await p.addScriptTag({ url: origin + "video-reframe/vendor/media.js" });
    for (const kind of process.env.PO_OUT ? ["demo", "audio"] : ["demo"]) {
      const data = await p.evaluate(async (kind) => {
        const lib = ReframeMedia,
          demo = kind === "demo";
        const c = document.createElement("canvas"),
          g = c.getContext("2d"),
          w = (c.width = demo ? 1280 : 960),
          h = (c.height = demo ? 720 : 540);
        const im = new Image();
        im.src = "/depth-motion-studio/assets/lake.jpg";
        await im.decode();
        const output = new lib.Output({ format: new lib.WebMOutputFormat(), target: new lib.BufferTarget() });
        const frames = demo ? 120 : 48;
        const source = new lib.CanvasSource(c, { codec: "vp8", bitrate: 2600000, keyFrameInterval: 1 });
        output.addVideoTrack(source, { frameRate: 24 });
        let audio;
        if (!demo) {
          audio = new lib.AudioBufferSource({ codec: "opus", bitrate: 96000 });
          output.addAudioTrack(audio);
        }
        await output.start();
        if (audio) {
          const a = new AudioBuffer({ numberOfChannels: 1, length: 96000, sampleRate: 48000 });
          const pcm = a.getChannelData(0);
          for (let i = 0; i < pcm.length; i++) pcm[i] = 0.2 * Math.sin((2 * Math.PI * 440 * i) / 48000);
          await audio.add(a);
        }
        function balloon(x, y, k, colors) {
          g.save();
          g.translate(x, y);
          g.scale(k, k);
          const envelope = new Path2D(
            "M -25 120 Q -30 107 -67 69 C -180 -70 -75 -130 0 -130 C 75 -130 180 -70 67 69 Q 30 107 25 120 Z",
          );
          g.fillStyle = colors[0];
          g.fill(envelope);
          g.save();
          g.clip(envelope);
          for (let i = 0; i < 8; i++) {
            const spread = (j) => (j - 4) / 4;
            const path = (j, reverse) => {
              const m = spread(j);
              if (reverse) g.bezierCurveTo(120 * m, 37, 183 * m, -94, 0, -130);
              else g.bezierCurveTo(183 * m, -94, 120 * m, 37, 25 * m, 120);
            };
            g.beginPath();
            g.moveTo(0, -130);
            path(i, false);
            g.lineTo(25 * spread(i + 1), 120);
            path(i + 1, true);
            g.closePath();
            g.fillStyle = colors[i % colors.length];
            g.fill();
            g.strokeStyle = "#5429204d";
            g.lineWidth = 1;
            g.stroke();
          }
          const light = g.createRadialGradient(-50, -53, 6, -35, -65, 190);
          light.addColorStop(0, "#ffeedc55");
          light.addColorStop(0.5, "#fffedd00");
          light.addColorStop(1, "#36141f90");
          g.fillStyle = light;
          g.fillRect(-140, -140, 280, 280);
          g.restore();
          for (let j of [-1, 1]) {
            g.beginPath();
            g.moveTo(j * 21, 119);
            g.lineTo(j * 11, 151);
            g.lineWidth = 2;
            g.strokeStyle = "#482412";
            g.stroke();
          }
          g.fillStyle = "#662a12";
          g.fillRect(-13, 148, 26, 17);
          g.fillStyle = "#e09439";
          g.fillRect(-14, 147, 28, 5);
          g.restore();
        }
        for (let i = 0; i < frames; i++) {
          const t = i / (frames - 1);
          if (demo) {
            const k = Math.max(w / im.width, h / im.height);
            g.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k);
            balloon(999 - 48 * t, 244 + 32 * t, 0.32, ["#09577c", "#fed064"]);
            balloon((0.23 + 0.54 * t) * w, (0.49 - 0.12 * Math.sin(t * Math.PI)) * h, 0.88 + 0.09 * t, [
              "#fa4b12",
              "#ffcb38",
              "#f24b21",
              "#fff3cd",
            ]);
          } else {
            for (let n = 0; n < 3; n++) {
              g.fillStyle = ["#f21121", "#11f130", "#2b15ed"][n];
              g.fillRect((n * w) / 3, 0, w / 3, h);
            }
            g.fillStyle = "#fff";
            g.fillRect(0, h - 30, w * t, 30);
          }
          await source.add(i / 24, 1 / 24);
        }
        await output.finalize();
        const bytes = new Uint8Array(output.target.buffer);
        let s = "";
        for (let i = 0; i < bytes.length; i += 16000) s += String.fromCharCode(...bytes.subarray(i, i + 16000));
        return btoa(s);
      }, kind);
      const file =
        kind === "demo"
          ? path.join(__dirname, "balloons.webm")
          : path.join(process.env.PO_OUT, "reframe-audio.webm");
      fs.writeFileSync(file, Buffer.from(data, "base64"));
      console.log(file, fs.statSync(file).size);
    }
  } finally {
    await b.close();
  }
}
fixtures().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
