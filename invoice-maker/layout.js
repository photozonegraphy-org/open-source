/* A shared point-based display list keeps preview and PDF pagination identical. */
(() => {
  "use strict";
  const measure = document.createElement("canvas").getContext("2d");
  const font = (size, bold, serif) =>
    (bold ? "bold " : "") + size + "px " + (serif ? '"Times New Roman",serif' : "Arial,sans-serif");
  const readable = (hex) => {
    const [r, g, b] = hex
      .slice(1)
      .match(/../g)
      .map((v) => parseInt(v, 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "#101b26" : "#ffffff";
  };
  function plan(d, totals, logo) {
    const [w, h] = d.paper === "Letter" ? [612, 792] : [595.2756, 841.8898];
    const classic = d.theme === "classic",
      ink = "#172938",
      gray = "#536371",
      line = "#dce2e6",
      white = "#ffffff";
    const accent = d.theme === "mono" ? ink : d.color,
      fg = readable(accent);
    const left = 38,
      right = w - left,
      width = w - 2 * left,
      limit = h - 60,
      money = (v) => Invoice.format(v, d.currency);
    const invoice = d.kind === "Invoice";
    const longDate = (s) =>
      new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", {
        timeZone: "UTC",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    const pages = [];
    let ops, y;
    function rect(x, y, w, h, c) {
      ops.push({ type: "rect", x, y, w, h, c });
    }
    function text(s, x, baseline, size = 10, bold = false, c = ink, max = width, right = false, serif = false) {
      s = String(s)
        .replace(/[\x00-\x1f]+/g, " ")
        .trim();
      if (!s) return;
      measure.font = font(size, bold, serif);
      const factor = Math.min(1, max / Math.max(1, measure.measureText(s).width));
      if (size * factor < 6.4)
        throw Error("A field is too wide. Shorten the document number, tax label or amount.");
      const sz = size * factor;
      measure.font = font(sz, bold, serif);
      const span = Math.min(max, measure.measureText(s).width);
      ops.push({ type: "text", s, x: right ? x - span : x, y: baseline, size: sz, bold, c, span, serif });
    }
    function wrap(s, max, size = 10, bold = false) {
      measure.font = font(size, bold, false);
      const lines = [];
      for (const paragraph of s.trim().split(/\r\n?|\n/)) {
        let current = "";
        for (const word of paragraph.trim().split(/\s+/)) {
          const next = current ? current + " " + word : word;
          if (measure.measureText(next).width <= max) {
            current = next;
            continue;
          }
          if (current) lines.push(current);
          current = "";
          for (const ch of word) {
            if (current && measure.measureText(current + ch).width > max) {
              lines.push(current);
              current = "";
            }
            current += ch;
          }
        }
        lines.push(current);
      }
      return lines;
    }
    function page() {
      if (pages.length >= 40) throw Error("Use at most 40 pages. Shorten notes or item descriptions.");
      ops = [];
      pages.push(ops);
      rect(0, 0, w, classic ? 3 : 7, accent);
      if (pages.length > 1) {
        text(d.seller || "Business", left, 41, 13, true, ink, width * 0.55, false, classic);
        text(d.kind.toUpperCase() + "  /  " + d.number, right, 41, 10, true, gray, width * 0.4, true);
        rect(left, 55, width, 1, line);
        y = 72;
      }
    }
    page();
    let start = left;
    if (logo) {
      const ratio = Math.min(78 / logo.width, 43 / logo.height);
      const iw = logo.width * ratio,
        ih = logo.height * ratio;
      ops.push({ type: "image", x: left, y: 52 - ih / 2, w: iw, h: ih });
      start += iw + 12;
    }
    const titleWidth = right - start - 192;
    const seller = wrap(d.seller || "Your business", titleWidth - 8, 18, true);
    seller.forEach((s, i) => text(s, start, 54 + i * 22, 18, true, ink, titleWidth, false, classic));
    text(
      d.currency + "  /  " + d.kind.toUpperCase(),
      right,
      50,
      classic ? 21 : 19,
      true,
      ink,
      160,
      true,
      classic,
    );
    text(d.number || "Document number", right, 70, 11, true, gray, 180, true);
    y = Math.max(91, 70 + seller.length * 22);
    rect(left, y, width, 1, line);
    y += 25;
    const col = (width - 155) / 2;
    text("FROM", left, y, 8, true, gray);
    text(invoice ? "BILL TO" : "PREPARED FOR", left + col, y, 8, true, gray);
    text("ISSUED", right - 135, y, 8, true, gray);
    text(longDate(d.issued), right - 135, y + 17, 10, true);
    text(invoice ? "DUE DATE" : "VALID UNTIL", right - 135, y + 42, 8, true, gray);
    text(longDate(d.due), right - 135, y + 59, 10, true);
    function block(s, x, top, size, bold = false) {
      if (!s.trim()) return top;
      const list = wrap(s, col - 18, size, bold);
      list.forEach((s, i) => text(s, x, top + 14 * i, size, bold, ink, col - 14));
      return top + list.length * 14;
    }
    const from = block(d.sellerInfo, left, y + 17, 9.5);
    const client = block(d.client, left + col, y + 17, 10, true);
    const to = block(d.clientInfo, left + col, client, 9.5);
    y = Math.max(y + 74, from, to) + 12;
    if (y > limit - 70) throw Error("Shorten business or client details to fit the first page.");
    if (d.subject.trim()) {
      const lines = wrap(d.subject, width - 4, 12, true);
      if (y + lines.length * 16 > limit - 60) page();
      for (const s of lines) {
        text(s, left, y + 12, 12, true, ink, width, false, classic);
        y += 16;
      }
      y += 10;
    }
    const qty = right - 212,
      rate = right - 111,
      amount = right - 10,
      descWidth = qty - left - 79;
    function heading() {
      rect(left, y, width, 26, accent);
      text("DESCRIPTION", left + 10, y + 17, 8, true, fg);
      text("QTY", qty, y + 17, 8, true, fg, 60, true);
      text("RATE", rate, y + 17, 8, true, fg, 90, true);
      text("AMOUNT", amount, y + 17, 8, true, fg, 92, true);
      y += 26;
    }
    d.items.forEach((r, i) => {
      const lines = wrap(r.description || "Item " + (i + 1), descWidth, 10);
      const height = lines.length * 14 + 16;
      if (height + 26 > limit - 72) throw Error("Shorten line " + (i + 1) + " so it fits on one page.");
      let first = i === 0;
      if (y + height + (first ? 26 : 0) > limit) {
        page();
        first = true;
      }
      if (first) heading();
      if (i % 2 === 1) rect(left, y, width, height, "#f6f8f9");
      lines.forEach((s, j) => text(s, left + 10, y + 18 + j * 14, 10, false, ink, descWidth));
      text(r.qty, qty, y + 18, 10, false, ink, 62, true);
      text(
        money(Invoice.parse(r.rate, Invoice.digits(d.currency), "Rate")),
        rate,
        y + 18,
        10,
        false,
        ink,
        93,
        true,
      );
      text(money(totals.amounts[i]), amount, y + 18, 10, true, ink, 93, true);
      y += height;
      rect(left, y - 0.6, width, 0.6, line);
    });
    const summary = [["Subtotal", money(totals.subtotal)]];
    if (totals.discount)
      summary.push([
        "Discount" + (d.unit === "percent" ? " (" + d.discount + "%)" : ""),
        "-" + money(totals.discount),
      ]);
    if (Number(d.tax))
      summary.push([
        (d.taxName.trim() || "Tax") + " (" + d.tax + "%)" + (d.mode === "included" ? " included" : ""),
        money(totals.tax),
      ]);
    if (totals.paid) {
      if (summary.length === 1) summary[0][0] = "Invoice total";
      else summary.push(["Invoice total", money(totals.total)]);
      summary.push(["Paid to date", "-" + money(totals.paid)]);
    }
    if (y + summary.length * 19 + 64 > limit) page();
    y += 22;
    const sx = right - 282;
    for (const [k, v] of summary) {
      text(k, sx + 10, y, 9, false, gray, 154);
      text(v, amount, y, 10, false, ink, 102, true);
      y += 19;
    }
    rect(sx, y - 6, 282, 34, accent);
    text(
      !invoice ? "QUOTE TOTAL" : totals.balance ? "BALANCE DUE" : totals.paid ? "PAID IN FULL" : "NOTHING DUE",
      sx + 10,
      y + 15,
      9,
      true,
      fg,
      96,
    );
    text(d.currency + "  " + money(totals.balance), amount, y + 16, 14, true, fg, 150, true);
    y += 52;
    for (const [label, s] of [
      ["NOTES", d.notes],
      ["TERMS", d.terms],
    ]) {
      if (!s.trim()) continue;
      const list = wrap(s, width - 4, 9.5);
      for (let i = 0; i < list.length; i++) {
        const next = y + 14 > limit || (!i && y + 40 > limit);
        if (next) page();
        if (!i || next) {
          text(label + (i ? " (CONTINUED)" : ""), left, y + 9, 8, true, gray);
          y += 24;
        }
        text(list[i], left, y + 8, 9.5, false, ink, width);
        y += 14;
      }
      y += 10;
    }
    pages.forEach((p, i) => {
      ops = p;
      rect(left, h - 43, width, 0.7, line);
      text(d.kind + "   /   " + d.number, left, h - 25, 8, false, gray, width - 90);
      text(i + 1 + "  /  " + pages.length, right, h - 25, 8, true, gray, 70, true);
    });
    return { pages, w, h, logo };
  }
  function preview(canvas, plan, i) {
    const scale = 2.4;
    canvas.width = Math.round(plan.w * scale);
    canvas.height = Math.round(plan.h * scale);
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, plan.w, plan.h);
    for (const op of plan.pages[i]) {
      if (op.type === "rect") {
        ctx.fillStyle = op.c;
        ctx.fillRect(op.x, op.y, op.w, op.h);
      } else if (op.type === "image") ctx.drawImage(plan.logo, op.x, op.y, op.w, op.h);
      else {
        ctx.font = font(op.size, op.bold, op.serif);
        ctx.fillStyle = op.c;
        ctx.fillText(op.s, op.x, op.y, op.span);
      }
    }
  }
  function color(hex) {
    return PDFLib.rgb(
      ...hex
        .slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16) / 255),
    );
  }
  async function pdf(plan) {
    if (!window.PDFLib) throw Error("PDF library unavailable. Reload and retry.");
    const doc = await PDFLib.PDFDocument.create();
    const { Helvetica, HelveticaBold, TimesRoman, TimesRomanBold } = PDFLib.StandardFonts;
    const fonts = await Promise.all(
      [Helvetica, HelveticaBold, TimesRoman, TimesRomanBold].map((k) => doc.embedFont(k)),
    );
    const logo = plan.logo ? await doc.embedPng(plan.logo.src) : null;
    for (const ops of plan.pages) {
      const p = doc.addPage([plan.w, plan.h]);
      for (const op of ops) {
        const pos = { x: op.x, y: plan.h - op.y - (op.h || 0), width: op.w, height: op.h };
        if (op.type === "rect") {
          p.drawRectangle({ ...pos, color: color(op.c) });
          continue;
        }
        if (op.type === "image") {
          p.drawImage(logo, pos);
          continue;
        }
        const f = fonts[Number(op.serif) * 2 + Number(op.bold)];
        let width;
        try {
          width = f.widthOfTextAtSize(op.s, op.size);
        } catch {
          width = 0;
        }
        if (width > 0) {
          const size = op.size * Math.min(1, op.span / width);
          p.drawText(op.s, { x: op.x, y: plan.h - op.y, font: f, size, color: color(op.c) });
        } else {
          // Preserve browser-shaped text when the standard PDF fonts have no glyphs.
          const canvas = document.createElement("canvas"),
            scale = 5;
          canvas.width = Math.ceil((op.span + 6) * scale);
          canvas.height = Math.ceil(op.size * 2.1 * scale);
          const ctx = canvas.getContext("2d");
          ctx.scale(scale, scale);
          ctx.font = font(op.size, op.bold, op.serif);
          ctx.fillStyle = op.c;
          ctx.fillText(op.s, 3, op.size * 1.4, op.span);
          const image = await doc.embedPng(canvas.toDataURL());
          p.drawImage(image, {
            x: op.x - 3,
            y: plan.h - op.y + op.size * 1.4 - canvas.height / scale,
            width: canvas.width / scale,
            height: canvas.height / scale,
          });
          await image.embed();
        }
      }
    }
    return doc.save();
  }
  window.InvoiceLayout = { plan, preview, pdf };
})();
