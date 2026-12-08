// Builds store-ready zips: dist-extension/photozone-svg-capture-chrome-<version>.zip and ...-firefox-<version>.zip
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative, sep } from "node:path";
import { createRequire } from "node:module";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PZ = createRequire(import.meta.url)(join(root, "dist", "svg-capture.js"));
const ext = join(root, "extension"), version = JSON.parse(readFileSync(join(ext, "manifest.json"), "utf8")).version;
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const all = walk(ext).map((f) => relative(ext, f).split(sep).join("/"));
mkdirSync(join(root, "dist-extension"), { recursive: true });
for (const target of ["chrome", "firefox"]) {
  const files = [];
  for (const name of all) {
    if (name === "manifest.json" || name === "manifest.firefox.json") continue;
    files.push({ name, bytes: readFileSync(join(ext, name)) });
  }
  files.push({ name: "manifest.json", bytes: readFileSync(join(ext, target === "chrome" ? "manifest.json" : "manifest.firefox.json")) });
  const blob = await PZ.zip(files);
  const out = join(root, "dist-extension", `photozone-svg-capture-${target}-${version}.zip`);
  writeFileSync(out, Buffer.from(await blob.arrayBuffer()));
  console.log(relative(root, out), files.length + " files");
}
