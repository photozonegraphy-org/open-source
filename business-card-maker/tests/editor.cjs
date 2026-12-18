const { chromium } = require("playwright-core"),
  fs = require("fs"),
  path = require("path");
const B = path.resolve(__dirname, ".."),
  dir = path.join(B, "dev");
fs.mkdirSync(dir, { recursive: true });
const standalone = "https://opensource.photozonegraphy.com/business-card-maker/";
async function browserTest(fn) {
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome", headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    await p.route("**/*", (r) => {
      const u = new URL(r.request().url()),
        name = decodeURIComponent(u.pathname).replace(/^\/+/, "");
      const file = path.resolve(
        B,
        name.slice("business-card-maker/".length) + (name.endsWith("/") ? "index.html" : ""),
      );
      if (!u.href.startsWith(standalone) || !file.startsWith(B + path.sep) || !fs.existsSync(file))
        return r.abort();
      return r.fulfill({ path: file, headers: { "Access-Control-Allow-Origin": "*" } });
    });
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log("ERR", String(e.stack).slice(0, 370));
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log("err", m.text().slice(0, 170));
    });
    p.setDefaultTimeout(15000);
    const click = (a) => p.locator(`[data-do="${a}"]`).first().click(),
      field = (k) => p.locator(`[data-key="${k}"]`).first(),
      shot = async (name) => p.screenshot({ path: path.join(dir, name + ".png") });
    await fn({ browser, p, click, field, shot, errors });
  } finally {
    await browser.close();
  }
}

browserTest(async ({ browser, p, click, field, shot, errors }) => {
  const assert = require("node:assert/strict");
  await p.goto(standalone + "?design=500001");
  await p.locator("#bc-drawing path").first().waitFor();
  const tiles = p.locator("#bc-list .tile");
  assert.equal(await tiles.count(), 60);
  const labels = await tiles.evaluateAll((items) => items.map((b) => b.getAttribute("aria-label")).join(" "));
  for (const text of ["Without photo", "Istiak Ahmed Mozumder", "Shifaty Tasmim Riya"])
    assert(labels.includes(text));
  await tiles.first().focus();
  await p.keyboard.press("ArrowRight");
  assert(await tiles.nth(1).evaluate((b) => b === document.activeElement));
  await click("pg:1");
  assert.match(await p.locator("#bc-list small").textContent(), /61–120/);
  await field("kind").selectOption("plain");
  await p.waitForFunction(() => document.querySelector("#bc-list small").textContent.includes("800,000"));
  assert.equal(await tiles.count(), 60);
  assert.equal(await p.locator(".tile[aria-label*='Without photo']").count(), 60);
  await click("reset");
  await click("tab:Contact");
  assert.equal(await field("record.name").inputValue(), "Istiak Ahmed Mozumder");
  await field("profileName").selectOption("1");
  assert.equal(await field("record.name").inputValue(), "Shifaty Tasmim Riya");
  await field("record.name").fill("Different contact");
  await p.waitForFunction(() => !document.querySelector("#bc-drawing image"));
  await field("profileName").selectOption("0");
  await p.waitForSelector("#bc-drawing image");
  await click("tab:Text");
  await field("fontStyle").selectOption("italic");
  assert.match(await p.locator("#bc-list [data-do^='font:']").first().textContent(), /Italic/);
  await field("fontStyle").selectOption("");
  const count = () => p.locator(".hit").count();
  await click("tab:Contact");
  await field("record.company").fill("Nova Co.");
  await click("side:1");
  await shot("back");
  await click("tab:QR");
  await click("qr");
  await click("test");
  await p.waitForFunction(() => /verified|Could not/.test(document.querySelector("#bc-message").textContent));
  assert.match(await p.locator("#bc-message").innerText(), /QR verified/);
  await click("undo");
  await click("side:0");
  await click("tab:Graphics");
  await click("shape:Hexagon");
  await field("e.angle").fill("15");
  await click("tab:Layers");
  await click("layer:1");
  await p.locator('[data-do="layer:2"]').click({ modifiers: ["Shift"] });
  await click("group");
  assert.equal(await p.locator(".picked").count(), 2);
  await field("memberLayer").selectOption("1");
  await field("e.value").fill("Group member");
  await click("whole");
  await click("lock");
  await click("lock");
  await click("copy");
  await click("remove");
  await click("tab:Text");
  await field("fq").fill("lora");
  await click("font:lora");
  await click("tab:Designs");
  await field("query").fill("red photography");
  await p.waitForTimeout(400);
  assert.match(await p.locator("#bc-list small").textContent(), /[1-9]/);
  await click("reset");
  await field("query").fill("#1");
  await click("design:0");
  async function get(name) {
    const [d] = await Promise.all([p.waitForEvent("download"), click("download")]);
    await d.saveAs(path.join(dir, name));
    console.log(name, fs.statSync(path.join(dir, name)).size);
  }
  await click("export");
  await get("plain.pdf");
  await field("bleed").selectOption("3");
  await p.locator("#bc-marks").check();
  await p.locator("#bc-convert").check();
  await get("bleed.pdf");
  await field("sheet").selectOption("A4");
  await field("password").fill("hello");
  await get("secure.pdf");
  await field("sides").selectOption("Front");
  for (let fmt of ["PNG", "JPG", "SVG"]) {
    await field("fmt").selectOption(fmt);
    await get("out." + fmt.toLowerCase());
  }
  await click("close");
  await click("tab:Team");
  await click("csv");
  await p.locator("#bc-upload").setInputFiles({
    name: "team.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("name,role\nLee,Developer\nKate,Director"),
  });
  await p.waitForSelector('[data-key=member] option[value="1"]', { state: "attached" });
  await click("export");
  await get("team.pdf");
  await field("fmt").selectOption("SVG");
  await get("team.zip");
  await click("close");
  await click("preview");
  await click("proof");
  await click("close");
  await p.waitForTimeout(600);
  await p.reload();
  await p.waitForSelector("#bc-drawing path");
  assert.match(await p.locator("#bc-message").innerText(), /restored/);
  await click("tab:QR");
  await field("qrtype").selectOption("Contact vCard");
  await click("fitqr");
  await click("test");
  await p.waitForFunction(() => /verified|Could not/.test(document.querySelector("#bc-message").textContent));
  assert.match(await p.locator("#bc-message").innerText(), /QR verified/);
  for (const [file, sig] of Object.entries({
    "plain.pdf": "25504446",
    "bleed.pdf": "25504446",
    "secure.pdf": "25504446",
    "team.pdf": "25504446",
    "out.png": "89504e47",
    "out.jpg": "ffd8",
    "team.zip": "504b0304",
    "out.svg": "3c737667",
  })) {
    const bytes = fs.readFileSync(path.join(dir, file));
    assert(bytes.toString("hex", 0, 4).startsWith(sig), file);
    if (file === "out.png") {
      assert.equal(bytes.readUInt32BE(16), 1121);
      assert.equal(bytes.readUInt32BE(20), 671);
    }
  }
  assert.equal(errors.length, 0);

  await p.goto(standalone + "templates.html");
  await p.waitForSelector("#cg-grid svg");
  assert.equal(await p.locator("#cg-grid button").count(), 300);
  const first = await p.locator("#cg-grid button").first().getAttribute("data-open");
  assert(Number(first) >= 500000);
  await p.locator("#cg-grid button").first().click();
  await p.waitForSelector("#cg-hero svg");
  assert.equal(await p.locator("#cg-more button").count(), 40);
  await p.locator("#cg-face").click();
  await p.waitForSelector("#cg-hero svg");
  assert.equal(await p.locator("#cg-hero image").count(), 0);
  const editURL = await p.locator("#cg-open").getAttribute("href");
  await p.mouse.click(2, 2);
  assert(!(await p.locator("#cg-preview").isVisible()));
  await p.locator('[data-step="1"]').first().click();
  assert.equal(await p.locator("#cg-page").inputValue(), "2");
  await p.locator("#cg-search").fill("hosting");
  await p.waitForFunction(() => document.querySelector("#cg-count").textContent.includes("72,000"));
  await p.goto(editURL);
  await p.waitForSelector("#bc-drawing image");
  await click("tab:Images");
  await click("background");
  await p.locator("#bc-upload").setInputFiles(path.join(B, "Istiak_Ahmed_Mozumder.webp"));
  await field("bgAlpha").waitFor();
  await field("bgAlpha").fill("0.3");
  await p.waitForFunction(() => document.querySelectorAll("#bc-drawing image").length === 2);
  await click("tab:Designs");
  await click("recipes");
  await field("recipeService").selectOption("4");
  await click("compose");
  assert.match(await p.locator(".tile").first().getAttribute("title"), /PhotoZone Hosting/);
  assert.equal(errors.length, 0);

  console.log("Business Card Studio browser smoke test passed");
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
