import {
  V,
  origin,
  box,
  begin,
  flush,
  unit,
  aircraft,
  handheld,
  loadFleet,
  movingShadows,
} from './models.js';
import { maps, gear, rack, craft, awards, clamp } from './data.js';
import { camera, renderer, world, draw, windFarm, previewMode } from './world.js';
import { canvas, resizeHud, hud } from './hud.js';
import { particles } from './effects.js';
import { Sortie } from './sim.js';

const $ = (id) => document.getElementById(id);
let save = {};
try {
  save = JSON.parse(localStorage.getItem('aerozone.v1') || '{}') || {};
} catch {}
if (typeof save !== 'object' || Array.isArray(save)) save = {};
const o =
  save.options && typeof save.options === 'object' && !Array.isArray(save.options) ? save.options : {};
save.best = Number.isFinite(save.best) ? save.best : 0;
if (o.display === undefined) o.display = 3;
o.map = Number.isInteger(o.map) && maps[o.map] ? o.map : 0;
o.plane = Number.isInteger(o.plane) && craft[o.plane] ? o.plane : 0;
const medals = new Set(Array.isArray(save.medals) ? save.medals : []),
  visited = new Set(Array.isArray(save.visited) ? save.visited : []);
function persist() {
  try {
    localStorage.setItem(
      'aerozone.v1',
      JSON.stringify({ options: o, medals: [...medals], visited: [...visited], best: save.best }),
    );
  } catch {}
}
let area,
  session,
  paused = false,
  keys = {},
  autoScale = 1.08,
  zoomAim = { x: 0, y: 0 },
  medal = '',
  medalEnd = 0;
let queuedShot = false,
  muted = false;
let fps = 0,
  frames = 0,
  stamp = performance.now(),
  prior = stamp,
  lastMenu = 0;
canvas.hidden = true;
const controls = [...document.querySelectorAll('select,input')];
for (const c of controls) {
  if (c.type === 'range') {
    if (Number.isFinite(o[c.id])) c.value = o[c.id];
    o[c.id] = Number(c.value);
  } else {
    if (Number.isInteger(o[c.id]) && c.options[o[c.id]]) c.selectedIndex = o[c.id];
    o[c.id] = c.selectedIndex;
  }
  c.oninput = () => {
    o[c.id] = c.type === 'range' ? Number(c.value) : c.selectedIndex;
    if (c.id === 'quality') {
      autoScale = 1.08;
      resize();
    }
    menu();
  };
}
function resize() {
  const w = innerWidth,
    h = innerHeight;
  const quality = [autoScale, 0.58, 0.92, 1.35][o.quality];
  const limit = [2000000, 800000, 1600000, 3200000][o.quality];
  const scale = Math.min(quality, Math.sqrt(limit / (w * h)));
  renderer.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), false);
  renderer.shadowMap.enabled = o.quality !== 1;
  renderer.shadowMap.autoUpdate = o.quality === 3;
  movingShadows(o.quality === 3);
  renderer.shadowMap.needsUpdate = true;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  resizeHud();
}
window.addEventListener('resize', resize);
function choices(id, items, key) {
  items.forEach((item, i) => {
    const b = document.createElement('button');
    b.textContent = item;
    if (key === 'plane') {
      b.innerHTML = '<span>0' + (i + 1) + ' / ' + item + '</span>' + craft[i].name;
    } else b.innerHTML = '<small>0' + (i + 1) + '</small> ' + item;
    if (key === 'map') b.style.setProperty('--tone', '#' + maps[i][2].toString(16).padStart(6, '0'));
    b.onclick = () => {
      o[key] = i;
      if (key === 'map') area = world(i);
      menu();
    };
    $(id).append(b);
  });
}
choices(
  'planes',
  craft.map((c) => c.type),
  'plane',
);
choices(
  'maps',
  maps.map((m) => m[0]),
  'map',
);
function menu() {
  const c = craft[o.plane];
  $('rack').innerHTML = rack(o)
    .slice(0, 6)
    .map(
      (id, i) =>
        '<div><b>' +
        (i + 1) +
        '</b> ' +
        gear[id][0] +
        '<span>' +
        (o.rules ? '∞' : gear[id][1]) +
        '</span></div>',
    )
    .join('');
  $('name').textContent = c.name;
  $('sector').textContent = '0' + (o.map + 1) + '  /  ' + maps[o.map][0] + '  •  ' + c.type;
  for (const [id, key] of [
    ['maps', 'map'],
    ['planes', 'plane'],
  ])
    Array.from($(id).children).forEach((el, i) => el.classList.toggle('on', o[key] === i));
  $('brief').textContent =
    (o.mode ? 'Hold the outpost through endless waves. ' : 'Protect the squad for five waves. ') +
    (o.rules
      ? 'Unlimited fuel and ammunition.'
      : 'R calls the tanker. B returns to the ship for ammo and repairs.');
  $('stats').textContent =
    c.armor +
    ' hull  /  ' +
    c.speed +
    ' cruise  /  ' +
    (o.rules
      ? 'Unlimited stores'
      : gear[o.primary][1] + ' primary rounds  /  ' + gear[o.secondary + 2][1] + ' secondary rounds');
  $('record').innerHTML =
    '<p>Best score ' +
    (save.best || 0) +
    '  /  Sectors ' +
    visited.size +
    ' of 9</p>' +
    Object.entries(awards)
      .map(([key, value]) => '<div class="' + (medals.has(key) ? 'on">◆ ' : '">◇ ') + value + '</div>')
      .join('');
  persist();
}
for (const b of document.querySelectorAll('[data-tab]'))
  b.onclick = () => {
    for (const tab of document.querySelectorAll('[data-tab]')) tab.classList.toggle('on', tab === b);
    for (const pane of document.querySelectorAll('.pane')) pane.hidden = pane.id !== b.dataset.tab;
  };
