let toastTm;
function toast(msg, type = 'ok') {
    const t = document.getElementById('toast'), i = document.getElementById('toastIcon'), m = document.getElementById('toastMsg');
    i.className = type === 'ok' ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-xmark';
    m.textContent = msg; t.className = 'toast ' + type + ' show';
    clearTimeout(toastTm); toastTm = setTimeout(() => t.classList.remove('show'), 3200);
}
function fmtBytes(b) { if (b < 1024) return b + ' B'; if (b < 1048576) return (b / 1024).toFixed(1) + ' KB'; return (b / 1048576).toFixed(2) + ' MB'; }

window.togglePanel = (header) => { header.parentElement.classList.toggle('open'); };

/* ==========================================================================
   State: one entry per image. `canvas` always holds the CURRENT edited
   pixels (post crop/rotate); `originalCanvas` is kept untouched so the
   editor's "Reset to Original" genuinely restores it.
   ========================================================================== */
let images = []; // { id, file, originalCanvas, canvas, rotation, name }
let nextId = 1;
let orientation = 'portrait';
let fnMode = 'default';

const uploadZone = document.getElementById('uploadZone');
const fileInput = document.getElementById('fileInput');
const workspace = document.getElementById('workspace');
const thumbGrid = document.getElementById('thumbGrid');

uploadZone.addEventListener('dragover', e => { e.preventDefault(); uploadZone.classList.add('dragover'); });
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('dragover'));
uploadZone.addEventListener('drop', e => { e.preventDefault(); uploadZone.classList.remove('dragover'); if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files); });
uploadZone.addEventListener('click', (e) => { if (e.target.id !== 'uzAddBtn' && !e.target.closest('#uzAddBtn')) fileInput.click(); });
document.getElementById('uzAddBtn').addEventListener('click', (e) => { e.stopPropagation(); fileInput.click(); });
fileInput.addEventListener('change', e => { if (e.target.files.length) handleFiles(e.target.files); e.target.value = ''; });

const SUPPORTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp'];

async function handleFiles(fileList) {
    const files = [...fileList].filter(f => SUPPORTED.includes(f.type) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name));
    const rejected = fileList.length - files.length;
    if (!files.length) { toast('No supported image files found.', 'err'); return; }
    if (rejected > 0) toast(`${rejected} unsupported file${rejected > 1 ? 's' : ''} skipped.`, 'err');

    for (const file of files) {
        try {
            const canvas = await fileToCanvas(file);
            images.push({
                id: nextId++, file, originalCanvas: canvas, canvas,
                rotation: 0, cropRect: null, name: file.name
            });
        } catch (e) { toast('Could not open ' + file.name + '. Try a smaller or different image.', 'err'); }
    }
    uploadZone.classList.add('has-file');
    document.getElementById('uzTitle').textContent = images.length + ' image' + (images.length > 1 ? 's' : '') + ' loaded';
    workspace.classList.add('active');
    renderThumbs();
    updateFnPreview();
    updateEstimate();
    document.getElementById('convertBtn').disabled = images.length === 0;
    document.getElementById('batchBtn').disabled = images.length === 0;
}

function fileToCanvas(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            if (img.naturalWidth * img.naturalHeight > 40000000) {
                URL.revokeObjectURL(url); reject(new Error('Image exceeds 40 megapixels.')); return;
            }
            const c = document.createElement('canvas');
            c.width = img.naturalWidth; c.height = img.naturalHeight;
            try { c.getContext('2d').drawImage(img, 0, 0); } catch (error) { URL.revokeObjectURL(url); reject(error); return; }
            URL.revokeObjectURL(url);
            resolve(c);
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not decode ' + file.name)); };
        img.src = url;
    });
}

/* -----------------------------
   Thumbnail grid + drag-to-reorder
----------------------------- */
let dragSrcIdx = null;

