export const clamp = (n, l = 0, h = 1) => Math.min(h, Math.max(l, n));
export const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
export function seeded(seed) {
  let state = seed >>> 0;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function phase(t, ending) {
  t = clamp(t);
  if (ending === "return") return Math.min(1, t * 2.2, (1 - t) * 2.2);
  return ending === "reverse" ? 1 - t : t;
}
function dist(a, b, ratio) {
  return Math.hypot((a.x - b.x) * ratio, a.y - b.y);
}
function signature(hand, ratio) {
  const span = dist(hand[0], hand[9], ratio) || 0.001;
  const pairs = [
    [4, 8],
    [4, 12],
    [8, 12],
    [12, 16],
    [16, 20],
    [4, 20],
    [8, 20],
  ];
  const v = pairs.map(([i, j]) => dist(hand[i], hand[j], ratio) / span);
  for (let i of [4, 8, 12, 16, 20]) {
    v.push(dist(hand[0], hand[i], ratio) / span, dist(hand[i - 3], hand[i], ratio) / span);
  }
  return v;
}
export function pose(points, ratio) {
  return points.map((hand) => signature(hand, ratio));
}
export function match(points, ratio, mode, reference, tolerance) {
  if (!points.length) return false;
  const hands = pose(points, ratio);
  if (mode === "custom") {
    if (reference?.length !== hands.length) return false;
    const score = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length);
    return (
      hands.every((v, i) => score(v, reference[i]) <= tolerance) ||
      hands.every((v, i) => score(v, reference[hands.length - 1 - i]) <= tolerance)
    );
  }
  if (mode === "seal") {
    if (points.length !== 2) return false;
    const [a, b] = points;
    const size = (dist(a[0], a[9], ratio) + dist(b[0], b[9], ratio)) / 2;
    return (
      size > 0.025 &&
      dist(a[8], b[8], ratio) < size * 0.95 &&
      dist(a[0], b[0], ratio) < size * 2.8 &&
      points.every((h) => h[8].y < h[6].y && dist(h[8], h[0], ratio) > size * 1.25)
    );
  }
  return hands.some((v) => {
    const fingers = [v[9], v[11], v[13], v[15]];
    if (mode === "palm") return fingers.every((x) => x > 1.32);
    if (mode === "fist") return fingers.every((x) => x < 1.23);
    if (mode === "pinch") return v[0] < 0.34;
    if (mode === "two") return fingers[0] > 1.4 && fingers[1] > 1.42 && fingers[2] < 1.23 && fingers[3] < 1.2;
    return false;
  });
}
export class Hold {
  reset() {
    this.start = null;
    this.last = null;
    return 0;
  }
  update(ok, now, ms) {
    if (!ok) return this.reset();
    if (this.last == null || now - this.last > 650) this.start = now;
    this.last = now;
    return clamp((now - this.start) / ms);
  }
}
// Sample launch points inside the actual matte. The same seed reproduces every frame.
export function field(alpha, w, h, seed, axis) {
  const rng = seeded(seed),
    scale = 26,
    cols = Math.ceil(w / scale) + 1;
  const noise = Float32Array.from({ length: cols * (Math.ceil(h / scale) + 1) }, rng);
  const out = new Float32Array(alpha.length),
    anchors = [];
  for (let k = 0; k < alpha.length; k++) {
    if (alpha[k] < 1) continue;
    const x = k % w,
      y = Math.floor(k / w),
      i = Math.floor(x / scale) + Math.floor(y / scale) * cols;
    const u = smooth((x % scale) / scale),
      v = smooth((y % scale) / scale);
    const n =
      (noise[i] * (1 - u) + noise[i + 1] * u) * (1 - v) +
      (noise[i + cols] * (1 - u) + noise[i + cols + 1] * u) * v;
    const a =
      axis === "up"
        ? 1 - y / h
        : axis === "down"
          ? y / h
          : axis === "right"
            ? x / w
            : axis === "left"
              ? 1 - x / w
              : Math.hypot(x / w - 0.5, y / h - 0.5) * 1.42;
    out[k] = 0.06 + 0.47 * (a * 0.66 + n * 0.27 + rng() * 0.07);
    if (alpha[k] > 136) anchors.push(k);
  }
  return { out, anchors };
}
export function flight(alpha, w, h, seed, axis, count) {
  const { out, anchors } = field(alpha, w, h, seed, axis);
  const rng = seeded(seed * 137 + 119);
  const flock = Array.from({ length: count }, (_, i) => {
    const index = anchors[Math.floor(rng() * anchors.length)] ?? 0;
    const turn = rng() > 0.5 ? 1 : -1;
    const angle = -Math.PI * (0.06 + 0.88 * rng());
    return {
      x: ((index % w) + 0.5) / w,
      y: (Math.floor(index / w) + 0.5) / h,
      delay: out[index] - 0.05,
      dx: Math.cos(angle) * 1.45,
      dy: Math.sin(angle) * 1.85,
      depth: rng(),
      turn,
      spin: rng() * 6.28,
      speed: 0.67 + 0.48 * rng(),
      scale: 0.5 + rng(),
      n: i,
    };
  }).sort((a, b) => a.depth - b.depth);
  return { out, flock };
}
