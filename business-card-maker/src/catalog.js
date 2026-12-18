(() => {
  const palettes = [
    "Midnight lime 101e35 c6fa63",
    "Ink blue 163fd5 eff5ff",
    "Evergreen 083e34 bdebd2",
    "Black gold 181817 ecc57b",
    "Orchid purple 44225a e9bafd",
    "White red ffffff ce2822",
    "Lagoon teal 0b535a 7ef4db",
    "Cherry red 9f1738 ffcbd6",
    "Graphite grey 262931 e3e7f1",
    "Forest green 15382b aed984",
    "Clay orange f06c38 36190e",
    "Indigo blue 232256 a6b5ff",
    "Pearl white f5f5f4 202421",
    "Rose pink f8c9d7 82264b",
    "Sky blue c4e8ff 0c487c",
    "Moss green d8ebbd 305338",
    "Olive verde 464e2e e8eda8",
    "Electric violet 5832db e7e3ff",
    "Copper brown 462d28 e5af85",
    "Solar yellow ffdb47 241d09",
    "Night cyan 0b1b29 65ddff",
    "Vermilion red db342a ffffff",
    "Stone gray e2e5e7 232a38",
    "Petal lilac e1d7fb 513591",
    "Marine navy 00194b f0c475",
    "Wine red 591d39 f4bed1",
    "Aqua turquoise 8fe1df 073f49",
    "Azure blue 005d91 f6fbff",
    "Emerald green 006c55 ffffff",
    "Mono black 111111 ffffff",
    "Slate blue 345474 cce9ff",
    "Citrus orange ffc482 643217",
    "Fuchsia pink 840463 ffddef",
    "Mist gray e7eff6 304978",
    "Coral salmon ff9b8d 552027",
    "Violet purple 2c1556 d9b3ff",
    "Steel silver 303b44 c6d5e5",
    "Pacific blue 042d54 5be7d1",
    "Leaf mint e1ffdf 115633",
    "Ivory gold fcfaf4 835123",
  ].map((s) => {
    const [name, hue, a, b] = s.split(" ");
    return { name, hue, a: "#" + a, b: "#" + b };
  });
  const sectors = [
    "Design studio",
    "Photography",
    "Architecture",
    "Consulting",
    "Real estate",
    "Law firm",
    "Florist",
    "Beauty salon",
    "Marketing",
    "Engineering",
    "Healthcare",
    "Finance",
    "Fashion",
    "Restaurant",
    "Fitness",
    "Education",
    "Technology",
    "Travel",
    "Wedding",
    "Artist",
    "Interior design",
    "Construction",
    "Music",
    "Freelance",
    "Retail",
  ];
  const motifs = [
    "Orbit",
    "Rosette",
    "Fan",
    "Ripple",
    "Aperture",
    "Ribbon",
    "Vault",
    "Sunburst",
    "Fold",
    "Ripple grid",
    "Prism",
    "Daisy",
    "Fins",
    "Monoline",
    "Steps",
    "Horizon",
    "Crescent",
    "Trellis",
    "Arch",
    "Spark",
    "Facet",
    "Petals",
    "Circuit",
    "Wave",
    "Compass",
  ];
  const sizes = {
    "US / Canada": [88.9, 50.8],
    Europe: [85, 55],
    Japan: [91, 55],
    Australia: [90, 55],
    Wallet: [85.6, 53.98],
    Square: [65, 65],
    Mini: [70, 28],
    Portrait: [55, 85],
  };
  const typefaces = [
    "dm-sans--700",
    "playfair-display",
    "space-grotesk--700",
    "cormorant-garamond--700",
    "archivo--700",
    "bodoni-moda",
    "outfit--700",
    "lora",
    "oswald",
    "montserrat--700",
  ];
  // Wordmark position, width, type height, alignment, ornament position and diameter.
  const layouts = [
    ["Studio", 7, 56, 53, 25, "left", 92, 49, 99],
    ["Atelier", 50, 47, 68, 21, "center", 50, 5, 35],
    ["Signal", 93, 61, 56, 21, "right", 8, 40, 102],
    ["Editorial", 8, 30, 68, 20, "left", 85, 96, 98],
    ["Gallery", 50, 67, 80, 18, "center", 50, 29, 42],
    ["Index", 92, 35, 62, 23, "right", 14, 95, 91],
    ["Modern", 7, 68, 57, 21, "left", 72, 12, 91],
    ["Classic", 50, 44, 70, 25, "center", 101, 100, 64],
    ["Column", 93, 50, 53, 20, "right", 20, 50, 62],
    ["Type", 50, 50, 83, 30, "center", 1, 1, 58],
    ["Current", 8, 50, 55, 19, "left", 84, 50, 58],
    ["Portfolio", 8, 25, 76, 18, "left", 30, 112, 96],
    ["Axis", 50, 54, 74, 20, "center", 94, 0, 61],
    ["Corner", 92, 67, 69, 21, "right", 11, 5, 100],
    ["Offset", 8, 64, 69, 24, "left", 100, 8, 81],
    ["Press", 92, 32, 69, 21, "right", 86, 109, 97],
    ["Minimal", 50, 42, 65, 17, "center", 50, 90, 25],
    ["Arc", 8, 41, 55, 24, "left", 83, 83, 89],
    ["Balance", 50, 68, 79, 21, "center", 10, 10, 71],
    ["Signature", 92, 49, 58, 21, "right", 0, 54, 125],
  ];
  const fields = ["company", "name", "role", "email", "phone", "website", "address", "tagline"];
  const initial = {
    company: "PhotoZone",
    name: "Istiak Ahmed Mozumder",
    role: "Creative Director",
    phone: "+1 202 555 0148",
    email: "hello@example.com",
    website: "photozonegraphy.com",
    address: "Brooklyn, NY",
    tagline: "International SaaS Platform",
  };
  const count = 500000,
    elements = 250000;
  const mod = (n, total) => ((n % total) + total) % total;
  function decode(id) {
    // Interleaved sequences keep adjacent results varied. Each step is invertible.
    let layout = id % 20;
    const m = mod(Math.floor(id / 20) + layout * 7, 25);
    const p = mod(Math.floor(id / 500) + m * 9 + layout * 13, 40);
    const s = mod(Math.floor(id / 20000) + m * 3 + layout * 11 + p, 25);
    return [layout, m, p, s];
  }
  function encode(l, m, p, s) {
    return (
      l + 20 * mod(m - l * 7, 25) + 500 * mod(p - m * 9 - l * 13, 40) + 20000 * mod(s - m * 3 - l * 11 - p, 25)
    );
  }
  function info(id) {
    const [l, m, p, s] = decode(id);
    return {
      id,
      l,
      m,
      p,
      s,
      title: `${layouts[l][0]} · ${motifs[m]}`,
      sub: `${sectors[s]} · ${palettes[p].name}`,
    };
  }
  function luminance(c) {
    return [1, 3, 5]
      .map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
      .reduce(
        (n, v, i) => n + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
        0,
      );
  }
  const contrast = (a, b) =>
    (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
  const ink = (c) => (luminance(c) > 0.18 ? "#0a1016" : "#ffffff");
  function art(id) {
    const family = Math.floor(id / 10000),
      variant = id % 10000;
    const n = 6 + (variant % 10),
      spread = Math.floor(variant / 10) % 10,
      tilt = Math.floor(variant / 100) % 10,
      taper = Math.floor(variant / 1000) % 10;
    const tau = 2 * Math.PI,
      step = tau / n,
      offset = family * 0.129 + tilt * 0.036;
    const point = (r, a) => [50 + r * Math.cos(a), 50 + r * Math.sin(a)].map((v) => +v.toFixed(2)).join(" ");
    let d = "";
    for (let i = 0; i < n; i++) {
      const a = i * step + offset + Math.floor(family / 5) * (0.04 + 0.17 * Math.sin(i * step * 2)),
        b = a + step * (0.13 + 0.077 * spread),
        c = a + step * (0.12 + 0.068 * taper),
        r = 3 + taper * 1.8;
      const pt = (rad, angle) => point(rad, angle);

      if (family >= 5) {
        const u = spread / 9,
          v = tilt / 9,
          z = taper / 9,
          turn = a + step * (0.2 + 0.6 * v),
          q = i / (n - 1),
          top = 6 + q * 88,
          mid = 25 + z * 40;
        const p = (x, y) => `${+x.toFixed(2)} ${+y.toFixed(2)}`;
        const start = 5 + v * 10,
          thick = ((0.15 + 0.6 * u) * 82) / n,
          end = 94 - u * 10;
        switch (family) {
          case 5:
            d += `M${p(start, top)}C${p(25, top * (0.3 + 0.6 * u))} ${p(60, mid)} ${p(end, 100 - top)}`;
            break;
          case 6:
            d += `M${pt(r, a)}L${pt(44, turn)}Q${pt(22 + u * 24, b)} ${pt(r, c)}Z`;
            break;
          case 7:
            d += `M${pt(10 + z * 15, a)}L${pt(46 + 2 * Math.cos(i), b)}L${pt(20 + z * 12, turn)}Z`;
            break;
          case 8:
            d += `M${p(start, top)}L${p(mid, 5 + q * (56 + v * 18))}L${p(end, 100 - top)}`;
            break;
          case 9:
            d += `M${p(start, top)}Q${p(mid, top * (0.4 + 0.4 * u))} ${p(end, top)}L${p(end, top - thick)}Q${p(mid, top * (0.4 + 0.4 * u) - thick)} ${p(start, top - thick)}Z`;
            break;
          case 10:
            d += `M${p(start, top)}L${p(mid, 3 + q * (18 + u * 55))}L${p(98 - start, top)}Z`;
            break;
          case 11:
            d += `M${pt(r, a)}C${pt(39, b - 0.45)} ${pt(59, turn)} ${pt(46, turn)}Q${pt(49, c + 0.44)} ${pt(r, a)}Z`;
            break;
          case 12:
            d += `M${p(top, start)}L${p(top - thick, 95 - z * 35 * q)}L${p(top + thick, 90 - z * 44 * q)}Z`;
            break;
          case 13:
            d += `M${p(start, top)}L${p(mid, 30 * u + q * 62)}L${p(end, top)}V${mid}`;
            break;
          case 14:
            d += `M${p(top, start)}V${mid}H${end}v${thick}H${top - thick}V${start}Z`;
            break;
          case 15:
            d += `M${p(start, top)}C${p(start, top / 2 + u * 42)} ${p(end, mid)} ${p(end, top)}`;
            break;
          case 16:
            d += `M${pt(r, a)}Q${pt(65, b + 0.32)} ${pt(41, turn)}Q${pt(37, c + 0.2)} ${pt(r, a)}Z`;
            break;
          case 17:
            d += `M${p(start, top)}L${p(top, mid)}L${p(end, 100 - top)}L${p(top + thick, mid)}Z`;
            break;
          case 18:
            d += `M${p(top / 2, 94)}C${p(start, 5 + u * 30)} ${p(end, mid - 18)} ${p(100 - top / 2, 94)}`;
            break;
          case 19:
            d += `M${pt(r, a)}L${pt(47, b)}L${pt(r + 4, turn)}L${pt(4, turn)}Z`;
            break;
          case 20:
            d += `M${pt(r, a)}L${pt(45, b)}L${pt(38, turn)}L${pt(12, c)}Z`;
            break;
          case 21:
            d += `M${pt(5, a)}Q${pt(43 + 5 * z, b - 0.2)} ${pt(49, turn)}Q${pt(15, c + 0.65)} ${pt(5, a)}Z`;
            break;
          case 22:
            d += `M${p(top, start)}V${mid}L${p(mid, end)}H${mid + thick}L${p(top + thick, mid)}V${start}Z`;
            break;
          case 23:
            d += `M${p(start, top)}C${p(mid, top - 32 * u)} ${p(100 - mid, top + 18)} ${p(end, top)}`;
            break;
          case 24:
            d += `M${pt(2, a)}L${pt(r, b)}L${pt(48, turn)}L${pt(r, c)}Z`;
            break;
        }
        continue;
      }

      switch (family % 5) {
        case 0: {
          const radius = family === 0 ? 48 - i * (1.2 + spread * 0.12 + taper * 0.065) : 48 - r * 0.7;
          // Closed overlapping rings with independently varying pitch and eccentricity.
          const u = 0.23 + 0.049 * spread,
            center = family === 0 ? 0 : r * 0.7;
          const ellipse = (x, y) =>
            [
              50 + (x * radius + center) * Math.cos(a) - y * radius * u * Math.sin(a),
              50 + (x * radius + center) * Math.sin(a) + y * radius * u * Math.cos(a),
            ]
              .map((v) => +v.toFixed(2))
              .join(" ");
          const k = 0.55228;
          d += `M${ellipse(1, 0)}C${ellipse(1, k)} ${ellipse(k, 1)} ${ellipse(0, 1)}S${ellipse(-1, k)} ${ellipse(-1, 0)}S${ellipse(-k, -1)} ${ellipse(0, -1)}S${ellipse(1, -k)} ${ellipse(1, 0)}Z`;
          break;
        }
        case 1:
          d += `M${pt(r, a)} Q${pt(56, a - 0.35)} ${pt(46, b)} Q${pt(44, c + 0.45)} ${pt(r, a)}Z`;
          break;
        case 2:
          d += `M${pt(r, c)} L${pt(49, a)} L${pt(42, b)} L${pt(r + 6, b)}Z`;
          break;
        case 3:
          d += `M${pt(r, a)}Q${pt(34, c - 0.7)} ${pt(47, b)}L${pt(44, b + 0.06)}Q${pt(29, c - 0.4)} ${pt(r, a)}Z`;
          break;
        default:
          d += `M${pt(r, a)}L${pt(28, c)} ${pt(49, b)} ${pt(30, b + 0.16)} ${pt(r + 5, b)}Z`;
      }
    }
    return d;
  }
  function template(id, w = 88.9, h = 50.8) {
    const { l, m, p, s } = info(id),
      colors = palettes[p];
    const [, x, y, width, height, align, mx, my, diam] = layouts[l],
      small = Math.min(w, h),
      front = [],
      back = [];
    const layer = (type, name, x, y, width, height, fill, opts = {}) => ({
      type,
      name,
      x: (x * w) / 100,
      y: (y * h) / 100,
      w: (width * w) / 100,
      h: (height * h) / 100,
      fill,
      angle: 0,
      opacity: 1,
      ...opts,
    });
    const word = (key, x, y, width, size, alignment = "left", fill = colors.a, font = "dm-sans") =>
      layer(
        "text",
        key,
        x + ((alignment === "left" ? 1 : alignment === "right" ? -1 : 0) * width) / 2,
        y,
        width,
        size,
        fill,
        { value: `{{${key}}}`, font, align: alignment },
      );
    const mark = (x, y, size, fill, variant) =>
      layer("art", motifs[m], x, y, (size * small) / w, (size * small) / h, fill, {
        art: m * 10000 + variant,
        outline: [0, 3, 5, 8, 10, 13, 15, 18, 23].includes(m),
        weight: m === 0 ? 0.73 : 1.3,
      });
    const rect = (x, y, width, height, fill) => layer("rect", "Rule", x, y, width, height, fill);
    const font = typefaces[l % 10],
      secondary = ink(colors.a);
    const portrait = h >= w;
    front.push(
      mark(
        portrait ? 50 : mx,
        portrait ? 22 : my,
        portrait ? 41 : diam * Math.min(1, w / h / 1.75),
        colors.b,
        (s * 337 + l * 31 + p * 33 + 28) % 10000,
      ),
    );
    if (l % 5 === 1) front.push(layer("rect", "Frame", 50, 50, 93, 89, colors.b, { outline: true, weight: 0.32 }));
    if (l % 5 === 2) front.push(rect(50, 88, 84, 0.52, colors.b));
    if (l % 5 === 3) front.push(rect(50, 10, 84, 0.42, colors.b));
    const ty = portrait ? 58 : y,
      th = portrait ? 13 : height;
    front.push(
      word(
        "company",
        portrait ? 50 : x,
        ty,
        portrait ? 83 : width,
        th,
        portrait ? "center" : align,
        colors.b,
        font,
      ),
    );
    const tag = word(
      "tagline",
      portrait ? 50 : x,
      ty + th * 0.5 + (portrait ? 4 : 6),
      portrait ? 82 : width,
      portrait ? 4 : 5.1,
      portrait ? "center" : align,
      secondary,
      "ibm-plex-mono",
    );
    tag.upper = true;
    front.push(tag);
    // Keep the decorative tile clear of the type area.
    const title = front.at(-2),
      decoration = front[0];
    const distance = Math.max(
      Math.abs(title.x - decoration.x) - title.w / 2,
      title.y - title.h / 2 - decoration.y,
      decoration.y - tag.y - tag.h / 2,
    );
    decoration.w = decoration.h = Math.min(decoration.w, Math.max(1, (distance - small * 0.04) * 1.93));
    const logo = mark(11, 16, 14, colors.a, (s * 337 + l * 31 + p * 33 + 28) % 10000);
    back.push(
      logo,
      word("company", portrait ? 21 : 18, 16, portrait ? 62 : 52, portrait ? 6 : 8, "left", colors.a, font),
    );
    back.push(
      word("name", 7, portrait ? 30 : 38, 86, portrait ? 7.5 : 12, "left", colors.a, "dm-sans--700"),
      word("role", 7, portrait ? 38 : 49, 84, portrait ? 4 : 6),
    );
    back.push(rect(50, portrait ? 45 : 60, 86, 0.38, colors.a));
    const order = [
      ["phone", 7, 72],
      ["email", 7, 83],
      ["website", 53, 72],
      ["address", 53, 83],
    ];
    if (s % 2) order.reverse();
    order.forEach(([key, x, y], i) =>
      back.push(
        word(
          key,
          portrait ? 7 : s % 2 ? (i < 2 ? 7 : 53) : x,
          portrait ? 54 + i * 10 : y,
          portrait ? 86 : 40,
          portrait ? 4.6 : 5.5,
        ),
      ),
    );
    // Mix centered and asymmetric reverse sides with separate contact grids.
    if (!portrait) {
      const reverse = (l + s) % 5;
      const contacts = back.splice(5);
      if (reverse === 1 || reverse === 4) {
        back[1].x = 0.34 * w;
        back[1].w = 0.31 * w;
        back[2].w = 0.42 * w;
        back[2].x = 0.28 * w;
        back[2].y = 0.61 * h;
        back[3].w = 0.42 * w;
        back[3].x = 0.28 * w;
        back[3].y = 0.755 * h;
        Object.assign(back[4], { w: 0.28, h: h * 0.76, x: w * 0.535, y: h * 0.5 });
        contacts.forEach((v, i) => Object.assign(v, { x: w * 0.755, y: h * (0.25 + i * 0.16), w: w * 0.34 }));
      } else if (reverse === 2) {
        logo.x = w * 0.5;
        logo.y = h * 0.13;
        logo.w = logo.h = h * 0.12;
        Object.assign(back[1], { x: w * 0.5, y: h * 0.26, h: h * 0.055, align: "center" });
        Object.assign(back[2], { x: w * 0.5, y: h * 0.4, align: "center" });
        Object.assign(back[3], { x: w * 0.5, y: h * 0.515, align: "center" });
        contacts.forEach((v) => (v.align = "center"));
      }
      back.push(...contacts);
      if (reverse >= 3)
        for (const e of back) {
          e.x = w - e.x;
          if (e.align) e.align = "right";
        }
    }
    return {
      id,
      w,
      h,
      p,
      faces: [
        { bg: colors.a, layers: front },
        { bg: colors.b, layers: back },
      ],
    };
  }
  const api = {
    palettes,
    sectors,
    motifs,
    layouts,
    sizes,
    fields,
    initial,
    count,
    elements,
    encode,
    decode,
    info,
    art,
    template,
    contrast,
    ink,
  };
  if (typeof module !== "undefined") module.exports = api;
  else window.CardLibrary = api;
})();
