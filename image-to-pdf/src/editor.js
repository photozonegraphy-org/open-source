let toastTm;
function toast(msg, type = 'ok') {
    const t = document.getElementById('toast'),
        i = document.getElementById('toastIcon'),
        m = document.getElementById('toastMsg');
    i.className = type === 'ok' ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-xmark';
    m.textContent = msg;
    t.className = 'toast ' + type + ' show';
    clearTimeout(toastTm);
    toastTm = setTimeout(() => t.classList.remove('show'), 3200);
}
function fmtBytes(b) {
    if (b < 1024) return b + ' B';
    if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1048576).toFixed(2) + ' MB';
}

window.togglePanel = (header) => {
    header.parentElement.classList.toggle('open');
};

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

uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadZone.classList.add('dragover');
});
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('dragover'));
uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('dragover');
    if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
});
uploadZone.addEventListener('click', (e) => {
    if (e.target.id !== 'uzAddBtn' && !e.target.closest('#uzAddBtn')) fileInput.click();
});
document.getElementById('uzAddBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
});
fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) handleFiles(e.target.files);
    e.target.value = '';
});

const SUPPORTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp'];

async function handleFiles(fileList) {
    const files = [...fileList].filter(
        (f) => SUPPORTED.includes(f.type) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name),
    );
    const rejected = fileList.length - files.length;
    if (!files.length) {
        toast('No supported image files found.', 'err');
        return;
    }
    if (rejected > 0) toast(`${rejected} unsupported file${rejected > 1 ? 's' : ''} skipped.`, 'err');

    for (const file of files) {
        try {
            const canvas = await fileToCanvas(file);
            images.push({
                id: nextId++,
                file,
                originalCanvas: canvas,
                canvas,
                rotation: 0,
                cropRect: null,
                name: file.name,
            });
        } catch (e) {
            toast('Could not open ' + file.name + '. Try a smaller or different image.', 'err');
        }
    }
    if (!images.length) {
        renderThumbs();
        return;
    }
    uploadZone.classList.add('has-file');
    document.getElementById('uzTitle').textContent =
        images.length + ' image' + (images.length > 1 ? 's' : '') + ' loaded';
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
                URL.revokeObjectURL(url);
                reject(new Error('Image exceeds 40 megapixels.'));
                return;
            }
            const c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            try {
                c.getContext('2d').drawImage(img, 0, 0);
            } catch (error) {
                URL.revokeObjectURL(url);
                reject(error);
                return;
            }
            URL.revokeObjectURL(url);
            resolve(c);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Could not decode ' + file.name));
        };
        img.src = url;
    });
}

/* -----------------------------
   Thumbnail grid + drag-to-reorder
----------------------------- */
let dragSrcIdx = null;

