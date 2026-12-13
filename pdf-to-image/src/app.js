import { mountWorkspace } from "./workspace.js";
import { sourcePreview } from "./preview.js";
import { pageNumbers, renderPage } from "./engine.js";
import "./branding.js";
/*!
 * PhotoZone Graphy Open Source — PDF to Image, website controller v2
 * Copyright (c) 2026 PhotoZone Graphy. SPDX-License-Identifier: MIT
 */
(() => {
    "use strict";
    const base = new URL("../", import.meta.url);
    const root = document.querySelector(".pdf-workspace");
    mountWorkspace(root.querySelector(".work"));
    const hosted = root.hasAttribute("data-hosted");
    const $ = (id) => root.querySelector("#" + id);
    const presetKey = hosted ? "pzg-presets" : "pzg-pdf-to-image-presets";
    const options = () => ({
        rotation: +$("rotation").value,
        edge: $("sizing").value === "edge" ? +$("edge").value : 0,
        transparent: $("transparent").checked,
    });
    const preview = sourcePreview(root, options);
    let active,
        opening = false,
        signedIn = null;
    const el = (tag, text) => {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const SIX_HOURS = 21600000,
        PAGE_SIZE = 24;
    const formats = { jpeg: "jpg", png: "png", webp: "webp" };
    const files = [],
        rows = [],
        selected = new Set(),
        memory = new Map();
    let current = 0,
        locked = true,
        stopping = false,
        db,
        zipLoader,
        previewId,
        previewURL;
    let thumbURLs = [],
        proofGeneration = 0,
        cacheAvailable = false;
    const say = (text) => {
        $("status").textContent = text;
    };
    function download(blob, name) {
        const url = URL.createObjectURL(blob),
            a = el("a");
        a.href = url;
        a.target = "_self";
        a.download = name;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    function stem(name) {
        return (
            name
                .replace(/\.[^.]*$/, "")
                .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
                .replace(/^[. ]+|[. ]+$/g, "")
                .slice(0, 100) || "page"
        );
    }
    function bytes(n) {
        return n < 1048576 ? Math.ceil(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB";
    }
    function controls() {
        const png = $("format").value === "png";
        const pixels = $("sizing").value === "edge";
        $("edgeField").hidden = $("edge").disabled = !pixels;
        $("dpiField").hidden = $("dpi").disabled = pixels;
        $("rangeField").hidden = $("range").disabled = $("subset").value !== "custom";
        $("qualityField").hidden = png;
        $("alpha").hidden = $("format").value === "jpeg";
        $("slider").value = $("quality").value;
        $("pickMore").hidden = !files.length;
        $("pickMore").disabled = locked || opening || files.length >= 5;
        $("pick").disabled = $("reset").disabled = locked || opening;
        for (const btn of root.querySelectorAll("#queue button")) btn.disabled = locked || opening;
        for (const btn of root.querySelectorAll("[data-format]")) {
            btn.setAttribute("aria-pressed", String(btn.dataset.format === $("format").value));
        }
        preview.dimensions();
        $("settings").disabled = locked;
        $("convert").disabled = locked || opening || !files.length;
        $("zip").disabled = locked || !selected.size;
        if (hosted) $("cloud").disabled = locked || !selected.size;
        $("clear").disabled = locked || !rows.length;
        $("remember").disabled = !cacheAvailable;
        $("quality").disabled = $("format").value === "png";
    }
    async function openCache() {
        db = await new Promise((resolve, reject) => {
            const r = indexedDB.open(hosted ? "pzg-pdf2img-results-v2" : "pzg-pdf-to-image-local-v1", 1);
            r.onupgradeneeded = () => {
                r.result.createObjectStore("meta", { keyPath: "id" });
                r.result.createObjectStore("images");
            };
            r.onsuccess = () => resolve(r.result);
            r.onerror = () => reject(r.error);
        });
        db.onversionchange = () => {
            db.close();
            db = null;
            cacheAvailable = false;
            controls();
        };
    }
    function transaction(mode, action) {
        return new Promise((resolve, reject) => {
            const tx = db.transaction(["meta", "images"], mode);
            const r = action(tx.objectStore("meta"), tx.objectStore("images"));
            tx.oncomplete = () => resolve(r?.result);
            tx.onerror = tx.onabort = () => reject(tx.error || Error("Storage unavailable."));
        });
    }
    function erase(ids) {
        if (!db || !ids.length) return Promise.resolve();
        return transaction("readwrite", (meta, images) => {
            for (const id of ids) {
                meta.delete(id);
                images.delete(id);
            }
        });
    }
    async function getBlob(row) {
        if (row.until && row.until <= Date.now())
            throw Error("This cached image has expired. Convert the page again.");
        const blob = memory.get(row.id) || (await transaction("readonly", (_, images) => images.get(row.id)));
        if (!blob) throw Error("This cached image has expired or was cleared. Convert the page again.");
        return blob;
    }
    async function restore() {
        await openCache();
        const saved = await transaction("readonly", (meta) => meta.getAll());
        const now = Date.now();
        await erase(saved.filter((r) => r.until <= now).map((r) => r.id));
        rows.push(
            ...saved.filter((r) => r.until > now).sort((a, b) => a.created - b.created || a.page - b.page),
        );
        cacheAvailable = true;
        if (rows.length) say("Restored " + rows.length + " cached images.");
    }
    async function expire() {
        const expired = rows.filter((r) => r.until && r.until <= Date.now());
        if (!expired.length) return;
        await erase(expired.map((r) => r.id));
        for (const r of expired) {
            const i = rows.indexOf(r);
            if (i >= 0) rows.splice(i, 1);
            selected.delete(r.id);
            if (previewId === r.id) $("proof").close();
        }
        paint();
    }
    function matching() {
        const term = $("search").value.trim().toLowerCase();
        const data = rows.filter(
            (r) => !term || (r.name + " " + r.source + " page " + r.page).toLowerCase().includes(term),
        );
        if ($("sort").value === "name")
            data.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        if ($("sort").value === "size") data.sort((a, b) => b.size - a.size);
        return data;
    }
    function selection() {
        $("selected").textContent =
            selected.size +
            " selected · " +
            bytes(rows.reduce((sum, row) => sum + (selected.has(row.id) ? row.size : 0), 0));
        controls();
    }
    function paint() {
        for (const url of thumbURLs) URL.revokeObjectURL(url);
        thumbURLs = [];
        const filtered = matching(),
            pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
        current = Math.min(current, pages - 1);
        $("count").textContent = rows.length + " " + (rows.length === 1 ? "page" : "pages");
        root.querySelector(".results").hidden = !rows.length;
        $("library").hidden = !rows.length;
        const frag = document.createDocumentFragment();
        for (const row of filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)) {
            const card = el("article");
            card.className = "card";
            const thumb = el("button");
            thumb.className = "thumb";
            thumb.setAttribute("aria-label", "Preview " + row.name);
            const img = el("img"),
                url = URL.createObjectURL(row.thumb);
            thumbURLs.push(url);
            img.src = url;
            img.alt = "";
            img.loading = "lazy";
            thumb.append(img);
            thumb.onclick = () => showProof(row);
            const label = el("label"),
                box = el("input"),
                name = el("span", row.name);
            name.title = row.name;
            box.type = "checkbox";
            box.checked = selected.has(row.id);
            box.onchange = () => {
                if (box.checked) selected.add(row.id);
                else selected.delete(row.id);
                selection();
            };
            label.append(box, name);
            const save = el("button", "Download");
            save.onclick = async () => {
                try {
                    download(await getBlob(row), row.name);
                } catch (e) {
                    say(e.message);
                }
            };
            card.append(thumb, label, el("small", row.w + " × " + row.h + " · " + bytes(row.size)), save);
            frag.append(card);
        }
        $("cards").replaceChildren(frag);
        $("prev").disabled = current === 0;
        $("next").disabled = current >= pages - 1;
        const jump = $("jump");
        if (jump) {
            $("jumpLabel").hidden = pages < 2;
            if (jump.options.length !== pages) {
                jump.replaceChildren(
                    ...Array.from({ length: pages }, (_, i) => new Option(String(i + 1), String(i))),
                );
            }
            jump.value = String(current);
        }
        $("pageNo").textContent = filtered.length
            ? "Page " + (current + 1) + " of " + pages + " · " + filtered.length + " images"
            : "No matching images";
        selection();
    }
    async function showProof(row) {
        const token = ++proofGeneration;
        try {
            const blob = await getBlob(row);
            if (token !== proofGeneration) return;
            if (previewURL) URL.revokeObjectURL(previewURL);
            previewURL = URL.createObjectURL(blob);
            previewId = row.id;
            $("proofName").textContent = row.name;
            $("proofImage").src = previewURL;
            if (!$("proof").open) $("proof").showModal();
            const data = matching(),
                i = data.indexOf(row);
            $("backProof").disabled = i <= 0;
            $("forwardProof").disabled = i >= data.length - 1;
        } catch (e) {
            say(e.message);
        }
    }
    $("proof").onclose = () => {
        proofGeneration++;
        URL.revokeObjectURL(previewURL);
        previewURL = null;
        previewId = null;
        $("proofImage").removeAttribute("src");
    };
    $("zoom").onclick = () => {
        const actual = $("proofImage").classList.toggle("actual");
        $("zoom").textContent = actual ? "Fit image" : "Actual pixels";
    };
    $("close").onclick = () => $("proof").close();
    for (const [id, step] of [
        ["backProof", -1],
        ["forwardProof", 1],
    ])
        $(id).onclick = () => {
            const data = matching(),
                i = data.findIndex((r) => r.id === previewId);
            if (data[i + step]) showProof(data[i + step]);
        };
    if ($("jump"))
        $("jump").onchange = () => {
            current = Number($("jump").value);
            paint();
        };
    $("prev").onclick = () => {
        current--;
        paint();
    };
    $("next").onclick = () => {
        current++;
        paint();
    };
    $("search").oninput = $("sort").onchange = () => {
        current = 0;
        paint();
    };
    $("select").onclick = () => {
        for (const r of matching()) selected.add(r.id);
        paint();
    };
    $("none").onclick = () => {
        selected.clear();
        paint();
    };
    for (const id of ["list", "grid"])
        $(id).onclick = () => {
            const list = id === "list";
            $("cards").classList.toggle("as-list", list);
            $("list").setAttribute("aria-pressed", String(list));
            $("grid").setAttribute("aria-pressed", String(!list));
        };
    $("clear").onclick = () => {
        $("confirm").returnValue = "cancel";
        $("confirm").showModal();
    };
    $("confirm").onclose = async () => {
        if ($("confirm").returnValue !== "clear") return;
        locked = true;
        controls();
        try {
            await erase(rows.filter((r) => r.until).map((r) => r.id));
            rows.length = 0;
            memory.clear();
            selected.clear();
            $("saveStatus").textContent = "";
            say("Results and their browser copies cleared.");
        } catch (e) {
            say("Could not clear browser storage: " + e.message);
        } finally {
            locked = false;
            paint();
        }
    };
    document.addEventListener("keydown", (event) => {
        if (!$("proof").open) return;
        if (event.key === "ArrowLeft") $("backProof").click();
        if (event.key === "ArrowRight") $("forwardProof").click();
    });
    async function renderQueue(file, prompt = true) {
        active = file;
        $("queue").replaceChildren(
            ...files.map((item, index) => {
                const li = el("li");
                const choose = el("button", item.name + " · " + bytes(item.size));
                choose.setAttribute("aria-pressed", String(item === active));
                choose.onclick = () => renderQueue(item);
                const remove = el("button", "×");
                remove.setAttribute("aria-label", "Remove " + item.name);
                remove.onclick = () => {
                    files.splice(index, 1);
                    renderQueue(item === active ? files[0] : active);
                    say("");
                };
                li.append(choose, remove);
                return li;
            }),
        );
        $("fileCount").textContent = files.length;
        $("welcome").hidden = !!files.length;
        $("sources").hidden = !files.length;
        opening = true;
        controls();
        try {
            await preview.show(active, 1, prompt);
        } finally {
            opening = false;
            controls();
        }
    }
    function add(input) {
        if (locked || opening) return;
        let skipped = 0;
        for (const file of input) {
            if (
                files.length >= 5 ||
                file.size > 100 * 1024 * 1024 ||
                (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf")
            ) {
                skipped++;
                continue;
            }
            files.push(file);
        }
        renderQueue(active || files[0]);
        say(skipped ? skipped + " skipped. Choose up to five PDFs of 100 MB each." : "");
    }
    $("pickMore").onclick = $("pick").onclick = () => $("files").click();
    $("files").onchange = () => {
        add($("files").files);
        $("files").value = "";
    };
    for (const event of ["dragover", "dragleave", "drop"])
        $("drop").addEventListener(event, (e) => {
            e.preventDefault();
            $("drop").classList.toggle("over", event === "dragover");
            if (event === "drop") add(e.dataTransfer.files);
        });
    for (const btn of root.querySelectorAll("[data-format]")) {
        btn.onclick = () => {
            $("format").value = btn.dataset.format;
            controls();
        };
    }
    $("sizing").onchange = $("subset").onchange = $("format").onchange = controls;
    $("dpi").oninput = $("edge").oninput = preview.dimensions;
    $("slider").oninput = () => {
        $("quality").value = $("slider").value;
    };
    $("quality").oninput = () => {
        $("slider").value = $("quality").value;
    };
    $("reset").onclick = () => {
        for (const input of $("settings").querySelectorAll("input,select")) {
            if (input.tagName === "SELECT") input.selectedIndex = 0;
            else if (input.type === "checkbox") input.checked = false;
            else input.value = input.defaultValue;
        }
        controls();
        if (active) preview.show(active, +$("page").value, false);
    };
    function valid() {
        return ["dpi", "edge", "quality", "range"].every((id) => $(id).reportValidity());
    }
    const builtins = {
        Screen: { dpi: 96, jpg: 80, format: "jpeg" },
        Print: { dpi: 300, jpg: 95, format: "jpeg" },
        Thumbnail: { dpi: 72, jpg: 70, format: "jpeg" },
        Lossless: { dpi: 300, jpg: 100, format: "png" },
    };
    let custom = Object.create(null);
    try {
        Object.assign(custom, JSON.parse(localStorage.getItem(presetKey) || "{}"));
    } catch {}
    function presetMenu() {
        $("preset").replaceChildren(new Option("Choose a preset", ""));
        for (const [kind, group] of [
            ["default", builtins],
            ["custom", custom],
        ])
            for (const name of Object.keys(group)) $("preset").add(new Option(name, kind + ":" + name));
    }
    function persistPresets() {
        try {
            localStorage.setItem(presetKey, JSON.stringify(custom));
        } catch {
            say("This browser could not save the preset.");
        }
        presetMenu();
    }
    $("preset").onchange = () => {
        const val = $("preset").value;
        if (!val) return;
        const idx = val.indexOf(":");
        const p = (val.startsWith("custom:") ? custom : builtins)[val.slice(idx + 1)];
        $("dpi").value = p.dpi;
        $("quality").value = p.jpg;
        $("format").value = p.format;
        $("rotation").value = p.rotation || 0;
        $("sizing").value = p.edge ? "edge" : "dpi";
        $("edge").value = p.edge || 1920;
        $("transparent").checked = !!p.transparent;
        $("digits").value = p.digits || 1;
        $("reverse").checked = !!p.reverse;
        controls();
        if (active) preview.show(active, +$("page").value, false);
    };
    $("storePreset").onclick = () => {
        const name = $("presetName").value.trim();
        if (!name) {
            say("Enter a preset name first.");
            return;
        }
        if (!valid()) return;
        custom[name] = {
            ...options(),
            digits: $("digits").value,
            reverse: $("reverse").checked,
            dpi: $("dpi").disabled ? 144 : +$("dpi").value,
            jpg: $("quality").disabled ? 100 : +$("quality").value,
            format: $("format").value,
        };
        persistPresets();
        $("preset").value = "custom:" + name;
    };
    $("deletePreset").onclick = () => {
        const v = $("preset").value;
        if (!v.startsWith("custom:")) {
            say("Choose a saved custom preset first.");
            return;
        }
        delete custom[v.slice(7)];
        persistPresets();
    };
    $("cancel").onclick = () => {
        stopping = true;
        $("cancel").disabled = true;
    };
    $("convert").onclick = async () => {
        if (locked || !files.length) return;
        if (opening || !valid()) return;
        if ($("subset").value === "custom") {
            try {
                pageNumbers($("range").value, 1);
            } catch (error) {
                say(error.message);
                return;
            }
        }
        $("search").value = "";
        $("saveStatus").textContent = "";
        selected.clear();
        current = Math.floor(rows.length / PAGE_SIZE);
        preview.release();
        $("sources").querySelector(".pager").hidden = true;
        $("previewMessage").textContent = "Rendering pages…";
        locked = true;
        stopping = false;
        controls();
        $("cancel").hidden = false;
        $("cancel").disabled = false;
        $("progress").hidden = false;
        const dpi = $("dpi").disabled ? 144 : +$("dpi").value,
            fmt = $("format").value,
            range = $("subset").value === "custom" ? $("range").value : "",
            quality = fmt === "png" ? 1 : +$("quality").value / 100,
            batchId = crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-");
        let done = 0,
            skippedPages = 0,
            cache = $("remember").checked && cacheAvailable,
            cacheFailed = false;
        const problems = [];
        try {
            for (const [i, file] of files.entries()) {
                if (stopping) break;
                let doc;
                try {
                    doc = await preview.open(file);
                    const subset = $("subset").value;
                    const pages = pageNumbers(range, doc.numPages).filter((n) => {
                        if (subset === "odd") return n % 2 === 1;
                        if (subset === "even") return n % 2 === 0;
                        return true;
                    });
                    if ($("reverse").checked) pages.reverse();
                    if (!pages.length) throw Error("No matching pages.");
                    $("progress").max = pages.length;
                    $("progress").value = 0;
                    for (const n of pages) {
                        if (stopping) break;
                        say(
                            "PDF " +
                                (i + 1) +
                                " of " +
                                files.length +
                                " · " +
                                file.name +
                                " · page " +
                                n +
                                " of " +
                                doc.numPages,
                        );
                        let image;
                        try {
                            image = await renderPage(await doc.getPage(n), dpi, fmt, quality, options());
                        } catch (error) {
                            skippedPages++;
                            if (problems.length < 5)
                                problems.push(file.name + " page " + n + ": " + error.message);
                            $("progress").value++;
                            continue;
                        }
                        const { blob, thumb, w, h } = image;
                        const created = Date.now(),
                            prefix = $("prefix").value.trim();
                        const row = {
                            id: batchId + "-" + done,
                            name:
                                (prefix
                                    ? stem(prefix) + (files.length > 1 ? "-" + (i + 1) : "")
                                    : stem(file.name)) +
                                "_page" +
                                String(n).padStart(+$("digits").value, "0") +
                                "." +
                                formats[fmt],
                            page: n,
                            source: file.name,
                            w,
                            h,
                            created,
                            until: cache ? created + SIX_HOURS : 0,
                            size: blob.size,
                            thumb,
                        };
                        if (cache) {
                            try {
                                await transaction("readwrite", (meta, images) => {
                                    meta.put(row);
                                    images.put(blob, row.id);
                                });
                            } catch {
                                row.until = 0;
                                cache = false;
                                cacheFailed = true;
                                $("remember").checked = false;
                            }
                        }
                        if (!row.until) memory.set(row.id, blob);
                        rows.push(row);
                        selected.add(row.id);
                        done++;
                        $("progress").value++;
                        if (done === 1 || done % PAGE_SIZE === 0) paint();
                    }
                } catch (e) {
                    problems.push(file.name + ": " + e.message);
                } finally {
                    if (doc) await doc.destroy();
                }
            }
            say(
                (stopping ? "Stopped. " : "") +
                    done +
                    (done === 1 ? " image ready. " : " images ready. ") +
                    (skippedPages ? skippedPages + " skipped. " : "") +
                    problems.join(" ") +
                    (cacheFailed
                        ? " Browser storage filled; remaining pages are available only in this tab."
                        : ""),
            );
        } catch (e) {
            say("Conversion failed: " + e.message);
        } finally {
            locked = false;
            $("cancel").hidden = $("progress").hidden = true;
            $("sources").querySelector(".pager").hidden = false;
            paint();
            if (done) {
                $("saveStatus").textContent = $("status").textContent;
                root.querySelector(".results").scrollIntoView({ block: "start" });
            }
            renderQueue(active, false);
        }
    };
    async function loadZip() {
        if (!zipLoader)
            zipLoader = new Promise((resolve, reject) => {
                const script = el("script");
                script.src = new URL("vendor/jszip/jszip.min.js", base);
                script.onload = () => resolve(window.JSZip);
                script.onerror = () => {
                    zipLoader = null;
                    script.remove();
                    reject(Error("ZIP library could not load."));
                };
                document.head.append(script);
            });
        return zipLoader;
    }
    async function account() {
        if (!hosted) return;
        try {
            const response = await fetch("/auth/status.php", {
                credentials: "same-origin",
                cache: "no-store",
            });
            if (!response.ok) throw Error();
            const data = await response.json();
            signedIn = typeof data.loggedIn === "boolean" ? data.loggedIn : null;
        } catch {
            signedIn = null;
        }
        $("guest").hidden = signedIn !== false;
        $("cloud").hidden = signedIn !== true;
    }
    async function exportSelected(mode) {
        if (locked) return;
        const subset = rows.filter((r) => selected.has(r.id));
        if (!subset.length) return;
        locked = true;
        controls();
        const report = (text) => {
            $("saveStatus").textContent = text;
        };
        try {
            if (mode === "zip") {
                const Zip = await loadZip(),
                    zip = new Zip();
                if (subset.reduce((n, r) => n + r.size, 0) > 256 * 1024 * 1024)
                    throw Error("Selection exceeds 256 MB. Download smaller ZIPs.");
                for (const [i, r] of subset.entries()) {
                    report("Packing " + (i + 1) + " of " + subset.length + "…");
                    zip.file(
                        String(i + 1).padStart(3, "0") + "-" + r.name,
                        await (await getBlob(r)).arrayBuffer(),
                    );
                }
                download(
                    await zip.generateAsync({ type: "blob", compression: "STORE" }),
                    "converted-pages.zip",
                );
                report("ZIP prepared with " + subset.length + " images.");
            } else {
                await account();
                if (!signedIn) throw Error("Sign in to PhotoZone Cloud and try again.");
                if (!window.PZCCloudSave?.save)
                    throw Error("Cloud is unavailable. Your local downloads are still available.");
                const payload = [];
                for (const r of subset) payload.push({ name: r.name, blob: await getBlob(r) });
                report("Sending " + payload.length + " selected images to Cloud…");
                await window.PZCCloudSave.save(payload, { folder: "Tools/PDF to Image" });
                report("See the Cloud notification for the save result.");
            }
        } catch (e) {
            report(e.message);
        } finally {
            locked = false;
            controls();
        }
    }
    $("zip").onclick = () => exportSelected("zip");
    if (hosted) $("cloud").onclick = () => exportSelected("cloud");
    presetMenu();
    controls();
    account();
    restore()
        .catch(() => say("Browser storage is unavailable. You can still convert and download."))
        .finally(() => {
            locked = false;
            paint();
        });
    const clean = () => {
        if (!locked) expire().catch(() => say("Could not clean expired browser storage."));
    };
    setInterval(clean, 30000);
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
            clean();
            account();
        }
    });
})();
