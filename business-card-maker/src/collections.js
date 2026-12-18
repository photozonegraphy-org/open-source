(function (L) {
  const legacy = { ...L },
    base = 500000;
  const extras = [
    "Baltic 122b42 79d5de",
    "Marine 073047 9feae1",
    "Racing 123c32 e4f370",
    "Pine 1b3830 b5f2c5",
    "Oxford 122445 f5d39a",
    "Port 481b31 f7c2ca",
    "Merlot 641a3b f7ddcd",
    "Carbon 15191e eaedf0",
    "Indigo 212680 eeeeff",
    "Desk 071e28 d8ede0",
    "Cloud f5f8ff 1f51ab",
    "Mist f5f7f8 235762",
    "Chalk fdfefe 222629",
    "Pearl f2f1f7 59366b",
    "Frost f3f8fc 203450",
    "Paper ffffff 152135",
    "Linen fafafa 71362d",
    "Stone e6eced 24363b",
    "Dove eff0f2 4a4756",
    "Ice e4f2ff 003980",
    "Signal ff563c 151414",
    "Mango ffb439 291f13",
    "Lemon fde855 1f241d",
    "Apricot ffbea3 441921",
    "Shell fdd1cf 5d1236",
    "Salmon ff8f79 331e20",
    "Clay df765e 201514",
    "Cherry b92038 ffffff",
    "Plum 771c53 fce0f5",
    "Wine 882833 fcece7",
    "Cobalt 1045d1 ffffff",
    "Ultramarine 1332a6 e1f1fd",
    "Iris 3f3487 f1edff",
    "Amethyst 46265b e3bcff",
    "Spruce 095540 f7fce9",
    "Fern 266042 f3fee2",
    "Teal 006467 ffffff",
    "Cyan 98ecf8 083545",
    "Royal 244668 ffffff",
    "Atlantic 173a58 f2ba64",
    "Marine 0c3b53 fbfbfa",
    "Glacier bce4ea 0e4958",
    "Sky aac8fa 192f56",
    "Periwinkle c5caff 312f74",
    "Lavender dfd3ff 3a2076",
    "Petal f3c0e9 5d1045",
    "Mint b7f7e1 124b43",
    "Apple c6ec7f 25391b",
    "Sage c6d5bd 203e31",
    "Reed d8e3c9 41471c",
    "Jet 111214 ffffef",
    "Ash d4d9dc 1e2530",
    "Chrome 374354 d9e6fa",
    "Cocoa 382824 f4dabe",
    "Walnut 543526 f1d9cc",
    "Copper 7d3821 fff3df",
    "Umber 583e30 f8d9a1",
    "Platinum ededec 494949",
    "Onyx 201f24 d8c5a8",
    "Ink 20232c f7f8fa",
  ];
  const hues =
    "blue blue green green navy purple red black blue teal blue teal white purple blue white brown gray gray blue red orange yellow orange pink red orange red purple red blue blue purple purple green green teal cyan blue navy blue cyan blue blue purple pink green green green green black gray gray brown brown brown brown gray black black".split(
      " ",
    );
  const palettes = [
    ...L.palettes,
    ...extras.map((s, i) => {
      let [name, a, b] = s.split(" ");
      return { name, hue: hues[i], a: "#" + a, b: "#" + b };
    }),
  ];
  const services = [
    ["International SaaS Platform", "Product Lead", "startup software saas digital technology"],
    ["Photography Platform", "Photographer", "photography camera portrait photographer artist"],
    ["PhotoZone Cloud", "Cloud Engineer", "cloud storage backup sync developer"],
    ["PhotoZone CodeSpace", "Web Developer", "coding editor software programmer developer"],
    ["PhotoZone Hosting", "Platform Engineer", "web hosting websites infrastructure"],
    ["PhotoZone Transfer", "Product Manager", "delivery sharing large files transfer"],
    ["PhotoZone Clients", "Client Director", "client galleries wedding studio"],
    ["Cloud Share", "Partnerships Lead", "sharing collaboration links"],
    ["Open Source", "Design Engineer", "open source software developer tools"],
    ["Photography Contests", "Contest Curator", "photographer competition jury award"],
    ["Cloud API", "API Developer", "software integration webhooks platform"],
    ["Creative Tools", "Product Designer", "creative design interface graphics"],
    ["PhotoZone AI", "AI Engineer", "artificial intelligence machine learning"],
    ["Portfolio Studio", "Visual Artist", "art editorial portfolio photography"],
    ["Cloud Teams", "Operations Lead", "corporate team business administration"],
    ["International Photography", "Photo Editor", "journalism magazine portrait photographer"],
    ["Community", "Community Lead", "community events people social"],
    ["Member Services", "Member Advisor", "support service membership"],
    ["PhotoZone Graphy", "Art Director", "photography studio branding corporate"],
    ["Gallery", "Curator", "gallery exhibition visual art"],
    ["Education", "Workshop Lead", "education classes teacher training"],
    ["Brand Partnerships", "Brand Strategist", "marketing creative strategy agency"],
    ["Client Support", "Support Specialist", "help customer service"],
    ["Creative Studio", "Creative Director", "agency brand design minimal"],
    ["Cloud Integrations", "Solutions Architect", "integration engineering systems technology"],
  ];
  const styles = [
    "Column",
    "Counterpoint",
    "Byline",
    "Ledger",
    "Press",
    "Folio",
    "Masthead",
    "Edition",
    "Label",
    "Studio portrait",
    "Cameo",
    "Journal",
    "Focus",
    "Index",
    "Outline",
    "Medallion",
    "Column",
    "Side profile",
    "Frame",
    "Portfolio",
    "Letterhead",
    "Baseline",
    "Register",
    "Duotone",
  ];
  const stylesTags = [
    "split left editorial",
    "split right minimal",
    "left inset clean",
    "right framed border",
    "strip bold",
    "vertical line classic",
    "serif left",
    "serif right",
    "framed portrait",
    "classic inset",
    "circle left",
    "circle right",
    "circle clean",
    "circle outlined",
    "round frame",
    "round portrait",
    "panel left",
    "panel right",
    "split column",
    "panel split",
    "minimal type left bar",
    "clean centered line",
    "editorial badge rule",
    "bold reversed stripe",
  ];

  const portraits = [
    { name: "Istiak Ahmed Mozumder", file: "Istiak_Ahmed_Mozumder.webp", focus: [0.5, 0.38] },
    { name: "Shifaty Tasmim Riya", file: "shifaty-tasmim-riya.webp", focus: [0.43, 0.25] },
  ];
  const photos = portraits.map((x) => x.focus);
  const names = portraits.map((x) => x.name);
  const faces = [
    "dm-sans--700",
    "outfit--700",
    "inter",
    "playfair-display",
    "cormorant-garamond--700",
    "bodoni-moda",
    "space-grotesk--700",
    "montserrat--700",
    "raleway",
    "lora",
    "merriweather",
    "ibm-plex-mono",
    "archivo--700",
    "oswald",
    "barlow",
  ];
  const photoId = (layout, t) => t % 2;
  // Append the type-only block without renumbering saved projects.
  const index = (l, t, p, s) =>
    l >= 20 ? 2000000 + (l - 20) + 4 * (t + 30 * (p + 100 * s)) : base + l + 20 * (t + 30 * (p + 100 * s));

  function tuple(i) {
    if (i < base) return legacy.decode(i);
    if (i >= 2000000) {
      const j = i - 2000000;
      return [20 + (j % 4), Math.floor(j / 4) % 30, Math.floor(j / 120) % 100, Math.floor(j / 12000)];
    }
    const n = i - base;
    return [n % 20, Math.floor(n / 20) % 30, Math.floor(n / 600) % 100, Math.floor(n / 60000)];
  }
  function info(i) {
    if (i < base) return { ...legacy.info(i), photo: false };
    const [l, t, p, s] = tuple(i);
    return {
      id: i,
      l: 20 + l,
      m: 25 + Math.floor(t / 6),
      p,
      s: 25 + s,
      title: styles[l] + " · " + palettes[p].name,
      sub: services[s][0],
      photo: l < 20,
      portrait: l < 16,
    };
  }
  const initial = {
    ...L.initial,
    company: "PhotoZone",
    website: "photozonegraphy.com",
    email: "hello@example.com",
    tagline: "International SaaS Platform",
  };
  function sample(id) {
    const [l, t, , s] = tuple(id),
      [tagline, role] = services[id < base ? s % services.length : s];
    return { ...initial, tagline, role, name: names[photoId(l, t)] };
  }
  function template(id, w = 88.9, h = 50.8) {
    if (id < base) return legacy.template(id, w, h);
    const [layout, t, p, s] = tuple(id),
      c = palettes[p],
      front = [],
      back = [],
      font = faces[Math.floor(t / 2)],
      pic = photoId(layout, t);
    const tall = h >= w,
      unit = Math.min(w, h),
      reverse = layout % 2 === 1;
    const put = (on, type, name, x, y, b, d, fill, props = {}) =>
      on.push({
        type,
        name,
        x: ((x + b / 2) * w) / 100,
        y: ((y + d / 2) * h) / 100,
        w: (b * w) / 100,
        h: (d * h) / 100,
        fill,
        angle: 0,
        opacity: 1,
        ...props,
      });
    const rule = (on, x, y, b, d, fill) => put(on, "rect", "Rule", x, y, b, d, fill);
    const word = (on, key, x, y, b, d, fill, face = "dm-sans", align = "left", more = {}) =>
      put(on, "text", key, x, y, b, d, fill, { font: face, value: "{{" + key + "}}", align, ...more });
    const photo = (x, y, b, d, round = false) =>
      put(front, "image", round ? "Profile portrait" : "Photograph", x, y, b, d, c.a, {
        asset: pic,
        portraitVersion: 1,
        round,
        focusX: photos[pic][0],
        focusY: photos[pic][1],
        zoom: 1,
      });
    const ink = L.contrast(c.a, c.b) >= 3.8 ? c.b : L.ink(c.a);
    const rev = L.contrast(c.a, c.b) >= 3.8 ? c.a : L.ink(c.b);
    const circle = layout >= 10 && layout < 16;
    if (layout >= 20) {
      const edge = layout === 20,
        middle = layout === 21,
        panel = layout === 23;
      const align = middle ? "center" : layout === 22 ? "right" : "left";
      const x = edge ? 13 : 8,
        width = edge ? 79 : 84;
      if (edge) rule(front, 6, 11, 1.1, 78, ink);
      if (middle) rule(front, 39, 51, 22, 0.65, ink);
      if (layout === 22) {
        rule(front, 8, 13, 84, 0.55, ink);
        rule(front, 8, 87, 84, 0.55, ink);
      }
      if (panel) rule(front, 0, 0, 100, 47, c.b);
      word(front, "company", x, 19, width, tall ? 9 : 12, panel ? rev : ink, font, align);
      word(front, "tagline", x, 36, width, tall ? 3.6 : 5, panel ? rev : ink, "ibm-plex-mono", align, {
        upper: true,
      });
      word(front, "name", x, 60, width, tall ? 6 : 10, ink, "dm-sans--700", align);
      word(front, "role", x, 76, width, tall ? 4 : 5, ink, "dm-sans", align);
    } else if (tall) {
      const bw = circle ? Math.min(60, (36 * h) / w) : layout % 4 === 0 ? 100 : 82,
        bh = circle ? (bw * w) / h : 39;
      photo((100 - bw) / 2, circle ? 7 : layout % 4 === 0 ? 0 : 6, bw, bh, circle);
      const align = layout % 3 === 0 ? "left" : layout % 3 === 1 ? "center" : "right";
      word(front, "name", 9, 51, 82, 8, ink, font, align);
      word(front, "role", 9, 62, 82, 3.8, ink, "dm-sans", align);
      rule(front, 9, 71, 82, 0.32, ink);
      word(front, "company", 9, 77, 82, 5, ink, "dm-sans--700", align);
      word(front, "tagline", 9, 85, 82, 3.1, ink, "ibm-plex-mono", align, { upper: true });
    } else if (layout >= 16) {
      const right = layout % 2 === 1,
        inset = layout >= 18;
      const width = inset ? 36 : 46;
      photo(right ? 100 - width : 0, 0, width, 100);
      const x = right ? 6 : width + 6,
        span = 88 - width;
      if (inset) rule(front, right ? 61 : 39, 9, 0.25, 82, ink);
      word(front, "name", x, 16, span, 10, ink, font);
      word(front, "role", x, 31, span, 5, ink);
      rule(front, x, 50, span, 0.35, ink);
      word(front, "company", x, 62, span, 10, ink, "dm-sans--700");
      word(front, "tagline", x, 78, span, 5, ink, "ibm-plex-mono");
    } else {
      const variant = Math.floor(layout / 2);
      const [pad, size, top, high] = [
        [0, 41, 0, 100],
        [5, 36, 8, 84],
        [0, 32, 0, 100],
        [6, 38, 11, 78],
        [4, 41, 6, 88],
        [6, 35, 0, 0],
        [8, 31, 0, 0],
        [6, 36, 0, 0],
      ][variant];
      const pw = circle ? Math.min(size, (75 * h) / w) : size,
        ph = circle ? (pw * w) / h : high;
      const px = reverse ? 100 - pad - pw : pad,
        py = circle ? (100 - ph) / 2 : top;
      if (variant === 4 || variant === 7)
        put(
          front,
          circle ? "ellipse" : "rect",
          "Photo frame",
          px - 1.1,
          py - (1.1 * w) / h,
          pw + 2.2,
          ph + (2.2 * w) / h,
          c.b,
          { outline: true, weight: 0.22 },
        );
      photo(px, py, pw, ph, circle);
      const left = reverse ? 7 : pad + size + 6,
        wide = 93 - pad - size - 6,
        align = [1, 5].includes(variant) ? "center" : "left";
      const primary = [0, 3, 6].includes(variant);
      if (variant === 2) rule(front, reverse ? 64 : 35, 11, 0.26, 78, c.b);
      if (variant === 3 || variant === 6) rule(front, left, 53, wide, 0.42, c.b);
      if (variant === 1 || variant === 7) rule(front, left + wide * 0.37, 53, wide * 0.26, 0.65, c.b);
      const big = primary ? "company" : "name",
        small = primary ? "name" : "company";
      word(front, big, left, 17, wide, 13, ink, font, align);
      word(front, primary ? "tagline" : "role", left, 36, wide, 5, ink, "dm-sans", align, {
        upper: variant === 2,
      });
      word(front, small, left, 65, wide, 8.3, ink, "dm-sans--700", align);
      word(front, primary ? "role" : "tagline", left, 79, wide, 4.6, ink, "ibm-plex-mono", align, {
        upper: true,
      });
    }
    const center = layout % 3 === 1 ? "center" : "left";
    word(back, "company", 8, 10, 84, 9, rev, font, center);
    word(back, "tagline", 8, 24, 84, 4.6, rev, "ibm-plex-mono", center, { upper: true });
    rule(back, 8, 35, 84, 0.38, rev);
    word(back, "name", 8, 42, 84, 9, rev, "dm-sans--700", center);
    word(back, "role", 8, 55, 84, 5, rev, "dm-sans", center);
    for (const [j, key] of ["email", "phone", "website", "address"].entries())
      word(
        back,
        key,
        tall ? 8 : 8 + 44 * (j % 2),
        tall ? 65 + 7 * j : 70 + 12 * Math.floor(j / 2),
        tall ? 84 : 40,
        tall ? 3.8 : 5,
        rev,
        "dm-sans",
        center,
      );
    return {
      id,
      w,
      h,
      p,
      faces: [
        { bg: c.a, layers: front },
        { bg: c.b, layers: back },
      ],
    };
  }
  const options = [
    [...L.layouts.map((a) => a[0]), ...styles],
    [...L.motifs, "Modern sans", "Editorial serif", "Geometric", "Literary serif", "Bold sans"],
    palettes.map((p) => p.name + " " + p.hue),
    [...L.sectors, ...services.map((a) => a[0])],
  ];
  const normalize = (q) =>
    q
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const words = [...new Set(labelsForSearch())];
  function labelsForSearch() {
    return [...options.flat(), ...services.map((t) => t[2]), ...stylesTags, "profile portrait photo"].flatMap(
      (x) => normalize(x).split(" "),
    );
  }
  function spelling(word) {
    if (word.length < 5 || words.includes(word)) return word;
    for (const other of words) {
      if (Math.abs(other.length - word.length) > 1 || other[0] !== word[0]) continue;
      let i = 0;
      while (i < word.length && other[i] === word[i]) i++;
      if (
        word.slice(i + 1) === other.slice(i + 1) ||
        word.slice(i + 1) === other.slice(i) ||
        word.slice(i) === other.slice(i + 1) ||
        (word[i] === other[i + 1] && word[i + 1] === other[i] && word.slice(i + 2) === other.slice(i + 2))
      )
        return other;
    }
    return word;
  }
  const generic =
    /^(a|an|i|looking|need|want|for|show|me|some|with|in|on|and|of|my|the|card|business|cards|template|templates|designs|please|make|give|photozone|style)$/;
  const synonyms = {
    headshot: "profile",
    people: "profile",
    portraits: "portrait",
    face: "profile",
    photograph: "photo",
    photos: "photo",
    developer: "developer",
    dark: "dark",
    light: "light",
    minimalist: "minimal",
    simple: "clean",
    round: "circle",
    grey: "gray",
    programming: "coding",
    pictures: "photo",
    picture: "photo",
  };
  const labels = options.map((a, d) =>
    a.map((o, j) =>
      normalize(
        o +
          " " +
          (d === 0
            ? j >= 40
              ? stylesTags[j - 20] + " typography graphic type only"
              : j < 20
                ? "classic graphic abstract no picture vector"
                : `${stylesTags[j - 20]} photo image ${j < 36 ? "profile portrait person" : "portrait side panel"}`
            : d === 2
              ? L.ink(palettes[j].a) === "#ffffff"
                ? "dark"
                : "light"
              : d === 3 && j >= 25
                ? services[j - 25][2]
                : ""),
      ),
    ),
  );
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  function sequence({ q = "", filters = [-1, -1, -1, -1], kind = "", seed = 1, stars, rank } = {}) {
    const num = q.trim().match(/^#?(\d+)$/);
    const direct = (list) => ({ count: list.length, at: (j) => list[j] });
    if (num) return direct(+num[1] > 0 && +num[1] <= 2300000 ? [+num[1] - 1] : []);
    // Restrict name matches to designs actually showing that portrait.
    const requested = portraits.findIndex(
      (p) => kind === p.file || normalize(q).split(" ").includes(normalize(p.name).split(" ")[0]),
    );
    if (requested >= 0) {
      const p = portraits[requested];
      if (kind === p.file || !kind) kind = "photo";
      q = normalize(q)
        .split(" ")
        .filter((w) => !normalize(p.name).split(" ").includes(w))
        .join(" ");
    }
    if (!kind && /\b(without|no) (photos?|images?|pictures?)\b/i.test(q)) {
      kind = "plain";
      q = q.replace(/\b(without|no) (photos?|images?|pictures?)\b/gi, "");
    }
    const terms = [
      ...new Set(
        normalize(q)
          .split(" ")
          .filter((w) => w && !generic.test(w))
          .map((w) => (Object.hasOwn(synonyms, w) ? synonyms[w] : spelling(w))),
      ),
    ].slice(0, 12);
    const sets = [];
    // Resolve text and exact filters against small facet lists. Unrank matches on demand.
    for (const [first, last, mode] of [
      [0, 16, "portrait"],
      [16, 20, "scene"],
      [20, 24, "type"],
      [0, 20, "classic"],
    ]) {
      const classic = mode === "classic";
      if (
        kind &&
        kind !== mode &&
        !(kind === "photo" && !classic && mode !== "type") &&
        !(kind === "plain" && (classic || mode === "type"))
      )
        continue;
      if (requested >= 0 && (classic || mode === "type")) continue;
      const values = [
        range(last - first).map((i) => i + first),
        range(classic ? 25 : 30).filter((t) => requested < 0 || photoId(first, t) === requested),
        range(classic ? 40 : 100),
        range(25),
      ];
      const field = (d, i) => (classic ? i : [20 + i, 25 + Math.floor(i / 6), i, 25 + i][d]);
      const pools = values.map((a, d) => a.filter((i) => filters[d] < 0 || field(d, i) === filters[d]));
      if (pools.some((x) => !x.length)) continue;
      // Split only ambiguous terms. A term can match more than one dimension.
      function split(groups, left) {
        if (!left.length) {
          const count = groups.reduce((n, g) => n * g.length, 1);
          sets.push({ groups, count, field, classic });
          return;
        }
        const [word, ...rest] = left;
        const next = groups.slice();
        for (const [d, g] of groups.entries()) {
          const yes = g.filter((i) => {
            const label = labels[d][field(d, i)];
            return word.length < 3 ? label.split(" ").includes(word) : label.includes(word);
          });
          if (yes.length) {
            const row = next.slice();
            row[d] = yes;
            split(row, rest);
          }
          if (yes.length === g.length) break;
          next[d] = g.filter((i) => !yes.includes(i));
        }
      }
      split(pools, terms);
    }
    if (stars)
      return direct(
        stars.filter((id) =>
          sets.some((a) => a.classic === id < base && tuple(id).every((v, d) => a.groups[d].includes(v))),
        ),
      );
    let count = 0;
    for (const set of sets) {
      set.start = count;
      count += set.count;
      // 741,641 is coprime with every possible facet product.
      set.at = (n) => {
        let i = (n * 741641 + seed) % set.count;
        const slots = set.groups.map((g, d) => {
          let v = g[i % g.length];
          i = Math.floor(i / g.length);
          return v;
        });
        return set.classic ? legacy.encode(...slots) : index(...slots);
      };
      if (rank) {
        const order = [rank[0], rank[1], rank[2]];
        const score = (d, i) => order[d].indexOf(set.field(d === 1 ? 2 : d === 2 ? 3 : 0, i));
        set.weight = score(0, set.groups[0].slice().sort((a, b) => score(0, a) - score(0, b))[0]);
        const by = (d, i) => order[d].indexOf(set.field([0, 2, 3][d], i));
        [0, 2, 3].forEach((k, d) => set.groups[k].sort((a, b) => by(d, a) - by(d, b)));
        set.at = (n) => {
          // Interleave close styles within each recommended service.
          const a = [];
          const block = set.groups[0].length * set.groups[1].length * set.groups[2].length;
          const offset = n % block;
          const batch = Math.floor(offset / 24) * 24;
          const span = Math.min(24, block - batch);
          n = n - offset + batch + (((offset - batch) * 29) % span);
          const mix = n % set.groups[1].length;
          for (const k of [1, 2, 0, 3]) {
            const g = set.groups[k],
              j = n % g.length;
            const radius = k === 2 ? 5 : k === 0 ? 4 : 1;
            const start = Math.floor(j / radius) * radius;
            a[k] = g[start + ((j - start + (mix % 6)) % Math.min(radius, g.length - start))];
            n = Math.floor(n / g.length);
          }
          return set.classic ? legacy.encode(...a) : index(...a);
        };
      }
    }
    if (rank) sets.sort((a, b) => a.weight - b.weight);
    if (!rank && count === 2300000 && sets.length === 4) {
      // Interleave collections in their exact proportions, even across page boundaries.
      const order = [0, 3, 0, 2, 1, 0, 3, 0, 0, 2, 0, 3, 0, 1, 0, 3, 0, 2, 0, 0, 3, 1, 0];
      const sizes = [12, 3, 3, 5];
      const offsets = order.map((v, i) => order.slice(0, i).filter((n) => n === v).length);
      return {
        count,
        at(n) {
          const i = n % 23,
            k = order[i];
          return sets[k].at(Math.floor(n / 23) * sizes[k] + offsets[i]);
        },
      };
    }
    return {
      count,
      at(n) {
        for (const set of sets) {
          if (n < set.count) return set.at(n);
          n -= set.count;
        }
      },
    };
  }
  const api = {
    ...L,
    palettes,
    initial,
    count: 2300000,
    info,
    template,
    options,
    sequence,
    tuple,
    sample,
    services,
    photos,
    portraits,
    labels,
    photoId,
    index,
  };
  if (typeof module !== "undefined") module.exports = api;
  else window.CardLibrary = api;
})(typeof module !== "undefined" ? require("./catalog.js") : window.CardLibrary);
