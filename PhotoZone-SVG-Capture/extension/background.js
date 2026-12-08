/* Service worker (Chrome) or background script (Firefox). Starts captures, fetches blocked resources and opens the studio. */
if (typeof importScripts === "function") importScripts("lib/store.js");
const { api, Settings, Store } = PZX;
const MODES = { "capture-viewport": "viewport", "capture-page": "page", "capture-element": "element", "capture-region": "region" };
const BLOCKED = /^(chrome|chrome-extension|edge|about|moz-extension|view-source|devtools|file):|^https:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com|addons\.mozilla\.org)/i;

async function run(mode, tabId) {
  try {
    const tab = tabId ? await api.tabs.get(tabId) : (await api.tabs.query({ active: true, currentWindow: true }))[0];
    if (!tab || !tab.url || BLOCKED.test(tab.url)) return notify(tab, "Browsers do not allow extensions on this page. Open a normal website and try again.");
    const settings = await Settings.get("capture");
    await api.scripting.executeScript({ target: { tabId: tab.id }, files: ["lib/svg-capture.js", "content.js"] });
    await api.tabs.sendMessage(tab.id, { type: "pzsc:start", mode, settings });
  } catch (e) {
    console.error(e);
  }
}
async function notify(tab, text) {
  try {
    if (tab && tab.id) await api.scripting.executeScript({ target: { tabId: tab.id }, func: (t) => alert(t), args: [text] });
  } catch (e) {}
}
async function openStudio(id) {
  await api.tabs.create({ url: api.runtime.getURL("studio.html?id=" + id) });
}

api.commands.onCommand.addListener((c) => MODES[c] && run(MODES[c]));

api.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || typeof msg.type !== "string" || !msg.type.startsWith("pzsc:")) return;
  if (msg.type === "pzsc:run") {
    run(msg.mode, msg.tabId);
    reply({ ok: true });
  } else if (msg.type === "pzsc:result") {
    Store.add({ svg: msg.svg, width: msg.width, height: msg.height, warnings: msg.warnings, stats: msg.stats, title: msg.title, url: msg.url, site: msg.site, mode: msg.mode })
      .then(openStudio)
      .then(() => reply({ ok: true }))
      .catch((e) => reply({ ok: false, error: String(e) }));
    return true;
  } else if (msg.type === "pzsc:fetch") {
    fetch(msg.url, { credentials: "omit", referrerPolicy: "no-referrer", cache: "force-cache" })
      .then(async (r) => {
        if (!r.ok) throw new Error("HTTP " + r.status);
        const b = await r.blob();
        if (b.size > 40e6) throw new Error("Too large");
        const bytes = new Uint8Array(await b.arrayBuffer());
        let s = "";
        for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
        reply({ dataURL: "data:" + (b.type || "application/octet-stream") + ";base64," + btoa(s) });
      })
      .catch(() => reply(null));
    return true;
  }
});

api.runtime.onInstalled.addListener((d) => {
  if (d.reason === "install") api.tabs.create({ url: api.runtime.getURL("guide.html") });
});