function renderThumbs() {
    renderSheet();
    updateFnPreview();
    control('uzTitle').textContent = 'Drop images here';
    thumbGrid.innerHTML = '';
    pageIndex = Math.min(pageIndex, Math.max(0, Math.ceil(images.length / 24) - 1));
    document.querySelector('#empty').hidden = !!images.length;
    document.querySelector('.pager').hidden = images.length === 0;
    document.querySelector('#prev').disabled = pageIndex === 0;
    document.querySelector('#next').disabled = (pageIndex + 1) * 24 >= images.length;
    document.querySelector('#pageCount').textContent =
        'Page ' + (pageIndex + 1) + ' of ' + Math.ceil(images.length / 24);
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
            img.thumb = thumb.toDataURL('image/jpeg', 0.78);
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
        const copy = document.createElement('button');
        copy.textContent = 'Duplicate';
        copy.onclick = () => {
            images.splice(idx + 1, 0, { ...img, id: nextId++, previous: null, redo: null });
            pageIndex = Math.floor((idx + 1) / 24);
            renderThumbs();
            updateEstimate();
        };
        actions.append(copy);
        for (const [key, label] of [
            ['previous', 'Undo edit'],
            ['redo', 'Redo edit'],
        ]) {
            if (!img[key]) continue;
            const button = document.createElement('button');
            button.textContent = label;
            button.onclick = () => {
                img[key === 'previous' ? 'redo' : 'previous'] = img.canvas;
                img.canvas = img[key];
                img[key] = null;
                delete img.thumb;
                delete img.estimatedQuality;
                renderThumbs();
                updateEstimate();
            };
            actions.append(button);
        }
        const move = document.createElement('input');
        move.type = 'number';
        move.min = 1;
        move.max = images.length;
        move.value = idx + 1;
        move.title = 'Move to page number';
        move.setAttribute('aria-label', 'Move ' + img.name + ' to page number');
        move.onchange = () => {
            const destination = Number(move.value) - 1;
            if (!Number.isInteger(destination) || destination < 0 || destination >= images.length) {
                move.value = idx + 1;
                return;
            }
            images.splice(destination, 0, images.splice(idx, 1)[0]);
            pageIndex = Math.floor(destination / 24);
            renderThumbs();
        };
        const moveLabel = document.createElement('label');
        moveLabel.textContent = 'Move to page';
        moveLabel.append(move);
        actions.append(moveLabel);
        card.appendChild(actions);

        const overlay = document.createElement('div');
        overlay.className = 'thumb-overlay';
        overlay.innerHTML = `<div class="thumb-name">${escH(img.name)}</div><div class="thumb-size">${img.canvas.width}×${img.canvas.height}</div>`;
        card.appendChild(overlay);

        const handle = document.createElement('div');
        handle.className = 'thumb-drag-handle';
        handle.innerHTML = '<i class="fa-solid fa-grip-vertical"></i>';
        card.appendChild(handle);

        card.addEventListener('dragstart', (e) => {
            dragSrcIdx = idx;
            card.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
        });
        card.addEventListener('dragend', () => {
            dragSrcIdx = null;
            card.classList.remove('dragging');
            renderThumbs();
        });
        card.addEventListener('dragover', (e) => {
            e.preventDefault();
            card.classList.add('drag-over');
        });
        card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
        card.addEventListener('drop', (e) => {
            e.preventDefault();
            card.classList.remove('drag-over');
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
    images = images.filter((i) => i.id !== id);
    renderThumbs();
    updateEstimate();
    updateFnPreview();
    const has = images.length > 0;
    document.getElementById('convertBtn').disabled = !has;
    document.getElementById('batchBtn').disabled = !has;
    if (!has) {
        uploadZone.classList.remove('has-file');
        document.getElementById('uzTitle').textContent = 'Drop images here';
        workspace.classList.remove('active');
        document.getElementById('resultsPanel').classList.remove('show');
    }
};
window.clearAllImages = () => {
    if (!images.length) return;
    images = [];
    renderThumbs();
    uploadZone.classList.remove('has-file');
    document.getElementById('uzTitle').textContent = 'Drop images here';
    workspace.classList.remove('active');
    document.getElementById('resultsPanel').classList.remove('show');
    updateEstimate();
    toast('All images removed.', 'ok');
};
window.sortAlpha = () => {
    images.sort((a, b) => a.name.localeCompare(b.name));
    renderThumbs();
    updateEstimate();
    toast('Sorted alphabetically.', 'ok');
};
window.reverseOrder = () => {
    images.reverse();
    renderThumbs();
    updateEstimate();
    toast('Order reversed.', 'ok');
};

function escH(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ==========================================================================
   Per-image editor: rotate + crop. Operates on a working copy so
   "Cancel" never touches the real image state.
   ========================================================================== */
let editorImgId = null,
    editorWorkCanvas = null,
    editorRotation = 0;
let editorCropRect = null,
    editorDrag = null,
    editorScale = 1;

window.openEditor = (id) => {
    const item = images.find((i) => i.id === id);
    if (!item) return;
    editorImgId = id;
    geometrySteps = [];
    resetAllSources = false;
    editorWorkCanvas = item.canvas;
    editorRotation = 0;
    editorCropRect = null;
    document.getElementById('editorTitle').textContent = 'Edit — ' + item.name;
    resetEditControls();
    document.getElementById('editorOverlay').showModal();
    drawEditorCanvas();
    setupEditorCropEvents();
    buildLookStrip(item.canvas);
};
window.closeEditor = () => {
    document.getElementById('editorOverlay').close();
    editorImgId = null;
    editorWorkCanvas = null;
};

function cloneCanvas(src) {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
}

function drawEditorCanvas() {
    const wrap = document.getElementById('editorCanvasWrap');
    const cv = document.getElementById('editorCanvas'),
        ov = document.getElementById('editorOverlayCanvas');
    const maxW = wrap.clientWidth || 560,
        maxH = 300;

    let srcW = editorWorkCanvas.width,
        srcH = editorWorkCanvas.height;
    const rotated90 = editorRotation % 180 !== 0;
    const dispW = rotated90 ? srcH : srcW,
        dispH = rotated90 ? srcW : srcH;
    editorScale = Math.min(maxW / dispW, maxH / dispH, 1);
    const cw = Math.max(1, Math.round(dispW * editorScale)),
        ch = Math.max(1, Math.round(dispH * editorScale));

    const density = Math.max(1, Math.min(3, devicePixelRatio || 1));
    cv.width = Math.max(1, Math.round(cw * density));
    cv.height = Math.max(1, Math.round(ch * density));
    cv.style.width = cw + 'px';
    cv.style.height = ch + 'px';
    ov.width = cw;
    ov.height = ch;
    ov.style.width = cw + 'px';
    ov.style.height = ch + 'px';

    const ctx = cv.getContext('2d');
    ctx.save();
    ctx.scale(cv.width / cw, cv.height / ch);
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((editorRotation * Math.PI) / 180);
    ctx.drawImage(
        editorWorkCanvas,
        (-srcW * editorScale) / 2,
        (-srcH * editorScale) / 2,
        srcW * editorScale,
        srcH * editorScale,
    );
    ctx.restore();

    drawEditorOverlay();
}

function drawEditorOverlay() {
    requestLivePreview();
    const ov = document.getElementById('editorOverlayCanvas');
    const ctx = ov.getContext('2d');
    ctx.clearRect(0, 0, ov.width, ov.height);
    const info = document.getElementById('editorCropInfo');
    if (!editorCropRect || editorCropRect.w < 3 || editorCropRect.h < 3) {
        info.textContent = 'Drag on the image to draw a crop selection (optional)';
        return;
    }
    const { x, y, w, h } = editorCropRect;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, ov.width, ov.height);
    ctx.clearRect(x, y, w, h);
    ctx.strokeStyle = '#0b6e5c';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    const realW = Math.round(w / editorScale),
        realH = Math.round(h / editorScale);
    info.textContent = `Crop selection: ${realW} × ${realH} px`;
}

let editorEventsBound = false;
function setupEditorCropEvents() {
    if (editorEventsBound) return;
    editorEventsBound = true;
    const ov = document.getElementById('editorOverlayCanvas');
    let drawing = false,
        start = null;
    function pos(e) {
        const r = ov.getBoundingClientRect();
        const cx = e.touches ? e.touches[0].clientX : e.clientX,
            cy = e.touches ? e.touches[0].clientY : e.clientY;
        return {
            x: Math.max(0, Math.min(ov.width, cx - r.left)),
            y: Math.max(0, Math.min(ov.height, cy - r.top)),
        };
    }
    ov.addEventListener('mousedown', (e) => {
        const p = pos(e);
        drawing = true;
        start = p;
        editorCropRect = { x: p.x, y: p.y, w: 0, h: 0 };
    });
    ov.addEventListener('mousemove', (e) => {
        if (!drawing) return;
        const p = pos(e);
        editorCropRect = {
            x: Math.min(start.x, p.x),
            y: Math.min(start.y, p.y),
            w: Math.abs(p.x - start.x),
            h: Math.abs(p.y - start.y),
        };
        drawEditorOverlay();
    });
    window.addEventListener('mouseup', () => {
        drawing = false;
    });
    ov.addEventListener(
        'touchstart',
        (e) => {
            const p = pos(e);
            drawing = true;
            start = p;
            editorCropRect = { x: p.x, y: p.y, w: 0, h: 0 };
        },
        { passive: true },
    );
    ov.addEventListener(
        'touchmove',
        (e) => {
            if (!drawing) return;
            const p = pos(e);
            editorCropRect = {
                x: Math.min(start.x, p.x),
                y: Math.min(start.y, p.y),
                w: Math.abs(p.x - start.x),
                h: Math.abs(p.y - start.y),
            };
            drawEditorOverlay();
        },
        { passive: true },
    );
    ov.addEventListener(
        'touchend',
        () => {
            drawing = false;
        },
        { passive: true },
    );
}

window.editorRotate = (deg) => {
    if (editorCropRect?.w > 3 && editorCropRect?.h > 3) {
        geometrySteps.push(currentStep());
        editorWorkCanvas = cropAndRotate();
        editorRotation = 0;
    }
    editorRotation = (editorRotation + deg + 360) % 360;
    editorCropRect = null;
    drawEditorCanvas();
};
window.editorClearCrop = () => {
    editorCropRect = null;
    drawEditorOverlay();
};
window.editorReset = () => {
    const item = images.find((i) => i.id === editorImgId);
    if (!item) return;
    geometrySteps = [];
    resetAllSources = true;
    resetEditControls();
    editorWorkCanvas = item.originalCanvas;
    editorRotation = 0;
    editorCropRect = null;
    drawEditorCanvas();
    toast('Reset to original image.', 'ok');
};

function cropAndRotate() {
    const item = images.find((i) => i.id === editorImgId);
    if (!item) return;

    // Bake rotation into a fresh canvas
    let srcW = editorWorkCanvas.width,
        srcH = editorWorkCanvas.height;
    const rotated90 = editorRotation % 180 !== 0;
    const outW = rotated90 ? srcH : srcW,
        outH = rotated90 ? srcW : srcH;
    const rotatedCanvas = document.createElement('canvas');
    rotatedCanvas.width = outW;
    rotatedCanvas.height = outH;
    const rctx = rotatedCanvas.getContext('2d');
    rctx.save();
    rctx.translate(outW / 2, outH / 2);
    rctx.rotate((editorRotation * Math.PI) / 180);
    rctx.drawImage(editorWorkCanvas, -srcW / 2, -srcH / 2);
    rctx.restore();

    let finalCanvas = rotatedCanvas;
    if (editorCropRect && editorCropRect.w > 3 && editorCropRect.h > 3) {
        const sx = editorCropRect.x / editorScale,
            sy = editorCropRect.y / editorScale;
        const sw = editorCropRect.w / editorScale,
            sh = editorCropRect.h / editorScale;
        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = Math.round(sw);
        cropCanvas.height = Math.round(sh);
        cropCanvas
            .getContext('2d')
            .drawImage(rotatedCanvas, sx, sy, sw, sh, 0, 0, cropCanvas.width, cropCanvas.height);
        finalCanvas = cropCanvas;
    }

    return finalCanvas;
}
/* -----------------------------
   Settings
----------------------------- */
window.setOrientation = (o, btn) => {
    orientation = o;
    document.querySelectorAll('.orient-btn').forEach((b) => b.classList.remove('active'));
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
    document.querySelectorAll('.fn-opt-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('customNameRow').style.display = mode === 'custom' ? 'block' : 'none';
    updateFnPreview();
};
window.updateFnPreview = () => {
    const base = buildBaseFilename();
    const label = document.getElementById('fnPreviewLabel');
    const preview = document.getElementById('fnPreview');
    if (!images.length) {
        label.textContent = '— add images to see preview';
        preview.textContent = '—';
        return;
    }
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
let estimateDebounce = null,
    estimateVersion = 0;
window.updateEstimate = () => {
    estimateVersion++;
    renderSheet();
    clearTimeout(estimateDebounce);
    estimateDebounce = setTimeout(computeEstimate, 200);
};
async function computeEstimate() {
    const el = document.getElementById('estimateVal');
    if (!images.length) {
        el.textContent = '—';
        return;
    }
    if (control('pdfEncoding').value === 'png') {
        el.textContent = 'Calculated at export';
        return;
    }
    const quality = parseInt(document.getElementById('qualitySlider').value) / 100;
    let total = 0;
    const version = estimateVersion;
    for (const item of images) {
        if (item.estimatedQuality !== quality) {
            const blob = await new Promise((resolve) => item.canvas.toBlob(resolve, 'image/jpeg', quality));
            if (version !== estimateVersion) return;
            if (!blob) {
                el.textContent = 'Calculated at export';
                return;
            }
            item.estimatedQuality = quality;
            item.estimatedBytes = blob.size;
        }
        total += item.estimatedBytes;
    }
    total += 2048 * images.length; // rough per-page PDF overhead
    el.textContent = '≈ ' + fmtBytes(total);
}

/* ==========================================================================
   PDF generation — combined
   ========================================================================== */
window.createCombinedPDF = async () => {
    if (!images.length) {
        toast('Add at least one image first.', 'err');
        return;
    }
    const btn = document.getElementById('convertBtn');
    btn.disabled = true;
    showProgress('Preparing PDF…');
    hideError();
    try {
        const opts = exportOptions(setProgress);
        const pages = Math.ceil(images.length / opts.perSheet);
        const blob = PhotoZonePDF.createPdf(images, opts);
        const fname = buildBaseFilename() + '.pdf';
        showResults([
            {
                blob,
                fname,
                label: 'Combined PDF',
                desc: pages + ' page' + (pages > 1 ? 's' : '') + ' · ' + fmtBytes(blob.size),
            },
        ]);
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
        encoding: control('pdfEncoding').value,
        quality: Number(document.getElementById('qualitySlider').value) / 100,
        perSheet: +control('perSheet').value,
        gap: +control('gap').value,
        customWidth: +control('customWidth').value,
        customHeight: +control('customHeight').value,
        dpi: control('pageSizeSelect').value === 'fit' ? +control('dpi').value : 96,
        numbers: control('pageNumbers').value === 'on',
        border: control('frame').value,
        title: control('docTitle').value,
        author: control('docAuthor').value,
        subject: control('docSubject').value,
        orientation,
        onProgress,
    };
}

/* -----------------------------
   Batch export — one PDF per image, zipped
----------------------------- */
window.createBatchZip = async () => {
    if (!images.length) {
        toast('Add at least one image first.', 'err');
        return;
    }
    if (typeof JSZip === 'undefined') {
        toast('ZIP library failed to load. Please refresh.', 'err');
        return;
    }
    const btn = document.getElementById('batchBtn');
    btn.disabled = true;
    workspace.closest('.work').inert = true;
    showProgress('Building individual PDFs…');
    hideError();
    try {
        const zipBlob = await PhotoZonePDF.createZip(images.slice(), exportOptions(setProgress));
        const fname = buildBaseFilename() + '_batch.zip';
        showResults([
            {
                blob: zipBlob,
                fname,
                label: 'Batch ZIP',
                desc:
                    images.length +
                    ' individual PDF' +
                    (images.length > 1 ? 's' : '') +
                    ' · ' +
                    fmtBytes(zipBlob.size),
            },
        ]);
        toast('Batch ZIP created!', 'ok');
    } catch (err) {
        showError('Error creating batch export: ' + err.message);
    } finally {
        workspace.closest('.work').inert = false;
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
function setProgress(p) {
    document.getElementById('progressFill').style.width = p + '%';
}
function hideProgress() {
    setTimeout(() => {
        document.getElementById('progressWrap').style.display = 'none';
    }, 400);
}
function showError(msg) {
    const el = document.getElementById('errorMsg');
    document.getElementById('errorText').textContent = msg;
    el.classList.add('show');
}
function hideError() {
    document.getElementById('errorMsg').classList.remove('show');
}

function showResults(items, restored = false) {
    currentOutput = items[0];
    if (!restored) rememberResult();
    const panel = document.getElementById('resultsPanel');
    const body = document.getElementById('resultsBody');
    document.getElementById('resultsSub').textContent =
        items.length + ' file' + (items.length > 1 ? 's' : '') + ' generated';
    for (const link of body.querySelectorAll('a[download]')) URL.revokeObjectURL(link.href);
    body.innerHTML = '';
    items.forEach((it) => {
        const url = URL.createObjectURL(it.blob);
        const row = document.createElement('div');
        row.className = 'dl-row';
        row.innerHTML = `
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
const control = (id) => document.getElementById(id);
control('prev').onclick = () => {
    pageIndex--;
    renderThumbs();
};
control('next').onclick = () => {
    pageIndex++;
    renderThumbs();
};
control('view').onclick = (event) => {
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
    control('editOptions').reset();
    control('editPreview').hidden = true;
    control('editError').textContent = '';
    watermarkFields();
}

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
    return new Promise((resolve, reject) => {
        const tx = database.transaction('exports', mode);
        const request = action(tx.objectStore('exports'));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = tx.onerror = () => reject(tx.error);
    });
}
async function clearStored() {
    cacheRevision++;
    clearTimeout(expirationTimer);
    storedUntil = 0;
    if (database) await cacheTransaction('readwrite', (store) => store.delete(cacheKey));
}
function scheduleExpiry(until) {
    clearTimeout(expirationTimer);
    storedUntil = until;
    expirationTimer = setTimeout(checkExpiry, Math.max(0, until - Date.now()));
}
async function checkExpiry() {
    if (!storedUntil || storedUntil > Date.now()) return;
    try {
        await clearStored();
    } catch {
        /* Next open checks the stored expiry. */
    }
}
document.addEventListener('visibilitychange', checkExpiry);
async function rememberResult() {
    const revision = ++cacheRevision;
    if (!database || !remember.checked || !currentOutput) return;
    const until = Date.now() + 21600000;
    try {
        await cacheTransaction('readwrite', (store) => store.put({ item: currentOutput, until }, cacheKey));
        if (revision !== cacheRevision) return;
        scheduleExpiry(until);
        outputStatus.textContent = 'Latest export saved on this device for six hours.';
    } catch {
        outputStatus.textContent = 'Browser storage is unavailable or full. Download your file now.';
    }
}
remember.onchange = async () => {
    if (remember.checked) return rememberResult();
    try {
        await clearStored();
        outputStatus.textContent = 'Saved export cleared.';
    } catch {
        outputStatus.textContent = 'Could not clear browser storage.';
    }
};
async function openStorage() {
    try {
        database = await new Promise((resolve, reject) => {
            const request = indexedDB.open('photozone-image-pdf-exports', 1);
            request.onupgradeneeded = () => request.result.createObjectStore('exports');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        const saved = await cacheTransaction('readonly', (store) => store.get(cacheKey));
        if (saved?.until > Date.now() && !currentOutput) {
            remember.checked = true;
            scheduleExpiry(saved.until);
            showResults([saved.item], true);
            outputStatus.textContent = 'Restored your last export from this device.';
        } else if (saved && saved.until <= Date.now()) await clearStored();
        remember.disabled = false;
        refreshDraft();
    } catch {
        outputStatus.textContent = 'Temporary storage is unavailable in this browser.';
    }
}
openStorage();
const cloudButton = control('saveCloud');
if (cloudButton) {
    fetch('/auth/status.php', { credentials: 'same-origin', cache: 'no-store' })
        .then(async (response) => {
            if (!response.ok) return;
            const account = await response.json();
            cloudButton.hidden = account.loggedIn !== true;
            if (control('cloudGuest')) control('cloudGuest').hidden = account.loggedIn !== false;
        })
        .catch(() => {});
    cloudButton.onclick = async () => {
        if (!currentOutput) return;
        cloudButton.disabled = true;
        try {
            if (!window.PZCCloudSave?.save) throw Error('Cloud is unavailable. You can still download the file.');
            await window.PZCCloudSave.save([{ name: currentOutput.fname, blob: currentOutput.blob }], {
                folder: 'Tools/Image to PDF',
            });
            outputStatus.textContent = 'See the Cloud notification for the save result.';
        } catch (error) {
            outputStatus.textContent = error.message;
        } finally {
            cloudButton.disabled = false;
        }
    };
}

let geometrySteps = [],
    resetAllSources = false,
    editingBusy = false;
let previewTimer,
    previewVersion = 0,
    logoFile,
    logoPromise,
    keyedLogo;
const dialog = control('editorOverlay'),
    editForm = control('editOptions');
const addMarkup = (node, html) => node.insertAdjacentHTML('beforeend', html);
control('editFilter').replaceChildren(...Object.entries(looks).map(([id, label]) => new Option(label, id)));
addMarkup(
    editForm.querySelector('fieldset'),
    `
  <label><span><input type="checkbox" id="flipX"> Mirror horizontally</span></label>
  <label><span><input type="checkbox" id="flipY"> Flip vertically</span></label>
  <label>Brightness (%)<input id="brightness" type="number" min="20" max="200" value="100" required></label>
  <label>Contrast (%)<input id="contrast" type="number" min="20" max="200" value="100" required></label>`,
);
const effectsPanel = editForm.querySelector('fieldset');
for (const [id, label, min, max, value] of [
    ['strength', 'Filter strength', 0, 100, 100],
    ['threshold', 'Scan threshold', 0, 255, 128],
    ['saturation', 'Saturation', 0, 200, 100],
    ['warmth', 'Temperature', -100, 100, 0],
    ['vignette', 'Vignette', 0, 100, 0],
]) {
    addMarkup(
        effectsPanel,
        '<label class="effect"><span>' +
            label +
            ' <output for="' +
            id +
            '">' +
            value +
            '</output></span><input type="range" id="' +
            id +
            '" min="' +
            min +
            '" max="' +
            max +
            '" value="' +
            value +
            '"></label>',
    );
}
addMarkup(
    control('markSettings'),
    `
  <label>Watermark size (%)<input id="markSize" type="number" min="1" max="80" value="20" required></label>
  <label>Edge margin (%)<input id="markMargin" type="number" min="0" max="20" value="4" required></label>
  <fieldset id="logoCleanup"><legend>Logo background</legend>
    <label><input type="checkbox" id="keyLogo"> Remove an edge-connected colour</label>
    <label>Background colour<input type="color" id="keyColor" value="#ffffff"></label>
    <label>Colour tolerance (0–100)<input type="number" min="0" max="100" value="12" id="keyTolerance" required></label>
  </fieldset>`,
);
addMarkup(
    control('markPosition'),
    '<option value="top-right">Top right</option><option value="bottom-left">Bottom left</option>',
);
control('markColor').defaultValue = '#171717';
control('markColor').value = '#171717';
const previewBox = document.createElement('section');
previewBox.className = 'live-output';
previewBox.innerHTML =
    '<div class="proof-heading"><strong>Live preview</strong><label>Zoom <select id="proofZoom"><option value="fit">Fit</option><option value="actual">100%</option></select></label></div><p id="proofSize"></p><div class="proof-scroll"></div>';
dialog.querySelector('.editor-body').prepend(previewBox);
previewBox.querySelector('.proof-scroll').append(control('editPreview'));
const controlsPane = document.createElement('div');
controlsPane.className = 'edit-fields';
for (const child of [...previewBox.parentNode.children]) if (child !== previewBox) controlsPane.append(child);
previewBox.after(controlsPane);
control('previewEdit').textContent = 'Apply changes to all images';
control('previewEdit').onclick = () => commitEdits(true);
window.editorApply = () => commitEdits(false);
control('proofZoom').onchange = requestLivePreview;
editForm.oninput = editForm.onchange = requestLivePreview;
dialog.addEventListener('cancel', (event) => {
    if (editingBusy) event.preventDefault();
});
dialog.addEventListener('close', () => {
    if (dialog.open) return;
    ++previewVersion;
    editorWorkCanvas = null;
    editorImgId = null;
    logoFile = logoPromise = keyedLogo = null;
    control('editPreview').width = 1;
});
control('qualitySlider')
    .closest('.control-panel')
    .insertAdjacentHTML(
        'afterbegin',
        `
  <label class="pdf-encoding">PDF image encoding<select id="pdfEncoding"><option value="jpeg">JPEG · adjustable quality</option><option value="png">Lossless PNG · text and line art</option></select></label>`,
    );
control('pdfEncoding').onchange = () => {
    const lossless = control('pdfEncoding').value === 'png';
    control('qualitySlider').disabled = lossless;
    control('qualityVal').textContent = lossless ? 'Lossless' : control('qualitySlider').value + '%';
    updateEstimate();
};
function currentStep() {
    const r = editorCropRect,
        overlay = control('editorOverlayCanvas');
    return {
        angle: editorRotation,
        rect:
            r && r.w > 3 && r.h > 3
                ? [r.x / overlay.width, r.y / overlay.height, r.w / overlay.width, r.h / overlay.height]
                : null,
    };
}
// Keep the crop in source coordinates to avoid rasterising a page at each step.
function imageGeometry(source, steps) {
    let x = 0,
        y = 0,
        w = source.width,
        h = source.height,
        angle = 0;
    for (const step of steps) {
        angle = (angle + step.angle) % 360;
        if (!step.rect) continue;
        let [u, v, a, b] = step.rect;
        if (angle === 90) [u, v, a, b] = [v, 1 - u - a, b, a];
        else if (angle === 180) [u, v] = [1 - u - a, 1 - v - b];
        else if (angle === 270) [u, v, a, b] = [1 - v - b, u, b, a];
        x += u * w;
        y += v * h;
        w *= a;
        h *= b;
    }
    return { x, y, w, h, angle };
}
function removeBackground(canvas, hex, tolerance) {
    const count = canvas.width * canvas.height;
    if (count > 8000000) throw Error('Use a logo below 8 megapixels for background removal.');
    const result = cloneCanvas(canvas),
        ctx = result.getContext('2d');
    const image = ctx.getImageData(0, 0, result.width, result.height),
        pixels = image.data;
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const seen = new Uint8Array(count),
        queue = new Int32Array(count);
    let front = 0,
        end = 0;
    function visit(i) {
        if (seen[i]) return;
        seen[i] = 1;
        const p = i * 4;
        if (
            pixels[p + 3] &&
            Math.max(
                Math.abs(rgb[0] - pixels[p]),
                Math.abs(rgb[1] - pixels[p + 1]),
                Math.abs(rgb[2] - pixels[p + 2]),
            ) >
                tolerance * 2.55
        )
            return;
        pixels[p + 3] = 0;
        queue[end++] = i;
    }
    const w = result.width;
    for (let x = 0; x < w; x++) {
        visit(x);
        visit(count - w + x);
    }
    for (let i = 0; i < count; i += w) {
        visit(i);
        visit(i + w - 1);
    }
    while (front < end) {
        const i = queue[front++],
            col = i % w;
        if (col) visit(i - 1);
        if (col + 1 < w) visit(i + 1);
        if (i >= w) visit(i - w);
        if (i + w < count) visit(i + w);
    }
    ctx.putImageData(image, 0, 0);
    return result;
}
async function readSettings() {
    const val = (id) => control(id).value,
        num = (id) => Number(val(id));
    const settings = {
        strength: num('strength') / 100,
        threshold: num('threshold'),
        saturation: num('saturation') / 100,
        warmth: num('warmth') * 0.55,
        vignette: num('vignette') / 100,
        flipX: control('flipX').checked,
        flipY: control('flipY').checked,
        steps: [...geometrySteps, currentStep()],
        width: num('editWidth'),
        filter: val('editFilter'),
        invert: control('editInvert').checked,
        brightness: num('brightness') / 100,
        contrast: num('contrast') / 100,
        type: val('markType'),
        text: val('markText').trim(),
        size: num('markSize') / 100,
        margin: num('markMargin') / 100,
        opacity: num('markOpacity') / 100,
        color: val('markColor'),
        position: val('markPosition'),
    };
    if (settings.type === 'text' && !settings.text) throw Error('Enter the watermark text.');
    if (settings.type === 'logo') {
        const file = control('markLogo').files[0];
        if (!file) throw Error('Choose a logo image.');
        if (file !== logoFile) {
            logoFile = file;
            logoPromise = fileToCanvas(file);
            keyedLogo = null;
        }
        const remove = control('keyLogo').checked,
            color = val('keyColor'),
            tolerance = num('keyTolerance');
        const raw = await logoPromise;
        if (remove) {
            const key = color + '/' + tolerance;
            if (keyedLogo?.raw !== raw || keyedLogo.key !== key)
                keyedLogo = { raw, key, canvas: removeBackground(raw, color, tolerance) };
            settings.logo = keyedLogo.canvas;
        } else settings.logo = raw;
    }
    return settings;
}
function drawPage(source, s, limit = Infinity) {
    const g = imageGeometry(source, s.steps),
        sideways = g.angle % 180 !== 0;
    const naturalW = sideways ? g.h : g.w,
        naturalH = sideways ? g.w : g.h;
    const fullW = s.width || Math.max(1, Math.round(naturalW)),
        fullH = Math.max(1, Math.round((naturalH * fullW) / naturalW));
    if (fullW * fullH > 40000000 || Math.max(fullW, fullH) > 32767)
        throw Error('Reduce the output width. This image exceeds the canvas limit.');
    const scale = Math.min(1, limit / Math.max(fullW, fullH)),
        c = document.createElement('canvas');
    const w = (c.width = Math.max(1, Math.round(fullW * scale))),
        h = (c.height = Math.max(1, Math.round(fullH * scale)));
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(s.flipX ? -1 : 1, s.flipY ? -1 : 1);
    ctx.rotate((g.angle * Math.PI) / 180);
    const dw = sideways ? h : w,
        dh = sideways ? w : h;
    ctx.drawImage(source, g.x, g.y, g.w, g.h, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
    applyEffects(ctx, w, h, s);
    if (s.type !== 'none') {
        const margin = Math.min(w, h) * s.margin;
        ctx.globalAlpha = s.opacity;
        ctx.fillStyle = s.color;
        const fontSize = Math.max(1, Math.min(w, h) * s.size * 0.45);
        ctx.font = '600 ' + fontSize + 'px system-ui';
        ctx.textBaseline = 'top';
        const factor = s.logo ? Math.min((w * s.size) / s.logo.width, (h * s.size) / s.logo.height) : 1;
        const mw = s.logo ? s.logo.width * factor : Math.min(w - 2 * margin, ctx.measureText(s.text).width);
        const mh = s.logo ? s.logo.height * factor : fontSize;
        const x = s.position === 'center' ? (w - mw) / 2 : s.position.endsWith('left') ? margin : w - margin - mw;
        const y = s.position === 'center' ? (h - mh) / 2 : s.position.startsWith('top') ? margin : h - margin - mh;
        if (s.logo) ctx.drawImage(s.logo, x, y, mw, mh);
        else ctx.fillText(s.text, x, y, mw);
    }
    return { canvas: c, fullW, fullH };
}
function editSource(item) {
    return resetAllSources ? item.originalCanvas : item.canvas;
}
function requestLivePreview() {
    const filter = control('editFilter').value;
    control('strength').parentElement.hidden = filter === 'original';
    control('threshold').parentElement.hidden = !['mono', 'document'].includes(filter);
    for (const button of lookStrip.children)
        button.setAttribute('aria-pressed', String(button.dataset.look === filter));
    for (const field of effectsPanel.querySelectorAll('.effect input'))
        field.previousElementSibling.querySelector('output').value = field.value;
    clearTimeout(previewTimer);
    const version = ++previewVersion;
    if (!dialog.open || editingBusy) return;
    const type = control('markType').value;
    control('logoCleanup').hidden = control('logoCleanup').disabled = type !== 'logo';
    for (const id of ['markSize', 'markMargin']) control(id).disabled = type === 'none';
    const preview = control('editPreview');
    previewTimer = setTimeout(async () => {
        try {
            if (!editForm.checkValidity())
                throw Error('Complete the highlighted settings to preview these edits.');
            const settings = await readSettings();
            if (version !== previewVersion) return;
            const actual = control('proofZoom').value === 'actual';
            const limit = actual
                ? Infinity
                : Math.min(
                      2400,
                      Math.max(
                          640,
                          previewBox.clientWidth * (devicePixelRatio || 1),
                          650 * (devicePixelRatio || 1),
                      ),
                  );
            const result = drawPage(editSource(images.find((i) => i.id === editorImgId)), settings, limit);
            preview.width = result.canvas.width;
            preview.height = result.canvas.height;
            preview.getContext('2d').drawImage(result.canvas, 0, 0);
            result.canvas.width = 1;
            previewBox.classList.toggle('actual-size', actual);
            preview.hidden = false;
            control('proofSize').textContent = result.fullW + ' × ' + result.fullH + ' px at export';
            control('editError').textContent = '';
        } catch (error) {
            if (version === previewVersion) {
                preview.hidden = true;
                control('proofSize').textContent = error.message;
                control('editError').textContent = error.message;
            }
        }
    }, 65);
}
async function commitEdits(all) {
    if (editingBusy || !editForm.reportValidity()) return;
    const targets = all ? images.slice() : images.filter((i) => i.id === editorImgId);
    editingBusy = true;
    ++previewVersion;
    const modal = dialog.querySelector('.editor-modal');
    modal.inert = true;
    const staged = [];
    try {
        const settings = await readSettings();
        for (const [index, item] of targets.entries()) {
            control('proofSize').textContent =
                'Applying edits to image ' + (index + 1) + ' of ' + targets.length + '…';
            if (all) await new Promise((resolve) => setTimeout(resolve, 0));
            staged.push(drawPage(editSource(item), settings).canvas);
        }
        targets.forEach((item, i) => {
            item.previous = item.canvas;
            item.redo = null;
            item.canvas = staged[i];
            delete item.thumb;
            delete item.estimatedQuality;
        });
        closeEditor();
        renderThumbs();
        updateEstimate();
        toast('Updated ' + targets.length + ' image' + (targets.length === 1 ? '' : 's') + '.');
    } catch (error) {
        control('editError').textContent = control('proofSize').textContent = error.message;
    } finally {
        modal.inert = false;
        editingBusy = false;
    }
}

const drafts = document.createElement('details');
drafts.className = 'device-draft';
drafts.innerHTML =
    '<summary>Save an editing session on this device</summary><p>Keep the originals, applied edits, page order and PDF settings for six hours. Save again after making changes.</p><div><button type="button" id="saveDraft">Save session</button><button type="button" id="loadDraft" disabled>Restore session</button><button type="button" id="deleteDraft" disabled>Delete saved session</button></div><p id="draftStatus" role="status"></p>';
remember.closest('label').after(drafts);
const draftKey = 'image-session-v1',
    draftStatus = control('draftStatus');
let draftTimer,
    draftBusy = false;
function checkDraft(action) {
    if (!database) throw Error('Device storage is unavailable. Allow browser storage or use local downloads.');
    return cacheTransaction(action === 'read' ? 'readonly' : 'readwrite', (store) =>
        action === 'read' ? store.get(draftKey) : store.delete(draftKey),
    );
}
async function refreshDraft() {
    if (!database || draftBusy) return;
    try {
        const saved = await checkDraft('read');
        clearTimeout(draftTimer);
        const valid = saved && saved.until > Date.now();
        control('loadDraft').disabled = control('deleteDraft').disabled = !valid;
        if (valid) {
            draftStatus.textContent =
                'Saved ' +
                saved.pages.length +
                ' pages. Available until ' +
                new Date(saved.until).toLocaleTimeString() +
                '.';
            draftTimer = setTimeout(refreshDraft, Math.max(1, saved.until - Date.now()));
        } else if (saved) {
            await checkDraft('delete');
            draftStatus.textContent = 'The saved editing session expired.';
        }
    } catch (error) {
        draftStatus.textContent = error.message;
    }
}
function encodeDraft(canvas) {
    return new Promise((resolve, reject) =>
        canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(Error('Could not store an edited image.'))),
            'image/png',
        ),
    );
}
const exportFields = [
    'pageSizeSelect',
    'marginInput',
    'canvasColor',
    'qualitySlider',
    'pdfEncoding',
    'customNameInput',
];
async function draftAction(action) {
    if (draftBusy) return;
    const panel = workspace.closest('.work');
    draftBusy = true;
    try {
        if (!database) throw Error('Device storage is unavailable in this browser.');
        panel.inert = true;
        if (action === 'save') {
            if (!images.length) throw Error('Add an image before saving a session.');
            const pages = [];
            for (const item of images) {
                draftStatus.textContent = 'Saving page ' + (pages.length + 1) + ' of ' + images.length + '…';
                pages.push({
                    name: item.name,
                    file: item.file,
                    edited: item.canvas === item.originalCanvas ? null : await encodeDraft(item.canvas),
                });
            }
            const fields = Object.fromEntries(exportFields.map((id) => [id, control(id).value]));
            const saved = { pages, fields, orientation, fnMode, until: Date.now() + 21600000 };
            await cacheTransaction('readwrite', (store) => store.put(saved, draftKey));
        } else if (action === 'delete') {
            await checkDraft('delete');
            draftStatus.textContent = 'Saved editing session deleted.';
        } else {
            const saved = await checkDraft('read');
            if (!saved || saved.until <= Date.now()) throw Error('This session has expired.');
            if (images.length && !window.confirm('Replace the current pages with the saved editing session?'))
                return;
            const restored = [];
            for (const page of saved.pages) {
                const originalCanvas = await fileToCanvas(page.file);
                const canvas = page.edited ? await fileToCanvas(page.edited) : originalCanvas;
                restored.push({ id: nextId++, name: page.name, file: page.file, originalCanvas, canvas });
            }
            images = restored;
            pageIndex = 0;
            for (const id of exportFields) {
                const field = control(id);
                field.value = saved.fields[id] ?? (field.options ? field.options[0].value : field.defaultValue);
            }
            syncPaper();
            document.querySelector('.orient-btn[data-orient="' + saved.orientation + '"]')?.click();
            const nameButtons = { default: 'fnModeDefault', clean: 'fnModeClean', custom: 'fnModeCustom' };
            control(nameButtons[saved.fnMode])?.click();
            workspace.classList.add('active');
            uploadZone.classList.add('has-file');
            control('uzTitle').textContent = images.length + ' images loaded';
            control('convertBtn').disabled = control('batchBtn').disabled = false;
            onQualityInput();
            control('pdfEncoding').onchange();
            renderThumbs();
            updateFnPreview();
            updateEstimate();
            toast('Restored ' + images.length + ' pages.');
        }
    } catch (error) {
        draftStatus.textContent =
            error.name === 'QuotaExceededError'
                ? 'Browser storage is full. Your current pages are still open.'
                : error.message;
        return;
    } finally {
        draftBusy = false;
        panel.inert = false;
    }
    await refreshDraft();
}
for (const [id, action] of [
    ['saveDraft', 'save'],
    ['loadDraft', 'restore'],
    ['deleteDraft', 'delete'],
])
    control(id).onclick = () => draftAction(action);
drafts.ontoggle = () => {
    if (drafts.open) refreshDraft();
};
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshDraft();
});
