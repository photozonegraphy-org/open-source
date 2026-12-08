// Fast checks that need no browser: syntax of every script, manifest versions, library API surface.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fail = (m) => { console.error("FAIL " + m); process.exitCode = 1; };
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const PZ = createRequire(import.meta.url)(join(root, "dist", "svg-capture.js"));
if (PZ.version !== pkg.version) fail(`library version ${PZ.version} does not match package ${pkg.version}`);
for (const k of ["capture", "compose", "rasterize", "captureImage", "normalizeSvg", "minifySvg", "zip", "download", "filename"]) if (typeof PZ[k] !== "function") fail("missing API " + k);
for (const m of ["manifest.json", "manifest.firefox.json"]) {
  const v = JSON.parse(readFileSync(join(root, "extension", m), "utf8")).version;
  if (v !== pkg.version) fail(`${m} version ${v} does not match ${pkg.version}`);
}
const scripts = [...readdirSync(join(root, "src")).map((f) => "src/" + f), ...readdirSync(join(root, "extension")).filter((f) => f.endsWith(".js")).map((f) => "extension/" + f), "extension/lib/store.js", "dist/svg-capture.js"];
for (const f of scripts) { try { execFileSync(process.execPath, ["--check", join(root, f)], { stdio: "pipe" }); } catch (e) { fail("syntax " + f + "\n" + e.stderr); } }
if (!process.exitCode) console.log(`OK: ${scripts.length} scripts, version ${pkg.version}`);
