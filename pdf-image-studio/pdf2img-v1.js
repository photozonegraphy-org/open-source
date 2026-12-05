/*!
 * PhotoZone Graphy Open Source — PDF to Image
 * Copyright (c) 2026 PhotoZone Graphy
 * SPDX-License-Identifier: MIT
 */
const pdfToolBase = new URL('.', document.currentScript.src);
let pdfRendererPromise;
function loadPdfRenderer() {
    if (!pdfRendererPromise) {
        pdfRendererPromise = import(new URL('vendor/pdfjs/pdf.min.mjs', pdfToolBase).href)
            .then(lib => {
                lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', pdfToolBase).href;
                return lib;
            }).catch(error => { pdfRendererPromise = undefined; throw error; });
    }
    return pdfRendererPromise;
}
let pdfZipPromise;
function loadPdfZip() {
    if (!pdfZipPromise) pdfZipPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL('vendor/jszip/jszip.min.js', pdfToolBase).href;
        script.onload = () => resolve(window.JSZip);
        script.onerror = () => {
            pdfZipPromise = undefined;
            script.remove();
            reject(new Error('ZIP library could not load. Please try again.'));
        };
        document.head.append(script);
    });
    return pdfZipPromise;
}
window.addEventListener('scroll', () => { const d = document.documentElement.scrollHeight - window.innerHeight; document.getElementById('readProgress').style.width = (d > 0 ? (window.scrollY / d) * 100 : 0) + '%'; }, { passive: true });
const rObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); rObs.unobserve(e.target); } }), { threshold: .06, rootMargin: '0px 0px -28px 0px' });
document.querySelectorAll('[data-r]').forEach(el => rObs.observe(el));
let mode = 'single', selectedFile = null, multiFiles = [], customEnabled = false, pendingCustomName = '', convertedImages = [], currentView = 'list', allSelected = false, lightboxIndex = 0;
const builtinPresets = { web: { dpi: 96, jpg: 80, format: 'jpeg' }, print: { dpi: 300, jpg: 95, format: 'jpeg' }, thumb: { dpi: 72, jpg: 70, format: 'jpeg' }, max: { dpi: 300, jpg: 100, format: 'png' } };
function loadCustomPresets() { try { return JSON.parse(localStorage.getItem('pzg-presets') || '{}'); } catch { return {}; } }
function renderCustomPresets() {
    const customs = loadCustomPresets();
    document.querySelectorAll('.preset-chip[data-custom]').forEach(el => el.remove());
    const row = document.getElementById('presetRow');
    Object.entries(customs).forEach(([name, cfg]) => {
        const btn = document.createElement('button'); btn.className = 'preset-chip'; btn.setAttribute('data-custom', name);
        btn.append(document.createTextNode('⭐ ' + name + ' '));
        const remove = document.createElement('span');
        remove.textContent = '×';
        remove.style.cssText = 'margin-left:4px;opacity:.5;cursor:pointer';
        remove.addEventListener('click', event => deletePreset(name, event));
        btn.append(remove);
        btn.addEventListener('click', () => applyPreset(null, cfg)); row.appendChild(btn);
    });
}
function applyPreset(key, cfg = null) {
    const p = cfg || builtinPresets[key]; if (!p) return;
    document.getElementById('dpiSlider').value = p.dpi; document.getElementById('dpiValue').textContent = p.dpi + ' DPI';
    document.getElementById('jpgSlider').value = p.jpg; document.getElementById('jpgValue').textContent = p.jpg + '%';
    const radio = document.querySelector(`input[name="format"][value="${p.format}"]`); if (radio) { radio.checked = true; updateJpgPanel(); }
    document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
    if (key) { const chip = document.querySelector(`.preset-chip[data-preset="${key}"]`); if (chip) chip.classList.add('active'); }
}
function saveCustomPreset() {
    const name = document.getElementById('presetNameInput').value.trim(); if (!name) return;
    const dpi = parseInt(document.getElementById('dpiSlider').value), jpg = parseInt(document.getElementById('jpgSlider').value), format = document.querySelector('input[name="format"]:checked').value;
    const customs = loadCustomPresets(); customs[name] = { dpi, jpg, format }; localStorage.setItem('pzg-presets', JSON.stringify(customs));
    document.getElementById('presetNameInput').value = ''; renderCustomPresets();
}
function deletePreset(name, e) { e.stopPropagation(); const customs = loadCustomPresets(); delete customs[name]; localStorage.setItem('pzg-presets', JSON.stringify(customs)); renderCustomPresets(); }
renderCustomPresets();
function toggleExpandPanel(header) {
    header.parentElement.classList.toggle('open');
}