function renderThumbs() {
    thumbGrid.innerHTML = '';
    pageIndex = Math.min(pageIndex, Math.max(0, Math.ceil(images.length / 24) - 1));
    document.querySelector('#empty').hidden = !!images.length;
    document.querySelector('.pager').hidden = images.length === 0;
    document.querySelector('#prev').disabled = pageIndex === 0;
    document.querySelector('#next').disabled = (pageIndex + 1) * 24 >= images.length;
    document.querySelector('#pageCount').textContent = 'Page ' + (pageIndex + 1) + ' of ' + Math.ceil(images.length / 24);
    images.slice(pageIndex * 24, (pageIndex + 1) * 24).forEach((img, offset) => {
        const idx = pageIndex * 24 + offset;
        const card = document.createElement('div');
        card.className = 'thumb-card';
        card.draggable = true;
        card.dataset.idx = idx;

        const imgEl = document.createElement('img');
        if (!img.thumb) {
            const thumb = document.createElement('canvas');
            const ratio = Math.min(1, 256 / Math.max(img.canvas.width, img.canvas.height));
            thumb.width = Math.max(1, Math.round(img.canvas.width * ratio));
            thumb.height = Math.max(1, Math.round(img.canvas.height * ratio));
            thumb.getContext('2d').drawImage(img.canvas, 0, 0, thumb.width, thumb.height);
            img.thumb = thumb.toDataURL('image/jpeg', .78);
        }
        imgEl.alt = '';
        imgEl.src = img.thumb;
        card.appendChild(imgEl);

        const badge = document.createElement('div');
        badge.className = 'thumb-order-badge';
        badge.textContent = idx + 1;
        card.appendChild(badge);

        const actions = document.createElement('div');
        actions.className = 'thumb-actions';
        actions.innerHTML = `
            <button class="thumb-action-btn" title="Edit" onclick="openEditor(${img.id})"><i class="fa-solid fa-pen"></i> Edit</button>
            <button class="thumb-action-btn danger" title="Remove" onclick="removeImage(${img.id})"><i class="fa-solid fa-xmark"></i> Remove</button>
        `;
        const move = document.createElement('input');
        move.type = 'number'; move.min = 1; move.max = images.length; move.value = idx + 1;
        move.title = 'Move to page number';
        move.setAttribute('aria-label', 'Move ' + img.name + ' to page number');
        move.onchange = () => {
            const destination = Number(move.value) - 1;
            if (!Number.isInteger(destination) || destination < 0 || destination >= images.length) {
                move.value = idx + 1; return;
            }
            images.splice(destination, 0, images.splice(idx, 1)[0]);
            pageIndex = Math.floor(destination / 24); renderThumbs();
        };
        const moveLabel = document.createElement('label');
        moveLabel.textContent = 'Move to page'; moveLabel.append(move);
        actions.append(moveLabel); card.appendChild(actions);

        const overlay = document.createElement('div');
        overlay.className = 'thumb-overlay';
        overlay.innerHTML = `<div class="thumb-name">${escH(img.name)}</div><div class="thumb-size">${img.canvas.width}×${img.canvas.height}</div>`;
        card.appendChild(overlay);

        const handle = document.createElement('div');
        handle.className = 'thumb-drag-handle';
        handle.innerHTML = '<i class="fa-solid fa-grip-vertical"></i>';
        card.appendChild(handle);

        card.addEventListener('dragstart', e => {
            dragSrcIdx = idx; card.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
        });
        card.addEventListener('dragend', () => { card.classList.remove('dragging'); renderThumbs(); });
        card.addEventListener('dragover', e => { e.preventDefault(); card.classList.add('drag-over'); });
        card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
        card.addEventListener('drop', e => {
            e.preventDefault(); card.classList.remove('drag-over');
            const targetIdx = idx;
            if (dragSrcIdx === null || dragSrcIdx === targetIdx) return;
            const [moved] = images.splice(dragSrcIdx, 1);
            images.splice(targetIdx, 0, moved);
            dragSrcIdx = null;
            renderThumbs();
            updateEstimate();
        });

        thumbGrid.appendChild(card);
    });

    const addCard = document.createElement('button');
    addCard.className = 'thumb-add-card';
    addCard.innerHTML = '<i class="fa-solid fa-plus"></i><span>Add more</span>';
    addCard.onclick = () => fileInput.click();
    if (images.length) thumbGrid.appendChild(addCard);

    document.getElementById('wsCount').textContent = images.length;
}

