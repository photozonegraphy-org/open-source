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
      output.addVideoTrack(source, { frameRate: 20 });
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
      const tau = Math.PI * 2;
      const grad = (x, y, stops) => {
        const a = g.createLinearGradient(0, 0, x, y);
        stops.forEach((c, i) => a.addColorStop(i / (stops.length - 1), c));
        return a;
      };
      const label = (s, x, y, size, col = "#ecf1eb") => {
        g.font = "bold " + size + "px Arial";
        g.textAlign = "center";
        g.fillStyle = col;
        g.fillText(s, x, y);
      };
      const line = (x, y, X, Y, d, c) => {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(X, Y);
        g.strokeStyle = c;
        g.lineWidth = d;
        g.stroke();
      };
      const block = (x, y, a, b, r, c) => {
        g.beginPath();
        g.roundRect(x, y, a, b, r);
        g.fillStyle = c;
        g.fill();
      };
      const chrome = grad(90, 648, ["#f6eada", "#848f90", "#e9e8d9", "#73797b"]);
      rect(0, 0, w, h, grad(1152, 240, ["#592415", "#ce7738", "#683021"]));
      for (let i = 0; i < 1500; i++)
        rect(rand() * w, rand() * h, rand() * 850, rand() * 2, rand() > 0.5 ? "#ffdc9619" : "#250c0517");
      g.shadowColor = "#190b0a";
      g.shadowBlur = 16;
      g.shadowOffsetY = 9;
      block(30, 24, 1092, 600, 22, chrome);
      g.shadowBlur = g.shadowOffsetY = 0;
      block(35, 28, 1082, 590, 20, grad(w, h, ["#294444", "#0b2225", "#091516"]));
      for (let i = 0; i < 22000; i++) rect(36 + rand() * 1078, 31 + rand() * 580, 1, 1, "#c2d9d915");
      for (const [x, y] of [
        [60, 55],
        [1091, 55],
        [60, 591],
        [1091, 591],
      ]) {
        dot(x, y, 8, "#040b0e");
        dot(x, y, 6, chrome);
        line(x - 3, y + 2, x + 3, y - 2, 2, "#222");
      }
      const cx = 361,
        cy = 324;
      dot(cx + 3, cy + 6, 284, "#04090b");
      dot(cx, cy, 281, chrome);
      dot(cx, cy, 276, "#111417");
      for (let i = 0; i < 220; i++)
        dot(cx + Math.sin((i * tau) / 220) * 272, cy + Math.cos((i * tau) / 220) * 272, 2.6, chrome);
      dot(cx, cy, 265, "#05090e");
      const vinyl = g.createConicGradient(0, cx, cy);
      [
        "#060b12",
        "#425362",
        "#141a22",
        "#030408",
        "#181c26",
        "#050609",
        "#52606d",
        "#181e28",
        "#02060c",
        "#060b12",
      ].forEach((c, i) => vinyl.addColorStop(i / 9, c));
      dot(cx, cy, 261, vinyl);
      for (let r = 98; r < 260; r += 1.6) {
        g.beginPath();
        g.arc(cx, cy, r, 0, tau);
        g.lineWidth = rand() + 0.3;
        g.strokeStyle = rand() < 0.63 ? "#00050a80" : "#ffffff2d";
        g.stroke();
      }
      for (const r of [115, 146, 179, 220, 245]) {
        g.beginPath();
        g.arc(cx, cy, r, 0, tau);
        g.strokeStyle = "#06080cdc";
        g.lineWidth = 4;
        g.stroke();
      }
      line(838, 72, 838, 562, 1, "#708282");
      label("PhotoZone", 974, 113, 32);
      label("S T E R E O     •     0 1", 974, 145, 13, "#88c9bd");
      block(870, 192, 198, 121, 9, "#030908");
      block(876, 198, 186, 109, 6, "#182425");
      label("L", 895, 244, 15);
      label("R", 895, 273, 15);
      label("O U T P U T", 970, 349, 12);
      dot(971, 456, 80, "#010809");
      dot(971, 454, 72, chrome);
      dot(971, 454, 64, "#233536");
      for (let i = 0; i < 29; i++) {
        const a = i * 0.165 - 0.75;
        line(
          971 - Math.cos(a) * 84,
          454 - Math.sin(a) * 84,
          971 - Math.cos(a) * 90,
          454 - Math.sin(a) * 90,
          2,
          "#bfc8b5",
        );
      }
      line(971, 454, 1004, 411, 4, "#f1814d");
      dot(737, 129, 64, "#081016");
      dot(737, 129, 56, chrome);
      dot(737, 129, 43, "#101e20");
      block(668, 503, 135, 52, 8, "#030809");
      block(672, 506, 127, 45, 5, chrome);
      label("33   /   45", 735, 535, 17, "#18232a");
      const back = g.getImageData(0, 0, w, h);
      for (let t = 0; t < 60; t++) {
        g.putImageData(back, 0, 0);
        const theta = (t * tau) / 60;
        g.save();
        g.translate(cx, cy);
        g.rotate(theta);
        dot(0, 0, 96, "#ff531c");
        dot(0, 0, 90, "#ec451a");
        g.fillStyle = "#ffba46";
        g.beginPath();
        g.arc(0, 0, 89, 0, Math.PI);
        g.fill();
        label("SIDE  A", 0, -55, 13);
        label("AFTERGLOW", 0, -23, 22);
        label("P H O T O Z O N E", 0, 47, 12, "#301819");
        dot(0, 0, 12, "#050607");
        dot(0, 0, 7, chrome);
        g.restore();
        for (let j = 0; j < 2; j++)
          for (let i = 0; i < 16; i++) {
            const lit = i < 9 + 5 * Math.sin(theta * 4 + j) + 2 * Math.sin(theta * 11);
            rect(915 + i * 8.5, 230 + 29 * j, 6, 16, lit ? (i > 12 ? "#ff7340" : "#50f9c2") : "#314343");
          }
        for (const [d, c] of [
          [23, "#000a"],
          [18, "#434f51"],
          [13, "#adbabc"],
          [6, "#f4f3e6"],
        ]) {
          line(737, 96, 705, 349, d, c);
          line(705, 348, 519, 443, d, c);
        }
        dot(705, 349, 10, "#a0adb0");
        dot(737, 129, 22, "#242b2e");
        g.save();
        g.translate(519, 443);
        g.rotate(-0.49);
        block(-26, -17, 81, 34, 4, "#c9c7b5");
        block(-27, -15, 54, 30, 4, "#18262b");
        rect(-24, -12, 7, 24, "#fa4d23");
        g.restore();
        await source.add(t / 20, 1 / 20);
      }
      await output.finalize();
      const bytes = new Uint8Array(output.target.buffer);
      let s = "";
      for (let i = 0; i < bytes.length; i += 16000) s += String.fromCharCode(...bytes.subarray(i, i + 16000));
      return btoa(s);
    });
    fs.writeFileSync(path.join(__dirname, "turntable.webm"), Buffer.from(data, "base64"));
    console.log("Example size", fs.statSync(path.join(__dirname, "turntable.webm")).size);
  } finally {
    await b.close();
  }
}
fixtures().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