function switchMode(m) {
    mode = m;
    document.getElementById('tabSingle').classList.toggle('active', m === 'single');
    document.getElementById('tabMulti').classList.toggle('active', m === 'multi');
    const fi = document.getElementById('fileInput'); fi.multiple = m === 'multi';
    document.getElementById('uploadText').textContent = m === 'multi' ? 'Click to upload PDFs or drag and drop' : 'Click to upload or drag and drop';
    document.getElementById('uploadHint').textContent = m === 'multi' ? 'Select 2–5 PDF files · Max 50MB each' : 'PDF files only · Max 50MB each';
    clearFiles();
}
const uploadArea = document.getElementById('uploadArea'), fileInput = document.getElementById('fileInput');
uploadArea.addEventListener('click', () => fileInput.click());
uploadArea.addEventListener('dragover', e => { e.preventDefault(); uploadArea.classList.add('dragover'); });
uploadArea.addEventListener('dragleave', () => uploadArea.classList.remove('dragover'));
uploadArea.addEventListener('drop', e => { e.preventDefault(); uploadArea.classList.remove('dragover'); const files = Array.from(e.dataTransfer.files).filter(f => f.type === 'application/pdf'); if (mode === 'multi') handleMultiFiles(files); else if (files.length) handleSingleFile(files[0]); });
fileInput.addEventListener('change', e => { const files = Array.from(e.target.files); if (mode === 'multi') handleMultiFiles(files); else if (files.length) handleSingleFile(files[0]); fileInput.value = ''; });
function handleSingleFile(file) {
    if (file.type !== 'application/pdf') { showError('Please select a valid PDF file.'); return; }
    if (file.size > 50 * 1024 * 1024) { showError('File exceeds 50MB limit.'); return; }
    selectedFile = file; document.getElementById('fileName').textContent = file.name + ' (' + formatSize(file.size) + ')';
    document.getElementById('fileInfo').classList.add('show'); document.getElementById('convertBtn').disabled = false;
    hideError(); document.getElementById('results').innerHTML = ''; document.getElementById('resultsToolbar').classList.remove('show'); convertedImages = [];
}
function handleMultiFiles(files) {
    const valid = files.filter(f => f.type === 'application/pdf' && f.size <= 50 * 1024 * 1024);
    if (!valid.length) { showError('No valid PDF files found (max 50MB each).'); return; }
    if (valid.length > 5) showError('Maximum 5 PDFs at once. First 5 will be used.');
    multiFiles = valid.slice(0, 5); renderQueue(); document.getElementById('convertBtn').disabled = multiFiles.length === 0;
    hideError(); document.getElementById('results').innerHTML = ''; document.getElementById('resultsToolbar').classList.remove('show'); convertedImages = [];
}
function renderQueue() {
    const list = document.getElementById('fileQueueList'), queue = document.getElementById('fileQueue'); list.innerHTML = '';
    if (!multiFiles.length) { queue.classList.remove('show'); return; }
    queue.classList.add('show'); document.getElementById('queueCount').textContent = multiFiles.length + ' file' + (multiFiles.length > 1 ? 's' : '');
    multiFiles.forEach((f, i) => {
        const item = document.createElement('div'); item.className = 'file-queue-item';
        item.innerHTML = `<i class="fa-solid fa-file-pdf"></i><span class="fq-name">${escHtml(f.name)}</span><span class="fq-size">${formatSize(f.size)}</span><button class="fq-remove" onclick="removeQueueFile(${i})"><i class="fa-solid fa-times"></i></button>`;
        list.appendChild(item);
    });
}
function removeQueueFile(idx) { multiFiles.splice(idx, 1); renderQueue(); document.getElementById('convertBtn').disabled = multiFiles.length === 0; }
function clearFiles() {
    selectedFile = null; multiFiles = []; document.getElementById('fileInfo').classList.remove('show'); document.getElementById('fileQueue').classList.remove('show');
    document.getElementById('convertBtn').disabled = true; document.getElementById('results').innerHTML = ''; document.getElementById('resultsToolbar').classList.remove('show');
    document.getElementById('progressContainer').classList.remove('show'); convertedImages = []; hideError();
}