function award(key) {
  if (medals.has(key)) return;
  medals.add(key);
  medal = awards[key];
  medalEnd = performance.now() + 2500;
  persist();
}
let audio, engine, gain;
function startAudio() {
  if (!window.AudioContext) return;
  if (!audio) {
    audio = new AudioContext();
    engine = audio.createOscillator();
    engine.type = 'triangle';
    gain = audio.createGain();
    gain.gain.value = 0;
    engine.connect(gain).connect(audio.destination);
    engine.start();
  }
  audio.resume().catch(() => {});
  gain.gain.value = muted ? 0 : o.volume * 0.0009;
}
function tone(f, d) {
  if (!audio || !o.volume || muted) return;
  const voice = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime;
  voice.frequency.setValueAtTime(f, t);
  voice.frequency.exponentialRampToValueAtTime(f * 0.28, t + d);
  g.gain.setValueAtTime(0.00125 * o.volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  voice.connect(g).connect(audio.destination);
  voice.start();
  voice.stop(t + d);
}
function lock() {
  if (!document.pointerLockElement) canvas.requestPointerLock?.()?.catch?.(() => {});
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    if (session) session.say('Fullscreen unavailable');
    else $('full').textContent = 'Use browser fullscreen';
  }
}
$('home').onclick = () => {
  if (window.parent !== window) parent.postMessage('aerozone:home', '*');
  else location.href = './';
};
$('full').onclick = $('screen').onclick = fullscreen;
function play() {
  $('overlay').hidden = $('hangar').hidden = true;
  canvas.hidden = false;
  document.activeElement?.blur();
  paused = false;
  queuedShot = false;
  keys = {};
  prior = stamp = performance.now();
  frames = 0;
  try {
    startAudio();
  } catch (error) {
    console.warn('Audio unavailable', error);
    muted = true;
  }
  lock();
}
function start() {
  previewMode(false);
  tracked = null;
  zoomAim = { x: 0, y: 0 };
  session = new Sortie({ ...o }, area, award, tone);
  visited.add(o.map);
  if (visited.size === 9) award('explorer');
  persist();
  play();
}
function stop() {
  if (!session || paused) return;
  paused = true;
  keys = {};
  if (gain) gain.gain.value = 0;
  if (document.pointerLockElement) document.exitPointerLock();
  const s = session;
  save.best = Math.max(save.best || 0, s.score);
  persist();
  $('overlay').hidden = false;
  $('resume').hidden = !!s.end;
  $('title').textContent = s.end || 'Flight paused';
  $('result').textContent = maps[o.map][0] + '  /  ' + craft[o.plane].name;
  $('score').textContent = 'Wave ' + s.wave + '   •   Score ' + s.score + '   •   Best ' + save.best;
  $('guide').innerHTML =
    '<b>G Gunner</b>  Mouse or arrows to aim, C to track, wheel to zoom, 1–6 or Q/E to switch.<br><b>J Cockpit</b>  W/S speed, A/D bank, Space/Shift altitude.<br><b>U Ground</b>  WASD to move, Shift to sprint, R to reload, 1–3 gear.<br><b>All views</b>  V cycle seats, H markers, left click to fire, right click to zoom, T display, X flares, N Nova pulse after 12 eliminations.<br><b>Service</b>  R in flight for fuel, B for ship resupply. Switch to ground while away.<br><b>P</b> Pause &nbsp; <b>F</b> Fullscreen &nbsp; <b>M</b> Sound';
}
$('deploy').onclick = $('retry').onclick = start;
$('resume').onclick = play;
$('back').onclick = () => {
  session = null;
  previewMode(true);
  autoScale = 1.08;
  resize();
  paused = false;
  renderer.domElement.style.filter = '';
  document.body.classList.remove('sensor');
  $('overlay').hidden = true;
  canvas.hidden = true;
  $('hangar').hidden = false;
  menu();
};
window.addEventListener('blur', stop);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && session && !paused) stop();
});
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const c = e.code;
  if (c === 'KeyF' && !e.repeat) {
    fullscreen();
    return;
  }
  if (!session) return;
  if ((c === 'KeyP' || c === 'Escape') && !e.repeat && !session.end) {
    if (!paused) stop();
    else if (c === 'KeyP') play();
    return;
  }
  if (paused) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft'].includes(c)) e.preventDefault();
  keys[c] = true;
  if (e.repeat) return;
  if (c === 'KeyM') {
    muted = !muted;
    if (gain) gain.gain.value = muted ? 0 : o.volume * 0.0009;
    session.say(muted ? 'Sound off' : 'Sound on', 1);
  } else if (c === 'KeyC' && session.view === 0) {
    const list = session.enemies;
    tracked = list.length ? list[(list.indexOf(tracked) + 1) % list.length] : null;
    session.mouse.x = session.mouse.y = 0;
    zoomAim = { x: 0, y: 0 };
    zoom(Math.max(1.65, session.zoom));
  } else {
    if (['KeyG', 'KeyJ', 'KeyU', 'KeyV'].includes(c)) {
      tracked = null;
      zoomAim = { x: 0, y: 0 };
    }
    if (c === 'KeyH') session.hideMarkers = !session.hideMarkers;
    if (c === 'KeyZ') {
      tracked = null;
      session.pan.set(0, 4, 0);
      zoom(1.55);
    }
    session.action(c);
  }
});
window.addEventListener('keyup', (e) => delete keys[e.code]);
canvas.oncontextmenu = (e) => e.preventDefault();
function zoom(value) {
  const s = session;
  if (s.zoom === 1) zoomAim = { ...s.mouse };
  s.zoom = clamp(value, 1, s.view === 0 ? 8 : 3);
}
canvas.onmousedown = (e) => {
  if (!session || paused) return;
  if (e.button === 0) {
    keys.fire = true;
    queuedShot = true;
    if (!document.pointerLockElement) lock();
  }
  if (e.button === 2) {
    session.lastZoom = session.zoom;
    zoom(session.zoom * 2.25);
  }
};
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) keys.fire = false;
  if (session && !paused && e.button === 2) zoom(session.lastZoom || 1);
});
canvas.onwheel = (e) => {
  if (!session || paused) return;
  e.preventDefault();
  zoom(session.zoom - Math.sign(e.deltaY) * 0.5);
};
function nudge(dx, dy) {
  const s = session;
  if (s.view === 0) {
    if ((!dx && !dy) || s.travel) return;
    if (tracked) {
      s.pan.copy(tracked.p);
      tracked = null;
    }
    const delta = V(dx, -dy, 0).applyQuaternion(camera.quaternion);
    const forward = camera.getWorldDirection(V());
    if (forward.y < -0.04) delta.addScaledVector(forward, -delta.y / forward.y);
    s.pan.addScaledVector(delta, (clamp(s.pan.distanceTo(s.p) / innerHeight, 0.15, 0.9) * 1.4) / s.zoom);
    s.pan.y = 3;
    const r = Math.hypot(s.pan.x, s.pan.z);
    if (r > 278) {
      s.pan.x *= 278 / r;
      s.pan.z *= 278 / r;
    }
  } else if (s.view === 2) {
    s.look -= (dx * 0.0025) / s.zoom;
    s.tilt = clamp(s.tilt - (dy * 0.0025) / s.zoom, -1.42, 1.42);
  } else {
    s.mouse.x = clamp(s.mouse.x + (dx * 2) / innerWidth, -0.99, 0.99);
    s.mouse.y = clamp(s.mouse.y - (dy * 2) / innerHeight, -0.99, 0.99);
  }
}
document.addEventListener('mousemove', (e) => {
  if (!session || paused) return;
  if (!document.pointerLockElement && session.view === 1) {
    session.mouse.x = (e.clientX * 2) / innerWidth - 1;
    session.mouse.y = 1 - (e.clientY * 2) / innerHeight;
  } else nudge((e.movementX * o.sensitivity) / 100, (e.movementY * o.sensitivity) / 100);
});
const zero = V(),
  point = V();
