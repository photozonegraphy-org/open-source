window.CardRender = function (root) {
  const L = CardLibrary,
    fonts = new Map(),
    scripts = new Map(),
    unit = 72 / 25.4;
  function lib(file) {
    if (!scripts.has(file))
      scripts.set(
        file,
        new Promise((ok, no) => {
          const el = document.createElement("script");
          el.src = root + "vendor/" + file;
          el.onload = ok;
          el.onerror = () => {
            scripts.delete(file);
            no(Error("Could not load " + file));
          };
          document.head.append(el);
        }),
      );
    return scripts.get(file);
  }
  function font(id) {
    if (!fonts.has(id)) {
      if (fonts.size >= 48) fonts.delete(fonts.keys().next().value);
      fonts.set(
        id,
        fetch(root + "fonts/" + id + ".woff")
          .then(async (r) => {
            if (!r.ok) throw Error(`Could not load ${id}`);
            return opentype.parse(await r.arrayBuffer());
          })
          .catch((e) => {
            fonts.delete(id);
            throw e;
          }),
      );
    }
    return fonts.get(id);
  }
  const esc = (s) => String(s).replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
  function resolve(s, record) {
    return s.replace(/\{\{(\w+)\}\}/g, (_, key) => (L.fields.includes(key) ? record[key] || "" : ""));
  }
  function vcard(row) {
    const v = (k) => (row[k] || "").replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
    return [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `FN:${v("name")}`,
      `N:;${v("name")};;;`,
      `ORG:${v("company")}`,
      `TITLE:${v("role")}`,
      `TEL;TYPE=WORK:${v("phone")}`,
      `EMAIL:${v("email")}`,
      `URL:${v("website")}`,
      `ADR;TYPE=WORK:;;${v("address")};;;;`,
      "END:VCARD",
      "",
    ].join("\r\n");
  }
  function payload(e, row) {
    return e.vcard ? vcard(row) : resolve(e.value, row);
  }
  function qr(e, row) {
    const { size: n, data } = QRCode.create(payload(e, row), {
      errorCorrectionLevel: e.level || "M",
    }).modules;
    let d = "";
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        if (data[y * n + x]) {
          const a = x;
          while (x + 1 < n && data[y * n + x + 1]) x++;
          d += `M${a + 4} ${y + 4}h${x - a + 1}v1H${a + 4}Z`;
        }
    return { d, n: n + 8 };
  }
  const rect = (w, h) => `M0 0H${w}V${h}H0Z`;
  async function geometry(e, row, draft, warnings) {
    let { w, h, fill, weight = 0.35, outline = false, type } = e;
    const part = (d, sx = 1, sy = 1, x = 0, y = 0) => ({
      d,
      sx,
      sy,
      x,
      y,
      fill,
      stroke: outline ? weight : 0,
    });
    if (type === "image") return [{ src: await framed(e, draft === "thumb", warnings), w, h }];
    if (type === "qr") {
      const { d, n } = qr(e, row);
      if (w / n < 0.3) warnings.add("Dense QR • enlarge and test a printed copy");
      if (L.contrast(fill, "#ffffff") < 4.5) warnings.add("Use darker QR modules");
      return [{ ...part(rect(w, h)), fill: "#ffffff" }, part(d, w / n, h / n)];
    }
    if (type === "text") {
      let t = resolve(e.value, row).trim();
      if (!t) return [];
      if (e.upper) t = t.toUpperCase();
      const offset = e.align === "center" ? 0.5 : e.align === "right" ? 1 : 0;
      if (draft === true) {
        const tw = Math.min(w, h * t.length * 0.7);
        return [{ label: t, tw, x: (w - tw) * offset, h, fill }];
      }
      const f = await font(e.font);
      if ([...t].some((c) => !f.hasChar(c))) warnings.add(`Missing glyphs in ${e.name} • change typeface`);
      const path = f.getPath(t, 0, 0, 100, { kerning: true, tracking: e.tracking || 0 }),
        box = path.getBoundingBox();
      const aw = box.x2 - box.x1,
        ah = box.y2 - box.y1;
      if (!aw || !ah) return [];
      const k = Math.min(w / aw, h / ah);
      if (k * 100 * unit < 6) warnings.add(`Small print • ${e.name} is under 6 pt`);
      return [
        part(path.toPathData(3), k, k, (w - k * aw) * offset - k * box.x1, (h - ah * k) / 2 - k * box.y1),
      ];
    }
    if (type === "art") return [part(L.art(e.art), w / 100, h / 100)];
    if (type === "ellipse") {
      const a = w / 2,
        b = h / 2,
        u = 0.55228475 * a,
        v = 0.55228475 * b;
      return [
        part(
          `M${a} 0C${a + u} 0 ${w} ${b - v} ${w} ${b}S${a + u} ${h} ${a} ${h}S0 ${b + v} 0 ${b}S${a - u} 0 ${a} 0Z`,
        ),
      ];
    }
    if (type === "polygon") {
      const sides = e.sides || 3;
      return [
        part(
          Array.from({ length: sides }, (_, i) => {
            let a = (i * 2 * Math.PI) / sides,
              r = e.star && i % 2 ? 0.44 : 1;
            return `${i ? "L" : "M"}${(w * (1 + r * Math.sin(a))) / 2} ${(h * (1 - r * Math.cos(a))) / 2}`;
          }).join("") + "Z",
        ),
      ];
    }
    return [part(rect(w, h))];
  }

  const sources = new Map(),
    crops = new Map();
  async function source(e) {
    const url = e.asset != null ? root + L.portraits[e.asset].file : e.src;
    if (!sources.has(url)) {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.src = url;
      if (sources.size >= 16) sources.delete(sources.keys().next().value);
      sources.set(
        url,
        im
          .decode()
          .then(() => im)
          .catch(() => {
            sources.delete(url);
            throw Error("Photo unavailable. Check the image file and reopen this design.");
          }),
      );
    }
    return sources.get(url);
  }
  async function framed(e, small = false, warnings) {
    const key = JSON.stringify([
      e.asset,
      e.round,
      e.zoom,
      e.focusX,
      e.focusY,
      +(e.w / e.h).toFixed(5),
      small,
    ]);
    const im = await source(e),
      k = Math.min(im.width / e.w, im.height / e.h) / (e.zoom || 1);
    if (k * 25.4 < 250) warnings?.add("Low image resolution • " + e.name);
    if (e.asset != null && crops.has(key)) return crops.get(key);
    const sw = k * e.w,
      sh = k * e.h;
    const sx = Math.max(0, Math.min(im.width - sw, im.width * (e.focusX ?? 0.5) - sw / 2)),
      sy = Math.max(0, Math.min(im.height - sh, im.height * (e.focusY ?? 0.5) - sh / 2));
    const factor = Math.min(1, (small ? 340 : 1800) / Math.max(sw, sh));
    const c = canvas(Math.max(1, sw * factor), Math.max(1, sh * factor)),
      ctx = c.getContext("2d");
    if (e.round) {
      ctx.beginPath();
      ctx.ellipse(c.width / 2, c.height / 2, c.width / 2, c.height / 2, 0, 0, 2 * Math.PI);
      ctx.clip();
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const data = c.toDataURL(
      e.round || (e.asset == null && !e.src.startsWith("data:image/jpeg;")) ? "image/png" : "image/jpeg",
      0.94,
    );
    if (e.asset != null) {
      if (crops.size >= 42) crops.delete(crops.keys().next().value);
      crops.set(key, data);
    }
    return data;
  }

  function missingPortrait(e, row) {
    const i = e.asset ?? e.sampleId;
    return e.type === "image" && i != null && row.name !== L.portraits[i]?.name;
  }
  async function scene(doc, side, row, draft = false) {
    const { w, h } = doc,
      { bg, layers } = doc.faces[side],
      warnings = new Set();
    const items = await Promise.all(
      layers.map(async (e, i) => {
        if (e.hidden) return null;
        if (missingPortrait(e, row)) {
          warnings.add("Sample portrait hidden for this contact. Replace the image or remove its layer.");
          return null;
        }
        if (!draft && ["text", "qr", "image"].includes(e.type)) {
          const a = (e.angle * Math.PI) / 180,
            x = (Math.abs(Math.cos(a) * e.w) + Math.abs(Math.sin(a) * e.h)) / 2,
            y = (Math.abs(Math.cos(a) * e.h) + Math.abs(Math.sin(a) * e.w)) / 2;
          if (
            !e.background &&
            e.asset == null &&
            Math.min(e.x - x, e.y - y, w - e.x - x, h - e.y - y) < 2.999
          )
            warnings.add(`Near trim edge • ${e.name}`);
          if (e.type === "text" && L.contrast(bg, e.fill) < 3)
            warnings.add(`Low contrast with page • ${e.name}`);
          if (e.type === "image" && Math.min(e.pw / e.w, e.ph / e.h) * 25.4 < 250)
            warnings.add(`Low image resolution • ${e.name}`);
        }
        return { ...e, i, parts: await geometry(e, row, draft, warnings) };
      }),
    );
    return { w, h, bg, items: items.filter(Boolean), warnings: [...warnings] };
  }
  function svg(s, b = 0) {
    const { w, h, bg, items } = s;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w + 2 * b}mm" height="${h + 2 * b}mm" viewBox="${-b} ${-b} ${w + 2 * b} ${h + 2 * b}"><rect x="${-b}" y="${-b}" width="${w + 2 * b}" height="${h + 2 * b}" fill="${bg}"/>` +
      items
        .map(
          (e) =>
            `<g opacity="${e.opacity}" transform="translate(${e.x} ${e.y}) rotate(${e.angle}) translate(${-e.w / 2} ${-e.h / 2})">` +
            e.parts
              .map((p) => {
                if (p.src)
                  return `<image width="${p.w}" height="${p.h}" preserveAspectRatio="none" xlink:href="${p.src}"/>`;
                if (p.label)
                  return `<text x="${p.x}" y="${p.h * 0.89}" font-family="Arial,sans-serif" font-weight="600" font-size="${p.h}" fill="${p.fill}" textLength="${p.tw}" lengthAdjust="spacingAndGlyphs">${esc(p.label)}</text>`;
                return `<path transform="translate(${p.x} ${p.y}) scale(${p.sx} ${p.sy})" d="${p.d}" ${p.stroke ? `fill="none" stroke="${p.fill}" stroke-width="${p.stroke}"` : `fill="${p.fill}"`}/>`;
              })
              .join("") +
            "</g>",
        )
        .join("") +
      "</svg>"
    );
  }
  async function image(url) {
    let im = new Image();
    im.src = url;
    await im.decode();
    return im;
  }
  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.round(w);
    c.height = Math.round(h);
    return c;
  }
  async function raster(s, b, dpi) {
    const url = URL.createObjectURL(new Blob([svg(s, b)], { type: "image/svg+xml" }));
    try {
      const im = await image(url),
        c = canvas(((s.w + 2 * b) * dpi) / 25.4, ((s.h + 2 * b) * dpi) / 25.4);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      return c;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function file(s, b, dpi, fmt) {
    if (fmt === "svg") return new Blob([svg(s, b)], { type: "image/svg+xml" });
    const c = await raster(s, b, dpi);
    return new Promise((ok, no) =>
      c.toBlob(
        (blob) => (blob ? ok(blob) : no(Error("Image export failed"))),
        fmt === "png" ? "image/png" : "image/jpeg",
        0.98,
      ),
    );
  }
  function cmyk(hex) {
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
      m = Math.max(...rgb);
    return [...rgb.map((n) => (m ? 100 * (1 - n / m) : 0)), 100 * (1 - m)];
  }
  function paint(pdf, s, b, convert) {
    const color = (c) => (convert ? cmyk(c) : c);
    pdf
      .save()
      .rect(-b, -b, s.w + 2 * b, s.h + 2 * b)
      .clip()
      .rect(-b, -b, s.w + 2 * b, s.h + 2 * b)
      .fill(color(s.bg));
    for (const e of s.items) {
      pdf
        .save()
        .translate(e.x, e.y)
        .rotate(e.angle)
        .translate(-e.w / 2, -e.h / 2)
        .opacity(e.opacity);
      for (const p of e.parts) {
        if (p.src) {
          pdf.image(p.src, 0, 0, { width: p.w, height: p.h });
          continue;
        }
        pdf.save().translate(p.x, p.y).scale(p.sx, p.sy).path(p.d);
        if (p.stroke) pdf.lineWidth(p.stroke).stroke(color(p.fill));
        else pdf.fill(color(p.fill));
        pdf.restore();
      }
      pdf.restore();
    }
    pdf.restore();
  }
  async function pdf(doc, sides, rows, { bleed: b, sheet, marks, convert, password }, progress) {
    await lib("pdfkit.standalone.js");
    const pdf = new PDFDocument({
        autoFirstPage: false,
        margin: 0,
        ...(password ? { userPassword: password, pdfVersion: "1.7ext3" } : {}),
      }),
      chunks = [];
    const done = new Promise((ok, no) => {
      pdf.on("data", (d) => chunks.push(d));
      pdf.on("end", () => ok(new Blob(chunks, { type: "application/pdf" })));
      pdf.on("error", no);
    });
    const pad = b + (marks ? 4 : 0),
      cw = doc.w + 2 * pad,
      ch = doc.h + 2 * pad;
    const [pw, ph] = sheet === "A4" ? [210, 297] : sheet === "Letter" ? [215.9, 279.4] : [cw, ch];
    const across = Math.floor(pw / cw),
      down = Math.floor(ph / ch);
    if (!across || !down) throw Error("Card too large for sheet");
    let index = 0;
    for (const row of rows)
      for (const side of sides) {
        const sceneData = await scene(doc, side, row);
        pdf.addPage({ size: [pw * unit, ph * unit], margin: 0 });
        if (!sheet) {
          const box = (offset) => [offset * unit, offset * unit, (pw - offset) * unit, (ph - offset) * unit];
          pdf.page.dictionary.data.TrimBox = box(pad);
          pdf.page.dictionary.data.BleedBox = box(pad - b);
        }
        pdf.scale(unit);
        for (let j = 0; j < down; j++)
          for (let i = 0; i < across; i++) {
            pdf.save().translate((pw - across * cw) / 2 + i * cw + pad, (ph - down * ch) / 2 + j * ch + pad);
            paint(pdf, sceneData, b, convert);
            if (marks)
              for (const x of [0, doc.w])
                for (const y of [0, doc.h]) {
                  const dx = x ? 1 : -1,
                    dy = y ? 1 : -1;
                  pdf
                    .lineWidth(0.12)
                    .moveTo(x + dx * (b + 1), y)
                    .lineTo(x + dx * (b + 3.5), y)
                    .moveTo(x, y + dy * (b + 1))
                    .lineTo(x, y + dy * (b + 3.5))
                    .stroke("#111111");
                }
            pdf.restore();
          }
        progress(++index);
        await new Promise((r) => setTimeout(r, 0));
      }
    pdf.end();
    return done;
  }
  return {
    profileVersion: 1,
    missingPortrait,
    source,
    framed,
    scene,
    svg,
    raster,
    file,
    pdf,
    image,
    canvas,
    vcard,
    payload,
    esc,
    resolve,
    lib,
    qr,
  };
};
