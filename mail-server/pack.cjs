const fs = require("node:fs"),
  path = require("node:path");
const file = (name) => path.join(__dirname, name);
const source = fs.readFileSync(file("setup.py"), "utf8").replace(/\r\n/g, "\n");
const out = "// Generated with node pack.cjs from setup.py\nwindow.mailSetup = " + JSON.stringify(source) + ";\n";
if (process.argv.includes("--check")) {
  if (fs.readFileSync(file("kit.js"), "utf8").replace(/\r\n/g, "\n") !== out)
    throw Error("Rebuild kit.js with node pack.cjs");
} else fs.writeFileSync(file("kit.js"), out);
