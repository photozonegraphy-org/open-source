"use strict";
const SocialFrames = (() => {
  const presets = [
    ["Instagram", "Portrait post", 1080, 1350],
    ["Instagram", "Story / Reel", 1080, 1920],
    ["Facebook", "Square post", 1080, 1080],
    ["X", "Landscape post", 1280, 720],
    ["LinkedIn", "Link post", 1200, 627],
    ["Pinterest", "Standard Pin", 1000, 1500],
    ["YouTube", "Thumbnail", 3840, 2160],
    ["TikTok", "Vertical post", 1080, 1920],
    ["Instagram", "Square post", 1080, 1080],
    ["Instagram", "Tall post", 1080, 1440],
    ["Instagram", "Landscape", 1080, 566],
    ["Instagram", "Profile", 320, 320],
    ["Facebook", "Link preview", 1200, 630],
    ["Facebook", "Story", 1080, 1920],
    ["Facebook", "Cover", 851, 315],
    ["Facebook", "Profile", 400, 400],
    ["X", "Header", 1500, 500],
    ["X", "Profile", 400, 400],
    ["X", "Square post", 720, 720],
    ["LinkedIn", "Profile", 400, 400],
    ["LinkedIn", "Personal banner", 1584, 396],
    ["LinkedIn", "Company cover", 1128, 191],
    ["LinkedIn", "Square post", 1200, 1200],
    ["Pinterest", "Square Pin", 1000, 1000],
    ["YouTube", "Channel banner", 2560, 1440],
    ["YouTube", "Profile", 800, 800],
    ["YouTube", "HD landscape", 1280, 720],
    ["TikTok", "Square ad", 640, 640],
    ["TikTok", "Landscape ad", 1920, 1080],
    ["Bluesky", "Profile", 1000, 1000],
    ["Bluesky", "Banner", 3000, 1000],
    ["Bluesky", "Landscape post", 1920, 1080],
  ].map(([platform, label, w, h], id) => ({ id, platform, label, w, h }));
  const packs = {
    Everyday: [0, 1, 2, 3, 4, 5, 6, 7],
    "Feed posts": [0, 2, 3, 4, 5, 7, 8, 9, 10, 12, 18, 22, 31],
    Stories: [1, 13, 7],
    Profiles: [11, 15, 17, 19, 25, 29],
    Covers: [14, 16, 20, 21, 24, 30],
    "All sizes": presets.map((p) => p.id),
  };
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const fresh = () => ({ x: 0.5, y: 0.5, zoom: 1, mode: "Crop" });
  function box(W, H, p, c) {
    const ratio = p.w / p.h;
    const w = Math.min(W, H * ratio) / c.zoom,
      h = w / ratio;
    const x = clamp(c.x * W - w / 2, 0, Math.max(0, W - w)),
      y = clamp(c.y * H - h / 2, 0, Math.max(0, H - h));
    return { x, y, w, h };
  }
  function plan(W, H, p, c) {
    const fill = c.mode === "Crop";
    const src = fill ? box(W, H, p, c) : { x: 0, y: 0, w: W, h: H };
    const k = fill ? p.w / src.w : Math.min(p.w / W, p.h / H);
    const w = fill ? p.w : W * k,
      h = fill ? p.h : H * k;
    return {
      src,
      dst: { x: (p.w - w) / 2, y: (p.h - h) / 2, w, h },
      up: k > 1.000001,
      kept: Math.round((100 * src.w * src.h) / W / H),
    };
  }
  function drag(W, H, p, c, dx, dy) {
    const rect = box(W, H, p, c);
    return {
      ...c,
      x: clamp(rect.x + rect.w * (0.5 - dx), rect.w / 2, W - rect.w / 2) / W,
      y: clamp(rect.y + rect.h * (0.5 - dy), rect.h / 2, H - rect.h / 2) / H,
    };
  }
  // Evaluate rectangular windows over the model mask with a summed area table.
  function analyze(mask, w, h) {
    const stride = w + 1,
      table = new Float64Array(stride * (h + 1));
    let total = 0,
      cx = 0,
      cy = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = Math.max(0, mask[y * w + x] - 30) ** 2,
          i = (y + 1) * stride + x + 1;
        table[i] = v + table[i - 1] + table[i - stride] - table[i - stride - 1];
        total += v;
        cx += v * (x + 0.5);
        cy += v * (y + 0.5);
      }
    if (total < 1000) throw Error("No clear subject found. Choose a focus point on the photo.");
    cx /= total;
    cy /= total;
    function best(W, H, p, c) {
      const rect = box(W, H, p, c);
      const a = clamp(Math.round((rect.w * w) / W), 1, w),
        b = clamp(Math.round((rect.h * h) / H), 1, h);
      let score = -Infinity,
        px = 0,
        py = 0;
      for (let y = 0; y <= h - b; y++)
        for (let x = 0; x <= w - a; x++) {
          const i = y * stride + x;
          const mass = table[i + b * stride + a] - table[i + a] - table[i + b * stride] + table[i];
          const dist = ((x + a / 2 - cx) / w) ** 2 + ((y + b / 2 - cy) / h) ** 2;
          const rank = mass / total - dist * 0.22;
          if (rank > score) {
            score = rank;
            px = x;
            py = y;
          }
        }
      return { ...c, x: (px + a / 2) / w, y: (py + b / 2) / h };
    }
    return { best, x: cx / w, y: cy / h };
  }
  function stem(name) {
    return (
      name
        .normalize("NFKC")
        .replace(/[^\p{L}\p{N}_-]+/gu, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64) || "photo"
    );
  }
  const filename = (p, name, format) =>
    stem(name) +
    "-" +
    stem(p.platform) +
    "-" +
    stem(p.label) +
    "-" +
    p.w +
    "x" +
    p.h +
    "-" +
    (p.id + 1) +
    "." +
    (format === "jpeg" ? "jpg" : format);
  const valid = (w, h) =>
    [w, h].every((v) => Number.isInteger(v) && v >= 64 && v <= 6000) && w * h <= 12000000;
  return { presets, packs, clamp, box, plan, fresh, drag, analyze, stem, filename, valid };
})();
if (typeof module !== "undefined") module.exports = SocialFrames;
