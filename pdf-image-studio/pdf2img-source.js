/*!
 * PhotoZone Graphy Open Source — PDF to Image, website controller v2
 * Copyright (c) 2026 PhotoZone Graphy. SPDX-License-Identifier: MIT
 */
(() => {
    "use strict";
    const base = new URL(".", document.currentScript.src);
    const $ = id => document.getElementById(id);
    const el = (tag, text) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; return node; };
    const SIX_HOURS = 21600000, PAGE_SIZE = 24;
    const formats = { jpeg: "jpg", png: "png", webp: "webp" };
    const files = [], rows = [], selected = new Set(), memory = new Map();
    let current = 0, locked = true, stopping = false, db, renderer, zipLoader, previewId, previewURL;
    let thumbURLs = [], proofGeneration = 0, cacheAvailable = false, signedIn = null;
    const say = text => { $("status").textContent = text; };
    function download(blob, name) {
        const url = URL.createObjectURL(blob), a = el("a"); a.href = url; a.target = "_self"; a.download = name;
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    function stem(name) { return name.replace(/\.[^.]*$/, "").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/^[. ]+|[. ]+$/g, "").slice(0, 100) || "page"; }
    function bytes(n) { return n < 1048576 ? Math.ceil(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB"; }
    function controls() {
        $("settings").disabled = locked; $("convert").disabled = locked || !files.length;
        $("zip").disabled = $("cloud").disabled = locked || !selected.size; $("clear").disabled = locked || !rows.length;
        $("remember").disabled = !cacheAvailable; $("quality").disabled = $("format").value === "png";
    }
    async function openCache() {
        db = await new Promise((resolve, reject) => {
            const r = indexedDB.open("pzg-pdf2img-results-v2", 1);
            r.onupgradeneeded = () => { r.result.createObjectStore("meta", { keyPath: "id" }); r.result.createObjectStore("images"); };
            r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
        });
        db.onversionchange = () => { db.close(); db = null; cacheAvailable = false; controls(); };
    }
    function transaction(mode, action) {
        return new Promise((resolve, reject) => {
            const tx = db.transaction(["meta", "images"], mode);
            const r = action(tx.objectStore("meta"), tx.objectStore("images"));
            tx.oncomplete = () => resolve(r?.result); tx.onerror = tx.onabort = () => reject(tx.error || Error("Storage unavailable."));
        });
    }
    function erase(ids) {
        if (!db || !ids.length) return Promise.resolve();
        return transaction("readwrite", (meta, images) => { for (const id of ids) { meta.delete(id); images.delete(id); } });
    }
    async function getBlob(row) {
        if (row.until && row.until <= Date.now()) throw Error("This cached image has expired. Convert the page again.");
        const blob = memory.get(row.id) || await transaction("readonly", (_, images) => images.get(row.id));
        if (!blob) throw Error("This cached image has expired or was cleared. Convert the page again.");
        return blob;
    }
    async function restore() {
        await openCache();
        const saved = await transaction("readonly", meta => meta.getAll());
        const now = Date.now();
        await erase(saved.filter(r => r.until <= now).map(r => r.id));
        rows.push(...saved.filter(r => r.until > now).sort((a, b) => a.created - b.created || a.page - b.page));
        cacheAvailable = true;
        if (rows.length) say("Restored " + rows.length + " cached images.");
    }
    async function expire() {
        const expired = rows.filter(r => r.until && r.until <= Date.now());
        if (!expired.length) return;
        await erase(expired.map(r => r.id));
        for (const r of expired) { const i = rows.indexOf(r); if (i >= 0) rows.splice(i, 1); selected.delete(r.id); if (previewId === r.id) $("proof").close(); }
        paint();
    }
    function matching() {
        const term = $("search").value.trim().toLowerCase();
        const data = rows.filter(r => !term || (r.name + " " + r.source + " page " + r.page).toLowerCase().includes(term));
        if ($("sort").value === "name") data.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        if ($("sort").value === "size") data.sort((a, b) => b.size - a.size);
        return data;
    }
    function selection() { $("selected").textContent = selected.size + " selected"; controls(); }
    function paint() {
        for (const url of thumbURLs) URL.revokeObjectURL(url); thumbURLs = [];
        const filtered = matching(), pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
        current = Math.min(current, pages - 1);
        $("count").textContent = rows.length + " " + (rows.length === 1 ? "page" : "pages");
        $("empty").hidden = !!rows.length; $("library").hidden = !rows.length;
        const frag = document.createDocumentFragment();
        for (const row of filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)) {
            const card = el("article"); card.className = "card";
            const thumb = el("button"); thumb.className = "thumb"; thumb.setAttribute("aria-label", "Preview " + row.name);
            const img = el("img"), url = URL.createObjectURL(row.thumb); thumbURLs.push(url); img.src = url; img.alt = ""; img.loading = "lazy"; thumb.append(img);
            thumb.onclick = () => showProof(row);
            const label = el("label"), box = el("input"), name = el("span", row.name);
            name.title = row.name; box.type = "checkbox"; box.checked = selected.has(row.id);
            box.onchange = () => { if (box.checked) selected.add(row.id); else selected.delete(row.id); selection(); };
            label.append(box, name);
            const save = el("button", "Download"); save.onclick = async () => { try { download(await getBlob(row), row.name); } catch (e) { say(e.message); } };
            card.append(thumb, label, el("small", row.w + " × " + row.h + " · " + bytes(row.size)), save); frag.append(card);
        }
        $("cards").replaceChildren(frag);
        $("prev").disabled = current === 0; $("next").disabled = current >= pages - 1;
        const jump = $("jump");
        if (jump) {
            $("jumpLabel").hidden = pages < 2;
            if (jump.options.length !== pages) {
                jump.replaceChildren(...Array.from({ length: pages }, (_, i) => new Option(String(i + 1), String(i))));
            }
            jump.value = String(current);
        }
        $("pageNo").textContent = filtered.length ? "Page " + (current + 1) + " of " + pages + " · " + filtered.length + " images" : "No matching images";
        selection();
    }
    async function showProof(row) {
        const token = ++proofGeneration;
        try {
            const blob = await getBlob(row); if (token !== proofGeneration) return;
            if (previewURL) URL.revokeObjectURL(previewURL);
            previewURL = URL.createObjectURL(blob); previewId = row.id;
            $("proofName").textContent = row.name; $("proofImage").src = previewURL;
            if (!$("proof").open) $("proof").showModal();
            const data = matching(), i = data.indexOf(row); $("backProof").disabled = i <= 0; $("forwardProof").disabled = i >= data.length - 1;
        } catch (e) { say(e.message); }
    }
    $("proof").onclose = () => { proofGeneration++; URL.revokeObjectURL(previewURL); previewURL = null; previewId = null; $("proofImage").removeAttribute("src"); };
    $("close").onclick = () => $("proof").close();
    for (const [id, step] of [["backProof", -1], ["forwardProof", 1]]) $(id).onclick = () => { const data = matching(), i = data.findIndex(r => r.id === previewId); if (data[i + step]) showProof(data[i + step]); };
    if ($("jump")) $("jump").onchange = () => { current = Number($("jump").value); paint(); };
    $("prev").onclick = () => { current--; paint(); }; $("next").onclick = () => { current++; paint(); };
    $("search").oninput = $("sort").onchange = () => { current = 0; paint(); };
    $("select").onclick = () => { for (const r of matching()) selected.add(r.id); paint(); }; $("none").onclick = () => { selected.clear(); paint(); };
    for (const id of ["list", "grid"]) $(id).onclick = () => { const list = id === "list"; $("cards").classList.toggle("as-list", list); $("list").setAttribute("aria-pressed", String(list)); $("grid").setAttribute("aria-pressed", String(!list)); };
    $("clear").onclick = () => { $("confirm").returnValue = "cancel"; $("confirm").showModal(); };
    $("confirm").onclose = async () => {
        if ($("confirm").returnValue !== "clear") return; locked = true; controls();
        try { await erase(rows.filter(r => r.until).map(r => r.id)); rows.length = 0; memory.clear(); selected.clear(); $("saveStatus").textContent = ""; say("Results and their browser copies cleared."); }
        catch (e) { say("Could not clear browser storage: " + e.message); } finally { locked = false; paint(); }
    };
    document.addEventListener("keydown", event => {
        if (!$("proof").open) return;
        if (event.key === "ArrowLeft") $("backProof").click();
        if (event.key === "ArrowRight") $("forwardProof").click();
    });
    function renderQueue() {
        $("queue").replaceChildren(...files.map((file, i) => { const li = el("li"), btn = el("button", "Remove"); btn.setAttribute("aria-label", "Remove " + file.name); btn.onclick = () => { files.splice(i, 1); renderQueue(); }; li.append(el("span", file.name + " · " + bytes(file.size)), btn); return li; })); controls();
    }
    function add(input) {
        if (locked) return;
        let skipped = 0;
        for (const file of input) { if (files.length >= 5 || file.size > 100 * 1024 * 1024 || (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf")) { skipped++; continue; } files.push(file); }
        renderQueue(); say(files.length + " PDF(s) ready." + (skipped ? " Skipped " + skipped + " file(s). Check type, size and queue limit." : ""));
    }
    $("pick").onclick = () => $("files").click(); $("files").onchange = () => { add($("files").files); $("files").value = ""; };
    for (const event of ["dragover", "dragleave", "drop"]) $("drop").addEventListener(event, e => { e.preventDefault(); $("drop").classList.toggle("over", event === "dragover"); if (event === "drop") add(e.dataTransfer.files); });
    $("format").onchange = controls;
    const builtins = { "Screen": { dpi: 96, jpg: 80, format: "jpeg" }, "Print": { dpi: 300, jpg: 95, format: "jpeg" }, "Thumbnail": { dpi: 72, jpg: 70, format: "jpeg" }, "Lossless": { dpi: 300, jpg: 100, format: "png" } };
    let custom = Object.create(null);
    try { Object.assign(custom, JSON.parse(localStorage.getItem("pzg-presets") || "{}")); } catch { }
    function presetMenu() {
        $("preset").replaceChildren(new Option("Choose a preset", ""));
        for (const [kind, group] of [["default", builtins], ["custom", custom]]) for (const name of Object.keys(group)) $("preset").add(new Option(name, kind + ":" + name));
    }
    function persistPresets() { try { localStorage.setItem("pzg-presets", JSON.stringify(custom)); } catch { say("This browser could not save the preset."); } presetMenu(); }
    $("preset").onchange = () => { const val = $("preset").value; if (!val) return; const idx = val.indexOf(":"); const p = (val.startsWith("custom:") ? custom : builtins)[val.slice(idx + 1)]; $("dpi").value = p.dpi; $("quality").value = p.jpg; $("format").value = p.format; controls(); };
    $("storePreset").onclick = () => { const name = $("presetName").value.trim(); if (!name) { say("Enter a preset name first."); return; } if (!$("dpi").reportValidity() || !$("quality").reportValidity()) return; custom[name] = { dpi: +$("dpi").value, jpg: +$("quality").value, format: $("format").value }; persistPresets(); $("preset").value = "custom:" + name; };
    $("deletePreset").onclick = () => { const v = $("preset").value; if (!v.startsWith("custom:")) { say("Choose a saved custom preset first."); return; } delete custom[v.slice(7)]; persistPresets(); };
    function pageNumbers(input, total) {
        if (!input.trim()) return Array.from({ length: total }, (_, i) => i + 1);
        const pages = new Set();
        for (const part of input.replace(/[–—]/g, "-").split(",")) {
            const m = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
            if (!m || +m[1] < 1 || +(m[2] || m[1]) < +m[1]) throw Error("Use page numbers or ranges such as 1–4, 8.");
            for (let p = +m[1]; p <= Math.min(total, +(m[2] || m[1])); p++)pages.add(p);
        }
        return [...pages];
    }
    function toBlob(canvas, mime, quality) { return new Promise((resolve, reject) => canvas.toBlob(b => b && b.type === mime ? resolve(b) : reject(Error("This image format is unavailable in your browser.")), mime, quality)); }
    async function renderPage(page, dpi, format, quality) {
        const vp = page.getViewport({ scale: dpi / 72 }), w = Math.ceil(vp.width), h = Math.ceil(vp.height);
        if (w * h > 32000000 || Math.max(w, h) > 16384) throw Error("Page exceeds the image-size limit. Reduce DPI.");
        const canvas = el("canvas"), small = el("canvas");
        try {
            canvas.width = w; canvas.height = h;
            await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp, background: "white" }).promise;
            const blob = await toBlob(canvas, "image/" + format, quality);
            const scale = Math.min(1, 240 / Math.max(w, h)); small.width = Math.max(1, Math.round(w * scale)); small.height = Math.max(1, Math.round(h * scale));
            small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
            return { blob, thumb: await toBlob(small, "image/jpeg", .65), w, h };
        } finally { canvas.width = small.width = 0; page.cleanup(); }
    }
    async function pdfLibrary() {
        if (!renderer) { renderer = await import(new URL("vendor/pdfjs/pdf.min.mjs", base)); renderer.GlobalWorkerOptions.workerSrc = new URL("vendor/pdfjs/pdf.worker.min.mjs", base).href; }
        return renderer;
    }
    $("cancel").onclick = () => { stopping = true; $("cancel").disabled = true; };
    $("convert").onclick = async () => {
        if (locked || !files.length) return;
        if (!$("dpi").reportValidity() || !$("quality").reportValidity() || !+$("dpi").value || !+$("quality").value) { say("Enter a valid resolution and quality."); return; }
        locked = true; stopping = false; controls(); $("cancel").hidden = false; $("cancel").disabled = false; $("progress").hidden = false;
        const dpi = +$("dpi").value, fmt = $("format").value, range = $("range").value, quality = +$("quality").value / 100, batchId = crypto.randomUUID();
        let done = 0, cache = $("remember").checked && cacheAvailable, cacheFailed = false;
        const problems = [];
        try {
            const lib = await pdfLibrary();
            for (const [i, file] of files.entries()) {
                if (stopping) break;
                let task;
                try {
                    task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, cMapPacked: true, cMapUrl: new URL("vendor/pdfjs/cmaps/", base).href, standardFontDataUrl: new URL("vendor/pdfjs/standard_fonts/", base).href, wasmUrl: new URL("vendor/pdfjs/wasm/", base).href });
                    const doc = await task.promise, pages = pageNumbers(range, doc.numPages);
                    if (!pages.length) throw Error("No matching pages.");
                    $("progress").max = pages.length; $("progress").value = 0;
                    for (const n of pages) {
                        if (stopping) break;
                        say("PDF " + (i + 1) + " of " + files.length + " · " + file.name + " · page " + n + " of " + doc.numPages);
                        const { blob, thumb, w, h } = await renderPage(await doc.getPage(n), dpi, fmt, quality);
                        const created = Date.now(), prefix = $("prefix").value.trim();
                        const row = { id: batchId + "-" + done, name: (prefix ? stem(prefix) + (files.length > 1 ? "-" + (i + 1) : "") : stem(file.name)) + "_page" + n + "." + formats[fmt], page: n, source: file.name, w, h, created, until: cache ? created + SIX_HOURS : 0, size: blob.size, thumb };
                        if (cache) { try { await transaction("readwrite", (meta, images) => { meta.put(row); images.put(blob, row.id); }); } catch { row.until = 0; cache = false; cacheFailed = true; $("remember").checked = false; } }
                        if (!row.until) memory.set(row.id, blob);
                        rows.push(row); done++; $("progress").value++;
                        if (done === 1 || done % PAGE_SIZE === 0) paint();
                    }
                } catch (e) { problems.push(file.name + ": " + e.message); } finally { if (task) await task.destroy(); }
            }
            say((stopping ? "Stopped. " : "") + done + " images ready. " + problems.join(" ") + (cacheFailed ? " Browser storage filled; remaining pages are available only in this tab." : ""));
        } catch (e) { say("Conversion failed: " + e.message); } finally { locked = false; $("cancel").hidden = $("progress").hidden = true; paint(); }
    };
    async function loadZip() {
        if (!zipLoader) zipLoader = new Promise((resolve, reject) => { const script = el("script"); script.src = new URL("vendor/jszip/jszip.min.js", base); script.onload = () => resolve(window.JSZip); script.onerror = () => { zipLoader = null; script.remove(); reject(Error("ZIP library could not load.")); }; document.head.append(script); });
        return zipLoader;
    }
    async function account() {
        try { const response = await fetch("/auth/status.php", { credentials: "same-origin", cache: "no-store" }); if (!response.ok) throw Error(); const data = await response.json(); signedIn = typeof data.loggedIn === "boolean" ? data.loggedIn : null; } catch { signedIn = null; }
        $("guest").hidden = signedIn !== false; $("cloud").hidden = signedIn !== true;
    }
    async function exportSelected(mode) {
        if (locked) return;
        const subset = rows.filter(r => selected.has(r.id)); if (!subset.length) return;
        locked = true; controls(); const report = text => { $("saveStatus").textContent = text; };
        try {
            if (mode === "zip") {
                const Zip = await loadZip(), zip = new Zip();
                if (subset.reduce((n, r) => n + r.size, 0) > 256 * 1024 * 1024) throw Error("Selection exceeds 256 MB. Download smaller ZIPs.");
                for (const [i, r] of subset.entries()) { report("Packing " + (i + 1) + " of " + subset.length + "…"); zip.file(String(i + 1).padStart(3, "0") + "-" + r.name, await (await getBlob(r)).arrayBuffer()); }
                download(await zip.generateAsync({ type: "blob", compression: "STORE" }), "converted-pages.zip"); report("ZIP prepared with " + subset.length + " images.");
            } else {
                await account(); if (!signedIn) throw Error("Sign in to PhotoZone Cloud and try again.");
                if (!window.PZCCloudSave?.save) throw Error("Cloud is unavailable. Your local downloads are still available.");
                const payload = []; for (const r of subset) payload.push({ name: r.name, blob: await getBlob(r) });
                report("Sending " + payload.length + " selected images to Cloud…");
                await window.PZCCloudSave.save(payload, { folder: "Tools/PDF to Image" }); report("See the Cloud notification for the save result.");
            }
        } catch (e) { report(e.message); } finally { locked = false; controls(); }
    }
    $("zip").onclick = () => exportSelected("zip"); $("cloud").onclick = () => exportSelected("cloud");
    presetMenu(); controls(); account();
    restore().catch(() => say("Browser storage is unavailable. You can still convert and download.")).finally(() => { locked = false; paint(); });
    const clean = () => { if (!locked) expire().catch(() => say("Could not clean expired browser storage.")); };
    setInterval(clean, 30000); document.addEventListener("visibilitychange", () => { if (!document.hidden) { clean(); account(); } });
})();
