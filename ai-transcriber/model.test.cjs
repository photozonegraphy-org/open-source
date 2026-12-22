const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const dir = __dirname,
  models = process.env.PO_OUT;
async function main() {
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, "http://localhost/").pathname;
    if (pathname === "/favicon.ico") {
      res.writeHead(204);
      return res.end();
    }
    const parts = pathname.split("/");
    const weight = parts[1] === "onnx-community";
    const folder = weight ? models : path.resolve(dir, "..");
    const relative = weight ? path.join(parts[2], "", ...parts.slice(5)) : pathname.slice(1);
    const file = path.resolve(folder, relative);
    const types = {
      ".mjs": "text/javascript",
      ".js": "text/javascript",
      ".html": "text/html",
      ".wasm": "application/wasm",
      ".css": "text/css",
      ".json": "application/json",
    };
    if (
      !file.startsWith(path.resolve(folder) + path.sep) ||
      !/^\/(?:ai-transcriber\/|onnx-community\/whisper-(?:tiny|base)\.en\/resolve\/[a-f0-9]{40}\/|subtitle-studio\/engine\.js|certificate-maker\/vendor\/|luminosity-masks\/studio.css|focus-stacking\/assets\/)/.test(
        pathname,
      ) ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    ) {
      res.writeHead(404);
      return res.end();
    }
    const type = types[path.extname(file)] || "application/octet-stream";
    if (pathname === "/ai-transcriber/app.js") {
      res.writeHead(200, { "Content-Type": type });
      return res.end(
        fs
          .readFileSync(file, "utf8")
          .replace(
            /env.allowLocalModels\s*=\s*false/,
            'env.remoteHost=self.location.origin+"/";env.allowLocalModels=false',
          ),
      );
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": fs.statSync(file).size });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const root = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--use-file-for-fake-audio-capture=" + path.join(models, "transcriber-test.wav"),
    ],
    channel: process.env.CHROME_CHANNEL || "chrome",
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1400, height: 1030 } });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 180));
    });
    p.on("pageerror", (e) => console.error(e.message));
    p.setDefaultTimeout(180000);
    await p.goto(root + "/ai-transcriber/index.html");

    const q = (id) => p.locator("#tr-" + id),
      click = (id) => q(id).click(),
      status = () => q("message").innerText(),
      clip = async (f) => {
        await q("file").setInputFiles(path.join(models, f));
        await q("message").filter({ hasText: "Audio ready" }).waitFor({ timeout: 15000 });
      };
    const transcribe = async () => {
      await click("run");
      await p.waitForFunction(() => document.querySelector("#tr-cancel").hidden);
      const text = await p.locator(".tr-text").evaluateAll((nodes) => nodes.map((e) => e.value).join(" "));
      console.log(await status(), text);
      assert.match(await status(), /Added/);
      return text;
    };
    p.on("dialog", (d) => d.accept());
    for (const model of ["0", "1"]) {
      await q("model").selectOption(model);
      await clip("transcriber-test.wav");
      const a = await transcribe();
      assert.match(a, /camera/i);
      assert.match(a, /morning/i);
      if (model === "0") {
        await p.screenshot({ path: path.join(models, "transcriber-preview.png") });
        const last = p.locator(".tr-text").last();
        await last.fill("Preserve this manual correction.");
        await q("to").fill("2.65");
        assert.match(await transcribe(), /Preserve this manual correction/);
        await click("undo");
        assert.equal(await last.inputValue(), "Preserve this manual correction.");
        await click("all");
      }
      await clip("transcriber-speech.wav");
      const b = await transcribe();
      assert.match(b, /country/i);
      assert.match(b, /ask/i);
    }
    await click("record");
    await q("stop").waitFor();
    await p.waitForTimeout(5900);
    await click("stop");
    await q("message").filter({ hasText: "Audio ready" }).waitFor({ timeout: 10000 });
    assert.match(await transcribe(), /camera|morning/i);
    console.log("Both Whisper models and microphone flow passed");
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
