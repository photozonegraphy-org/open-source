import { clamp, gear, maps, tau } from './data.js';
import { V } from './models.js';
import { camera } from './world.js';
export const canvas = document.querySelector('#hud');
const ctx = canvas.getContext('2d');
const teal = '#92edff',
  gold = '#ffbc55',
  red = '#ff684e',
  white = '#f4fbff',
  panel = '#090e10a6';
let w, h;
export function resizeHud() {
  w = innerWidth;
  h = innerHeight;
  const ratio = Math.min(devicePixelRatio, 1.6);
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
function rect(x, y, b, d, c = panel) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, b, d);
}
function label(text, x, y, c = white, align = 'left', size = 13) {
  ctx.fillStyle = c;
  ctx.font = 'bold ' + size + 'px Consolas,monospace';
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}
function line(x, y, a, b, c = white, width = 1) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(a, b);
  ctx.strokeStyle = c;
  ctx.lineWidth = width;
  ctx.stroke();
}
function circle(x, y, r, c) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.strokeStyle = c;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}
function bar(title, v, y) {
  label(title, 26, y);
  rect(95, y - 9, 101, 8, '#596168');
  rect(95, y - 9, clamp(v, 0, 100), 8, v > 25 ? teal : red);
  label(Math.ceil(Math.max(v, 0)) + '%', 240, y, white, 'right');
}
function radar(s) {
  const x = w - 97,
    y = h - 107;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 78, 0, tau);
  ctx.clip();
  rect(x - 80, y - 80, 160, 160);
  for (let i = 0; i < s.area.axes; i++) {
    const a = s.area.angle + (i * Math.PI) / s.area.axes;
    line(
      x - 80 * Math.sin(a),
      y - 80 * Math.cos(a),
      x + 80 * Math.sin(a),
      y + 80 * Math.cos(a),
      '#ffffff33',
      2,
    );
  }
  for (let r of [25, 51, 77]) circle(x, y, r, '#63eac644');
  rect(x - 3, y - 3, 6, 6, teal);
  for (const u of s.enemies) rect(x + u.p.x * 0.27 - 2, y + u.p.z * 0.27 - 2, 4, 4, red);
  const p = s.view === 2 ? s.soldier : s.p,
    a = s.view === 2 ? s.look : s.yaw;
  const px = x + p.x * 0.27,
    py = y + p.z * 0.27;
  line(px, py, px - 11 * Math.sin(a), py - 11 * Math.cos(a), gold, 2);
  rect(px - 2, py - 2, 5, 5, gold);
  ctx.restore();
  label('N', x, y - 82, white, 'center', 11);
}
const projected = V();
function mark(u, s, focus) {
  if (s.hideMarkers) return;
  projected.copy(u.p).project(camera);
  if (Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 || Math.abs(projected.z) > 1) return;
  const x = ((1 + projected.x) * w) / 2,
    y = ((1 - projected.y) * h) / 2;
  const c = u.friend ? teal : u === focus ? gold : red;
  const d = u.p.distanceTo(camera.position);
  if (d < 4) return;
  const r = clamp(900 / d, 5, 22);
  ctx.strokeStyle = c;
  ctx.lineWidth = 1.6;
  if (u.friend) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-r * 0.63, -r * 0.63, r * 1.26, r * 1.26);
    ctx.restore();
  } else {
    line(x - r, y - r - 3, x, y - 3, c, 2);
    line(x, y - 3, x + r, y - r - 3, c, 2);
  }
  if (!u.friend && !(s.view === 0 && u === focus) && (u === focus || s.zoom > 1 || u.kind === 'SAM'))
    label(u.kind.toUpperCase(), x, y - r - 4, c, 'center', 11);
}
function gauge(x, y, r, value, name) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, tau);
  ctx.fillStyle = '#060b0c';
  ctx.fill();
  circle(0, 0, r, '#51595a');
  circle(0, 0, r - 3, '#2c3536');
  for (let i = 0; i <= 16; i++) {
    const a = 2.46 + i * 0.281;
    const c = Math.cos(a),
      s = Math.sin(a);
    const l = i % 4 === 0 ? r * 0.68 : r * 0.79;
    line(c * l, s * l, c * r * 0.89, s * r * 0.89, i > 13 ? gold : '#b6cfc0');
  }
  const a = 2.46 + clamp(value, 0, 1) * 4.5;
  line(0, 0, Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, gold, 2);
  circle(0, 0, 3, white);
  label(name, 0, r * 0.56, teal, 'center', 10);
  ctx.restore();
}
function cockpit(s) {
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(s.roll);
  for (let i = -3; i <= 3; i++) {
    const y = s.pitch * h * 0.6 + i * 36;
    line(-72, y, -32, y, teal);
    line(32, y, 72, y, teal);
  }
  ctx.restore();
  for (let side of [0, w]) {
    line(side, h * 0.78, side ? w * 0.86 : w * 0.14, 0, '#10181d', 24);
    line(side, h * 0.78, side ? w * 0.86 : w * 0.14, 0, '#536067', 3);
  }
  const top = h * 0.845;
  const metal = ctx.createLinearGradient(0, top, 0, h);
  metal.addColorStop(0, '#46515a');
  metal.addColorStop(0.08, '#1b242b');
  metal.addColorStop(1, '#06090a');
  rect(0, top, w, h * 0.16, metal);
  if (w > 1080) {
    const r = Math.min(41, h * 0.058);
    gauge(w * 0.26, h * 0.924, r, s.speed / 100, 'SPD');
    gauge(w * 0.74, h * 0.924, r, s.fuel / 100, 'FUEL');
    gauge(w * 0.82, h * 0.924, r, s.p.y / 310, 'ALT');
  }
  rect(w * 0.34, h * 0.806, w * 0.32, h * 0.16, '#263139');
  rect(w * 0.35, h * 0.82, w * 0.3, h * 0.07, '#051617');
  label(
    'SPD ' +
      Math.round(s.speed) +
      '    ALT ' +
      Math.round(s.p.y) +
      '    HDG ' +
      Math.round((360 - (((s.yaw * 180) / Math.PI) % 360)) % 360),
    w / 2,
    h * 0.865,
    teal,
    'center',
    14,
  );
}
export function hud(s, focus, fps, medal) {
  ctx.clearRect(0, 0, w, h);
  ctx.shadowColor = '#05090f';
  ctx.shadowBlur = 3;
  const away = s.travel && s.view !== 2;
  if (s.view === 1 && !away) cockpit(s);
  if (!away) {
    for (const u of s.enemies) mark(u, s, focus);
    if (!(s.evac?.t > 5)) for (const f of s.friends) mark(f, s);
    const x = ((1 + s.mouse.x) * w) / 2,
      y = ((1 - s.mouse.y) * h) / 2;
    const color = s.hit > 0 ? gold : focus ? red : white;
    const r = s.view === 0 ? 19 : 11;
    if (s.view === 0) {
      const col = focus ? gold : teal;
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]) {
          line(x + a * 38, y + b * 38, x + a * 18, y + b * 38, col, 1.6);
          line(x + a * 38, y + b * 38, x + a * 38, y + b * 18, col, 1.6);
        }
        line(x + a * 10, y, x + a * 88, y, col, 1.3);
        line(x, y + a * 10, x, y + a * 66, col, 1.3);
        for (let i = 1; i <= 5; i++) line(x + a * (13 * i + 8), y - 3, x + a * (13 * i + 8), y + 3, col);
      }
      rect(x - 1.5, y - 1.5, 3, 3, col);
    } else circle(x, y, r, color);
    for (let a of [-1, 1]) {
      if (s.view !== 0) line(x + a * 5, y, x + a * (r + 7), y, color, 1.5);
      if (s.view !== 0) line(x, y + a * 5, x, y + a * (r + 7), color, 1.5);
      if (s.hit > 0) {
        line(x + 5 * a, y + 5, x + 12 * a, y + 12, gold, 3);
        line(x + 5 * a, y - 5, x + 12 * a, y - 12, gold, 3);
      }
    }
    if (s.view === 0) {
      label('×' + s.zoom.toFixed(1), x + 52, y + 26, white, 'left', 11);
      if (focus && !s.hideMarkers)
        label(focus.kind.toUpperCase() + '  ' + Math.ceil(focus.hp), x + 52, y - 18, gold);
    }
  }
  if (s.damageFlash > 0) {
    ctx.strokeStyle = '#ff493c';
    ctx.lineWidth = s.damageFlash * 32;
    ctx.strokeRect(0, 0, w, h);
  }
  if (s.flash > 0) rect(0, 0, w, h, 'rgba(255,208,126,' + s.flash * 0.62 + ')');

  const compact = w < 900 || h < 580;
  const pad = compact ? 11 : 26;
  const ground = s.view === 2;
  const n = ground ? 3 : 6;
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const x = a === 1 ? pad / 2 : w - pad / 2,
        y = b === 1 ? pad / 2 : h - pad / 2;
      line(x, y, x + a * 31, y, teal, 1.2);
      line(x, y, x, y + b * 31, teal, 1.2);
    }
  const bx = pad + 4;
  const row = compact ? 17 : 22;
  const start = pad + 42;
  rect(pad - 2, pad - 2, 205, n * row + 43, '#030f1490');
  label(
    ground
      ? 'GROUND TEAM'
      : s.spec.name.toUpperCase() + '   /   ' + (s.view === 0 ? 'OPTICS' : 'FLIGHT'),
    bx + 5,
    pad + 17,
    teal,
  );
  for (let j = 0; j < n; j++) {
    const idx = ground ? j + 6 : j,
      active = idx === s.index;
    const y = start + j * row;
    if (active) rect(bx, y - row + 5, 193, row, '#bafaff42');
    label(String(j + 1), bx + 6, y, active ? gold : teal);
    label(
      gear[s.weapons[idx]][0].toUpperCase(),
      bx + 25,
      y,
      active ? white : '#b5d0d1',
      'left',
      active ? 14 : 12,
    );
    label(
      s.free ? '∞' : s.reload > 0 && idx === s.refill ? '…' : s.ammo[idx],
      bx + 185,
      y,
      active ? gold : teal,
      'right',
    );
  }
  const x = w - pad - 5;
  rect(x - 163, pad - 2, 170, 106, '#030f1480');
  label(maps[s.o.map][0].toUpperCase(), x, pad + 16, white, 'right');
  label('WAVE  ' + s.wave + (s.o.mode ? '  ∞' : ' / 5'), x, pad + 37, gold, 'right');
  label('SCORE  ' + String(s.score).padStart(6, '0'), x, pad + 56, teal, 'right');
  label('CONTACTS  ' + (s.left + s.enemies.length), x, pad + 75, teal, 'right');
  label(
    ['COLOR', 'MONO', 'NIGHT', 'AMBER'][s.display] + '  /  ×' + s.zoom.toFixed(1),
    x,
    pad + 94,
    white,
    'right',
  );
  if (w > 775) {
    const dir = camera.getWorldDirection(projected);
    const heading = ((Math.atan2(dir.x, -dir.z) * 180) / Math.PI + 360) % 360;
    const mid = w / 2;
    for (let i = -26; i <= 26; i++) {
      const deg = Math.round(heading) + i,
        tx = mid + (deg - heading) * 6;
      if (deg % 2 === 0) line(tx, pad + 9, tx, pad + (deg % 10 === 0 ? 21 : 14), teal);
      if (deg % 10 === 0)
        label(String((deg + 360) % 360).padStart(3, '0'), tx, pad + 34, teal, 'center', 11);
    }
    label('▼', mid, pad + 6, gold, 'center');
    label(
      ['G   GUNNER', 'J   COCKPIT', 'U   GROUND'][s.view] + '    /    V   SWITCH',
      mid,
      pad + 55,
      white,
      'center',
    );
  }
  rect(15, h - 130, 238, 115);
  bar('SQUAD', s.base, h - 108);
  bar(ground ? 'HEALTH' : 'HULL', ground ? s.health : (100 * s.hull) / s.spec.armor, h - 86);
  bar('FUEL', s.fuel, h - 64);
  label(
    ground
      ? 'RESERVE   ' + (s.free ? '∞' : s.clips)
      : 'X FLARES  ' +
          (s.free ? '∞' : s.flares) +
          '    N NOVA ' +
          (s.free || s.kills >= 12 ? 'RDY' : s.kills + '/12'),
    26,
    h - 42,
    gold,
  );
  label(
    'P  CONTROLS   /   ' + (fps >= 1 ? Math.round(fps) + ' FPS' : '—'),
    26,
    h - 23,
    teal,
    'left',
    11,
  );
  if (w > 580) radar(s);
  if (w > 850) {
    const hint = away
      ? 'U Ground  /  Cover the squad'
      : [
          'C Track   Z Center   H Markers   T Display',
          'W/S Speed   A/D Turn   SPACE/SHIFT Alt',
          'WASD Move   SHIFT Run   R Reload',
        ][s.view];
    rect(w / 2 - 178, h - 47, 356, 33);
    label(hint, w / 2, h - 26, white, 'center', 12);
  }
  let msg = s.msgTime > 0 ? s.message : '';
  if (s.fuel < 22 && !s.travel) msg = 'LOW FUEL   /   R  CALL TANKER';
  if (s.travel)
    msg =
      (s.travel.t >= 10
        ? 'RETURNING'
        : s.travel.type === 'ship'
          ? 'SHIP RESUPPLY'
          : 'TANKER RENDEZVOUS') +
      '   ' +
      Math.ceil(16 - s.travel.t) +
      's  •  U Ground';
  if (s.threats.length) msg = 'INCOMING  ' + Math.ceil(s.threats[0].life) + 's   /   X  FLARES';
  if (msg) {
    const y = w > 815 ? 114 : 215;
    rect(w / 2 - 186, y - 24, 372, 36);
    label(msg, w / 2, y, s.threats.length ? red : gold, 'center', 14);
  }
  if (medal) label('MEDAL   /   ' + medal.toUpperCase(), w / 2, h * 0.73, teal, 'center', 16);
}
