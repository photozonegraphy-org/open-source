/*! PhotoZone Graphy | MIT */
const base = new URL("../", import.meta.url);
let renderer;
export function pageNumbers(input, total) {
    if (!Number.isSafeInteger(total) || total < 1)
        throw new RangeError("Expected a positive PDF page count.");
    if (!input.trim()) return Array.from({ length: total }, (_, i) => i + 1);
    const pages = new Set();
    for (const part of input.replace(/[–—]/g, "-").split(",")) {
        const m = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
        if (!m || +m[1] < 1 || +(m[2] || m[1]) < +m[1])
            throw Error("Use page numbers or ranges such as 1–4, 8.");
        for (let p = +m[1]; p <= Math.min(total, +(m[2] || m[1])); p++) pages.add(p);
    }
    return [...pages];
}
function toBlob(canvas, mime, quality) {
    return new Promise((resolve, reject) =>
        canvas.toBlob(
            (b) =>
                b && b.type === mime
                    ? resolve(b)
                    : reject(Error("This image format is unavailable in your browser.")),
            mime,
            quality,
        ),
    );
}
export function pageGeometry(page, dpi, { rotation = 0, edge = 0 } = {}) {
    if (![0, 90, 180, 270].includes(rotation) || !Number.isInteger(edge) || edge < 0 || edge > 16384) {
        throw new RangeError("Check rotation and longest edge (1–16,384 px).");
    }
    if (!edge && (!Number.isFinite(dpi) || dpi < 72 || dpi > 300)) {
        throw new RangeError("Enter 72–300 DPI.");
    }
    const angle = ((page.rotate ?? 0) + rotation) % 360;
    const unit = page.getViewport({ scale: 1, rotation: angle });
    const scale = edge ? edge / Math.max(unit.width, unit.height) : dpi / 72;
    const vp = page.getViewport({ scale, rotation: angle });
    const round = edge ? Math.round : Math.ceil;
    const w = Math.max(1, round(vp.width)),
        h = Math.max(1, round(vp.height));
    if (!Number.isFinite(w * h) || w * h > 32000000 || Math.max(w, h) > 16384) {
        throw Error("Page exceeds 32 MP or 16,384 px. Reduce the resolution.");
    }
    return { vp, w, h };
}

export async function renderPage(page, dpi = 144, format = "png", quality = 0.85, options = {}) {
    if (
        !Number.isFinite(dpi) ||
        dpi < 72 ||
        dpi > 300 ||
        !["png", "jpeg", "webp"].includes(format) ||
        !Number.isFinite(quality) ||
        quality < 0 ||
        quality > 1
    )
        throw new RangeError("Invalid image export settings.");
    const { vp, w, h } = pageGeometry(page, dpi, options);
    const canvas = document.createElement("canvas"),
        small = document.createElement("canvas");
    try {
        canvas.width = w;
        canvas.height = h;
        await page.render({
            canvasContext: canvas.getContext("2d"),
            viewport: vp,
            background: options.transparent && format !== "jpeg" ? "rgba(0,0,0,0)" : "white",
        }).promise;
        const blob = await toBlob(canvas, "image/" + format, quality);
        const scale = Math.min(1, 240 / Math.max(w, h));
        small.width = Math.max(1, Math.round(w * scale));
        small.height = Math.max(1, Math.round(h * scale));
        small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
        return { blob, thumb: await toBlob(small, "image/jpeg", 0.65), w, h };
    } finally {
        canvas.width = small.width = 0;
        page.cleanup();
    }
}
async function pdfLibrary() {
    if (!renderer) {
        renderer = await import(new URL("vendor/pdfjs/pdf.min.mjs", base));
        renderer.GlobalWorkerOptions.workerSrc = new URL("vendor/pdfjs/pdf.worker.min.mjs", base).href;
    }
    return renderer;
}

export async function openPdf(file, password) {
    const lib = await pdfLibrary();
    const task = lib.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        password,
        isEvalSupported: false,
        cMapPacked: true,
        cMapUrl: new URL("vendor/pdfjs/cmaps/", base).href,
        standardFontDataUrl: new URL("vendor/pdfjs/standard_fonts/", base).href,
        wasmUrl: new URL("vendor/pdfjs/wasm/", base).href,
    });
    try {
        return await task.promise;
    } catch (error) {
        await task.destroy();
        throw error;
    }
}
