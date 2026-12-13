// This file runs after editor.js inside the workspace bundle.
const toolbar = workspace.querySelector('.ws-toolbar');
const settingsPanel = document.querySelector('.settings-panel');
const paper = control('pageSizeSelect');
paper.options[0].textContent = 'Fit to image';
const settingsGrid = settingsPanel.querySelector('.settings-grid');
const proof = document.createElement('section');
proof.hidden = true;
proof.className = 'sheet-preview';
proof.innerHTML = `
    <canvas id="sheetCanvas" aria-label="Combined PDF page layout"></canvas>
    <p id="sheetInfo" role="status"></p>
    <div class="sheet-nav"><button id="sheetBack">Previous</button><button id="sheetNext">Next</button></div>`;
thumbGrid.after(proof);
let sheetIndex = 0;

workspace.querySelector('.resultHead').append(control('wsCount'));
workspace.querySelector('.resultHead').append(control('view'));
addMarkup(workspace.querySelector('.resultHead'), '<button id="showProof">Print preview</button>');
workspace.querySelector('#empty').replaceChildren(uploadZone);
uploadZone.querySelector('.uz-sub').textContent = 'JPG, PNG, WebP, GIF or BMP · Up to 40 MP each';
uploadZone.querySelector('.uz-title').textContent = 'Drop images here';
addMarkup(toolbar, '<button id="addImages">+ Add images</button>');
control('addImages').onclick = () => fileInput.click();
control('view').className = 'view-mode';
control('showProof').onclick = () => {
    proof.hidden = !proof.hidden;
    sheetIndex = 0;
    renderSheet();
};
for (const [id, delta] of [
    ['sheetBack', -1],
    ['sheetNext', 1],
]) {
    control(id).onclick = () => {
        sheetIndex += delta;
        renderSheet();
    };
}

for (const [id, name] of Object.entries({
    a5: 'A5',
    a6: 'A6',
    photo: '4 × 6 in',
    portrait: '5 × 7 in',
    square: 'Square 210 mm',
    custom: 'Custom paper',
})) {
    paper.add(new Option(name, id));
}
addMarkup(control('orientToggle'), '<button class="orient-btn" data-orient="auto" type="button">Auto</button>');
control('orientToggle').lastElementChild.onclick = (event) => setOrientation('auto', event.currentTarget);
settingsGrid.insertAdjacentHTML(
    'afterbegin',
    `
    <label>Images per PDF page<select id="perSheet">
        <option value="1">One image</option><option value="2">2 · Pair</option>
        <option value="4">4 · Contact sheet</option><option value="6">6 · Contact sheet</option>
        <option value="9">9 · Contact sheet</option></select></label>
    <label id="gapLabel" hidden>Gap (mm)<input type="number" id="gap" min="0" max="100" value="4"></label>`,
);
paper.parentElement.insertAdjacentHTML(
    'afterend',
    `
    <div id="customPaper" hidden><label>Short edge (mm)<input id="customWidth" type="number" min="10" max="5080" value="210"></label>
    <label>Long edge (mm)<input id="customHeight" type="number" min="10" max="5080" value="297"></label></div>
    <label id="density">Print DPI<input type="number" id="dpi" min="36" max="1200" value="96"></label>`,
);
addMarkup(
    settingsGrid,
    `
    <label>Page numbers<select id="pageNumbers"><option value="off">Off</option><option value="on">Bottom center</option></select></label>
    <label>Image frame<select id="frame"><option value="">None</option><option value="#17212b">Charcoal</option><option value="#b7c2ce">Silver</option><option value="#ffffff">White</option></select></label>`,
);
settingsPanel.querySelector('.estimate-row').insertAdjacentHTML(
    'beforebegin',
    `
    <details class="metadata"><summary>Document details</summary>
        <label>PDF title<input id="docTitle" maxlength="180"></label>
        <label>Author<input id="docAuthor" maxlength="120"></label>
        <label>Subject<input id="docSubject" maxlength="240"></label>
        <small>These fields are embedded in the exported files.</small>
    </details>`,
);
exportFields.push(
    'perSheet',
    'gap',
    'customWidth',
    'customHeight',
    'dpi',
    'pageNumbers',
    'frame',
    'docTitle',
    'docAuthor',
    'docSubject',
);

function syncPaper() {
    const single = control('perSheet').value === '1';
    paper.options[0].disabled = !single;
    if (!single && paper.value === 'fit') paper.value = 'a4';
    control('gapLabel').hidden = single;
    control('density').hidden = paper.value !== 'fit';
    control('customPaper').hidden = paper.value !== 'custom';
    control('orientToggle').closest('.control-panel').hidden = paper.value === 'fit';
}
settingsGrid.addEventListener('input', () => {
    syncPaper();
    updateEstimate();
});

