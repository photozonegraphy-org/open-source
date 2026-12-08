const { api } = PZX;
document.querySelectorAll("[data-mode]").forEach((b) =>
  b.addEventListener("click", async () => {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    await api.runtime.sendMessage({ type: "pzsc:run", mode: b.dataset.mode, tabId: tab && tab.id });
    window.close();
  })
);
document.getElementById("open").addEventListener("click", async () => {
  await api.tabs.create({ url: api.runtime.getURL("studio.html") });
  window.close();
});
api.commands.getAll().then((all) => {
  for (const c of all) {
    const el = document.getElementById("k-" + c.name.replace("capture-", ""));
    if (el && c.shortcut) el.textContent = c.shortcut.replace(/\+/g, " ");
    else if (el) el.remove();
  }
}).catch(() => {});
