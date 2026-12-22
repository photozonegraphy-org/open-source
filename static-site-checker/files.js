"use strict";
const SiteFiles = (() => {
  const maxFiles = 2500,
    maxSource = 1500000,
    maxTotal = 16000000;
  function checkCount(n) {
    if (n > maxFiles) throw Error("Choose a published folder with at most 2,500 files.");
  }
  const skip = (p) => /(^|\/)(?:__MACOSX|\.git|node_modules|\.DS_Store|Thumbs\.db)(\/|$)/i.test(p);
  function safe(p) {
    if (
      p.length > 1024 ||
      p.startsWith("/") ||
      /[\x00-\x1f\\]/.test(p) ||
      p.split("/").some((part) => !part || part === "." || part === "..")
    )
      throw Error("Invalid path. Use ordinary relative file names.");
  }
  function unpack(entry, size) {
    return new Promise((resolve, reject) => {
      let n = 0;
      const stream = entry.internalStream("uint8array"),
        result = new Uint8Array(size);
      stream
        .on("data", (chunk) => {
          if (n + chunk.length > size) {
            stream.pause();
            reject(Error("ZIP size mismatch."));
            return;
          }
          result.set(chunk, n);
          n += chunk.length;
        })
        .on("error", reject)
        .on("end", () => {
          if (n !== size) reject(Error("Incomplete ZIP entry."));
          else resolve(result);
        })
        .resume();
    });
  }
  async function read(input, progress) {
    checkCount(input.length);
    let entries = [],
      isZip = false;
    if (input.length === 1 && /\.zip$/i.test(input[0].file.name)) {
      isZip = true;
      const archive = input[0].file;
      if (archive.size > 64000000) throw Error("Choose a ZIP under 64 MB or use Open folder.");
      if (!window.JSZip) throw Error("ZIP reader unavailable. Use Open folder.");
      const zip = await JSZip.loadAsync(archive);
      for (const entry of Object.values(zip.files)) {
        if (entry.dir || skip(entry.name)) continue;
        if (
          entry.unsafeOriginalName &&
          entry.unsafeOriginalName !== entry.name &&
          entry.unsafeOriginalName !== "./" + entry.name
        )
          throw Error("Please recreate the ZIP using relative paths.");
        const size = entry._data?.uncompressedSize ?? (entry._data instanceof Promise ? 0 : NaN);
        if (!Number.isSafeInteger(size) || size < 0) throw Error("Unsupported ZIP entry size.");
        entries.push({ path: entry.name, size, load: () => unpack(entry, size) });
      }
    } else
      entries = input
        .filter(({ path }) => !skip(path))
        .map(({ file, path }) => ({ path, size: file.size, load: () => file.arrayBuffer() }));
    checkCount(entries.length);
    if (!entries.length) throw Error("No website files found.");
    let total = 0;
    for (const f of entries) {
      safe(f.path);
      if (SiteCheck.html(f.path) || SiteCheck.css(f.path)) {
        total += f.size;
        if (f.size > maxSource || total > maxTotal)
          throw Error("Use up to 1.5 MB per HTML or CSS file and 16 MB of source in total.");
      }
    }
    // Keep nested paths intact unless the ZIP has an enclosing project folder.
    const first = entries[0].path.split("/")[0] + "/";
    const prefix =
      isZip &&
      entries.every((e) => e.path.startsWith(first)) &&
      entries.some((e) => /^index\.html?$/i.test(e.path.slice(first.length)))
        ? first
        : "";
    const files = [];
    for (const { path, size, load } of entries) {
      if (files.length % 25 === 0) await progress(files.length + 1, entries.length);
      const item = { path: path.slice(prefix.length), size };
      if (SiteCheck.html(path) || SiteCheck.css(path)) {
        try {
          item.text = new TextDecoder("utf-8", { fatal: true }).decode(await load());
        } catch {
          throw Error("Cannot read " + path + ". Check the archive and use UTF-8 source files.");
        }
      }
      files.push(item);
    }
    return { files, prefix };
  }
  async function dropped(data) {
    const entries = Array.from(data.items || [])
      .map((x) => x.webkitGetAsEntry?.())
      .filter(Boolean);
    if (!entries.some((e) => e.isDirectory)) return Array.from(data.files, (file) => ({ file, path: file.name }));
    const list = [];
    async function visit(entry, prefix) {
      if (skip(entry.name)) return;
      if (entry.isFile) {
        const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
        list.push({ file, path: prefix + file.name });
        checkCount(list.length);
      } else {
        const reader = entry.createReader();
        while (true) {
          const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
          if (!batch.length) break;
          for (const child of batch)
            await visit(child, prefix + (entry === entries[0] && entries.length === 1 ? "" : entry.name + "/"));
        }
      }
    }
    for (const e of entries) await visit(e, "");
    return list;
  }
  return { read, dropped };
})();