function renderSheet() {
    const empty = images.length === 0;
    if (empty) proof.hidden = true;
    control('view').hidden = empty || !proof.hidden;
    control('showProof').disabled = empty;
    control('showProof').textContent = proof.hidden ? 'Print preview' : 'Arrange images';
    toolbar.hidden = empty;
    thumbGrid.hidden = !proof.hidden || empty;
    workspace.querySelector('.pager').hidden = !proof.hidden || images.length <= 24;
    control('convertBtn').disabled = control('batchBtn').disabled = empty;
    if (proof.hidden) return;

    const opts = exportOptions();
    const total = Math.ceil(images.length / opts.perSheet);
    sheetIndex = Math.max(0, Math.min(sheetIndex, total - 1));
    control('sheetBack').disabled = sheetIndex === 0;
    control('sheetNext').disabled = sheetIndex === total - 1;
    const group = images.slice(sheetIndex * opts.perSheet, (sheetIndex + 1) * opts.perSheet);
    const canvas = control('sheetCanvas');
    const info = control('sheetInfo');
    try {
        const { pageWidth, pageHeight, boxes } = PhotoZonePDF.sheetLayout(group, opts);
        const scale = 1400 / Math.max(pageWidth, pageHeight);
        canvas.width = Math.max(1, Math.round(pageWidth * scale));
        canvas.height = Math.max(1, Math.round(pageHeight * scale));
        const ctx = canvas.getContext('2d');
        ctx.scale(scale, scale);
        ctx.fillStyle = opts.background;
        ctx.fillRect(0, 0, pageWidth, pageHeight);
        boxes.forEach(({ x, y, width, height }, idx) => {
            ctx.drawImage(group[idx].canvas, x, y, width, height);
            if (opts.border) {
                ctx.strokeStyle = opts.border;
                ctx.lineWidth = 0.35;
                ctx.strokeRect(x, y, width, height);
            }
        });
        if (opts.numbers) {
            ctx.fillStyle = PhotoZonePDF.footerColor(opts.background);
            ctx.textAlign = 'center';
            ctx.font = '3.528px Arial';
            ctx.fillText(sheetIndex + 1 + ' / ' + total, pageWidth / 2, pageHeight - 3);
        }
        info.textContent =
            'Sheet ' +
            (sheetIndex + 1) +
            ' of ' +
            total +
            ' · ' +
            pageWidth.toFixed(1) +
            ' × ' +
            pageHeight.toFixed(1) +
            ' mm';
        canvas.hidden = false;
    } catch (error) {
        canvas.hidden = true;
        info.textContent = error.message;
    }
}
const lookStrip = document.createElement('div');
lookStrip.className = 'look-strip';
lookStrip.setAttribute('role', 'group');
lookStrip.setAttribute('aria-label', 'Filter previews');
previewBox.append(lookStrip);
function buildLookStrip(source) {
    lookStrip.replaceChildren();
    for (const [id, label] of Object.entries(looks)) {
        const thumb = document.createElement('canvas');
        thumb.width = 144;
        thumb.height = 96;
        const ctx = thumb.getContext('2d');
        const scale = Math.max(144 / source.width, 96 / source.height);
        const w = source.width * scale,
            h = source.height * scale;
        ctx.drawImage(source, (144 - w) / 2, (96 - h) / 2, w, h);
        applyEffects(ctx, 144, 96, {
            filter: id,
            brightness: 1,
            contrast: 1,
            saturation: 1,
            warmth: 0,
            vignette: 0,
            strength: 1,
            threshold: 128,
        });
        const button = document.createElement('button');
        button.dataset.look = id;
        button.setAttribute('aria-pressed', String(id === control('editFilter').value));
        button.append(thumb, label);
        button.onclick = () => {
            control('editFilter').value = id;
            requestLivePreview();
        };
        lookStrip.append(button);
    }
}

const cropButtons = document.createElement('div');
cropButtons.className = 'crop-presets';
cropButtons.append('Center crop');
for (const [label, ratio] of [
    ['1:1', 1],
    ['4:5', 4 / 5],
    ['3:2', 3 / 2],
    ['4:3', 4 / 3],
    ['16:9', 16 / 9],
]) {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => {
        const { width, height } = control('editorOverlayCanvas');
        const w = Math.min(width, height * ratio),
            h = w / ratio;
        editorCropRect = { x: (width - w) / 2, y: (height - h) / 2, w, h };
        drawEditorOverlay();
    };
    cropButtons.append(button);
}
control('editorCropInfo').after(cropButtons);
syncPaper();
renderThumbs();
