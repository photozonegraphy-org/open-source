"use strict";
const BackupCheck = (() => {
  const block = 16 * 1024 * 1024,
    limit = 20000,
    maxManifest = 32 * 1024 * 1024,
    version = "photozone-backup-v1";
  const labels = {
    match: "Matched",
    moved: "Moved / renamed",
    changed: "Changed",
    missing: "Missing",
    extra: "Extra",
    error: "Unreadable",
    empty: "Empty",
    source: "Indexed",
  };
  const types = {
    RAW: "3fr arw cr2 cr3 crw dng erf fff iiq kdc mef mos mrw nef nrw orf pef raf raw rw2 rwl sr2 srf srw x3f",
    Photo: "jpg jpeg png webp avif heic heif tif tiff bmp gif jxl hif psd psb",
    Video: "mp4 mov mpg mpeg mts m2ts mxf avi mkv webm r3d braw crm",
    Sidecar: "xmp aae dop pp3 thm cos",
  };
  const extensions = new Map(
    Object.entries(types).flatMap(([type, list]) => list.split(" ").map((ext) => [ext, type])),
  );
  function kind(path) {
    return extensions.get(path.split(".").pop().toLowerCase()) || "Other";
  }
  function paths(entries) {
    if (!entries.length || entries.length > limit) throw Error("Choose 1 to 20,000 files per side.");
    const seen = new Set();
    for (const { path } of entries) {
      if (
        typeof path !== "string" ||
        path.length > 4096 ||
        /[\0\r\n]/.test(path) ||
        path.split("/").some((x) => !x || x === "." || x === "..")
      )
        throw Error("Invalid relative filename. Choose a different folder.");
      if (seen.has(path)) throw Error("Repeated path. Choose the parent folder to keep subfolders distinct.");
      seen.add(path);
    }
  }
  function list(files) {
    const entries = Array.from(files, (file) => ({
      file,
      path: file.webkitRelativePath?.replace(/^[^/]+\//, "") || file.name,
      size: file.size,
    }));
    paths(entries);
    return entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  }
  async function scan(entries, signal, progress) {
    if (!globalThis.crypto?.subtle)
      throw Error("Open the verifier over HTTPS or localhost to enable file checks.");
    const results = [];
    for (const { file, path, size } of entries) {
      signal.throwIfAborted();
      const parts = [];
      let error = false;
      for (let pos = 0; pos < size; pos += block) {
        signal.throwIfAborted();
        const length = Math.min(size - pos, block);
        try {
          const bytes = await file.slice(pos, pos + length).arrayBuffer();
          if (bytes.byteLength !== length) throw Error("Short read");
          const digest = await crypto.subtle.digest("SHA-256", bytes);
          parts.push(Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join(""));
        } catch {
          signal.throwIfAborted();
          error = true;
          progress(size - pos, path);
          break;
        }
        progress(length, path);
      }
      results.push({ path, size, parts: error ? [] : parts, error });
    }
    signal.throwIfAborted();
    return results;
  }
  function parse(raw) {
    const obj = JSON.parse(raw);
    if (obj?.version !== version || obj.chunkBytes !== block || !Array.isArray(obj.files))
      throw Error("Choose a PhotoZone backup manifest.");
    paths(obj.files);
    return obj.files.map(({ path, size, parts }) => {
      if (
        !Number.isSafeInteger(size) ||
        size < 0 ||
        !Array.isArray(parts) ||
        parts.length !== Math.ceil(size / block) ||
        parts.some((p) => typeof p !== "string" || !/^[a-f0-9]{64}$/.test(p))
      )
        throw Error("Incomplete or invalid manifest entry.");
      return { path, size, parts };
    });
  }
  function serialize(entries) {
    if (entries.some((x) => x.error)) throw Error("Recheck unreadable originals before saving a manifest.");
    const data = JSON.stringify({
      version,
      chunkBytes: block,
      files: entries.map(({ path, size, parts }) => ({ path, size, parts })),
    });
    if (new Blob([data]).size > maxManifest)
      throw Error("Manifest exceeds 32 MiB. Check smaller groups of files.");
    return data;
  }
  function signatures(entries) {
    const freq = new Map();
    for (const e of entries) {
      if (e.error || !e.size) continue;
      e.key = e.size + "-" + e.parts.join("");
      freq.set(e.key, (freq.get(e.key) || 0) + 1);
    }
    for (const e of entries) e.copies = freq.get(e.key) || 0;
  }
  function compare(originals, backup) {
    signatures(originals);
    if (!backup)
      return originals.map((a) => ({ a, status: a.error ? "error" : a.size ? "source" : "empty" }));
    signatures(backup);
    const byPath = new Map(backup.map((b) => [b.path, b])),
      byContent = new Map(),
      matched = new Map();
    function pair(a, b) {
      matched.set(a, b);
      byPath.delete(b.path);
    }
    // Reserve exact matches before assigning one remaining copy to each renamed file.
    for (const a of originals) {
      const b = byPath.get(a.path);
      if (a.key && a.key === b?.key) pair(a, b);
    }
    for (const b of byPath.values()) {
      if (!b.key) continue;
      if (!byContent.has(b.key)) byContent.set(b.key, []);
      byContent.get(b.key).push(b);
    }
    for (const a of originals) {
      if (matched.has(a)) continue;
      const b = byContent.get(a.key)?.pop();
      if (b) pair(a, b);
    }
    const rows = originals.map((a) => {
      const b = matched.get(a) || byPath.get(a.path);
      if (b) byPath.delete(b.path);
      const status =
        a.error || b?.error
          ? "error"
          : !a.size || b?.size === 0
            ? "empty"
            : !b
              ? "missing"
              : a.key !== b.key
                ? "changed"
                : a.path === b.path
                  ? "match"
                  : "moved";
      return { a, b, status };
    });
    for (const b of byPath.values()) rows.push({ b, status: b.error ? "error" : b.size ? "extra" : "empty" });
    return rows;
  }
  function csv(rows) {
    const cell = (s) => {
      const value = String(s ?? "");
      return '"' + (/^\s*[=+@-]/.test(value) ? "'" : "") + value.replaceAll('"', '""') + '"';
    };
    return (
      "\uFEFFStatus,Original path,Backup path,Original bytes,Backup bytes,Original copies,Backup copies\r\n" +
      rows
        .map(({ a, b, status }) =>
          [labels[status], a?.path, b?.path, a?.size, b?.size, a?.copies, b?.copies].map(cell).join(","),
        )
        .join("\r\n") +
      "\r\n"
    );
  }
  return { list, scan, parse, serialize, compare, csv, labels, kind, block, maxManifest };
})();
if (typeof module !== "undefined") module.exports = BackupCheck;