window.removeImage = (id) => {
    images = images.filter(i => i.id !== id);
    renderThumbs(); updateEstimate(); updateFnPreview();
    const has = images.length > 0;
    document.getElementById('convertBtn').disabled = !has;
    document.getElementById('batchBtn').disabled = !has;
    if (!has) {
        uploadZone.classList.remove('has-file');
        document.getElementById('uzTitle').textContent = 'Drop images here — single or multiple';
        workspace.classList.remove('active');
        document.getElementById('resultsPanel').classList.remove('show');
    }
};
window.clearAllImages = () => {
    if (!images.length) return;
    images = [];
    renderThumbs();
    uploadZone.classList.remove('has-file');
    document.getElementById('uzTitle').textContent = 'Drop images here — single or multiple';
    workspace.classList.remove('active');
    document.getElementById('resultsPanel').classList.remove('show');
    toast('All images removed.', 'ok');
};
window.sortAlpha = () => { images.sort((a, b) => a.name.localeCompare(b.name)); renderThumbs(); updateEstimate(); toast('Sorted alphabetically.', 'ok'); };
window.reverseOrder = () => { images.reverse(); renderThumbs(); updateEstimate(); toast('Order reversed.', 'ok'); };

function escH(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

/* ==========================================================================
   Per-image editor: rotate + crop. Operates on a working copy so
   "Cancel" never touches the real image state.
   ========================================================================== */
let editorImgId = null, editorWorkCanvas = null, editorRotation = 0;
let editorCropRect = null, editorDrag = null, editorScale = 1;

window.openEditor = (id) => {
    const item = images.find(i => i.id === id);
    if (!item) return;
    editorImgId = id;
    editorWorkCanvas = cloneCanvas(item.canvas);
    editorRotation = 0;
    editorCropRect = null;
    document.getElementById('editorTitle').textContent = 'Edit — ' + item.name;
    resetEditControls(); document.getElementById('editorOverlay').showModal();
    drawEditorCanvas();
    setupEditorCropEvents();
};
window.closeEditor = () => { document.getElementById('editorOverlay').close(); editorImgId = null; editorWorkCanvas = null; };

function cloneCanvas(src) {
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0); return c;
}

function drawEditorCanvas() {
    const wrap = document.getElementById('editorCanvasWrap');
    const cv = document.getElementById('editorCanvas'), ov = document.getElementById('editorOverlayCanvas');
    const maxW = wrap.clientWidth || 560, maxH = 380;

    let srcW = editorWorkCanvas.width, srcH = editorWorkCanvas.height;
    const rotated90 = (editorRotation % 180 !== 0);
    const dispW = rotated90 ? srcH : srcW, dispH = rotated90 ? srcW : srcH;
    editorScale = Math.min(maxW / dispW, maxH / dispH, 1);
    const cw = Math.round(dispW * editorScale), ch = Math.round(dispH * editorScale);

    cv.width = cw; cv.height = ch; cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    ov.width = cw; ov.height = ch; ov.style.width = cw + 'px'; ov.style.height = ch + 'px';

    const ctx = cv.getContext('2d');
    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate(editorRotation * Math.PI / 180);
    ctx.drawImage(editorWorkCanvas, -srcW * editorScale / 2, -srcH * editorScale / 2, srcW * editorScale, srcH * editorScale);
    ctx.restore();

    drawEditorOverlay();
}

