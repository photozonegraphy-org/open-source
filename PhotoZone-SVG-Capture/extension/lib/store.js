/* Small shared helpers: browser API shim, settings and the capture store (IndexedDB, extension origin). */
(function (g) {
  const api = g.browser || g.chrome;
  const DEFAULTS = {
    capture: { images: "original", imageQuality: 0.86, imageMaxEdge: 2400, fonts: "embed", mask: "values", hideFixed: false, exclude: "", redact: "[data-private],[data-sensitive]", pseudo: true },
    studio: { format: "png", scale: 2, width: "", quality: 0.92, maxSize: "", maxUnit: "KB", dpi: 0, background: "auto", bgColor: "#ffffff", frame: "none", title: "", padding: 0, radius: 0, shadow: false, bgStyle: "transparent", colorA: "#e8eef7", colorB: "#f5f1ea", angle: 135, canvas: "auto", canvasWidth: 1200, canvasHeight: 630, filename: "{site}-{date}", minify: true },
  };
  const Settings = {
    DEFAULTS,
    async get(key) {
      const r = await api.storage.local.get(key);
      return Object.assign({}, DEFAULTS[key], r[key] || {});
    },
    async set(key, value) {
      await api.storage.local.set({ [key]: value });
    },
    async reset() {
      await api.storage.local.remove(["capture", "studio"]);
    },
  };
  const DB = "pzsc", STORE = "captures";
  const open = () =>
    new Promise((ok, no) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction(STORE, mode), res = fn(t.objectStore(STORE));
      t.oncomplete = () => (db.close(), ok(res && res.result));
      t.onerror = () => (db.close(), no(t.error));
    });
  };
  const Store = {
    async add(rec) {
      rec.created = Date.now();
      const id = await tx("readwrite", (s) => s.add(rec));
      const all = await tx("readonly", (s) => s.getAllKeys());
      const old = all.sort((a, b) => a - b).slice(0, Math.max(0, all.length - 6));
      if (old.length) await tx("readwrite", (s) => old.forEach((k) => s.delete(k)));
      return id;
    },
    get: (id) => tx("readonly", (s) => s.get(id)),
    remove: (id) => tx("readwrite", (s) => s.delete(id)),
    async clear() {
      await tx("readwrite", (s) => s.clear());
    },
  };
  g.PZX = { api, Settings, Store };
})(typeof self !== "undefined" ? self : window);
