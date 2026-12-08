// Concatenates src/*.js into dist bundles. No dependencies.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = readdirSync(join(root, "src")).filter((f) => /^\d+-.*\.js$/.test(f)).sort();
const code = files.map((f) => readFileSync(join(root, "src", f), "utf8")).join("\n");
mkdirSync(join(root, "dist"), { recursive: true });
const names = ["capture", "captureImage", "rasterize", "compose", "zip", "download", "filename", "minifySvg", "normalizeSvg", "version", "defaults"];
writeFileSync(join(root, "dist", "svg-capture.js"), "(function(){\n" + code + "\nif (typeof module === 'object' && module.exports) module.exports = PZ;\n})();\n");
writeFileSync(join(root, "dist", "svg-capture.mjs"), "const root = globalThis;\n" + code + "\nexport default PZ;\nexport const { " + names.join(", ") + " } = PZ;\n");
console.log("Built dist/svg-capture.js and dist/svg-capture.mjs from " + files.length + " source files.");
if (existsSync(join(root, "extension"))) {
  mkdirSync(join(root, "extension", "lib"), { recursive: true });
  copyFileSync(join(root, "dist", "svg-capture.js"), join(root, "extension", "lib", "svg-capture.js"));
  console.log("Copied the library into extension/lib.");
}
