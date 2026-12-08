const { api, Settings } = PZX, $ = (i) => document.getElementById(i);
const F = ["images", "imageQuality", "imageMaxEdge", "fonts", "mask", "redact", "exclude", "hideFixed", "pseudo"];
const say = (t) => { $("msg").textContent = t; setTimeout(() => ($("msg").textContent = ""), 2500); };
async function load() {
  const c = await Settings.get("capture");
  for (const k of F) typeof c[k] === "boolean" ? ($(k).checked = c[k]) : ($(k).value = c[k]);
}
$("save").onclick = async () => {
  const c = {};
  for (const k of F) c[k] = typeof Settings.DEFAULTS.capture[k] === "boolean" ? $(k).checked : typeof Settings.DEFAULTS.capture[k] === "number" ? +$(k).value : $(k).value.trim();
  await Settings.set("capture", c);
  say("Saved");
};
$("reset").onclick = async () => { await Settings.reset(); await load(); say("Everything was reset"); };
async function perm() {
  const ok = await api.permissions.contains({ origins: ["<all_urls>"] });
  $("permState").textContent = ok ? "Allowed" : "Not allowed";
  $("perm").textContent = ok ? "Remove access" : "Allow all websites";
  $("perm").dataset.on = ok ? "1" : "";
}
$("perm").onclick = async () => {
  if ($("perm").dataset.on) await api.permissions.remove({ origins: ["<all_urls>"] });
  else await api.permissions.request({ origins: ["<all_urls>"] });
  perm();
};
api.commands.getAll().then((all) => {
  $("keys").innerHTML = all.filter((c) => !c.name.startsWith("_")).map((c) => "<b>" + (c.description || c.name) + "</b>: <kbd>" + (c.shortcut || "not set") + "</kbd>").join("<br>");
});
load();
perm();