document.getElementById('dpiSlider').addEventListener('input', e => {
    const v = e.target.value; document.getElementById('dpiValue').textContent = v >= 300 ? `Max (${v} DPI)` : `${v} DPI`;
    document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
});
document.getElementById('jpgSlider').addEventListener('input', e => { document.getElementById('jpgValue').textContent = e.target.value + '%'; document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active')); });
document.querySelectorAll('input[name="format"]').forEach(r => r.addEventListener('change', updateJpgPanel));
function updateJpgPanel() { const fmt = document.querySelector('input[name="format"]:checked').value; document.getElementById('jpgQualityPanel').style.opacity = fmt === 'png' ? '0.45' : '1'; }

const customToggle = document.getElementById('customToggle'), modalOverlay = document.getElementById('filenameModal'), modalInput = document.getElementById('modalCustomName');
customToggle.addEventListener('click', () => {
    if (!customEnabled) { modalOverlay.classList.add('show'); modalInput.value = pendingCustomName || ''; setTimeout(() => modalInput.focus(), 50); }
    else { customEnabled = false; customToggle.classList.remove('active'); }
});
document.getElementById('modalCancel').addEventListener('click', () => modalOverlay.classList.remove('show'));
document.getElementById('modalConfirm').addEventListener('click', () => {
    const n = modalInput.value.trim(); if (!n) { modalInput.style.borderColor = 'var(--terra)'; return; }
    modalInput.style.borderColor = ''; pendingCustomName = n; customEnabled = true; customToggle.classList.add('active'); modalOverlay.classList.remove('show');
});
modalInput.addEventListener('keydown', e => { if (e.key === 'Enter') document.getElementById('modalConfirm').click(); });
document.getElementById('convertBtn').addEventListener('click', convertAll);
async function convertAll() {
    const filesToConvert = mode === 'multi' ? multiFiles : (selectedFile ? [selectedFile] : []); if (!filesToConvert.length) return;
    allSelected = false; document.getElementById('selectAllLabel').textContent = 'Select All';
    convertedImages = []; document.getElementById('results').innerHTML = ''; document.getElementById('resultsToolbar').classList.remove('show'); hideError();
    const dpi = parseInt(document.getElementById('dpiSlider').value), jpgQuality = parseInt(document.getElementById('jpgSlider').value) / 100;
    const fmt = document.querySelector('input[name="format"]:checked').value;
    const pageFrom = parseInt(document.getElementById('pageFrom').value) || 1;
    const pageTo = parseInt(document.getElementById('pageTo').value) || 999999;
    const scale = dpi / 72;
    let mime = 'image/jpeg', ext = 'jpg';
    if (fmt === 'png') { mime = 'image/png'; ext = 'png'; }
    if (fmt === 'webp') { mime = 'image/webp'; ext = 'webp'; }
    const convBtn = document.getElementById('convertBtn'), convIcon = document.getElementById('convertIcon');
    convBtn.disabled = true; convIcon.className = 'fa-solid fa-circle-notch spin';
    const progress = document.getElementById('progressContainer'), fill = document.getElementById('progressFill'), ptext = document.getElementById('progressText'), pdetail = document.getElementById('progressDetails');
    progress.classList.add('show'); fill.style.width = '0%';
    const form = convBtn.closest('.tool-card');
    if (form) form.inert = true;
    try {
        const pdfjsLib = await loadPdfRenderer();
        let totalConverted = 0;
        for (let fi = 0; fi < filesToConvert.length; fi++) {
            const file = filesToConvert[fi]; ptext.textContent = `Loading PDF ${fi + 1} of ${filesToConvert.length}: ${file.name}`;
            const buffer = await file.arrayBuffer(); const task = pdfjsLib.getDocument({
                data: buffer, isEvalSupported: false, cMapPacked: true,
                cMapUrl: new URL('vendor/pdfjs/cmaps/', pdfToolBase).href,
                standardFontDataUrl: new URL('vendor/pdfjs/standard_fonts/', pdfToolBase).href,
                wasmUrl: new URL('vendor/pdfjs/wasm/', pdfToolBase).href
            });
            try {
                const pdf = await task.promise;
                const total = pdf.numPages;
                const from = Math.max(1, pageFrom), to = Math.min(total, pageTo);
                let baseName = file.name.replace(/\.pdf$/i, '') || 'document';
                if (customEnabled && pendingCustomName) baseName = pendingCustomName;
                if (mode === 'multi') baseName = file.name.replace(/\.pdf$/i, '');
                for (let p = from; p <= to; p++) {
                    const globalProgress = ((fi / filesToConvert.length) + (((p - from) / Math.max(1, to - from + 1)) / filesToConvert.length)) * 100;
                    fill.style.width = globalProgress + '%'; ptext.textContent = `PDF ${fi + 1}/${filesToConvert.length} — Page ${p}/${to}`; pdetail.textContent = `${Math.round(globalProgress)}% complete · ${totalConverted} images done`;
                    const page = await pdf.getPage(p); const vp = page.getViewport({ scale }); const cvs = document.createElement('canvas'); const ctx = cvs.getContext('2d'); cvs.width = vp.width; cvs.height = vp.height;
                    await page.render({ canvasContext: ctx, viewport: vp, background: 'white' }).promise;
                    const dataUrl = cvs.toDataURL(mime, fmt !== 'png' ? jpgQuality : undefined); const outName = `${baseName}_page${p}.${ext}`;
                    convertedImages.push({ dataUrl, fileName: outName, pageNum: p, width: vp.width, height: vp.height, pdfName: file.name });
                    addResultItem(convertedImages.length - 1); totalConverted++;
                    cvs.width = cvs.height = 0;
                    page.cleanup();
                }
            } finally { await task.destroy(); }
        }
        fill.style.width = '100%'; ptext.textContent = `✓ Done — ${totalConverted} image${totalConverted !== 1 ? 's' : ''} converted`; pdetail.textContent = '';
        const tb = document.getElementById('resultsToolbar'); tb.classList.add('show'); document.getElementById('resultCount').innerHTML = `<strong>${totalConverted}</strong> image${totalConverted !== 1 ? 's' : ''}`; updateZipBtn();
    } catch (err) { console.error(err); showError('Conversion error: ' + err.message); }
    finally { if (form) form.inert = false; convBtn.disabled = (mode === 'single' ? !selectedFile : multiFiles.length === 0); convIcon.className = 'fa-solid fa-sync-alt'; }
}
function addResultItem(idx) {
    const { dataUrl, fileName, pageNum, width, height, pdfName } = convertedImages[idx]; const results = document.getElementById('results');
    const div = document.createElement('div'); div.className = 'image-preview show'; div.setAttribute('data-idx', idx);
    div.innerHTML = `<div class="preview-header"><div class="preview-header-left"><input type="checkbox" class="preview-checkbox" onchange="onCheckboxChange(${idx},this.checked)"><span><i class="fa-solid fa-image" style="margin-right:.4rem"></i>${escHtml(fileName)}</span></div><span style="font-size:.76rem;color:var(--ink5)">${width}×${height}px</span></div><div class="preview-content"><img src="${dataUrl}" alt="Page ${pageNum}" onclick="openLightbox(${idx})" loading="lazy"><div class="preview-meta">${escHtml(pdfName)} · Page ${pageNum} · ${width}×${height}px</div><a href="${dataUrl}" download="${escHtml(fileName)}" class="download-btn"><i class="fa-solid fa-download"></i> Download</a></div>`;
    results.appendChild(div);
}
function onCheckboxChange(idx, checked) { const el = document.querySelector(`.image-preview[data-idx="${idx}"]`); if (el) el.classList.toggle('selected', checked); updateZipBtn(); }
function toggleSelectAll() { allSelected = !allSelected; document.querySelectorAll('.preview-checkbox').forEach(cb => { cb.checked = allSelected; const card = cb.closest('.image-preview'); if (card) card.classList.toggle('selected', allSelected); }); document.getElementById('selectAllLabel').textContent = allSelected ? 'Deselect All' : 'Select All'; updateZipBtn(); }
function updateZipBtn() { const checked = document.querySelectorAll('.preview-checkbox:checked').length; const btn = document.getElementById('zipBtn'); btn.disabled = checked === 0; btn.innerHTML = checked > 0 ? `<i class="fa-solid fa-file-zipper"></i> ZIP (${checked})` : `<i class="fa-solid fa-file-zipper"></i> Download ZIP`; }
async function downloadZip() {
    const checked = []; document.querySelectorAll('.preview-checkbox:checked').forEach(cb => { const card = cb.closest('.image-preview'); if (card) checked.push(parseInt(card.getAttribute('data-idx'))); }); if (!checked.length) return;
    const btn = document.getElementById('zipBtn'); btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-circle-notch spin"></i> Zipping…';
    try {
        const selected = checked.map(index => convertedImages[index]);
        const Zip = await loadPdfZip();
        const zip = new Zip();
        const used = new Set();
        for (const img of selected) {
            const clean = img.fileName.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^[. ]+/, '_');
            const dot = clean.lastIndexOf('.');
            let name = clean, number = 2;
            while (used.has(name.toLowerCase())) name = clean.slice(0, dot) + '-' + number++ + clean.slice(dot);
            used.add(name.toLowerCase());
            zip.file(name, img.dataUrl.split(',')[1], { base64: true });
        }
        const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'converted_images.zip';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
        showError('ZIP download failed: ' + error.message);
    } finally { updateZipBtn(); }
}
function setView(v) { currentView = v; const res = document.getElementById('results'); res.classList.toggle('grid-view', v === 'grid'); document.getElementById('btnList').classList.toggle('active', v === 'list'); document.getElementById('btnGrid').classList.toggle('active', v === 'grid'); }
function openLightbox(idx) { lightboxIndex = idx; const img = convertedImages[idx]; document.getElementById('lightboxImg').src = img.dataUrl; document.getElementById('lightboxCaption').textContent = `${img.fileName} · ${img.width}×${img.height}px`; document.getElementById('lightbox').classList.add('show'); document.getElementById('lbPrev').style.display = idx > 0 ? 'flex' : 'none'; document.getElementById('lbNext').style.display = idx < convertedImages.length - 1 ? 'flex' : 'none'; }
function closeLightbox(e) { if (e.target === document.getElementById('lightbox')) closeLightboxDirect(); }
function closeLightboxDirect() { document.getElementById('lightbox').classList.remove('show'); }
function lightboxNav(dir) { openLightbox(lightboxIndex + dir); }
document.addEventListener('keydown', e => { const lb = document.getElementById('lightbox'); if (!lb.classList.contains('show')) return; if (e.key === 'Escape') closeLightboxDirect(); if (e.key === 'ArrowLeft' && lightboxIndex > 0) lightboxNav(-1); if (e.key === 'ArrowRight' && lightboxIndex < convertedImages.length - 1) lightboxNav(1); });
function showError(msg) { const el = document.getElementById('errorMessage'); document.getElementById('errorText').textContent = msg; el.classList.add('show'); }
function hideError() { document.getElementById('errorMessage').classList.remove('show'); }
function formatSize(bytes) { if (bytes < 1024) return bytes + ' B'; if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'; return (bytes / 1024 / 1024).toFixed(1) + ' MB'; }
function escHtml(str) { return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
