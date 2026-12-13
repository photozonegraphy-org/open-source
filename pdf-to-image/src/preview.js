import { openPdf, pageGeometry } from "./engine.js";

export function sourcePreview(root, settings) {
    const find = (id) => root.querySelector("#" + id);
    const canvas = find("pagePreview");
    const message = find("previewMessage");
    const pageInput = find("page");
    let pdf,
        source,
        task,
        page,
        generation = 0;
    const passwords = new WeakMap();

    async function open(file, prompt = true) {
        try {
            return await openPdf(file, passwords.get(file));
        } catch (error) {
            if (error.name !== "PasswordException") throw error;
            if (!prompt) throw Error("Select the document to unlock it.");
            const dialog = find("unlock");
            find("passwordHint").textContent =
                file.name + (error.code === 2 ? " — Incorrect password. Try again." : "");
            dialog.returnValue = "cancel";
            dialog.showModal();
            find("password").focus();
            await new Promise((resolve) => dialog.addEventListener("close", resolve, { once: true }));
            const password = find("password").value;
            find("password").value = "";
            if (dialog.returnValue !== "unlock" || !password) throw Error("Password required.");
            passwords.set(file, password);
            return open(file);
        }
    }
    find("skip").onclick = () => find("unlock").close("cancel");

    function dimensions() {
        const output = find("dimensions");
        if (!page) {
            output.textContent = "";
            return;
        }
        try {
            const { w, h } = pageGeometry(page, +find("dpi").value, settings());
            output.textContent = w + " × " + h + " px";
        } catch (error) {
            output.textContent = error.message;
        }
    }
    function release() {
        generation++;
        task?.cancel();
        task = null;
        pdf?.destroy().catch(() => {});
        pdf = source = page = null;
        canvas.width = 0;
        canvas.hidden = true;
        dimensions();
    }
    async function show(file, number = 1, prompt = true) {
        if (file !== source) release();
        if (!file) return;
        const token = ++generation;
        task?.cancel();
        canvas.hidden = true;
        message.textContent = "Opening page…";
        pageInput.disabled = find("before").disabled = find("after").disabled = true;
        try {
            if (!pdf) {
                const doc = await open(file, prompt);
                if (generation !== token) {
                    await doc.destroy();
                    return;
                }
                pdf = doc;
                source = file;
            }
            const n = Math.max(1, Math.min(pdf.numPages, Math.trunc(number) || 1));
            const next = await pdf.getPage(n);
            if (generation !== token) return;
            page = next;
            pageInput.max = find("total").textContent = pdf.numPages;
            pageInput.value = n;
            dimensions();
            const rotation = (page.rotate + settings().rotation) % 360;
            const unit = page.getViewport({ scale: 1, rotation });
            const viewport = page.getViewport({ scale: 1024 / Math.max(unit.width, unit.height), rotation });
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            task = page.render({ canvasContext: canvas.getContext("2d"), viewport });
            await task.promise;
            if (generation !== token) return;
            page.cleanup();
            message.textContent = "";
            canvas.hidden = false;
            pageInput.disabled = false;
            find("before").disabled = n === 1;
            find("after").disabled = n === pdf.numPages;
        } catch (error) {
            if (generation === token) message.textContent = error.message;
        }
    }
    pageInput.onchange = () => show(source, +pageInput.value);
    find("before").onclick = () => show(source, +pageInput.value - 1);
    find("after").onclick = () => show(source, +pageInput.value + 1);
    find("rotation").onchange = () => show(source, +pageInput.value);
    return { show, release, open, dimensions };
}