function drawEditorOverlay() {
    const ov = document.getElementById('editorOverlayCanvas');
    const ctx = ov.getContext('2d');
    ctx.clearRect(0, 0, ov.width, ov.height);
    const info = document.getElementById('editorCropInfo');
    if (!editorCropRect || editorCropRect.w < 3 || editorCropRect.h < 3) {
        info.textContent = 'Drag on the image to draw a crop selection (optional)';
        return;
    }
    const { x, y, w, h } = editorCropRect;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, ov.width, ov.height);
    ctx.clearRect(x, y, w, h);
    ctx.strokeStyle = '#0b6e5c'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
    const realW = Math.round(w / editorScale), realH = Math.round(h / editorScale);
    info.textContent = `Crop selection: ${realW} × ${realH} px`;
}

let editorEventsBound = false;
function setupEditorCropEvents() {
    if (editorEventsBound) return;
    editorEventsBound = true;
    const ov = document.getElementById('editorOverlayCanvas');
    let drawing = false, start = null;
    function pos(e) {
        const r = ov.getBoundingClientRect();
        const cx = e.touches ? e.touches[0].clientX : e.clientX, cy = e.touches ? e.touches[0].clientY : e.clientY;
        return { x: Math.max(0, Math.min(ov.width, cx - r.left)), y: Math.max(0, Math.min(ov.height, cy - r.top)) };
    }
    ov.addEventListener('mousedown', e => { const p = pos(e); drawing = true; start = p; editorCropRect = { x: p.x, y: p.y, w: 0, h: 0 }; });
    ov.addEventListener('mousemove', e => { if (!drawing) return; const p = pos(e); editorCropRect = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) }; drawEditorOverlay(); });
    window.addEventListener('mouseup', () => { drawing = false; });
    ov.addEventListener('touchstart', e => { const p = pos(e); drawing = true; start = p; editorCropRect = { x: p.x, y: p.y, w: 0, h: 0 }; }, { passive: true });
    ov.addEventListener('touchmove', e => { if (!drawing) return; const p = pos(e); editorCropRect = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) }; drawEditorOverlay(); }, { passive: true });
    ov.addEventListener('touchend', () => { drawing = false; }, { passive: true });
}

window.editorRotate = (deg) => { if (editorCropRect?.w > 3 && editorCropRect?.h > 3) { editorWorkCanvas = cropAndRotate(); editorRotation = 0; } editorRotation = (editorRotation + deg + 360) % 360; editorCropRect = null; drawEditorCanvas(); };
window.editorClearCrop = () => { editorCropRect = null; drawEditorOverlay(); };
window.editorReset = () => {
    const item = images.find(i => i.id === editorImgId);
    if (!item) return;
    resetEditControls(); editorWorkCanvas = cloneCanvas(item.originalCanvas);
    editorRotation = 0; editorCropRect = null;
    drawEditorCanvas();
    toast('Reset to original image.', 'ok');
};

function cropAndRotate() {
    const item = images.find(i => i.id === editorImgId);
    if (!item) return;

    // Bake rotation into a fresh canvas
    let srcW = editorWorkCanvas.width, srcH = editorWorkCanvas.height;
    const rotated90 = (editorRotation % 180 !== 0);
    const outW = rotated90 ? srcH : srcW, outH = rotated90 ? srcW : srcH;
    const rotatedCanvas = document.createElement('canvas');
    rotatedCanvas.width = outW; rotatedCanvas.height = outH;
    const rctx = rotatedCanvas.getContext('2d');
    rctx.save();
    rctx.translate(outW / 2, outH / 2);
    rctx.rotate(editorRotation * Math.PI / 180);
    rctx.drawImage(editorWorkCanvas, -srcW / 2, -srcH / 2);
    rctx.restore();

    let finalCanvas = rotatedCanvas;
    if (editorCropRect && editorCropRect.w > 3 && editorCropRect.h > 3) {
        const sx = editorCropRect.x / editorScale, sy = editorCropRect.y / editorScale;
        const sw = editorCropRect.w / editorScale, sh = editorCropRect.h / editorScale;
        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = Math.round(sw); cropCanvas.height = Math.round(sh);
        cropCanvas.getContext('2d').drawImage(rotatedCanvas, sx, sy, sw, sh, 0, 0, cropCanvas.width, cropCanvas.height);
        finalCanvas = cropCanvas;
    }

    return finalCanvas;
}
window.editorApply = async () => {
    const item = images.find(i => i.id === editorImgId);
    if (!item || !document.querySelector('#editOptions').reportValidity()) return;
    const button = document.querySelector('.editor-btn.primary');
    button.disabled = true;
    try {
        const output = await applyEffects(cropAndRotate());
        if (editorImgId !== item.id || !document.querySelector('#editorOverlay').open) return;
        item.canvas = output;
        delete item.thumb; delete item.estimatedQuality;
    } catch (error) {
        document.querySelector('#editError').textContent = error.message;
        return;
    } finally { button.disabled = false; }

    closeEditor();
    renderThumbs();
    updateEstimate();
    toast('Changes applied to image.', 'ok');
};

