"use strict";
const webExamples = (() => {
  function make(name, title, body, css, js, extra = {}) {
    const page = (t, main) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${t}</title>
  <link rel="stylesheet" href="styles.css">
  <script src="script.js" defer></script>
</head>
<body>
${main}
</body>
</html>`;
    return {
      version: 1,
      name,
      auto: true,
      files: {
        "index.html": page(title, body),
        "styles.css": css,
        "script.js": js,
        ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, page(title + " · About", v)])),
      },
    };
  }
  const portfolio = make(
    "Field notes",
    "Field Notes · Landscape prints",
    `  <header>
    <strong>FIELD NOTES</strong>
    <a href="about.html">About ↗</a>
  </header>
  <main>
    <figure aria-label="An illustrated mountain landscape">
      <span id="edition">01 / 03</span>
    </figure>
    <section>
      <div>
        <small>LANDSCAPE SERIES</small>
        <h1>Blue hour</h1>
      </div>
      <button>Next print →</button>
    </section>
  </main>`,
    `* { box-sizing: border-box; }

body {
  margin: 0 auto;
  padding: 5%;
  max-width: 1024px;
  color: #162e37;
  font: 15px system-ui, sans-serif;
}

header, section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

header, small {
  font-size: 12px;
  letter-spacing: 1.5px;
}

a { color: inherit; }

figure {
  position: relative;
  margin: 24px 0;
  height: clamp(210px, 52vw, 420px);
  overflow: hidden;
  background:
    radial-gradient(circle at 70% 35%,
      #ffe8ab 0 9%, transparent 9.3%),
    linear-gradient(#648daa, #e7c9bb 69%, #f0dbbc);
}

figure::before, figure::after {
  content: "";
  position: absolute;
  inset: 0;
  background: #52748a;
  clip-path: polygon(0 54%, 15% 31%, 23% 45%,
    29% 39%, 54% 72%, 84% 43%, 100% 50%, 100% 100%, 0 100%);
}

figure::after {
  background: #15374a;
  clip-path: polygon(0 85%, 36% 67%, 52% 74%,
    75% 57%, 87% 60%, 100% 42%, 100% 100%, 0 100%);
}

#edition {
  position: absolute;
  z-index: 1;
  bottom: 18px;
  left: 18px;
  color: white;
  font: 13px monospace;
}

h1 {
  font: 500 clamp(32px, 7vw, 60px) Georgia, serif;
  margin: 5px 0;
}

button {
  background: #162e37;
  color: white;
  border: 0;
  padding: 13px 20px;
  border-radius: 4px;
  cursor: pointer;
}

button:hover { background: #176956; }`,
    `const prints = ["Blue hour", "Autumn pass", "Green valley"];
const tones = [0, 165, 290];
let active = 0;

document.querySelector("button")?.addEventListener("click", () => {
  active = (active + 1) % prints.length;
  document.querySelector("h1").textContent = prints[active];
  document.querySelector("#edition").textContent = "0" + (active + 1) + " / 03";
  document.querySelector("figure").style.filter =
    "hue-rotate(" + tones[active] + "deg)";
  console.log("Showing", prints[active]);
});`,
    {
      "about.html": `  <a href="index.html">← All prints</a>
  <h1>Field Notes</h1>
  <p>A collection of landscape studies built with CSS.</p>`,
    },
  );
  const blank = make(
    "Untitled",
    "My website",
    "  <h1>Hello, world!</h1>",
    "body { font-family: system-ui, sans-serif; padding: 2rem; }",
    'console.log("Ready");',
  );
  const list = make(
    "Shot list",
    "Shoot checklist",
    `  <main>
    <h1>Shot list</h1>
    <p aria-live="polite"></p>
    <label><input type="checkbox"> Wide establishing shot</label>
    <label><input type="checkbox"> Environmental portrait</label>
    <label><input type="checkbox"> Details and textures</label>
    <label><input type="checkbox"> Closing frame</label>
    <button>Reset list</button>
  </main>`,
    `body { margin: 6%; background: #edf3f9; color: #162e4a; font: 17px system-ui; }
main { max-width: 430px; margin: auto; padding: 7%; background: white; }
label { display: block; padding: 16px 0; border-top: 1px solid #ddd; }
input { accent-color: #16745a; }
label:has(:checked) { text-decoration: line-through; color: #667; }
button { margin-top: 18px; background: #184a66; color: white; border: 0; padding: 12px 16px; }`,
    `const boxes = [...document.querySelectorAll("input")];
function update() {
  const done = boxes.filter(box => box.checked).length;
  document.querySelector("p").textContent = done + " of " + boxes.length + " complete";
}
document.addEventListener("change", update);
document.querySelector("button").onclick = () => {
  boxes.forEach(box => box.checked = false);
  update();
};
update();`,
  );
  const launch = make(
    "Launch page",
    "North Pier Studio",
    `  <header>NORTH PIER STUDIO</header>
  <h1>Portraits by<br>the sea.</h1>
  <p>Saturday sessions, from sunrise to noon.</p>
  <button aria-expanded="false">See details</button>
  <p hidden>Meet at the pier entrance, ten minutes before your session.</p>`,
    `body {
  background: #122d36; color: #ebf6ff;
  margin: 0; padding: 9%; font: 18px system-ui;
}
header { font-size: 13px; letter-spacing: 2px; }
h1 { font: 600 12vw/1 Georgia; margin: 12% 0 6%; }
button {
  background: #a9efdd; border: none; color: #122d36;
  font: inherit; padding: .7em 1.2em; cursor: pointer;
}`,
    `const button = document.querySelector("button");
const details = button.nextElementSibling;
button.onclick = () => {
  details.hidden = !details.hidden;
  button.textContent = details.hidden ? "See details" : "Hide details";
  button.setAttribute("aria-expanded", String(!details.hidden));
};`,
  );
  return { portfolio, launch, list, blank };
})();
