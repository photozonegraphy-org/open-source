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
    const parts = pathname.split("/");
    if (pathname === "/favicon.ico") {
      res.writeHead(204);
      return res.end();
    }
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
      !/^\/(?:local-ai-chat\/|onnx-community\/Qwen2\.5-[01]\.5B-Instruct\/resolve\/[a-f0-9]{40}\/|certificate-maker\/vendor\/|luminosity-masks\/studio.css|focus-stacking\/assets\/)/.test(
        pathname,
      ) ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    ) {
      res.writeHead(404);
      return res.end();
    }
    const type = types[path.extname(file)] || "application/octet-stream";
    if (pathname === "/local-ai-chat/app.js") {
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
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 1400, height: 1030 } });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 180));
    });
    p.on("pageerror", (e) => console.error(e.message));
    p.setDefaultTimeout(180000);
    await p.goto(root + "/local-ai-chat/index.html");

    const q = (id) => p.locator("#ac-" + id),
      answer = p.locator(".ac-a").last();
    if (process.env.LARGE) await q("model").selectOption("1");
    const ask = async (text) => {
      const n = await p.locator(".ac-turn").count();
      await q("question").fill(text);
      await q("send").click();
      if (
        await q("load")
          .innerText()
          .then((t) => t.includes("send"))
      )
        await q("load").click();
      await p.waitForFunction(
        (n) =>
          (document.querySelectorAll(".ac-turn").length > n && document.querySelector("#ac-stop").hidden) ||
          document.querySelector("#ac-status").classList.contains("ac-error"),
        n,
      );
      assert(
        !(await q("status").evaluate((e) => e.classList.contains("ac-error"))),
        await q("status").innerText(),
      );
      const result = await answer.innerText();
      console.log(text, "=>", result.slice(0, 170));
      assert(result.length && !/interrupted|No answer generated|No text returned/.test(result));
      return result;
    };
    await q("length").selectOption("96");
    const country = await ask("What is the capital of France?");
    assert.match(country, /Paris/i);
    console.log(await q("status").innerText());
    const follow = await ask("In which country is that city?");
    assert.match(follow, /France/i);
    assert.match(await ask("What is the weather in Paris today?"), /live information/);
    assert.match(await ask("How much is 18% of 250?"), /45/);
    await q("style").selectOption("write");
    const draft = await ask("Write a one sentence invitation to my photo exhibition on Saturday.");
    assert.equal([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(draft)].length, 1);
    assert.match(draft, /Saturday/i);
    assert.doesNotMatch(draft, /theme/i);
    await q("question").fill("中文测试".repeat(1100));
    await q("send").click();
    await p.waitForFunction(() => document.querySelector("#ac-stop").hidden);
    assert.match(await answer.innerText(), /context limit/);
    await q("question").fill("List 20 towns with descriptions.");
    await q("send").click();
    await q("stop").click();
    assert.match(await q("state").innerText(), /Local tools ready/);
    assert.match(await q("feedback").innerText(), /interrupted/);
    console.log("Real local model tests passed");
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