/* -----------------------------
   Settings
----------------------------- */
window.setOrientation = (o, btn) => {
    orientation = o;
    document.querySelectorAll('.orient-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    updateEstimate();
};
window.onQualityInput = () => {
    const v = document.getElementById('qualitySlider').value;
    document.getElementById('qualitySlider').style.setProperty('--pct', v + '%');
    document.getElementById('qualityVal').textContent = v + '%';
    updateEstimate();
};

/* -----------------------------
   Filename
----------------------------- */
window.setFnMode = (mode, btn) => {
    fnMode = mode;
    document.querySelectorAll('.fn-opt-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('customNameRow').style.display = mode === 'custom' ? 'block' : 'none';
    updateFnPreview();
};
window.updateFnPreview = () => {
    const base = buildBaseFilename();
    const label = document.getElementById('fnPreviewLabel');
    const preview = document.getElementById('fnPreview');
    if (!images.length) { label.textContent = '— add images to see preview'; preview.textContent = '—'; return; }
    label.textContent = base + '.pdf';
    preview.innerHTML = '<strong>' + escH(base) + '.pdf</strong>';
};
function buildBaseFilename() {
    if (fnMode === 'custom') {
        const c = document.getElementById('customNameInput').value.trim();
        return c || 'photozone_pdf';
    }
    if (fnMode === 'clean') return `converted_${images.length}_images`;
    return `photozonegraphy_${images.length}_images`;
}

/* ==========================================================================
   Live estimated file size — samples actual re-encoded byte sizes at the
   chosen quality rather than guessing, so the number is meaningfully close
   to the real output rather than a rough formula.
   ========================================================================== */
let estimateDebounce = null;
window.updateEstimate = () => {
    clearTimeout(estimateDebounce);
    estimateDebounce = setTimeout(computeEstimate, 200);
};
function computeEstimate() {
    const el = document.getElementById('estimateVal');
    if (!images.length) { el.textContent = '—'; return; }
    const quality = parseInt(document.getElementById('qualitySlider').value) / 100;
    let total = 0;
    images.forEach(item => {
        if (item.estimatedQuality === quality) { total += item.estimatedBytes; return; }
        const dataUrl = item.canvas.toDataURL('image/jpeg', quality);
        // base64 -> byte length approximation
        item.estimatedQuality = quality; item.estimatedBytes = Math.round(dataUrl.length * 0.75); total += item.estimatedBytes;
    });
    total += 2048 * images.length; // rough per-page PDF overhead
    el.textContent = '≈ ' + fmtBytes(total);
}

/* ==========================================================================
   PDF generation — combined
   ========================================================================== */
window.createCombinedPDF = async () => {
    if (!images.length) { toast('Add at least one image first.', 'err'); return; }
    const btn = document.getElementById('convertBtn');
    btn.disabled = true;
    showProgress('Preparing PDF…');
    hideError();
    try {
        const blob = PhotoZonePDF.createPdf(images, exportOptions(setProgress));
        const fname = buildBaseFilename() + '.pdf';
        showResults([{ blob, fname, icon: 'fa-file-pdf', color: 'linear-gradient(135deg,#0b6e5c,#084d40)', label: 'Combined PDF', desc: images.length + ' page' + (images.length > 1 ? 's' : '') + ' · ' + fmtBytes(blob.size) }]);
        toast('PDF created!', 'ok');
    } catch (err) {
        showError('Error creating PDF: ' + err.message);
    } finally {
        hideProgress();
        btn.disabled = false;
    }
};

function exportOptions(onProgress) {
    return {
        size: document.getElementById('pageSizeSelect').value,
        margin: Number(document.getElementById('marginInput').value),
        background: document.getElementById('canvasColor').value,
        quality: Number(document.getElementById('qualitySlider').value) / 100,
        orientation,
        onProgress
    };
}

/* -----------------------------
   Batch export — one PDF per image, zipped
----------------------------- */
window.createBatchZip = async () => {
    if (!images.length) { toast('Add at least one image first.', 'err'); return; }
    if (typeof JSZip === 'undefined') { toast('ZIP library failed to load. Please refresh.', 'err'); return; }
    const btn = document.getElementById('batchBtn');
    btn.disabled = true;
    showProgress('Building individual PDFs…');
    hideError();
    try {
        const zipBlob = await PhotoZonePDF.createZip(images.slice(), exportOptions(setProgress));
        const fname = buildBaseFilename() + '_batch.zip';
        showResults([{ blob: zipBlob, fname, icon: 'fa-file-zipper', color: 'linear-gradient(135deg,#2855a0,#1a3a74)', label: 'Batch ZIP', desc: images.length + ' individual PDF' + (images.length > 1 ? 's' : '') + ' · ' + fmtBytes(zipBlob.size) }]);
        toast('Batch ZIP created!', 'ok');
    } catch (err) {
        showError('Error creating batch export: ' + err.message);
    } finally {
        hideProgress();
        btn.disabled = false;
    }
};

/* -----------------------------
   Progress / error / results UI
----------------------------- */
function showProgress(text) {
    document.getElementById('progressWrap').style.display = 'block';
    document.getElementById('progressText').textContent = text;
    setProgress(0);
}
function setProgress(p) { document.getElementById('progressFill').style.width = p + '%'; }
function hideProgress() { setTimeout(() => { document.getElementById('progressWrap').style.display = 'none'; }, 400); }
function showError(msg) { const el = document.getElementById('errorMsg'); document.getElementById('errorText').textContent = msg; el.classList.add('show'); }
function hideError() { document.getElementById('errorMsg').classList.remove('show'); }

function showResults(items, restored = false) {
    currentOutput = items[0];
    if (!restored) rememberResult();
    const panel = document.getElementById('resultsPanel');
    const body = document.getElementById('resultsBody');
    document.getElementById('resultsSub').textContent = items.length + ' file' + (items.length > 1 ? 's' : '') + ' generated';
    for (const link of body.querySelectorAll('a[download]')) URL.revokeObjectURL(link.href);
    body.innerHTML = '';
    items.forEach(it => {
        const url = URL.createObjectURL(it.blob);
        const row = document.createElement('div');
        row.className = 'dl-row';
        row.innerHTML = `
            <div class="dl-row-icon" style="background:${it.color}"><i class="fa-solid ${it.icon}"></i></div>
            <div class="dl-row-text"><div class="dl-row-fmt">${escH(it.label)}</div><div class="dl-row-desc">${escH(it.desc)}</div></div>
            <a class="dl-btn-final" href="${url}" download><i class="fa-solid fa-download"></i> Download</a>
        `;
        row.querySelector('a').download = it.fname;
        body.appendChild(row);
    });
    panel.classList.add('show');
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

let pageIndex = 0;
const control = id => document.getElementById(id);
control('prev').onclick = () => { pageIndex--; renderThumbs(); };
control('next').onclick = () => { pageIndex++; renderThumbs(); };
control('view').onclick = event => {
    const list = thumbGrid.classList.toggle('as-list');
    event.currentTarget.textContent = list ? 'Grid view' : 'List view';
};
function watermarkFields() {
    const type = control('markType').value;
    control('markTextRow').hidden = type !== 'text';
    control('markLogoRow').hidden = type !== 'logo';
    control('markSettings').hidden = type === 'none';
    control('markColorRow').hidden = type !== 'text';
    control('markOpacity').disabled = type === 'none';
    control('markText').required = type === 'text';
    control('markLogo').required = type === 'logo';
}
control('markType').onchange = watermarkFields;
function resetEditControls() {
    control('editOptions').reset(); control('editPreview').hidden = true;
    control('editError').textContent = '';
    watermarkFields();
}
async function applyEffects(input) {
    const width = Number(control('editWidth').value) || input.width;
    const height = Math.max(1, Math.round(input.height * width / input.width));
    if (height * width > 40000000 || Math.max(width, height) > 32767)
        throw Error('Choose a smaller output width for this image.');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(input, 0, 0, width, height);
    const filter = control('editFilter').value;
    const invert = control('editInvert').checked;
    if (filter !== 'original' || invert) {
        // Process strips to bound temporary pixel-buffer memory on large pages.
        for (let y = 0; y < height; y += 128) {
            const strip = ctx.getImageData(0, y, width, Math.min(128, height - y));
            const pixels = strip.data;
            for (let i = 0; i < pixels.length; i += 4) {
                let [r,g,b] = [pixels[i],pixels[i+1],pixels[i+2]];
                if (filter === 'sepia') {
                    [r,g,b] = [.393*r+.769*g+.189*b,.349*r+.686*g+.168*b,.272*r+.534*g+.131*b];
                } else if (filter !== 'original') {
                    const gray = .2126*r+.7152*g+.0722*b;
                    r = g = b = filter === 'mono' ? (gray >= 128 ? 255 : 0) : gray;
                }
                pixels[i] = invert ? 255-r : r;
                pixels[i+1] = invert ? 255-g : g;
                pixels[i+2] = invert ? 255-b : b;
            }
            ctx.putImageData(strip, 0, y);
        }
    }
    const type = control('markType').value;
    if (type === 'none') return canvas;
    const text = control('markText').value.trim();
    if (type === 'text' && !text) throw Error('Enter text for the watermark.');
    const position = control('markPosition').value;
    const margin = Math.min(width, height) * .04;
    const color = control('markColor').value;
    ctx.globalAlpha = Number(control('markOpacity').value) / 100;
    ctx.font = '600 ' + Math.max(1, Math.round(Math.min(width,height)*.07)) + 'px sans-serif';
    ctx.textBaseline = 'top';
    const logo = type === 'logo' ? await fileToCanvas(control('markLogo').files[0]) : null;
    const scale = logo ? Math.min(width*.28/logo.width, height*.22/logo.height) : 1;
    const w = logo ? logo.width*scale : Math.min(width*.85, ctx.measureText(text).width);
    const h = logo ? logo.height*scale : Math.max(1, Math.round(Math.min(width,height)*.07));
    const x = position === 'center' ? (width-w)/2 : position === 'top-left' ? margin : width-margin-w;
    const y = position === 'center' ? (height-h)/2 : position === 'top-left' ? margin : height-margin-h;
    if (logo) ctx.drawImage(logo,x,y,w,h);
    else { ctx.fillStyle = color; ctx.fillText(text,x,y,w); }
    return canvas;
}
renderThumbs();

// Only the last explicitly remembered export is retained. Check expiry on
// access, on returning to the tab, and while an active tab is open.
const remember = control('rememberOutput');
const outputStatus = control('outputStatus');
const cacheKey = 'last';
let currentOutput = null;
let storedUntil = 0;
let expirationTimer;
let database;
let cacheRevision = 0;
function cacheTransaction(mode, action) {
    return new Promise((resolve,reject) => {
        const tx = database.transaction('exports',mode);
        const request = action(tx.objectStore('exports'));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = tx.onerror = () => reject(tx.error);
    });
}
async function clearStored() {
    cacheRevision++;
    clearTimeout(expirationTimer);
    storedUntil = 0;
    if (database) await cacheTransaction('readwrite',store => store.delete(cacheKey));
}
function scheduleExpiry(until) {
    clearTimeout(expirationTimer);
    storedUntil = until;
    expirationTimer = setTimeout(checkExpiry, Math.max(0, until-Date.now()));
}
async function checkExpiry() {
    if (!storedUntil || storedUntil > Date.now()) return;
    try { await clearStored(); } catch { /* Next open checks the stored expiry. */ }
}
document.addEventListener('visibilitychange',checkExpiry);
async function rememberResult() {
    const revision = ++cacheRevision;
    if (!database || !remember.checked || !currentOutput) return;
    const until = Date.now()+21600000;
    try {
        await cacheTransaction('readwrite',store => store.put({item:currentOutput,until},cacheKey));
        if (revision !== cacheRevision) return;
        scheduleExpiry(until);
        outputStatus.textContent = 'Latest export saved on this device for six hours.';
    } catch { outputStatus.textContent = 'Browser storage is unavailable or full. Download your file now.'; }
}
remember.onchange = async () => {
    if (remember.checked) return rememberResult();
    try { await clearStored(); outputStatus.textContent = 'Saved export cleared.'; }
    catch { outputStatus.textContent = 'Could not clear browser storage.'; }
};
async function openStorage() {
    try {
        database = await new Promise((resolve,reject) => {
            const request = indexedDB.open('photozone-image-pdf-exports',1);
            request.onupgradeneeded = () => request.result.createObjectStore('exports');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        const saved = await cacheTransaction('readonly',store => store.get(cacheKey));
        if (saved?.until > Date.now() && !currentOutput) {
            remember.checked = true;
            scheduleExpiry(saved.until);
            showResults([saved.item],true);
            outputStatus.textContent = 'Restored your last export from this device.';
        } else if (saved && saved.until <= Date.now()) await clearStored();
        remember.disabled = false;
    } catch { outputStatus.textContent = 'Temporary storage is unavailable in this browser.'; }
}
openStorage();
const cloudButton = control('saveCloud');
if (cloudButton) {
    fetch('/auth/status.php',{credentials:'same-origin',cache:'no-store'})
        .then(async response => {
            if (!response.ok) return;
            const account = await response.json();
            cloudButton.hidden = account.loggedIn !== true;
            control('cloudGuest').hidden = account.loggedIn !== false;
        }).catch(() => {});
    cloudButton.onclick = async () => {
        if (!currentOutput) return;
        cloudButton.disabled = true;
        try {
            if (!window.PZCCloudSave?.save) throw Error('Cloud is unavailable. You can still download the file.');
            await window.PZCCloudSave.save([{name:currentOutput.fname,blob:currentOutput.blob}],{folder:'Tools/Image to PDF'});
            outputStatus.textContent = 'See the Cloud notification for the save result.';
        } catch (error) { outputStatus.textContent = error.message; }
        finally { cloudButton.disabled = false; }
    };
}
control('previewEdit').onclick = async () => {
    if (!control('editOptions').reportValidity()) return;
    const preview = control('editPreview');
    try {
        const output = await applyEffects(cropAndRotate());
        const ratio = Math.min(1, 320/output.width, 180/output.height);
        preview.width = Math.max(1, Math.round(output.width * ratio));
        preview.height = Math.max(1, Math.round(output.height * ratio));
        preview.getContext('2d').drawImage(output,0,0,preview.width,preview.height);
        preview.hidden = false;
        control('editError').textContent = '';
        preview.scrollIntoView({block:'nearest'});
    } catch (error) { control('editError').textContent = error.message; }
};
control('editOptions').oninput = () => { control('editPreview').hidden = true; };
