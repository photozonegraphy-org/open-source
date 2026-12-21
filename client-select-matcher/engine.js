"use strict";
const SelectMatch = (() => {
  const kinds = {
    raw: "3fr arw cr2 cr3 crw dng erf fff iiq kdc mef mos mrw nef nrw orf pef raf raw rw2 rwl sr2 srf srw x3f",
    image: "jpg jpeg jpe png webp heic heif avif tif tiff gif bmp jxl hif psd psb",
    side: "xmp aae dop pp3 thm cos",
  };
  const ext = new Map(Object.entries(kinds).flatMap(([k, v]) => v.split(" ").map((x) => [x, k])));
  const limit = 250 * 1024 * 1024;
  const key = (s) => s.normalize("NFC").toUpperCase();
  const leaf = (path) => path.split(/[\\/]/).pop();
  function split(file) {
    const dot = file.lastIndexOf(".");
    if (dot <= 0) return null;
    const kind = ext.get(file.slice(dot + 1).toLowerCase());
    if (!kind) return null;
    let stem = file.slice(0, dot);
    const extra = stem.lastIndexOf(".");
    if (
      kind === "side" &&
      extra > 0 &&
      ["raw", "image"].includes(ext.get(stem.slice(extra + 1).toLowerCase()))
    )
      stem = stem.slice(0, extra);
    return { stem, kind, extension: file.slice(stem.length + 1) };
  }
  const stem = (s) => split(leaf(s))?.stem || leaf(s);
  function rows(text, delimiter) {
    const records = [];
    let record = [],
      field = "",
      quoted = false;
    for (let i = 0; i <= text.length; i++) {
      const ch = text[i];
      if (quoted && ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"' && (quoted || !field.trim())) quoted = !quoted;
      else if (!quoted && (i === text.length || ch === "\n" || delimiter.includes(ch))) {
        record.push(field.trim());
        field = "";
        if (i === text.length || ch === "\n") {
          if (record.some(Boolean)) records.push(record);
          record = [];
        }
      } else field += ch;
    }
    if (quoted) throw Error("Check the quotation marks in the list.");
    return records;
  }
  function parse(input) {
    if (input.length > 500000) throw Error("Keep the selection list under 500,000 characters.");
    const text = input.replace(/\r\n?/g, "\n").trim();
    if (!text) return [];
    const head = text.split("\n", 1)[0];
    const delimiter = head.includes("\t") ? "\t" : head.includes(";") && !head.includes(",") ? ";" : ",";
    const lines = rows(text, delimiter);
    if (!lines.length) return [];
    const labels = lines[0].map((v) => v.toLowerCase().replace(/[\s_-]/g, ""));
    const col = labels.findIndex((n) =>
      ["originalfilename", "filename", "photo", "image", "file", "name", "original"].includes(n),
    );
    const get = (...a) => labels.findIndex((n) => a.includes(n));
    const pick = get("selected", "pick", "picked", "favorite", "favourite"),
      note = get("feedback", "comment", "note", "notes"),
      rating = get("rating", "stars");
    if (col === -1)
      return rows(text, ",;\t")
        .flat()
        .filter(Boolean)
        .map((name) => ({ name }));
    const list = [];
    for (const line of lines.slice(1)) {
      if (pick >= 0) {
        const flag = line[pick] || "";
        if (/^(no|0|false|unpicked|rejected|n|)$/i.test(flag)) continue;
        if (!/^(yes|true|1|pick|picked|selected|x|y)$/i.test(flag))
          throw Error("Check Selected values. Use Yes or No.");
      }
      if (!line[col]) throw Error("A selected row is missing its filename.");
      const value = line[col];
      list.push({
        name: labels[col] === "originalfilename" ? value.replace(/^'(?=[=+@-])/, "") : value,
        note: line[note] || "",
        rating: line[rating] || "",
      });
    }
    return list;
  }
  function proof(input) {
    const json = JSON.parse(input);
    if (
      json?.version !== "photozone-proofs-v1" ||
      !Array.isArray(json.photos) ||
      json.photos.length > 100 ||
      !json.photos.length
    )
      throw Error("Choose a PhotoZone proof gallery shortlist.");
    const ids = new Set();
    for (const p of json.photos) {
      if (
        typeof p?.id !== "string" ||
        !/^[a-f0-9]{64}$/.test(p.id) ||
        ids.has(p.id) ||
        !Number.isInteger(p.rating) ||
        p.rating < 0 ||
        p.rating > 5 ||
        typeof p.note !== "string" ||
        p.note.length > 500 ||
        typeof p.pick !== "boolean"
      )
        throw Error("Invalid shortlist entry.");
      ids.add(p.id);
    }
    return json.photos
      .filter((p) => p.pick)
      .map((p, i) => ({ name: "Pick " + (i + 1), id: p.id, note: p.note, rating: p.rating }));
  }
  function number(value) {
    return value.match(/\d+(?!.*\d)/)?.[0].replace(/^0+(?=\d)/, "") || "";
  }
  function add(map, k, value) {
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(value);
  }
  function index(files) {
    const groups = new Map(),
      numbered = new Map(),
      names = new Map(),
      ids = new Map();
    for (const f of files) {
      const id = JSON.stringify([f.batch, f.dir, key(f.stem)]);
      if (!groups.has(id)) groups.set(id, { id, stem: f.stem, dir: f.dir, batch: f.batch, items: [] });
      const group = groups.get(id);
      group.items.push(f);
      if (f.hash) add(ids, f.hash, group);
    }
    for (const g of groups.values()) {
      if (!g.items.some((f) => f.kind !== "side")) continue;
      add(names, key(g.stem), g);
      const num = number(g.stem);
      if (num) add(numbered, num, g);
    }
    return { numbered, names, ids };
  }
  function match(db, picks, opts = {}, choices = new Map(), limitBytes = limit) {
    if (picks.length > 1000) throw Error("Split this list into batches of up to 1,000 picks.");
    const { prefix = "", suffix = "", numbers = false, kind = "all", side = true } = opts;
    const assigned = new Set(),
      results = [],
      archives = [];
    let bytes = 0,
      part = 1,
      order = 0;
    const eligible = new Map();
    function assets(g) {
      if (!eligible.has(g)) {
        const items = g.items.filter((f) => (f.kind === "side" ? side : kind === "all" || f.kind === kind));
        eligible.set(g, items.some((f) => f.kind !== "side") ? items : []);
      }
      return eligible.get(g);
    }
    const byName = new Map();
    function candidates(k, groups) {
      if (!byName.has(k))
        byName.set(
          k,
          groups.filter((g) => assets(g).length),
        );
      return byName.get(k);
    }
    for (const [i, pick] of picks.entries()) {
      let query = stem(pick.name);
      if (prefix && key(query).startsWith(key(prefix))) query = query.slice(prefix.length);
      if (suffix && key(query).endsWith(key(suffix))) query = query.slice(0, -suffix.length);
      let reason = "Filename",
        groups = [],
        hashMissing = false;
      if (pick.id) {
        const verified = db.ids.get(pick.id) || [];
        hashMissing = !verified.length;
        reason = "Fingerprint";
        groups = [...new Set(verified)].filter((g) => assets(g).length);
        if (!groups.length && verified.length) {
          groups = [...new Set(verified.flatMap((g) => db.names.get(key(g.stem)) || []))].filter(
            (g) => assets(g).length,
          );
          reason = "Proof → stem";
        }
        if (verified.length) query = verified[0].stem;
      } else {
        const exact = db.names.get(key(query)) || [];
        groups = candidates("s" + key(query), exact);
        if (!exact.length && numbers && /^\d+$/.test(query)) {
          reason = "Frame number";
          groups = candidates("n" + number(query), db.numbered.get(number(query)) || []);
        }
      }
      const chosen = choices.get(i);
      const group = groups.length === 1 ? groups[0] : chosen ? groups.find((g) => g.id === chosen) : null;
      const row = {
        pick,
        groups,
        group,
        query,
        reason,
        files: [],
        status: hashMissing
          ? "Unverified"
          : !groups.length
            ? "Missing"
            : !group
              ? "Choose"
              : assigned.has(group.id)
                ? "Repeat"
                : "Ready",
      };
      results.push(row);
      if (row.status !== "Ready") continue;
      assigned.add(group.id);
      order++;
      const items = assets(group),
        sum = items.reduce((n, f) => n + f.file.size, 0);
      if (bytes && bytes + sum > limitBytes) {
        bytes = 0;
        part++;
      }
      const used = new Set();
      for (const item of items) {
        const file = item.file;
        if (bytes && bytes + file.size > limitBytes) {
          part++;
          bytes = 0;
        }
        bytes += file.size;
        let base =
          item.stem
            .normalize("NFC")
            .replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]+/g, "_")
            .replace(/^[ .]+|[ .]+$/g, "") || "Photo";
        if (/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:[ .]|$)/i.test(base)) base = "_" + base;
        if (base.length > 210) base = Array.from(base).slice(0, 54).join("");
        let name = base + "." + item.extension,
          n = 1;
        while (used.has(key(name))) name = base + "-" + ++n + "." + item.extension;
        used.add(key(name));
        const out = { item, part, path: String(order).padStart(4, "0") + "/" + name };
        row.files.push(out);
        if (!archives[part - 1]) archives.push({ bytes: 0, files: [] });
        archives[part - 1].files.push(out);
        archives[part - 1].bytes += file.size;
      }
    }
    return { results, archives, sets: order };
  }
  function csv(results) {
    const quote = (v) =>
      '"' + (/^\s*[=+@-]/.test(String(v)) ? "'" : "") + String(v).replaceAll('"', '""') + '"';
    const lines = ["Request,Status,Method,Rating,Feedback,Source batch,Source path,ZIP part,Output path"];
    for (const row of results) {
      for (const f of row.files.length ? row.files : [null]) {
        lines.push(
          [
            row.pick.id || row.pick.name,
            row.status,
            row.reason,
            row.pick.rating || "",
            row.pick.note || "",
            f?.item.batch || "",
            f?.item.path || "",
            f?.part || "",
            f?.path || "",
          ]
            .map(quote)
            .join(","),
        );
      }
    }
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  }
  return { limit, split, parse, proof, index, match, csv };
})();
if (typeof module !== "undefined") module.exports = SelectMatch;
