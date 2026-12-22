const F = require("./engine"),
  assert = require("node:assert/strict");
const p = {
  version: 1,
  name: "Sample",
  files: { "index.html": "<p>Hello</p>", "styles.css": "p{color:black}", "script.js": "console.log(1)" },
};
assert.deepEqual(F.validate(p).files, p.files);
assert.equal(F.cleanName("my site"), "my-site");
for (const k of [
  "../file.txt",
  "file.xyz",
  "folder/x.css",
  "aux.js",
  "x.php",
  ".htaccess",
  "file.jsx",
  "name.png/index.html",
  "<h1>.js",
  "a .js",
])
  assert.throws(() => F.validate({ ...p, files: { ...p.files, [k]: "" } }));
for (const k of ["contact.html", "image.jpeg", "file-name.js", "one-two.css"]) assert(F.valid(k));
for (const files of [
  {},
  { ...p.files, "INDEX.HTML": " " },
  { ...p.files, "photo.jpg": "data:text/html;base64,aaaa" },
  { ...p.files, "foo.js": " ".repeat(250001) },
])
  assert.throws(() => F.validate({ ...p, files }));
assert.equal(F.linked(p, "index.html"), p.files["index.html"]);
console.log("Project validation passed");
