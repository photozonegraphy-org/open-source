import { V } from './models.js';
import { craft, rack, units, gear, clamp, tau } from './data.js';

const radial = (yaw, r, h = 0) => V(Math.sin(yaw) * r, h, Math.cos(yaw) * r);
const approach = (a, b, f) => a + (b - a) * Math.min(1, f);
const distance = (p) => Math.hypot(p.x, p.z);
const heading = (p, q) => Math.atan2(p.x - q.x, p.z - q.z);
const face = (o, yaw, dt) =>
  (o.yaw += Math.atan2(Math.sin(yaw - o.yaw), Math.cos(yaw - o.yaw)) * Math.min(1, dt * 4));
const randomItem = (a) => a[Math.floor(Math.random() * a.length)];

export class Sortie {
  constructor(options, area, award, tone) {
    this.o = options;
    this.area = area;
    this.award = award;
    this.tone = tone;
    this.spec = craft[options.plane];
    this.free = options.rules === 1;
    this.difficulty = [0.65, 1, 1.4][options.level];
    this.time = this.score = this.kills = this.wave = this.cool = this.waveKills = 0;
    this.damageFlash = this.hit = this.reload = this.flareTime = this.travel = 0;
    this.display = options.display;
    this.message = '';
    this.msgTime = 0;
    this.weapons = rack(options);
    this.groundSlot = 0;
    this.pan = V(0, 4, 0);
    this.ammo = this.weapons.map((i) => gear[i][1]);
    this.slot = 0;
    this.clips = 6;
    this.flares = 6;
    this.fuel = this.base = 100;
    this.hull = this.spec.armor;
    this.visits = new Set();
    this.p = V(0, 182, 154);
    this.yaw = Math.PI / 2;
    this.pitch = this.roll = this.throttle = 0;
    this.speed = this.spec.speed;
    this.soldier = V(0, 1.92, 4);
    this.look = area.angle;
    this.tilt = 0;
    this.mouse = { x: 0, y: 0 };
    this.zoom = 1;
    this.enemies = [];
    this.drums = area.blocks.map((b) => ({ p: V(b.x - 10, 2, b.z), hp: 15, kind: 'Cache' }));
    this.health = 100;
    this.shots = [];
    this.fx = [];
    this.threats = [];
    this.support = ['Rover', 'Tank', 'Drone', 'Carrier', 'Hauler'][options.support];
    this.friends = [this.support, 'Scout', 'Scout', 'Scout'].map((kind, i) => ({
      kind,
      friend: true,
      p: radial(i * 1.57, i ? 6 : 11, units[kind][2]),
      yaw: 0,
      cool: 0,
    }));
    this.seat(options.seat);
    this.nextWave();
  }
  get index() {
    return this.view === 2 ? 6 + this.groundSlot : this.slot;
  }
  get weapon() {
    return gear[this.weapons[this.index]];
  }
  say(s, duration = 2.5) {
    this.message = s;
    this.msgTime = duration;
  }
  seat(i) {
    this.view = i;
    this.zoom = i === 0 ? 1.55 : 1;
    this.mouse.x = this.mouse.y = 0;
    this.visits.add(i);
    if (this.visits.size === 3) this.award('triple');
  }
  nextWave() {
    this.wave++;
    this.left = 4 + this.wave * 2;
    this.waveKills = 0;
    this.spawnIn = 0;
    this.breakTime = 0;
    this.say('WAVE ' + this.wave + '  /  Protect the teal squad');
    for (let i = 0; i < Math.min(this.left, 4); i++) this.spawn();
  }
  spawn() {
    const { angle, axes } = this.area;
    const a = angle + (Math.floor(Math.random() * axes * 2) * Math.PI) / axes;
    const kinds = ['Scout', 'Rover', 'Scout', 'Fuel', 'SAM', 'Drone', 'Hauler', 'Carrier'];
    if (this.wave >= 2) kinds.push('Tank', 'Heli');
    if (this.wave >= 3) kinds.push('Interceptor', 'Jet', 'Tank', 'SAM');
    const kind = this.left === 1 && this.wave === 1 ? 'SAM' : randomItem(kinds);
    const [hp, speed, h] = units[kind];
    const p = radial(a, 160 + Math.random() * 102, h).add(
      radial(a + Math.PI / 2, Math.random() * 4 - 2),
    );
    this.enemies.push({
      kind,
      p,
      hp,
      speed,
      pace: 0,
      yaw: a,
      cool: 2 + Math.random() * 6,
      phase: Math.random() * tau,
    });
    this.left--;
    this.spawnIn = clamp(4.3 - this.wave * 0.27, 1.15, 4);
  }
  service(type) {
    if (this.travel) return;
    if (type === 'fuel' && this.free) {
      this.say('Unlimited fuel');
      return;
    }
    this.travel = { type, start: this.p.clone(), yaw: this.yaw, t: 0 };
    this.tanker = V();
    this.zoom = 1;
    this.say(type === 'fuel' ? 'Tanker inbound' : 'Returning to the supply ship');
  }
  transit(dt) {
    const s = this.travel;
    s.t += dt;
    const t = s.t,
      refuel = s.type === 'fuel';
    const away = clamp(Math.min(t / 6, (16 - t) / 6), 0, 1);
    const blend = away * away * (3 - 2 * away);
    const goal = refuel ? V(447, 146, 110 - (t - 6) * 24) : V(494, 9.5, 0);
    this.p.lerpVectors(s.start, goal, blend);
    // Clear the coastal ridge on departure and return.
    this.p.y += Math.sin(away * Math.PI) * 108;
    face(this, t < 5 ? heading(s.start, goal) : t < 11 ? 0 : heading(goal, s.start), dt);
    this.roll = 0.18 * Math.sin(t * 1.2) * (1 - blend);
    this.tanker.copy(goal).add(V(10 + (1 - blend) * 90, 7, -23));
    if (t >= 8 && !s.done) {
      s.done = true;
      if (refuel) this.fuel = 100;
      else {
        this.ammo = this.weapons.map((i) => gear[i][1]);
        this.clips = this.flares = 6;
        this.hull = this.spec.armor;
        this.reload = 0;
      }
      this.tone(640, 0.4);
      this.award('supply');
    }
    if (t >= 16) {
      this.travel = 0;
      this.yaw = s.yaw;
      this.say('Back on station');
    }
  }
  move(dt, k) {
    if (this.travel) this.transit(dt);
    else {
      const heli = this.o.plane === 1,
        manual = this.view === 1;
      const turn = Number(!!k.KeyA) - Number(!!k.KeyD);
      const vertical = Number(!!k.Space) - Number(!!k.ShiftLeft);
      if (manual) {
        this.throttle = clamp(
          this.throttle + dt * (Number(!!k.KeyW) - Number(!!k.KeyS)),
          heli ? -1.55 : -0.52,
          0.72,
        );
        this.roll = approach(this.roll, turn * 0.68, dt * 3);
        this.yaw += this.spec.turn * (heli ? turn : this.roll * 1.45) * dt;
        this.pitch = approach(this.pitch, vertical * 0.36, dt * 2.8);
        this.speed = approach(this.speed, this.spec.speed * (1 + this.throttle), dt * 1.4);
        this.p.y = clamp(this.p.y + this.pitch * 85 * dt, 78, 310);
      } else {
        // Autopilot blends the current course into a tangential orbit.
        const a = Math.atan2(this.p.x, this.p.z);
        face(this, a + Math.PI / 2 - Math.atan((distance(this.p) - 154) / 55), dt);
        this.roll = approach(this.roll, -0.2, dt * 2);
        this.pitch = approach(this.pitch, 0, dt * 2);
        this.p.y = approach(this.p.y, 182, dt * 0.32);
        this.speed = approach(this.speed, this.spec.speed, dt);
      }
      this.p.add(radial(this.yaw, -this.speed * dt));
      if (distance(this.p) > 284) {
        this.p.copy(radial(Math.atan2(this.p.x, this.p.z), 281, this.p.y));
        this.yaw = Math.atan2(this.p.x, this.p.z);
        this.speed = Math.abs(this.speed);
        this.throttle = 0;
        this.say('Sector boundary  /  Course corrected');
      }
      if (!this.free)
        this.fuel = Math.max(
          0,
          this.fuel - dt * this.spec.rate * (0.62 + (0.38 * Math.abs(this.speed)) / this.spec.speed),
        );
    }
    if (this.view === 2) {
      const f = Number(!!k.KeyW) - Number(!!k.KeyS),
        r = Number(!!k.KeyD) - Number(!!k.KeyA);
      const v = radial(this.look, -f)
        .add(radial(this.look + Math.PI / 2, r))
        .normalize();
      const q = this.soldier.clone().addScaledVector(v, dt * (k.ShiftLeft ? 12 : 6.8));
      if (
        distance(q) < 210 &&
        !this.blocked(q, 1) &&
        !this.drums.some((d) => d.hp > 0 && d.p.distanceTo(q) < 2)
      )
        this.soldier.copy(q);
    }
  }
  blocked(p, pad = 0) {
    if (p.y > 45) return false;
    if (
      p.y < 3.3 &&
      this.area.huts.some((b) => Math.abs(p.x - b.x) < 3 + pad && Math.abs(p.z - b.z) < 2 + pad)
    )
      return true;
    return this.area.blocks.some(
      (b) => p.y < b.h + 0.4 && Math.abs(b.x - p.x) < 8 + pad && Math.abs(b.z - p.z) < 7 + pad,
    );
  }
  action(code) {
    if (code === 'KeyV') this.seat((this.view + 1) % 3);
    const direct = ['KeyG', 'KeyJ', 'KeyU'].indexOf(code);
    if (direct >= 0) this.seat(direct);
    if (code === 'KeyT') this.display = (this.display + 1) % 4;
    const ground = this.view === 2,
      count = ground ? 3 : 6,
      key = ground ? 'groundSlot' : 'slot';
    if (/^Digit[1-6]$/.test(code) || code === 'KeyQ' || code === 'KeyE') {
      const choice = code.startsWith('Digit')
        ? Number(code.at(-1)) - 1
        : (this[key] + (code === 'KeyQ' ? -1 : 1) + count) % count;
      if (choice < count) {
        this[key] = choice;
        this.say(this.weapon[0], 0.75);
      } else this.say('Ground gear 1–3', 1);
    }
    if (code === 'KeyR') {
      if (this.view !== 2) this.service('fuel');
      else if (!this.reload && !this.free && this.clips && this.ammo[this.index] < this.weapon[1]) {
        this.refill = this.index;
        this.reload = 1.35;
      }
    }
    if (code === 'KeyB') this.service('ship');
    if (code === 'KeyX' && this.flareTime <= 0 && (this.free || this.flares)) {
      if (!this.free) this.flares--;
      this.flareTime = this.free ? 0.3 : 3;
      for (const m of this.threats) this.burst(m.p, 6);
      this.threats.length = 0;
      for (let i = 0; i < 14; i++) this.effect(this.p, radial(i * 2.4, 35, -18), 1.5, 0xffdd85, 0.8);
      this.say('Flares deployed', 1.1);
    }
    if (code === 'KeyN' && (this.free || this.kills >= 12) && !this.nova && !this.travel) {
      this.nova = 3;
      if (!this.free) this.kills -= 12;
      this.say('NOVA  /  Area pulse armed', 3);
    }
  }
  effect(p, v, life, c, size) {
    if (this.fx.length < 240) this.fx.push({ p: p.clone(), v, life, max: life, c, size });
  }
  burst(p, size) {
    this.effect(p, V(0, 3, 0), 0.27, 0xfff1b1, size * 1.8);
    this.effect(p, V(0, 1, 0), 0.67, 0xef7623, size * 0.98);
    for (let i = 0; i < (this.o.quality === 1 ? 5 : 12); i++) {
      const smoke = i % 3 === 0;
      this.effect(
        p,
        radial(i * 2.4, Math.random() * size, Math.random() * size + 3),
        smoke ? 3.1 : 0.35 + Math.random() * 0.45,
        smoke ? 0x443f3b : i % 2 ? 0xff9025 : 0xffdb6c,
        smoke ? size * 0.97 : size * 0.45,
      );
    }
    this.tone(75, 0.27);
  }
  fire(goal, target) {
    if (this.cool > 0 || (this.view !== 2 && this.travel) || (this.view === 2 && this.reload)) return;
    const i = this.index;
    if (!this.free && !this.ammo[i]) {
      this.say(i >= 6 && this.clips ? 'R  /  Reload' : 'B  /  Resupply at ship', 1);
      return;
    }
    const [, , interval, speed, power, size] = this.weapon;
    this.cool = interval;
    if (!this.free) this.ammo[i]--;
    const weapon = this.weapons[i];
    this.shots.push({
      p: (i >= 6 ? this.soldier : this.p).clone(),
      goal: goal.clone(),
      target,
      weapon,
      speed,
      power,
      size,
      ttl: 6,
    });
    this.tone(weapon === 1 ? 95 : weapon === 2 ? 320 : 180, interval * 0.15 + 0.05);
  }
  strike(p, power, size, friend = false) {
    for (const d of this.drums) {
      if (d.hp <= 0 || d.p.distanceTo(p) > size + 1.5) continue;
      d.hp -= power;
      if (d.hp <= 0) {
        this.burst(d.p, 15);
        this.strike(d.p, 90, 28, friend);
      }
    }
    for (const u of this.enemies) {
      if (u.hp <= 0 || u.p.distanceTo(p) > size + (u.kind === 'Scout' ? 0.85 : 2.5)) continue;
      u.hp -= power;
      this.hit = 0.14;
      if (u.hp > 0) continue;
      this.burst(u.p, 10);
      if (!friend) {
        this.score += 100;
        this.kills++;
        this.waveKills++;
        this.award('first');
        if (this.waveKills === 5) this.award('five');
      }
      if (u.kind === 'Fuel') this.strike(u.p, 133, 25, friend);
    }
  }
  projectiles(dt, aim) {
    for (const s of this.shots) {
      if (s.weapon === 2 && s.target?.hp > 0) s.goal.copy(s.target.p);
      if (s.weapon === 3 && aim && this.view !== 2 && !this.travel) s.goal.copy(aim);
      const v = s.goal.clone().sub(s.p),
        d = v.length(),
        step = s.speed * dt;
      s.p.addScaledVector(v, Math.min(1, step / Math.max(d, 0.001)));
      if (!s.friend && s.weapon === 2) this.effect(s.p, V(0, 1, 0), 0.46, 0x847f77, 0.8);
      s.ttl -= dt;
      if (d <= step || this.blocked(s.p) || s.p.y < 0) {
        if (s.hostile) {
          if (s.p.distanceTo(this.soldier) < 3 && this.view === 2) {
            this.health -= 9 * this.difficulty;
            this.damageFlash = 0.4;
          }
        } else this.strike(s.p, s.power, s.size, s.friend);
        if (s.weapon === 7)
          for (const u of this.enemies) {
            if (u.p.distanceTo(s.p) < 34) {
              u.chilled = this.time + 5;
              this.effect(u.p, V(0, 4, 0), 0.8, 0x71deff, 3);
            }
          }
        if (s.weapon === 8) {
          const next = this.enemies.find((u) => u.hp > 0 && u.p.distanceTo(s.p) < 38);
          if (next) {
            this.strike(next.p, 45, 6);
            this.effect(next.p, V(0, 8, 0), 0.6, 0xba8cff, 5);
          }
        }
        if (s.size > 6) this.burst(s.p, s.size * 0.54);
        else this.effect(s.p, V(0, 3, 0), 0.18, 0xffc773, 1.7);
        s.ttl = 0;
      }
    }
    this.shots = this.shots.filter((s) => s.ttl > 0);
    for (const m of this.threats) {
      m.life -= dt;
      m.p.lerp(this.p, Math.min(1, dt / Math.max(dt, m.life + dt)));
      this.effect(m.p, V(0, 1, 0), 0.48, 0xb69b85, 1.1);
      if (m.life <= 0) {
        this.hull -= 12 * this.difficulty;
        this.damageFlash = 0.5;
        this.burst(this.p, 10);
      }
    }
    this.threats = this.threats.filter((m) => m.life > 0);
  }
  battle(dt) {
    for (const u of this.enemies) {
      if (u.hp <= 0) continue;
      const r = distance(u.p),
        air = units[u.kind][2] > 10;
      u.cool -= dt;
      if (r > 12) {
        u.pace = approach(u.pace, u.speed, dt * (air ? 2 : 1.6));
        const step = u.pace * dt * (u.chilled > this.time ? 0.28 : 1);
        u.p.x -= step * Math.sin(u.yaw);
        u.p.z -= step * Math.cos(u.yaw);
        if (air) u.p.y = units[u.kind][2] + Math.sin(this.time * 2 + u.phase) * 3;
      }
      if (this.view === 2 && u.kind === 'Scout' && u.cool <= 0 && u.p.distanceTo(this.soldier) < 75) {
        this.shots.push({
          p: u.p.clone(),
          goal: this.soldier.clone(),
          speed: 46,
          size: 1,
          hostile: true,
          ttl: 2,
        });
        u.cool = 2.4;
      }
      if ((u.kind === 'SAM' || air) && u.cool <= 0 && !this.travel && this.threats.length < 5) {
        this.threats.push({ p: u.p.clone(), life: 5 });
        u.cool = 13;
        this.tone(890, 0.19);
      }
      if (r <= 12) {
        this.base -= this.difficulty * (u.kind === 'Tank' || u.kind === 'Fuel' ? 16 : 8);
        this.burst(u.p, 7);
        u.hp = 0;
        this.damageFlash = 0.35;
      }
    }
    this.enemies = this.enemies.filter((u) => u.hp > 0);
    for (const [i, f] of this.friends.entries()) {
      const a = this.time * (i ? 0.15 : 0.33) + i * 2;
      f.p.copy(radial(a, i ? 5 : 9, units[f.kind][2]));
      f.cool -= dt;
      let near = i ? 47 : [85, 73, 100, 82, 93][this.o.support],
        target;
      for (const u of this.enemies) {
        const d = f.p.distanceTo(u.p);
        if (d < near) {
          near = d;
          target = u;
        }
      }
      if (target) {
        f.yaw = heading(f.p, target.p);
        if (f.cool <= 0) {
          this.shots.push({
            p: f.p.clone(),
            goal: target.p.clone(),
            speed: 210,
            power: i ? 8 : [22, 55, 14, 33, 18][this.o.support],
            size: i ? 3 : 6,
            friend: true,
            ttl: 2,
          });
          f.cool = i ? 1.4 : [1.2, 2.25, 0.83, 1.65, 1.1][this.o.support];
        }
      } else f.yaw = a - Math.PI / 2;
    }
    if (this.left > 0) {
      this.spawnIn -= dt;
      if (this.spawnIn <= 0 && this.enemies.length < 36) this.spawn();
    } else if (!this.enemies.length) {
      if (this.wave === 5 && !this.o.mode) {
        if (!this.evac) {
          this.evac = { t: 0, p: V(), yaw: this.area.angle };
          this.threats.length = 0;
          this.say('Sector clear  /  Extraction inbound', 7);
        }
        const e = this.evac;
        e.t += dt;
        const approach = clamp(1 - e.t / 3, 0, 1),
          depart = clamp((e.t - 5) / 2, 0, 1);
        e.p.copy(radial(e.yaw, approach * 120 - depart * 80, 2.2 + approach * 47 + depart * 36));
        if (e.t > 3) for (const f of this.friends) f.p.multiplyScalar(clamp((5 - e.t) / 2, 0, 1));
        if (e.t >= 7) this.end = 'Squad extracted';
        return;
      }
      if (!this.breakTime) {
        this.breakTime = 7;
        this.base = Math.min(100, this.base + 5);
        this.health = Math.min(100, this.health + 25);
        this.say('Sector clear  /  Next wave in 7 seconds');
      }
      this.breakTime -= dt;
      if (this.breakTime <= 0) this.nextWave();
    }
  }
  update(dt, k, aim, target) {
    this.time += dt;
    for (const prop of ['cool', 'hit', 'msgTime', 'damageFlash', 'flareTime', 'flash'])
      if (this[prop] > 0) this[prop] -= dt;
    if (this.reload > 0) {
      this.reload = Math.max(0, this.reload - dt);
      if (!this.reload) {
        this.ammo[this.refill] = gear[this.weapons[this.refill]][1];
        this.clips--;
      }
    }
    this.move(dt, k);
    if (k.fire && aim) this.fire(aim, target);
    if (this.nova) {
      this.nova = Math.max(0, this.nova - dt);
      if (!this.nova) {
        this.strike(V(), 400, 400);
        this.flash = 1;
        for (let i = 0; i < 8; i++) this.burst(V(0, i * 8, 0), 32);
      }
    }
    this.projectiles(dt, aim);
    this.battle(dt);
    for (const f of this.fx) {
      f.p.addScaledVector(f.v, dt);
      f.life -= dt;
    }
    this.fx = this.fx.filter((f) => f.life > 0);
    if (this.health <= 0) this.end = 'Trooper lost';
    if (this.hull <= 0) this.end = 'Aircraft lost';
    if (this.base <= 0) this.end = 'Outpost overrun';
    if (this.fuel <= 0 && !this.evac) this.end = 'Out of fuel';
    if (this.base < 100) this.breached = true;
    if (this.wave === 10) this.award('survivor');
    if (this.end === 'Squad extracted') {
      this.award('win');
      if (!this.breached) this.award('perfect');
      if (!this.free) this.award('ace');
    }
  }
}
