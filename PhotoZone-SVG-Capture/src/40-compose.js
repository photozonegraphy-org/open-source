/* Presentation: padding, background, rounded corners, shadow, browser frame and a fixed canvas, all as plain SVG so PNG, JPG and WebP exports match the SVG. */
PZ.composeDefaults = { frame: "none", padding: 0, radius: 0, shadow: false, background: "transparent", colorA: "#e8eef7", colorB: "#f5f1ea", angle: 135, canvas: "auto", canvasWidth: 1200, canvasHeight: 630, title: "" };

PZ.compose = function (cap, options) {
  const c = Object.assign({}, PZ.composeDefaults, options || {});
  const plain = c.frame === "none" && !c.padding && !c.radius && !c.shadow && c.background === "transparent" && c.canvas === "auto";
  if (plain) return { svg: cap.svg, width: cap.width, height: cap.height };
  const ok = (v) => PZ.safeColor(v) || "#ffffff", num = (v, d, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(+v) ? +v : d));
  const w = cap.width, h = cap.height, pad = num(c.padding, 0, 0, 800), rad = num(c.radius, 0, 0, 400);
  const bar = c.frame === "browser" || c.frame === "window" ? 40 : 0;
  const boxW = w, boxH = h + bar, totalW = boxW + pad * 2, totalH = boxH + pad * 2;
  let W = totalW, H = totalH, k = 1;
  if (c.canvas === "fixed") {
    W = num(c.canvasWidth, 1200, 16, 8000);
    H = num(c.canvasHeight, 630, 16, 8000);
    k = Math.min(W / totalW, H / totalH);
  }
  const ox = (W - totalW * k) / 2, oy = (H - totalH * k) / 2;
  const inner = cap.svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const f = PZ.fmt, out = [];
  out.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + f(W) + '" height="' + f(H) + '" viewBox="0 0 ' + f(W) + " " + f(H) + '" data-generator="PhotoZone SVG Capture ' + PZ.version + '">');
  out.push("<defs>");
  if (c.background === "linear" || c.background === "radial") {
    if (c.background === "linear") {
      const a = (num(c.angle, 135, 0, 360) * Math.PI) / 180, dx = Math.sin(a) / 2, dy = -Math.cos(a) / 2;
      out.push('<linearGradient id="pzbg" x1="' + f(0.5 - dx) + '" y1="' + f(0.5 - dy) + '" x2="' + f(0.5 + dx) + '" y2="' + f(0.5 + dy) + '">');
    } else out.push('<radialGradient id="pzbg" cx="50%" cy="50%" r="75%">');
    out.push('<stop offset="0" stop-color="' + ok(c.colorA) + '"/><stop offset="1" stop-color="' + ok(c.colorB) + '"/></' + (c.background === "linear" ? "linearGradient" : "radialGradient") + ">");
  }
  out.push('<clipPath id="pzclip"><rect x="0" y="0" width="' + f(boxW) + '" height="' + f(boxH) + '" rx="' + f(rad) + '"/></clipPath>');
  if (c.shadow) out.push('<filter id="pzsh" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="' + f(Math.max(6, pad / 5)) + '" stdDeviation="' + f(Math.max(10, pad / 3)) + '" flood-color="#0a1020" flood-opacity="0.28"/></filter>');
  out.push("</defs>");
  if (c.background === "solid") out.push('<rect width="100%" height="100%" fill="' + ok(c.colorA) + '"/>');
  else if (c.background === "linear" || c.background === "radial") out.push('<rect width="100%" height="100%" fill="url(#pzbg)"/>');
  else if (c.background === "white") out.push('<rect width="100%" height="100%" fill="#ffffff"/>');
  out.push('<g transform="translate(' + f(ox + pad * k) + " " + f(oy + pad * k) + ") scale(" + f(k) + ')">');
  if (c.shadow) out.push('<rect width="' + f(boxW) + '" height="' + f(boxH) + '" rx="' + f(rad) + '" fill="#ffffff" filter="url(#pzsh)"/>');
  out.push('<g clip-path="url(#pzclip)">');
  if (bar) {
    const dark = c.frame === "window";
    out.push('<rect width="' + f(boxW) + '" height="' + bar + '" fill="' + (dark ? "#20242c" : "#eef0f3") + '"/>');
    out.push('<circle cx="20" cy="20" r="6" fill="#ff5f57"/><circle cx="40" cy="20" r="6" fill="#febc2e"/><circle cx="60" cy="20" r="6" fill="#28c840"/>');
    if (c.title) {
      const tw = Math.min(boxW - 220, 520);
      if (tw > 80) out.push('<rect x="' + f((boxW - tw) / 2) + '" y="9" width="' + f(tw) + '" height="22" rx="11" fill="' + (dark ? "#2e333d" : "#ffffff") + '"/><text x="' + f(boxW / 2) + '" y="24.5" text-anchor="middle" font-family="system-ui,Segoe UI,Arial,sans-serif" font-size="12" fill="' + (dark ? "#c9ced8" : "#4b5563") + '">' + PZ.esc(String(c.title).slice(0, 90)) + "</text>");
    }
    out.push('<rect y="' + (bar - 1) + '" width="' + f(boxW) + '" height="1" fill="' + (dark ? "#14171c" : "#d9dde3") + '"/>');
  } else if (c.radius || c.shadow) out.push('<rect width="' + f(boxW) + '" height="' + f(boxH) + '" fill="#ffffff" opacity="0"/>');
  out.push('<svg x="0" y="' + bar + '" width="' + f(w) + '" height="' + f(h) + '" viewBox="0 0 ' + f(w) + " " + f(h) + '">' + inner + "</svg>");
  out.push("</g></g></svg>");
  return { svg: out.join(""), width: W, height: H };
};
