"use strict";
// All dependencies of this viewer are embedded in the downloaded document.
function proofViewer(data, validate) {
  const $ = (id) => document.getElementById(id),
    { photos, limit } = data;
  let selected = 0,
    only = false,
    session = photos.map(() => ({ pick: false, rating: 0, note: "" }));
  const total = () => session.filter((v) => v.pick).length;
  const viewer = $("viewer");
  const say = (s) => {
    $("notice").textContent = s;
    $("info").textContent = s;
  };
  $("brand").textContent = data.brand;
  $("title").textContent = data.title;
  $("instructions").textContent = data.instructions;
  function render() {
    const count = total();
    $("count").textContent = count + (limit ? " of " + limit : "") + " selected";
    $("filter").textContent = only ? "Show all" : "Show picks";
    $("filter").setAttribute("aria-pressed", only);
    for (const [i, el] of [...$("grid").children].entries()) {
      const state = session[i];
      el.hidden = only && !state.pick;
      const btn = el.querySelector(".pick");
      btn.setAttribute("aria-pressed", state.pick);
      btn.textContent = state.pick ? "✓ Picked" : "+ Pick";
      el.querySelector("small").textContent =
        (state.rating ? "★ " + state.rating + " / 5" : "") + (state.note.trim() ? "  · Note" : "");
    }
    $("empty").hidden = !only || count > 0;
    $("toggle").textContent = session[selected].pick ? "✓ Picked" : "+ Pick";
    $("toggle").setAttribute("aria-pressed", session[selected].pick);
    $("summary").textContent = $("count").textContent;
  }
  function toggle(i) {
    const state = session[i];
    if (!state.pick && limit && total() >= limit) {
      say("You reached the pick limit. Unpick another photo first.");
      return;
    }
    state.pick = !state.pick;
    render();
    say("Remember to download your shortlist before closing.");
  }
  function move(step) {
    let next = selected;
    for (let k = 0; k < photos.length; k++) {
      next = (next + step + photos.length) % photos.length;
      if (!only || session[next].pick) {
        show(next);
        return;
      }
    }
    viewer.close();
  }
  function show(i) {
    selected = i;
    $("photo").src = photos[i].src;
    $("photo").alt = photos[i].label;
    $("large").classList.remove("zoom");
    $("zoom").textContent = "Zoom in";
    $("label").textContent = photos[i].label + "  ·  " + (i + 1) + " / " + photos.length;
    $("stars").value = session[i].rating;
    $("notes").value = session[i].note;
    $("info").textContent = "";
    render();
    if (!viewer.open) viewer.showModal();
  }
  for (const [i, item] of photos.entries()) {
    const card = document.createElement("article");
    card.innerHTML =
      '<button class="open"><img loading="lazy" alt=""></button><div class="row"><div><b></b><small></small></div><button class="pick"></button></div>';
    card.querySelector("img").src = item.src;
    card.querySelector("img").alt = item.label;
    card.querySelector("b").textContent = item.label;
    card.querySelector(".open").onclick = () => show(i);
    card.querySelector(".pick").onclick = () => toggle(i);
    $("grid").append(card);
  }
  $("stars").onchange = () => {
    session[selected].rating = +$("stars").value;
    render();
  };
  $("notes").oninput = () => {
    session[selected].note = $("notes").value;
    render();
  };
  $("toggle").onclick = () => toggle(selected);
  $("close").onclick = () => viewer.close();
  $("prev").onclick = () => move(-1);
  $("next").onclick = () => move(1);
  $("filter").onclick = () => {
    only = !only;
    render();
  };
  $("zoom").onclick = $("photo").onclick = () => {
    $("zoom").textContent = $("large").classList.toggle("zoom") ? "Fit photo" : "Zoom in";
  };
  viewer.onkeydown = (e) => {
    if (e.target.matches("textarea,select") || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "ArrowLeft") move(-1);
    if (e.key === "ArrowRight") move(1);
    if (e.key.toLowerCase() === "p" && !e.repeat) toggle(selected);
  };
  $("save").onclick = () => {
    const text = JSON.stringify({
      version: "photozone-proofs-v1",
      photos: photos.map(({ id }, i) => ({ id, ...session[i] })),
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = "photo-shortlist.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    say("Send photo-shortlist.json to your photographer. You can also reopen it here to resume.");
  };
  $("open").onclick = () => $("file").click();
  $("file").onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      if (f.size > 500000) throw Error("Choose a shortlist under 500 KB.");
      const state = validate(
        await f.text(),
        photos.map((x) => x.id),
        limit,
      );
      if (
        session.some((x) => x.pick || x.rating || x.note) &&
        !confirm("Replace your current selections with this file?")
      )
        return;
      session = photos.map((x) => state.get(x.id));
      only = false;
      render();
      say("Shortlist restored.");
    } catch (err) {
      say(err.message);
    }
  };
  render();
}
function proofDocument(data) {
  const payload = JSON.stringify(data).replaceAll("<", "\\u003c");
  const title = data.title.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
 <meta name="robots" content="noindex,nofollow"><title>${title}</title>
 <style>
 *{box-sizing:border-box;min-width:0}body{margin:0;background:#f6f7f9;color:#172938;font:15px/1.45 system-ui,sans-serif;overflow-wrap:anywhere}
 body.dark{background:#12181d;color:#f0f4f5;color-scheme:dark}
 [hidden]{display:none!important}header,main{width:min(94%,1420px);margin:auto}header{padding:36px 0 18px}
 h1{font:500 clamp(30px,5vw,62px)/1.1 Georgia,serif;margin:14px 0}p{margin:8px 0;white-space:pre-wrap}
 #brand{letter-spacing:.1em;text-transform:uppercase;font-weight:700;font-size:13px}
 .row,nav{display:flex;align-items:center;gap:10px;justify-content:space-between;flex-wrap:wrap}
 button,select,textarea{font:inherit;color:inherit;background:transparent;padding:9px 13px;border:1px solid #8597a4;border-radius:6px;font-weight:600;cursor:pointer}
 button:hover{border-color:currentColor}button:focus-visible{outline:3px solid #478bfd;outline-offset:2px}
 button[aria-pressed=true],#save{background:#006c55;color:white;border-color:#006c55}
 nav{position:sticky;top:0;padding:12px 0;border-block:1px solid #899aaa77;background:#f6f7f9;z-index:1;justify-content:flex-start}
 .dark nav,.dark dialog{background:#12181d;color:#fff}
 #count{margin-right:auto}#notice,#info{font-size:14px;margin:10px 0}
 #grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:30px 16px;padding:12px 0 40px}
 article .row{margin-top:10px}article .row>div{flex:1}small{display:block}
 .open{width:100%;padding:0;border:0;display:block;cursor:zoom-in}article img{width:100%;aspect-ratio:4/3;object-fit:${data.fit === "contain" ? "contain" : "cover"};background:#19232d;display:block;border-radius:5px}
 dialog{border:0;border-radius:10px;width:min(96vw,1280px);max-height:96dvh;padding:16px}dialog::backdrop{background:#0d1621dc}
 #large{margin:10px 0;background:#101419;overflow:auto;height:54vh}#photo{width:100%;height:100%;object-fit:contain;display:block;cursor:zoom-in}
 .zoom #photo{width:auto;min-width:140%;height:auto;cursor:zoom-out}
 textarea{display:block;cursor:text;width:100%;margin-top:6px;font-weight:400}label{display:block;margin-top:9px}
 @media(max-width:600px){#large{height:38vh}button,select{font-size:14px;padding:8px}header{padding-top:16px}}
 </style></head><body class="${data.dark ? "dark" : ""}">
 <header><div id="brand"></div><h1 id="title"></h1><p id="instructions"></p></header>
 <main><nav><strong id="count"></strong><button id="filter">Show picks</button><button id="open">Resume</button><input id="file" hidden type="file" accept=".json"><button id="save">Download shortlist</button></nav>
 <p id="notice" role="status">Open a photo for ratings and notes. Download your shortlist before closing, then send the JSON file to your photographer.</p>
 <p id="empty" hidden>No picks yet. Choose Show all to return.</p><div id="grid"></div></main>
 <dialog id="viewer" aria-labelledby="label"><div class="row"><b id="label"></b><button id="close">Close</button></div>
 <div id="large"><img alt="" id="photo"></div><div class="row"><button id="prev">← Previous</button><button id="next">Next →</button><button id="zoom">Zoom in</button>
 <select id="stars" aria-label="Star rating"><option value="0">No rating</option>${[1, 2, 3, 4, 5].map((n) => '<option value="' + n + '">' + "★".repeat(n) + "</option>").join("")}</select>
 <strong id="summary"></strong><button id="toggle">Pick</button></div>
 <label>Feedback for this photo<textarea rows="2" id="notes" maxlength="500" placeholder="Retouching or crop requests"></textarea></label>
 <p id="info" role="status"></p></dialog>
 <script>(${proofViewer.toString()})(${payload},${Proofs.validate.toString()})<\/script></body></html>`;
}
