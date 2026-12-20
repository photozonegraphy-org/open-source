"use strict";
function printEngine() {
  const mm = 25.4,
    pt = 72 / mm;
  const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
  const sizes = {};
  for (const [n, w, h] of [
    ["Wallet", 3.5, 2.5],
    ["Business card", 3.5, 2],
    ["4 × 6", 6, 4],
    ["5 × 7", 7, 5],
    ["6 × 8", 8, 6],
    ["8 × 10", 10, 8],
    ["8 × 12", 12, 8],
    ["11 × 14", 14, 11],
    ["12 × 18", 18, 12],
    ["16 × 20", 20, 16],
    ["16 × 24", 24, 16],
    ["20 × 30", 30, 20],
    ["24 × 36", 36, 24],
    ["4 × 4", 4, 4],
    ["6 × 6", 6, 6],
    ["8 × 8", 8, 8],
    ["12 × 12", 12, 12],
    ["Panorama", 36, 12],
    ["Letter", 11, 8.5],
    ["Legal", 14, 8.5],
    ["Tabloid", 17, 11],
    ["Super B", 19, 13],
  ])
    sizes[n] = [w * mm, h * mm];
  Object.assign(sizes, {
    A6: [148, 105],
    A5: [210, 148],
    A4: [297, 210],
    A3: [420, 297],
    "A3+": [483, 329],
    A2: [594, 420],
    A1: [841, 594],
    A0: [1189, 841],
    B5: [250, 176],
    B4: [353, 250],
  });
  const modes = ["print", "copies", "contact", "poster"];
  const defaults = {
    mode: "print",
    width: 177.8,
    height: 127,
    sw: 210,
    sh: 297,
    margin: 10,
    gap: 4,
    overlap: 8,
    columns: 3,
    rows: 4,
    copies: 0,
    marks: true,
    bleed: 0,
    border: 5,
    band: 0,
    caption: "none",
    paper: "#ffffff",
    ink: "#172633",
    line: 0,
    ppi: 300,
    brightness: 100,
    contrast: 100,
    color: 100,
    mono: false,
  };
  const crop = { fit: "fill", zoom: 100, x: 50, y: 50, rot: 0, mirror: false };
  const limits = {
    width: [20, 2500],
    height: [20, 2500],
    sw: [60, 1200],
    sh: [60, 1200],
    margin: [0, 80],
    gap: [0, 40],
    overlap: [0, 40],
    columns: [1, 10],
    rows: [1, 12],
    copies: [0, 100],
    bleed: [0, 15],
    border: [0, 80],
    band: [0, 50],
    line: [0, 2],
    ppi: [72, 600],
    brightness: [40, 160],
    contrast: [40, 160],
    color: [0, 180],
  };
  const intFields = ["columns", "rows", "copies", "ppi"];
  function settings(data) {
    const s = {};
    for (const [k, fallback] of Object.entries(defaults)) {
      const v = data[k] ?? fallback;
      if (typeof v !== typeof fallback) throw Error("Invalid setting for " + k + ".");
      if (limits[k]) {
        const [lo, hi] = limits[k];
        if (!Number.isFinite(v) || v < lo || v > hi || (intFields.includes(k) && !Number.isInteger(v)))
          throw Error(k + " must be between " + lo + " and " + hi + ".");
      }
      s[k] = v;
    }
    if (
      !modes.includes(s.mode) ||
      !["none", "name", "number", "custom"].includes(s.caption) ||
      ![s.paper, s.ink].every((c) => /^#[0-9a-f]{6}$/i.test(c))
    )
      throw Error("Invalid print layout.");
    return s;
  }
  const cell = (x, y, w, h, i, bleed = 0) => ({ x, y, w, h, i, bleed });
  function plan(input, count) {
    const s = settings(input);
    if (!Number.isInteger(count) || count < 1 || count > 32) throw Error("Open between 1 and 32 photos.");
    const { width: w, height: h, sw, sh, mode, bleed, margin, gap, overlap } = s;
    const pages = [],
      maps = [];
    const paper = (w, h, cells, extra = {}) => ({ w, h, cells, ...extra });
    const aw = sw - 2 * margin,
      ah = sh - 2 * margin;
    let info = "",
      capacity = 1;
    if (mode === "print") {
      for (let i = 0; i < count; i++)
        pages.push(paper(w + 2 * bleed, h + 2 * bleed, [cell(bleed, bleed, w, h, i, bleed)]));
      info = bleed ? "The file includes bleed outside the trim." : "One finished print per page.";
    } else if (mode === "poster") {
      if (margin < 8) throw Error("Allow at least 8 mm around poster tiles for marks and labels.");
      if (Math.min(aw, ah) <= overlap + 5)
        throw Error("Choose larger paper or reduce the margin and overlap.");
      const nx = Math.max(1, Math.ceil((w - overlap) / (aw - overlap) - 1e-9)),
        ny = Math.max(1, Math.ceil((h - overlap) / (ah - overlap) - 1e-9));
      const tw = (w + overlap * (nx - 1)) / nx,
        th = (h + overlap * (ny - 1)) / ny;
      capacity = nx * ny;
      if (capacity * count > 120)
        throw Error("Over 120 sheets. Use larger paper, fewer photos or a smaller poster.");
      for (let i = 0; i < count; i++) {
        const tiles = [];
        for (let row = 0; row < ny; row++)
          for (let col = 0; col < nx; col++) {
            const u = col * (tw - overlap),
              v = row * (th - overlap),
              x = (sw - tw) / 2,
              y = (sh - th) / 2;
            const tile = { x, y, w: tw, h: th, u, v, row, col, nx, ny };
            tiles.push(tile);
            pages.push(paper(sw, sh, [cell(x - u, y - v, w, h, i)], { tile }));
          }
        maps.push(paper(w, h, [cell(0, 0, w, h, i)], { tiles }));
      }
      info =
        nx +
        " across × " +
        ny +
        " down · " +
        capacity +
        " sheet" +
        (capacity === 1 ? "" : "s") +
        " per poster.";
    } else {
      const copies = mode === "copies";
      const cols = copies ? Math.floor((aw + gap + 1e-7) / (w + gap)) : s.columns,
        rows = copies ? Math.floor((ah + gap + 1e-7) / (h + gap)) : s.rows;
      const cw = copies ? w : (aw - (cols - 1) * gap) / cols,
        ch = copies ? h : (ah - (rows - 1) * gap) / rows;
      if (cols < 1 || rows < 1 || Math.min(cw, ch) < 8)
        throw Error(
          copies
            ? "No print fits. Rotate the sheet, reduce the print size or use larger paper."
            : "Make more room by reducing the grid, margin or gap.",
        );
      const slots = cols * rows;
      if (copies && s.copies > slots)
        throw Error("Only " + slots + " copies fit. Set copies to 0 to fill the sheet.");
      capacity = copies ? s.copies || slots : slots;
      if (copies && capacity > 100) throw Error("Set the number of copies to 100 or fewer.");
      const usedCols = Math.min(cols, capacity),
        usedRows = Math.ceil(capacity / cols);
      const x = (sw - usedCols * cw - (usedCols - 1) * gap) / 2,
        y = (sh - usedRows * ch - (usedRows - 1) * gap) / 2;
      for (let k = 0; k < count; k += copies ? 1 : capacity) {
        const cells = [];
        for (let j = 0; j < capacity && (copies || k + j < count); j++)
          cells.push(
            cell(
              x + (j % cols) * (cw + gap),
              y + Math.floor(j / cols) * (ch + gap),
              cw,
              ch,
              copies ? k : k + j,
            ),
          );
        pages.push(paper(sw, sh, cells));
      }
      info = copies
        ? capacity + " copies per sheet · " + slots + " maximum."
        : cols + " columns × " + rows + " rows · " + slots + " photos per sheet.";
    }
    frame(pages[0].cells[0], s);
    return { pages, maps, info, capacity };
  }
  // Distances use millimeters from the top left. A zero border extends
  // the photograph through bleed. A mat instead extends the paper color.
  function frame(c, s) {
    const b = s.border || -c.bleed;
    const band = s.caption === "none" ? 0 : s.band;
    const w = c.w - 2 * b,
      h = c.h - b - (band ? s.border : b) - band;
    if (w < 5 || h < 5 || s.line * 2 >= Math.min(w, h))
      throw Error("The border or caption leaves too little room for the photo.");
    return { x: c.x + b, y: c.y + b, w, h, band };
  }
  function placement(c, s, item) {
    const box = frame(c, s),
      rotated = item.rot % 180 !== 0;
    const W = rotated ? item.h : item.w,
      H = rotated ? item.w : item.h;
    const scale = ((item.fit === "fit" ? Math.min : Math.max)(box.w / W, box.h / H) * item.zoom) / 100;
    const w = W * scale,
      h = H * scale,
      x = box.x + ((box.w - w) * item.x) / 100,
      y = box.y + ((box.h - h) * item.y) / 100;
    return { box, x, y, w, h, ppi: mm / scale, retained: Math.min(1, box.w / w) * Math.min(1, box.h / h) };
  }
  function resolution(page, ppi) {
    const w = Math.round((page.w * ppi) / mm),
      h = Math.round((page.h * ppi) / mm);
    return { w, h, valid: w > 0 && h > 0 && w * h <= 32000000 && Math.max(w, h) <= 16000 };
  }
  function check(page, s) {
    const px = resolution(page, s.ppi);
    if (!px.valid)
      throw Error("One sheet exceeds 32 MP or 16,000 px. Lower the PPI, reduce paper size or choose Poster.");
    return px;
  }
  // A JFIF APP0 header stores pixels per inch. The PNG pHYs chunk
  // uses pixels per meter and includes a CRC over the type and payload.
  function density(bytes, ppi) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint16(0) === 0xffd8) {
      let out;
      if (view.getUint16(2) === 0xffe0 && view.getUint32(6) === 0x4a464946 && view.getUint16(4) >= 16)
        out = bytes.slice();
      else {
        out = new Uint8Array(bytes.length + 18);
        out.set([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 2, 1, 0, 0, 0, 0, 0, 0]);
        out.set(bytes.subarray(2), 20);
      }
      const v = new DataView(out.buffer, out.byteOffset);
      out[13] = 1;
      v.setUint16(14, ppi);
      v.setUint16(16, ppi);
      return out;
    }
    if (view.getUint32(0) !== 0x89504e47 || view.getUint32(12) !== 0x49484452)
      throw Error("Expected PNG or JPEG output.");
    const chunk = new Uint8Array(21),
      d = new DataView(chunk.buffer);
    d.setUint32(0, 9);
    d.setUint32(4, 0x70485973);
    d.setUint32(8, Math.round(ppi / 0.0254));
    d.setUint32(12, Math.round(ppi / 0.0254));
    chunk[16] = 1;
    let crc = -1;
    for (let j = 4; j < 17; j++) {
      crc ^= chunk[j];
      for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    d.setUint32(17, ~crc);
    const out = new Uint8Array(bytes.length + chunk.length);
    out.set(bytes.subarray(0, 33));
    out.set(chunk, 33);
    let k = 54;
    for (let j = 33; j < bytes.length;) {
      const n = view.getUint32(j) + 12;
      if (j + n > bytes.length) throw Error("Incomplete PNG.");
      if (view.getUint32(j + 4) !== 0x70485973) {
        out.set(bytes.subarray(j, j + n), k);
        k += n;
      }
      j += n;
    }
    return out.subarray(0, k);
  }
  // Evaluate both sheet orientations using actual photo aspect ratios.
  // Prefer larger visible frames and penalize a single tiny outlier.
  function autoGrid(input, items) {
    let best;
    for (const swap of [false, true])
      for (let columns = 1; columns <= Math.min(10, items.length); columns++) {
        const rows = Math.ceil(items.length / columns);
        if (rows > 12) continue;
        const layout = { columns, rows, sw: swap ? input.sh : input.sw, sh: swap ? input.sw : input.sh };
        const s = { ...input, ...layout, mode: "contact" };
        let page;
        try {
          page = plan(s, items.length).pages[0];
        } catch {
          continue;
        }
        const spans = page.cells.map((c) => {
          const p = placement(c, s, items[c.i]);
          return Math.sqrt(Math.min(p.w, p.box.w) * Math.min(p.h, p.box.h));
        });
        const score = spans.reduce((a, b) => a + b, 0) / items.length + 0.25 * Math.min(...spans);
        if (!best || score > best.score) best = { score, layout };
      }
    if (!best) throw Error("No grid fits this sheet. Reduce the margin, gaps or border.");
    return best.layout;
  }
  return {
    autoGrid,
    mm,
    pt,
    sizes,
    modes,
    defaults,
    crop,
    clamp,
    limits,
    settings,
    frame,
    plan,
    placement,
    resolution,
    check,
    density,
  };
}
if (typeof module !== "undefined") module.exports = printEngine();
