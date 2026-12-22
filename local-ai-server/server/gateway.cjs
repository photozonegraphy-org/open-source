"use strict";
const crypto = require("node:crypto"),
  http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { spawn } = require("node:child_process");
const { requireOK, models, settings, domain, completion, number, proxy } = require("./policy.cjs");
const secret = () => crypto.randomBytes(32).toString("base64url");
const digest = (s) => crypto.createHash("sha256").update(s).digest("hex");
const equal = (a, b) => crypto.timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
const ip = "127.0.0.1";
function json(res, value, code = 200) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
}
async function read(req) {
  requireOK(/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || ""), "Send JSON.", 415);
  const parts = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    requireOK(length <= 131072, "Request too large.", 413);
    parts.push(chunk);
  }
  try {
    const p = JSON.parse(Buffer.concat(parts).toString());
    if (p && typeof p === "object" && !Array.isArray(p)) return p;
  } catch {}
  requireOK(false, "Invalid JSON object.");
}
async function lines(res, fn) {
  let tail = "";
  const text = new TextDecoder();
  for await (const chunk of res.body) {
    tail += text.decode(chunk, { stream: true });
    const list = tail.split("\n");
    tail = list.pop();
    for (const line of list) if (line.trim()) fn(JSON.parse(line));
    if (tail.length > 1048576) throw Error("Response too large");
  }
  tail += text.decode();
  if (tail.trim()) fn(JSON.parse(tail));
}
function service(handler) {
  const server = http.createServer(
    { maxHeaderSize: 8192, headersTimeout: 10000, requestTimeout: 20000 },
    async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      );
      try {
        requireOK(!req.headers["transfer-encoding"] || !req.headers["content-length"], "Invalid request.");
        await handler(req, res);
      } catch (e) {
        if (res.destroyed) return;
        if (res.headersSent) return res.destroy();
        const known = e.status >= 400 && e.status <= 599;
        json(
          res,
          {
            error: {
              message: known
                ? e.message
                : e.name === "TimeoutError"
                  ? "Model timed out. Try a shorter message."
                  : "Request failed. Check Ollama and your local setup.",
              type: "server_error",
            },
          },
          known ? e.status : 502,
        );
      }
    },
  );
  server.maxConnections = 48;
  server.maxRequestsPerSocket = 100;
  return server;
}
function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, ip, () => {
      server.removeListener("error", reject);
      resolve(server.address().port);
    });
  });
}
async function start({
  apiPort = 8787,
  adminPort = 8788,
  dir = path.join(os.homedir(), ".photozone-local-ai"),
  runtime = "http://127.0.0.1:11434",
} = {}) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, "settings.json");
  const previous = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
  const token = secret();
  let config = settings(previous?.config || require("./setup.json")),
    keys = previous?.keys || [];
  function save(next = config, list = keys) {
    const tmp = file + "." + secret() + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify({ config: next, keys: list }, null, 2), { mode: 0o600, flag: "wx" });
    fs.renameSync(tmp, file);
    config = next;
    keys = list;
  }
  const stats = { completed: 0, blocked: 0, failed: 0, tokens: 0 };
  const recent = new Map(),
    tasks = new Map();
  let host = "",
    paused = false,
    pull = null,
    job = null;
  const adminURL = () => "http://" + ip + ":" + adminPort;
  const apiHost = () => ip + ":" + apiPort;
  const local = () => "http://" + apiHost() + "/v1";
  async function ollama(route, payload, signal = AbortSignal.timeout(5000)) {
    const res = await fetch(runtime + "/api/" + route, {
      method: payload ? "POST" : "GET",
      headers: { "Content-Type": "application/json" },
      body: payload ? JSON.stringify(payload) : undefined,
      redirect: "error",
      signal,
    });
    if (!res.ok) {
      await res.body?.cancel();
      requireOK(false, "Ollama declined the request. Check your model and available memory.", 502);
    }
    return res;
  }
  async function installed() {
    const list = (await (await ollama("tags")).json()).models;
    return models
      .filter(([id]) => list.some((m) => (m.name === id || m.model === id) && !m.remote_host && !m.remote_model))
      .map((m) => m[0]);
  }
  async function download(id, controller) {
    job = { model: id, status: "Starting download", running: true };
    try {
      const res = await ollama("pull", { model: id, stream: true }, controller.signal);
      let success = false;
      await lines(res, (event) => {
        if (event.error) throw Error();
        success = event.status === "success";
        job.status = String(event.status || "Downloading").slice(0, 90);
        job.percent =
          event.total > 0 ? Math.min(100, Math.floor((100 * (event.completed || 0)) / event.total)) : null;
      });
      if (!success) throw Error();
      job.status = "Installed";
    } catch {
      job.status = controller.signal.aborted
        ? "Download cancelled"
        : "Download failed. Check Ollama, your connection and available disk space.";
    } finally {
      job.running = false;
      job.percent = null;
      pull = null;
    }
  }
  function interrupt(match) {
    for (const [controller, info] of tasks) if (match(info)) controller.abort();
  }
  function checkQuota(key) {
    const times = (recent.get(key) || []).filter((t) => t > Date.now() - 60000);
    requireOK(times.length < config.rpm, "Per-minute limit reached. Try again later.", 429);
    times.push(Date.now());
    recent.set(key, times);
  }
  async function chat(input, res, info) {
    const cfg = config;
    requireOK(tasks.size < cfg.parallel, "All model slots are in use. Retry shortly.", 429);
    const payload = completion(input, cfg);
    const abort = new AbortController();
    tasks.set(abort, info);
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(cfg.timeout * 1000)]);
    res.on("close", () => abort.abort());
    try {
      requireOK(
        (await installed()).includes(cfg.model),
        "Download the selected model in the dashboard first.",
        503,
      );
      const show = await (await ollama("show", { model: cfg.model }, signal)).json();
      requireOK(!show.remote_host && !show.remote_model, "Remote models are disabled.", 403);
      const response = await ollama("chat", payload, signal);
      const meta = {
        id: "chatcmpl-" + crypto.randomUUID(),
        created: Math.floor(Date.now() / 1000),
        model: cfg.model,
      };
      let done = false;
      function emit(part) {
        requireOK(
          !part.error && !done && typeof part.message?.content === "string",
          "Invalid model response.",
          502,
        );
        const content = part.message.content;
        done = !!part.done;
        const finish_reason = done ? (part.done_reason === "length" ? "length" : "stop") : null;
        if (payload.stream) {
          const data = {
            ...meta,
            object: "chat.completion.chunk",
            choices: [{ index: 0, delta: { role: "assistant", content }, finish_reason }],
          };
          if (!res.write("data: " + JSON.stringify(data) + "\n\n") && res.writableLength > 1048576)
            throw Error("Client too slow");
        } else {
          requireOK(done, "Incomplete reply.", 502);
          const prompt_tokens = part.prompt_eval_count || 0,
            completion_tokens = part.eval_count || 0;
          json(res, {
            ...meta,
            object: "chat.completion",
            choices: [{ index: 0, message: { role: "assistant", content }, finish_reason }],
            usage: { prompt_tokens, completion_tokens, total_tokens: prompt_tokens + completion_tokens },
          });
        }
        if (done) {
          stats.completed++;
          stats.tokens += part.eval_count || 0;
        }
      }
      if (payload.stream) {
        res.writeHead(200, { "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
        await lines(response, emit);
        requireOK(done, "Incomplete stream.", 502);
        res.end("data: [DONE]\n\n");
      } else emit(await response.json());
    } finally {
      tasks.delete(abort);
    }
  }
  async function handleAPI(req, res) {
    const h = req.headers;
    const forwarded = Object.keys(h).some((k) => k === "forwarded" || k.startsWith("x-forwarded-"));
    const remote = !!host && h.host === host && h["x-forwarded-proto"] === "https";
    requireOK(
      !h.origin && ((h.host === apiHost() && !forwarded) || remote),
      "Use a configured API address and a server-side client.",
      403,
    );
    requireOK(!paused, "API paused.", 503);
    const supplied = h.authorization || "";
    const hash = digest(supplied.slice(7));
    const key = keys.find((k) => equal(k.hash, hash));
    requireOK(
      supplied.startsWith("Bearer ") && key && key.expires > Date.now() && (!remote || key.remote),
      "Missing, expired or unauthorized API key.",
      401,
    );
    checkQuota(key.id);
    if (req.method === "GET" && req.url === "/v1/models") {
      return json(res, {
        object: "list",
        data: [{ id: config.model, object: "model", created: 0, owned_by: "local" }],
      });
    }
    requireOK(req.method === "POST" && req.url === "/v1/chat/completions", "Unknown endpoint.", 404);
    const data = await read(req);
    requireOK(
      !paused && keys.includes(key) && key.expires > Date.now() && (!remote || host === h.host),
      "Key or access settings changed.",
      403,
    );
    await chat(data, res, { key: key.id, remote });
  }
  const api = service(async (req, res) => {
    try {
      await handleAPI(req, res);
    } catch (e) {
      if (e.status < 500) stats.blocked++;
      else stats.failed++;
      throw e;
    }
  });
  const lab = require("./lab.cjs");
  const assets = new Map([
    ["/prompt-lab/client.js", ["lab-client.js", "text/javascript"]],
    ["/prompt-lab/engine.js", ["engine.js", "text/javascript", lab.dir]],
    ["/prompt-lab/app.js", ["app.js", "text/javascript", lab.dir]],
    ["/prompt-lab/studio.css", ["studio.css", "text/css", lab.dir]],
    ["/", ["dashboard.html", "text/html"]],
    ["/panel.js", ["panel.js", "text/javascript"]],
    ["/panel.css", ["panel.css", "text/css"]],
  ]);
  const admin = service(async (req, res) => {
    const h = req.headers;
    requireOK(
      h.host === ip + ":" + adminPort &&
        !Object.keys(h).some((k) => k.startsWith("x-forwarded-") || k === "forwarded"),
      "Dashboard is local only.",
      403,
    );
    if (req.method === "GET" && req.url === "/prompt-lab/") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end(lab.render());
    }
    if (req.method === "GET" && assets.has(req.url)) {
      const [name, type, folder = __dirname] = assets.get(req.url);
      res.setHeader("Content-Type", type + "; charset=utf-8");
      return res.end(fs.readFileSync(path.join(folder, name)));
    }
    requireOK(
      req.method === "POST" && h.origin === adminURL() && equal(h.authorization || "", "Bearer " + token),
      "Use the private link printed by your launcher.",
      403,
    );
    const data = await read(req);
    switch (req.url) {
      case "/state": {
        let available = null;
        try {
          available = await installed();
        } catch {}
        return json(res, {
          config,
          models,
          available,
          local: local(),
          host,
          paused,
          stats,
          active: tasks.size,
          job,
          keys: keys.map(({ hash, ...rest }) => rest),
        });
      }
      case "/device":
        return json(res, { free: os.freemem(), total: os.totalmem(), cores: os.availableParallelism() });
      case "/pull": {
        requireOK(!pull, "A model download is already active.", 409);
        const id = config.model;
        requireOK(id === data.model, "Save your model choice before installing.");
        pull = new AbortController();
        void download(id, pull);
        break;
      }
      case "/cancel":
        pull?.abort();
        break;
      case "/save":
        save(settings(data));
        break;
      case "/key": {
        requireOK(keys.length < 50, "Revoke old keys before adding more.", 409);
        requireOK(
          typeof data.label === "string" && data.label.trim() && data.label.length <= 48,
          "Choose a label up to 48 characters.",
        );
        const raw = "pz_" + secret();
        const item = {
          label: data.label.trim(),
          id: crypto.randomUUID(),
          hash: digest(raw),
          remote: data.remote === true,
          expires: Date.now() + number(data.days, 1, 365) * 86400000,
        };
        save(config, [...keys, item]);
        return json(res, { key: raw });
      }
      case "/revoke": {
        requireOK(
          keys.some((k) => k.id === data.id),
          "Key not found.",
          404,
        );
        save(
          config,
          keys.filter((k) => k.id !== data.id),
        );
        recent.delete(data.id);
        interrupt((x) => x.key === data.id);
        break;
      }
      case "/pause":
        paused = data.paused === true;
        if (paused) interrupt((x) => !!x.key);
        break;
      case "/domain": {
        const next = data.host === "" ? "" : domain(data.host);
        requireOK(!next || data.confirm === true, "Confirm domain access first.");
        interrupt((x) => x.remote);
        host = next;
        return json(res, { file: host ? proxy(host, apiPort) : "" });
      }
      case "/test": {
        checkQuota("dashboard");
        return chat({ model: "photozone", messages: [{ role: "user", content: data.text }] }, res, {});
      }
      default:
        requireOK(false, "Unknown action.", 404);
    }
    return json(res, { ok: true });
  });
  function close() {
    pull?.abort();
    interrupt(() => true);
    for (const s of [admin, api]) {
      s.close();
      s.closeAllConnections();
    }
  }
  try {
    apiPort = await listen(api, apiPort);
    adminPort = await listen(admin, adminPort);
  } catch (e) {
    close();
    throw e;
  }
  return { close, url: adminURL() + "/#" + token, api: local() };
}
module.exports = { start };
if (require.main === module) {
  start()
    .then(({ url, api }) => {
      console.log(
        "PhotoZone Local AI Server\nAPI " +
          api +
          "\nPrivate dashboard (do not share)\n" +
          url +
          "\nKeep this window open. Ctrl+C stops the gateway.",
      );
      if (process.argv.includes("--no-open")) return;
      const [bin, args] =
        process.platform === "win32"
          ? [
              path.join(process.env.SystemRoot || "C:\\Windows", "System32", "rundll32.exe"),
              ["url.dll,FileProtocolHandler", url],
            ]
          : process.platform === "darwin"
            ? ["open", [url]]
            : ["xdg-open", [url]];
      spawn(bin, args, { stdio: "ignore", windowsHide: true })
        .on("error", () => console.log("Open the private link above."))
        .unref();
    })
    .catch((e) => {
      console.error(
        e.code === "EADDRINUSE"
          ? "Port 8787 or 8788 is in use. Close the other instance first."
          : "Startup failed. Check Node.js 22+, setup.json and permissions for your profile settings.",
        e.code || "",
      );
      process.exitCode = 1;
    });
}
