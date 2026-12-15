import { clamp, smooth, seeded, flight, phase as phaseFor } from "./engine.mjs";
export function surface(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
const TAU = Math.PI * 2;
function shape(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
  ctx.fill();
}
function oval(c, x, y, w, h, col, a = 0) {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, y, w, h, a, 0, TAU);
  c.fill();
}
// Body axes are forward, lateral and vertical. Roll the two wings around
// the spine, flex the wrist out of phase and project toward the viewer.
export function crow(c, beat, yaw, roll, ink = "#101521") {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cr = Math.cos(roll),
    sr = Math.sin(roll);
  function project(x, y, z) {
    const v = y * cr - z * sr,
      u = z * cr + y * sr;
    const d = 8 / (8 - x * sy - v * cy);
    return [(x * cy - v * sy) * d, u * d];
  }
  function wing(side) {
    const lift = Math.sin(beat),
      flex = Math.sin(beat - 0.83);
    const arm = 0.82 * lift - 0.24,
      wrist = 1.02 * flex - 0.14;
    const elbow = 0.13 + 0.69 * Math.cos(arm),
      h = 0.67 * Math.sin(arm);
    function tip(x, len, droop = 0) {
      return project(x, side * (elbow + len * Math.cos(wrist)), h + len * Math.sin(wrist) + droop);
    }
    const joint = project(0.36, side * elbow, h),
      trailing = project(-0.46, side * elbow, h + 0.09);
    const leading = tip(0.21, 0.58),
      end = tip(-0.73, 0.41, 0.1);
    shape(
      c,
      [project(0.34, 0, 0), joint, leading, tip(-0.16, 0.93), end, trailing, project(-0.5, 0, 0)],
      ink,
    );
    for (let i = 0; i < 8; i++) {
      const f = i / 7,
        x = 0.24 - f * 1.13,
        len = 1.23 - 0.7 * f * f - 0.13 * Math.abs(0.28 - f);
      const drop = (1 + Math.cos(beat)) * f * 0.12;
      shape(
        c,
        [
          joint,
          tip(x + 0.04, 0.47),
          tip(x + 0.06, len - 0.18, drop),
          tip(x - 0.02, len, drop),
          tip(x - 0.11, len - 0.07, drop),
          tip(x - 0.19, 0.46),
          trailing,
        ],
        ink,
      );
    }
    shape(
      c,
      [
        project(0.26, 0, 0),
        joint,
        leading,
        tip(-0.35, 0.44),
        project(-0.34, side * elbow, h),
        project(-0.32, 0, 0),
      ],
      "#ffffff0d",
    );
  }
  wing(-1);
  shape(
    c,
    [
      project(-0.25, -0.1, 0),
      project(-0.96, -0.26, 0.06),
      project(-1.1, 0, 0.05),
      project(-0.99, 0.26, 0.06),
      project(-0.2, 0.12, 0),
    ],
    ink,
  );
  oval(c, 0, 0, 0.23 + 0.4 * Math.abs(cy), 0.225, ink, -0.08);
  const [x, y] = project(0.52, 0, -0.12);
  oval(c, x, y, 0.217, 0.19, ink);
  shape(
    c,
    [
      [x + 0.1, y - 0.07],
      [x + 0.31, y - 0.06],
      [x + 0.47, y + 0.024],
      [x + 0.31, y + 0.014],
      [x + 0.12, y + 0.083],
    ],
    ink,
  );
  wing(1);
}
export function demo(w, h) {
  const plate = surface(w, h),
    actor = surface(w, h),
    rng = seeded(302);
  const a = plate.getContext("2d");
  a.scale(w / 1280, h / 720);
  const sky = a.createLinearGradient(0, 0, 0, 720);
  ["#658aab", "#a7c2d0", "#ecc1ad", "#fa956e", "#517891"].forEach((x, i) => sky.addColorStop(i / 4, x));
  a.fillStyle = sky;
  a.fillRect(0, 0, 1280, 720);
  const glow = a.createRadialGradient(859, 298, 69, 859, 298, 395);
  glow.addColorStop(0, "#fff5c268");
  glow.addColorStop(1, "#ffba8c00");
  a.fillStyle = glow;
  a.fillRect(0, 0, 1280, 720);
  oval(a, 859, 298, 86, 86, "#fff6df");
  for (let i = 0; i < 90; i++)
    oval(a, 1280 * rng(), rng() * 412, 31 + rng() * 224, 0.65 + rng() * 2.8, "#fff6ef21", -0.018);
  for (let layer = 0; layer < 5; layer++) {
    const color = ["#a1939e", "#847f91", "#5e687d", "#384c66", "#1d3045"][layer];
    const pts = [[0, 720]];
    for (let x = 0; x <= 1280; x += 4) {
      const y =
        405 +
        layer * 65 -
        Math.abs(x - 690) * 0.22 +
        63 * Math.cos(x / 153 + layer * 5) +
        16 * Math.sin(x / 47 + layer) +
        10 * rng();
      pts.push([x, y]);
      if (layer > 2) {
        const size = 4 + (3 * layer - 5) * rng() * 4;
        shape(
          a,
          [
            [x - 5, y + 12],
            [x, y - size],
            [x + 5, y + 12],
          ],
          color,
        );
      }
    }
    shape(a, [...pts, [1280, 720]], color);
  }
  for (let i = 0; i < 17000; i++) {
    a.fillStyle = i % 2 ? "#fff1" : "#0001";
    a.fillRect(rng() * 1280, rng() * 720, 1.3, 1.3);
  }
  for (let i = 0; i < 11; i++) {
    a.save();
    a.translate(930 + rng() * 300, 75 + rng() * 140);
    let size = 2 + rng() * 6;
    a.scale(-size, size);
    crow(a, rng() * 6, 1, 0.7, "#3a4a5a");
    a.restore();
  }
  // Original illustration of a traveler seen from behind.
  const b = actor.getContext("2d");
  b.scale(w / 1280, h / 720);
  function fill(path, color) {
    b.fillStyle = color;
    b.fill(new Path2D(path));
  }
  fill(
    "M404 720 Q415 603 433 484 Q444 432 514 405 L552 384 Q513 358 534 311 L553 244 Q569 174 642 178 Q689 182 714 237 L748 332 Q757 366 720 389 L819 437 Q850 455 860 553 L891 720Z",
    "#141e30",
  );
  fill("M533 348 Q533 299 568 225 Q587 179 641 181 Q685 182 708 237 L744 337 L650 395 L555 379Z", "#27354d");
  fill(
    "M600 191 L663 218 L738 343 L663 326 L592 350 L549 327 L614 255 L583 300 L547 308 L568 222Z",
    "#35435c",
  );
  fill("M583 227 Q624 184 675 200 Q717 226 745 334 L708 283 L667 222 L630 204Z", "#ba8072");
  fill("M520 357 Q611 319 682 346 L750 314 L758 375 Q688 428 562 413Z", "#111926");
  fill("M512 372 Q590 405 668 373 L764 339 L758 393 Q692 441 547 426Z", "#9c423c");
  fill("M525 387 L659 406 L750 361 L748 387 L677 427 L564 431Z", "#592932");
  fill("M537 422 Q657 472 751 400 L819 440 L763 514 L733 720 H507 L494 548 L449 465Z", "#202c40");
  fill("M447 457 L514 435 L482 516 L451 720 H416Z M774 490 L821 442 L853 720 L813 635Z", "#2d3e57");
  fill("M744 399 L820 438 L837 465 L790 439Z M494 442 L540 427 L569 449Z", "#c18a79");
  fill("M557 424 Q385 422 354 354 Q320 279 219 318 Q326 308 348 395 Q383 475 543 455Z", "#a94440");
  fill("M543 448 Q382 490 345 386 L397 430 L490 438Z", "#742c33");
  const frame = surface(w, h),
    ctx = frame.getContext("2d");
  ctx.drawImage(plate, 0, 0);
  ctx.drawImage(actor, 0, 0);
  return { plate, frame, actor };
}
function feather(c, t) {
  c.rotate(t);
  c.beginPath();
  c.moveTo(-1, 0);
  c.bezierCurveTo(-0.6, -0.4, 0.1, -0.2, 1.2, 0);
  c.quadraticCurveTo(0.15, 0.34, -1, 0);
  c.fill();
}
export class Take {
  constructor(frame, matte, bg, opts) {
    this.frame = frame;
    this.bg = bg;
    this.opts = opts;
    this.w = frame.width;
    this.h = frame.height;
    this.layer = surface(this.w, this.h);
    this.mask = surface(matte.width, matte.height);
    this.mc = this.mask.getContext("2d");
    this.raw = matte.getContext("2d").getImageData(0, 0, matte.width, matte.height);
    this.alpha = Uint8Array.from({ length: matte.width * matte.height }, (_, i) => this.raw.data[i * 4 + 3]);
    this.refresh();
  }
  refresh() {
    const { seed, axis, count } = this.opts;
    Object.assign(this, flight(this.alpha, this.mask.width, this.mask.height, seed, axis, count * 5));
  }
  cut(p) {
    const data = this.raw.data;
    for (let k = 0; k < this.alpha.length; k++) {
      const f = smooth((p - this.out[k] + 0.024) / 0.071);
      data[k * 4 + 3] = this.alpha[k] * (1 - f);
    }
    this.mc.putImageData(this.raw, 0, 0);
    const b = this.layer.getContext("2d");
    b.clearRect(0, 0, this.w, this.h);
    b.drawImage(this.frame, 0, 0);
    b.globalCompositeOperation = "destination-in";
    b.drawImage(this.mask, 0, 0, this.w, this.h);
    b.globalCompositeOperation = "source-over";
  }
  draw(ctx, t) {
    const { w, h, opts: o } = this,
      p = phaseFor(t, o.ending);
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    const size = w / 1280,
      burst = Math.sin(Math.PI * p);
    if (o.shake) {
      const z = 1 + burst * 0.022;
      ctx.translate(
        w / 2 + size * burst * Math.sin(p * 83) * 7,
        h / 2 + size * burst * Math.cos(p * 120) * 5,
      );
      ctx.scale(z, z);
      ctx.translate(-w / 2, -h / 2);
    }
    if (this.bg) ctx.drawImage(this.bg, 0, 0, w, h);
    if (o.dim && this.bg) {
      ctx.fillStyle = "rgba(6,12,28," + o.dim * burst + ")";
      ctx.fillRect(0, 0, w, h);
    }
    if (p < 0.62) {
      this.cut(p);
      if (o.kind === "echo") {
        ctx.globalAlpha = 0.4 * burst;
        for (const d of [-1, 1]) ctx.drawImage(this.layer, d * w * 0.22 * burst, 0);
        ctx.globalAlpha = 1;
      }
      ctx.drawImage(this.layer, 0, 0);
    }
    if (p > 0 && p < 1) {
      let n = 0;
      for (const bird of this.flock) {
        const i = n++ % 5;
        if (i && o.kind === "crow" && !o.feathers) continue;
        const u = (p - bird.delay) / (1 - bird.delay);
        if (u <= 0 || u >= 1) continue;
        const { depth, turn, spin, speed, dx, dy } = bird;
        const a = u * speed,
          bend = Math.sin(a * 4 + spin) - Math.sin(spin);
        const wind = dx + o.wind;
        let x = bird.x + wind * a * (0.48 + a * 0.78) + bend * 0.075;
        let y = bird.y + dy * a * (0.45 + a * 0.65) + 0.08 * Math.sin(a * 8) * turn;
        if (o.kind === "sand") {
          y = bird.y + a * (a * 2 - 0.48);
          x = bird.x + wind * 0.36 * a;
        }
        if (o.kind === "vortex") {
          const radius = (1 - u) * Math.hypot(bird.x - 0.5, ((bird.y - 0.5) * h) / w);
          const theta = Math.atan2(((bird.y - 0.5) * h) / w, bird.x - 0.5) + a * 13;
          x = 0.5 + radius * Math.cos(theta);
          y = 0.5 + (radius * Math.sin(theta) * w) / h;
        }
        if (x < -0.32 || x > 1.32 || y < -0.32 || y > 1.32) continue;
        const s =
          size * o.scale * bird.scale * (7 + depth * 15) * (0.54 + depth * u * 2.9) * smooth(u / 0.115);
        ctx.save();
        ctx.translate(x * w, y * h);
        ctx.globalAlpha = smooth((1 - u) * 5);
        ctx.fillStyle = o.tint;
        if (o.kind === "crow" && i === 0) {
          const heading = wind < 0 ? -1 : 1;
          ctx.scale(heading * s, s);
          ctx.rotate(-0.18 - 0.27 * Math.sin(u * 3) + 0.23 * turn * Math.cos(a * 7));
          crow(
            ctx,
            spin + p * TAU * (4.6 + speed * 2) * o.flap,
            0.3 + depth * 0.99,
            turn * (0.2 + Math.sin(spin + a * 6) * 0.42),
            o.tint,
          );
        } else if (o.kind === "crow" || o.kind === "plume") {
          ctx.scale(s * 0.32, s * 0.32);
          feather(ctx, spin + u * 9);
        } else if (o.kind === "ember") {
          ctx.globalCompositeOperation = "lighter";
          oval(ctx, 0, 0, s * 0.31, s * 0.31, "#ff602544");
          oval(ctx, 0, 0, s * 0.11, s * 0.1, "#ffca78");
        } else if (o.kind === "echo") {
          ctx.fillStyle = i % 2 ? "#46d9ef" : "#ed3877";
          ctx.fillRect(0, 0, s * 0.96, 2 * size);
        } else {
          ctx.rotate(spin + u * 7);
          const r = s * (o.kind === "sand" ? 0.12 : 0.39);
          if (o.kind === "vortex") oval(ctx, 0, 0, r * 0.57, r * 0.57, o.tint);
          else
            shape(
              ctx,
              [
                [-r, -r],
                [r, -r],
                [r * 0.3, r],
              ],
              o.kind === "sand" ? "#d8aa75" : o.tint,
            );
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }
}