let tracked = null;
function lens(fov) {
  camera.clearViewOffset();
  camera.fov = fov;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
function view(s) {
  const away = s.travel && s.view !== 2;
  lens(away ? 58 : s.view === 0 ? 77 : 71);
  camera.position.copy(s.p);
  if (away) {
    camera.position.add(V(29, 19, 43));
    camera.lookAt(s.p);
  } else if (s.view === 0) {
    if (!s.enemies.includes(tracked)) tracked = null;
    if (tracked) s.pan.copy(tracked.p);
    camera.lookAt(s.pan);
  } else if (s.view === 1) camera.rotation.set(s.pitch - 0.21, s.yaw, s.roll, 'YXZ');
  else {
    camera.position.copy(s.soldier);
    camera.rotation.set(s.tilt, s.look, 0, 'YXZ');
  }
  if (!away && s.zoom > 1) {
    const a = s.view !== 1 ? zero : zoomAim;
    camera.setViewOffset(
      innerWidth * s.zoom,
      innerHeight * s.zoom,
      (1 + a.x) * 0.5 * innerWidth * (s.zoom - 1),
      (1 - a.y) * 0.5 * innerHeight * (s.zoom - 1),
      innerWidth,
      innerHeight,
    );
  }
  camera.updateMatrixWorld();
}
function aim(s) {
  let target,
    best = 24;
  for (const u of [...s.enemies, ...s.drums]) {
    if (u.hp <= 0) continue;
    point.copy(u.p).project(camera);
    if (Math.abs(point.z) > 1) continue;
    const d = Math.hypot((point.x - s.mouse.x) * innerWidth, (point.y - s.mouse.y) * innerHeight) / 2;
    if (d < best && (u.kind !== 'Cache' || (d < 9 && !target))) {
      best = d;
      target = u;
    }
  }
  const p = camera.position;
  const ray = V(s.mouse.x, s.mouse.y, 0.5).unproject(camera).sub(p).normalize();
  const goal = target
    ? target.p.clone()
    : ray.multiplyScalar(ray.y < -0.001 ? Math.min(750, -p.y / ray.y) : 750).add(p);
  return { goal, target };
}
function units(s) {
  begin();
  for (const drum of s.drums)
    if (drum.hp > 0) {
      origin(drum.p);
      box(0xad422f, 0, 0, 0, 3, 4, 3, 1);
      box(0xe7bb71, 0, 0.5, 0, 3.04, 0.45, 3.04, 1);
    }
  windFarm(o.map, s.time);
  if (s.evac) aircraft(s.evac.p, s.evac.yaw, 1, s.time, 0, 1, 2);
  if (!(s.evac?.t > 5)) for (const u of s.friends) unit(u, s.time);
  for (const u of s.enemies) unit(u, s.time);
  if (s.view === 2 || s.travel) aircraft(s.p, s.yaw, o.plane, s.time, s.roll, 1, o.paint, s.pitch);
  if (s.travel?.type === 'fuel') {
    aircraft(s.tanker, 0, 6, s.time, 0, 1.2, 3);
    if (s.travel.t > 5.85 && s.travel.t < 10.15) {
      const link = s.p.clone().sub(s.tanker);
      origin(s.tanker, Math.atan2(link.x, link.z), -Math.atan2(link.y, Math.hypot(link.x, link.z)));
      box(0x3e4649, 0, 0, link.length() / 2, 0.25, 0.25, link.length());
    }
  }
  if (s.view === 2) {
    const kick = Math.max(0, s.cool) * 0.28;
    const bob =
      Math.sin(s.time * 11) * (keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD ? 0.012 : 0.002);
    const pos = V(0.169 / s.zoom, -0.215 / s.zoom + bob, -0.56 + kick)
      .applyQuaternion(camera.quaternion)
      .add(camera.position);
    handheld(s.weapons[s.index], pos, s.look + 0.145 / s.zoom, s.tilt + 0.06);
    if (s.cool > s.weapon[2] * 0.8) {
      const p = V(0.095 / s.zoom, -0.085 / s.zoom, -0.92)
        .applyQuaternion(camera.quaternion)
        .add(camera.position);
      origin(p);
      box(0xffac48, 0, 0, 0, 0.081, 0.065, 0.19, 3);
    }
  }
  for (const m of s.threats) {
    origin(m.p);
    box(0xff4228, 0, 0, 0, 3, 3, 3, 4);
  }
  for (const b of s.shots) {
    const v = point.copy(b.goal).sub(b.p);
    origin(b.p, Math.atan2(v.x, v.z), -Math.atan2(v.y, Math.hypot(v.x, v.z)));
    const r = b.weapon === 2 ? 0.65 : b.friend ? 0.14 : 0.28;
    box(
      b.hostile ? 0xff4222 : b.friend ? 0x4fffd5 : b.weapon === 3 ? 0x7feaff : 0xffd467,
      0,
      0,
      0,
      r,
      r,
      Math.min(v.length(), 5),
      4,
    );
  }
  particles(s.fx);
  flush();
}
function showroom(t) {
  begin();
  particles([]);
  windFarm(o.map, t);
  const pos = V(0, 135 + Math.sin(t) * 0.7, 0);
  aircraft(pos, -0.1 + Math.sin(t * 0.32) * 0.32, o.plane, t, -0.12, 1, o.paint);
  flush();
  const narrow = innerWidth < 880;
  const distance =
    [33, 27, 30, 28, 32, 30][o.plane] *
    (narrow ? 1.38 : 1.05) *
    Math.max(1, (1.52 * innerHeight) / innerWidth);
  camera.position.copy(pos).add(V(-0.61, 0.43, -0.79).multiplyScalar(distance));
  camera.lookAt(pos);
  lens(46);
  camera.setViewOffset(
    innerWidth,
    innerHeight,
    narrow ? 0 : Math.min(260, innerWidth * 0.2),
    innerHeight * (narrow ? 0.25 : 0.055),
    innerWidth,
    innerHeight,
  );
  draw();
}
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || paused) return;
  if (!session) {
    if (now - lastMenu > 40) {
      showroom(now * 0.001);
      lastMenu = now;
    }
    return;
  }
  const s = session;
  const dt = clamp((now - prior) * 0.001, 0, 0.1);
  prior = now;
  frames++;
  if (now - stamp > 1000) {
    fps = (frames * 1000) / (now - stamp);
    stamp = now;
    frames = 0;
    if (o.quality === 0) {
      const scale = clamp(
        autoScale + (fps < 24 ? -0.26 : fps < 43 ? -0.1 : fps > 56 ? 0.04 : 0),
        0.46,
        1.1,
      );
      if (scale !== autoScale) {
        autoScale = scale;
        resize();
      }
    }
  }
  if (s.view === 0)
    nudge(
      ((keys.KeyD || 0) - (keys.KeyA || 0)) * dt * 550,
      ((keys.KeyS || 0) - (keys.KeyW || 0)) * dt * 550,
    );
  nudge(
    ((keys.ArrowRight || 0) - (keys.ArrowLeft || 0)) * dt * 610,
    ((keys.ArrowDown || 0) - (keys.ArrowUp || 0)) * dt * 610,
  );
  view(s);
  const { goal, target } = aim(s);
  if (queuedShot) {
    s.fire(goal, target);
    queuedShot = false;
  }
  const steps = Math.ceil(dt * 60);
  for (let i = 0; i < steps && !s.end; i++) s.update(dt / steps, keys, goal, target);
  view(s);
  units(s);
  if (engine) engine.frequency.value = 36 + Math.abs(s.speed) * 0.61;
  document.body.classList.toggle('sensor', s.view === 0);
  renderer.domElement.style.filter = [
    '',
    'grayscale(1) contrast(1.45)',
    'grayscale(1) sepia(1) hue-rotate(66deg) brightness(1.3)',
    s.view === 0
      ? 'grayscale(1) sepia(.94) saturate(1.8) hue-rotate(-13deg) contrast(1.36) brightness(.59)'
      : 'contrast(1.12) saturate(.76)',
  ][s.display];
  draw();
  hud(s, target, fps, now < medalEnd ? medal : '');
  if (s.end) stop();
}
area = world(o.map);
resize();
menu();
const missing = await loadFleet((n, total) => {
  $('deploy').textContent = 'Loading models  ' + n + ' / ' + total;
  if (n === 1) showroom(0);
});
resize();
showroom(0);
const notices = [];
if (renderer.software) notices.push('WebGL 2 unavailable. Simplified graphics are active.');
if (missing.length) notices.push('Using substitute models for ' + missing.join(', ') + '.');
if (notices.length) {
  $('startup').hidden = false;
  $('startup').textContent = notices.join(' ');
}
$('deploy').disabled = false;
$('deploy').textContent = 'Deploy   →';
requestAnimationFrame(frame);
