"use strict";
// Only the three static assets and the workspace markup are shared with the hosted editor.
const fs = require("node:fs"),
  path = require("node:path");
const dir = fs.existsSync(path.join(__dirname, "prompt-lab"))
  ? path.join(__dirname, "prompt-lab")
  : path.resolve(__dirname, "../../prompt-lab");
function render() {
  const source = fs.readFileSync(path.join(dir, "index.html"), "utf8");
  const fragment = source.split("<!--lab-start-->")[1]?.split("<!--lab-end-->")[0];
  if (!fragment) throw Error("Missing prompt workspace.");
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Prompt Lab · Local AI Server</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="studio.css"><script defer src="engine.js"></script><script defer src="client.js"></script><script defer src="app.js"></script></head><body class="pl-local"><main><h1>PhotoZone Prompt Lab</h1>' +
    fragment +
    "</main></body></html>"
  );
}
module.exports = { dir, render };
