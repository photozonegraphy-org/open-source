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
    const data = await p.evaluate(async () => {
      const lib = await import("/depth-motion-studio/vendor/encoder.mjs");
      const canvas = document.createElement("canvas"),
        g = canvas.getContext("2d");
      const w = (canvas.width = 1152),
        h = (canvas.height = 648);
      const output = new lib.Output({ format: new lib.WebMOutputFormat(), target: new lib.BufferTarget() });
      const source = new lib.CanvasSource(canvas, { codec: "vp8", bitrate: 2600000, keyFrameInterval: 1 });
      output.addVideoTrack(source, { frameRate: 24 });
      await output.start();
      let state = 145;
      const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
      const rect = (x, y, w, h, col) => {
        g.fillStyle = col;
        g.fillRect(x, y, w, h);
      };
      const dot = (x, y, r, col) => {
        g.fillStyle = col;
        g.beginPath();
        g.arc(x, y, r, 0, 2 * Math.PI);
        g.fill();
      };
      const sky = g.createLinearGradient(0, 0, 0, 315);
      ["#07182e", "#184575", "#805878", "#fca86a"].forEach((color, i) => sky.addColorStop(i / 3, color));
      rect(0, 0, w, h, sky);
      for (let i = 0; i < 320; i++) dot(rand() * w, rand() * 170, rand() * 0.84, "#e3efffcc");
      dot(784, 103, 25, "#fff3da");
      for (let i = 0; i < 36; i++) rect(rand() * w, 152 + rand() * 90, rand() * 200, rand() * 3, "#ffdad027");
      for (let layer = 0; layer < 3; layer++) {
        for (let x = -10; x < w;) {
          const bw = 15 + rand() * 55,
            top = 295 - (1 + layer) * rand() * 72 + (x > 490 && x < 885 ? 64 : 0);
          const col = ["#564461", "#262f4d", "#101f37"][layer];
          rect(x, top, bw, 340 - top, col);
          if (rand() < 0.3) {
            rect(x + bw * 0.25, top - 11, bw * 0.5, 12, col);
            rect(x + bw * 0.5, top - 34, 1, 30, col);
            dot(x + bw * 0.5, top - 34, 1.4, "#ff675c");
          }
          for (let y = top + 5; y < 310; y += 7)
            for (let j = 3; j < bw - 3; j += 6) {
              if (rand() > 0.62) rect(x + j, y, 3, 2, rand() < 0.45 ? "#f9bf7fba" : "#86c6ef91");
            }
          x += bw + 1;
        }
      }
      rect(0, 309, w, 400, "#091629");
      for (let i = 0; i < 4500; i++) {
        const x = rand() * w,
          y = 310 + rand() * 340;
        rect(x, y, rand() * 10, rand() * 2, rand() > 0.5 ? "#24476a5e" : "#0b233fbb");
      }
      const xy = (u, l) => [685 + 125 * Math.sin(6 * u) - 200 * u + l * (7 + 620 * u * u), 297 + 370 * u * u];
      function track(l, a, b, col, width) {
        g.beginPath();
        g.strokeStyle = col;
        g.lineWidth = width;
        for (let i = 0; i <= 90; i++) {
          const [x, y] = xy(a + ((b - a) * i) / 90, l);
          g.lineTo(x, y);
        }
        g.stroke();
      }
      g.fillStyle = "#202c43";
      g.beginPath();
      for (let i = 0; i <= 100; i++) g.lineTo(...xy(i / 100, -1));
      for (let i = 100; i >= 0; i--) g.lineTo(...xy(i / 100, 1));
      g.fill();
      for (let lane = -3; lane <= 3; lane++) {
        if (lane % 3 === 0) track(lane / 3, 0, 1, "#85a1b3", 1.8);
        else for (let i = 0; i < 24; i++) track(lane / 3, i / 24, (i + 0.5) / 24, "#9cacb8", 1);
      }
      for (let side of [-1, 1]) {
        for (let i = 0; i < 16; i++) {
          const u = 0.16 * Math.pow(1.13, i),
            [x, y] = xy(u, side),
            len = 4 + 140 * u * u;
          rect(x, y - len, 1.2 + u * u * 3, len, "#051122");
          g.shadowBlur = 10;
          g.shadowColor = "#ffad5e";
          dot(x, y - len, 1 + u * u * 3, "#ffe0ae");
          g.shadowBlur = 0;
        }
      }
      const still = g.getImageData(0, 0, w, h);
      for (let t = 0; t < 72; t++) {
        g.putImageData(still, 0, 0);
        g.lineCap = "round";
        g.globalCompositeOperation = "lighter";
        for (let lane = 0; lane < 6; lane++) {
          const sign = lane < 3 ? -1 : 1;
          for (let j = 0; j < 3; j++) {
            const u = (((j / 3 + 0.12 * lane + (sign * t) / 96) % 1) + 1) % 1;
            for (let offset of [-0.044, 0.044]) {
              const l = sign * (((lane % 3) + 0.5) / 3) + offset;
              const a = Math.max(0.02, u - 0.012),
                b = Math.min(1, u + 0.012);
              if (b < a) continue;
              const hue = sign < 0 ? "#fe2715" : "#26a3fa";
              g.shadowColor = hue;
              g.shadowBlur = 9 + u * 7;
              track(l, a, b, hue, 1 + 5 * u * u);
              g.shadowBlur = 0;
              track(l, a, b, sign < 0 ? "#ff643d" : "#f5fcff", 0.6 + 1.7 * u);
            }
          }
        }
        g.globalCompositeOperation = "source-over";
        await source.add(t / 24, 1 / 24);
      }
      await output.finalize();
      const bytes = new Uint8Array(output.target.buffer);
      let s = "";
      for (let i = 0; i < bytes.length; i += 16000) s += String.fromCharCode(...bytes.subarray(i, i + 16000));
      return btoa(s);
    });
    fs.writeFileSync(path.join(__dirname, "city.webm"), Buffer.from(data, "base64"));
    console.log("Example size", fs.statSync(path.join(__dirname, "city.webm")).size);
  } finally {
    await b.close();
  }
}
fixtures().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
