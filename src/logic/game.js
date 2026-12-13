// 邏輯層主體：只處理平面 x、y 座標，不依賴畫面層。
// 畫面層讀取這裡的狀態，並消耗 g.events（每幀清空）。
import {
  PLAYER, CHARACTER, PLAYER_BASE_SPEED, RUN_LENGTH, ENEMIES, XP, SLOTS, SHARDS, ELITE, PICKUPS, WEAPONS, MODULES,
} from './config.js';
import { SpatialHash } from './spatialHash.js';
import { makeRng } from './rng.js';
import { createWeapon, trailParams, WEAPON_UPDATE, spawnNanoCloud } from './weapons.js';
import { updateSpawns, updateEnemies } from './enemies.js';
import { rollOptions } from './upgrades.js';

const tmp = [];
const HIST = 64;

export class Game {
  constructor(seed = Date.now() & 0xffffffff) {
    this.viewW = 480;
    this.viewH = 960;
    this.reset(seed);
  }

  setView(w, h) { this.viewW = w; this.viewH = h; }

  reset(seed = Date.now() & 0xffffffff) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.t = 0;
    this.state = 'play'; // play | levelup | dead | won
    this.input = { x: 0, y: 0 };
    this.player = {
      x: 0, y: 0, vx: 0, vy: 0, r: PLAYER.radius,
      hp: CHARACTER.hp, maxHp: CHARACTER.hp,
      face: Math.PI / 2, moving: false, iframe: 0,
      stacks: 0, moveT: 0, stopT: 0, distAcc: 0, boomAcc: 0, phaseCd: 0,
      histX: new Float32Array(HIST), histY: new Float32Array(HIST), histI: 0,
    };
    this.enemies = []; this.free = []; this.enemyCount = 0; this.nextId = 0;
    this.hash = new SpatialHash(64, 64);
    this.gems = [];
    this.bullets = [];
    this.mines = [];
    this.wells = [];
    this.clouds = [];
    this.items = [];
    this.nextElite = 0;
    this.trail = []; this.trailHead = 0; this.trailTick = 0;
    this.beams = [];
    this.drones = [];
    this.ghosts = [];
    this.weapons = []; this.weaponMap = {};
    this.modules = {}; this.moduleOrder = [];
    this.stats = {};
    this.level = 1; this.xp = 0; this.xpNeed = XP.need(1);
    this.pendingLevels = 0; this.offer = null; this.rerolls = SLOTS.rerolls;
    this.evo = 0; this.slowmo = 0;
    this.kills = 0; this.runShards = 0;
    this.spawnAcc = 0; this.nextSwarm = 0; this.nextPack = 0; this.encircleIdx = 0;
    this.events = [];
    this.picks = [];
    this.dmgBy = {};
    this.deathCause = '';
    this.result = null;
    this.god = false;
    this.addWeapon(CHARACTER.startWeapon);
    this.recomputeStats();
  }

  // ---------- 主更新 ----------
  step(dt) {
    if (this.state !== 'play') return;
    this.t += dt;
    if (this.slowmo > 0) this.slowmo -= dt; // 遊戲時間；main.js 期間以 1/4 速播放
    this.beams.length = 0;
    const P = this.player;
    this.hash.build(this.enemies, P.x, P.y);
    this.updatePlayer(dt);
    updateSpawns(this, dt);
    updateEnemies(this, dt);
    this.hash.build(this.enemies, P.x, P.y);
    for (const w of this.weapons) WEAPON_UPDATE[w.id](this, w, dt);
    this.updateBullets(dt);
    this.updateContacts();
    this.updateGems(dt);
    this.updateItems();
    this.cleanupTrail();

    if (this.state === 'play' && this.t >= RUN_LENGTH) this.finish('won');
    if (this.state === 'play' && this.pendingLevels > 0 && this.slowmo <= 0) this.openLevelUp();
  }

  recomputeStats() {
    const m = this.modules, s = this.stats;
    s.dmg = 1 + 0.08 * (m.overclock || 0);
    s.cd = 1 - 0.06 * (m.heatsink || 0);
    s.proj = [0, 1, 1, 2, 2, 3][m.magazine || 0];
    s.area = 1 + 0.1 * (m.lens || 0);
    s.dur = 1 + 0.1 * (m.supercond || 0);
    s.speed = 1 + 0.07 * (m.thruster || 0);
    s.pickup = 1 + 0.2 * (m.magnet || 0);
    s.armor = CHARACTER.armor + (m.armor || 0);
    const P = this.player;
    const maxHp = CHARACTER.hp * (1 + 0.15 * (m.frame || 0));
    if (maxHp > P.maxHp) P.hp += maxHp - P.maxHp;
    P.maxHp = maxHp;
  }

  momentumMul() { return 1 + this.player.stacks * CHARACTER.momentum.perStack; }

  // ---------- 玩家 ----------
  updatePlayer(dt) {
    const P = this.player, M = CHARACTER.momentum;
    let ix = this.input.x, iy = this.input.y;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) { ix /= mag; iy /= mag; }
    const moving = mag > 0.1;
    const speed = PLAYER_BASE_SPEED * CHARACTER.speedMul * this.stats.speed * this.momentumMul();
    const k = 1 - Math.exp(-18 * dt);
    P.vx += (ix * speed - P.vx) * k;
    P.vy += (iy * speed - P.vy) * k;
    P.x += P.vx * dt;
    P.y += P.vy * dt;
    if (moving) P.face = Math.atan2(iy, ix);
    P.moving = moving;
    if (P.iframe > 0) P.iframe -= dt;
    if (P.phaseCd > 0) P.phaseCd -= dt;

    // 被動｜慣性加速
    const maxStacks = this.evo >= 2 ? M.maxStacksEvo2 : M.maxStacks;
    if (moving) {
      P.stopT = 0;
      P.moveT += dt;
      if (P.moveT >= M.stackEvery) { P.moveT -= M.stackEvery; P.stacks = Math.min(maxStacks, P.stacks + 1); }
    } else {
      P.moveT = 0;
      P.stopT += dt;
      if (P.stopT >= M.resetAfterStop) P.stacks = 0;
    }

    // 位置歷史（殘影用）
    P.histI = (P.histI + 1) % HIST;
    P.histX[P.histI] = P.x;
    P.histY[P.histI] = P.y;
    if (this.evo >= 2) {
      const E = CHARACTER.evo2;
      for (let i = 0; i < E.ghosts; i++) {
        const back = Math.round(((i + 1) * E.ghostDelay) / (1 / 60));
        const j = (P.histI - back + HIST * 4) % HIST;
        const gh = this.ghosts[i] || (this.ghosts[i] = { x: 0, y: 0 });
        gh.x = P.histX[j]; gh.y = P.histY[j];
      }
      this.ghosts.length = E.ghosts;
    }

    // 火痕留點
    const dist = Math.hypot(P.vx, P.vy) * dt;
    const tp = trailParams(this);
    if (tp && moving) {
      P.distAcc += dist;
      while (P.distAcc >= PLAYER.trailSpacing) {
        P.distAcc -= PLAYER.trailSpacing;
        this.trail.push({ x: P.x, y: P.y, die: this.t + tp.dur, born: this.t, r: tp.r });
        for (const gh of this.ghosts) this.trail.push({ x: gh.x, y: gh.y, die: this.t + tp.dur, born: this.t, r: tp.r });
      }
    }

    // 義體進化 I：音爆
    if (this.evo >= 1 && moving) {
      const E = CHARACTER.evo1;
      P.boomAcc += dist;
      if (P.boomAcc >= E.boomEvery) {
        P.boomAcc = 0;
        const r = E.boomRadius * this.stats.area;
        this.aoe(P.x, P.y, r, E.boomDmg, 'boom', 320, 0);
        this.events.push({ type: 'blast', x: P.x, y: P.y, r, color: 'boom' });
      }
    }
  }

  hurtPlayer(amount, cause) {
    const P = this.player;
    if (this.state !== 'play' || this.god || P.iframe > 0) return;
    if (this.evo >= 2 && P.phaseCd <= 0) {
      const E = CHARACTER.evo2;
      P.phaseCd = E.phaseCooldown;
      P.iframe = E.phaseInvuln;
      P.x += Math.cos(P.face) * E.phaseDash;
      P.y += Math.sin(P.face) * E.phaseDash;
      this.events.push({ type: 'phase', x: P.x, y: P.y });
      return;
    }
    const dmg = Math.max(1, amount - this.stats.armor);
    P.hp -= dmg;
    P.iframe = PLAYER.iframes;
    this.events.push({ type: 'hurt', x: P.x, y: P.y, v: dmg });
    if (P.hp <= 0) {
      P.hp = 0;
      this.deathCause = cause;
      this.finish('dead');
    }
  }

  updateContacts() {
    const P = this.player;
    if (P.iframe > 0 || this.god) return;
    this.hash.query(P.x, P.y, P.r + 40, tmp);
    for (const e of tmp) {
      if (!e.alive || e.type === 'bomber') continue;
      const rr = P.r + e.r * 0.85;
      if ((e.x - P.x) ** 2 + (e.y - P.y) ** 2 < rr * rr) {
        this.hurtPlayer(e.dmg, ENEMIES[e.type].name);
        return;
      }
    }
  }

  // ---------- 傷害 ----------
  damage(e, base, src, knock = 0, stun = 0) {
    if (!e.alive) return;
    const amt = base * this.stats.dmg * this.momentumMul();
    e.hp -= amt;
    e.flash = 0.08;
    this.dmgBy[src] = (this.dmgBy[src] || 0) + amt;
    if (stun > e.stun) e.stun = stun;
    if (knock) {
      const P = this.player, dx = e.x - P.x, dy = e.y - P.y, L = Math.hypot(dx, dy) || 1;
      const kmul = (e.type === 'worker' ? 0.4 : 1) * (e.elite ? ELITE.knockMul : 1);
      e.kx += (dx / L) * knock * kmul;
      e.ky += (dy / L) * knock * kmul;
    }
    if (e.type === 'worker' && e.timer <= 0 && e.hp > 0) {
      e.state = 1;
      e.timer = ENEMIES.worker.chargeCd;
    }
    this.events.push({ type: 'num', x: e.x, y: e.y + e.r, v: amt });
    if (e.hp <= 0) this.killEnemy(e, src);
  }

  aoe(x, y, r, base, src, knock, stun) {
    this.hash.query(x, y, r + 24, tmp);
    const list = tmp.slice();
    for (const e of list) {
      if (!e.alive) continue;
      const rr = r + e.r;
      if ((e.x - x) ** 2 + (e.y - y) ** 2 < rr * rr) {
        if (knock) {
          const dx = e.x - x, dy = e.y - y, L = Math.hypot(dx, dy) || 1;
          const km = e.elite ? ELITE.knockMul : 1;
          e.kx += (dx / L) * knock * km;
          e.ky += (dy / L) * knock * km;
        }
        this.damage(e, base, src, 0, stun);
      }
    }
  }

  nearest(x, y, maxR, exclude) {
    this.hash.query(x, y, maxR, tmp);
    let best = null, bd = maxR * maxR;
    for (const e of tmp) {
      if (!e.alive || (exclude && exclude.has(e.id))) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  removeEnemy(e) {
    if (!e.alive) return;
    e.alive = false;
    this.enemyCount--;
    this.free.push(e);
  }

  killEnemy(e, src) {
    this.removeEnemy(e);
    if (src === 'nano') {
      const w = this.weaponMap.nano;
      if (w && this.rng.next() < (w.lv >= 4 ? 0.6 : 0.3)) spawnNanoCloud(this, e.x, e.y, true);
    }
    this.kills++;
    this.events.push({ type: 'kill', x: e.x, y: e.y, etype: e.type });
    let blue = 0;
    for (const [from, ch] of XP.blueChance) if (this.t >= from) blue = ch;
    if (e.elite) {
      // 精英：必掉加密資料箱 + 紫色數據點
      this.items.push({ kind: 'chest', x: e.x, y: e.y });
      this.gems.push({ x: e.x + 14, y: e.y, v: 25, magnet: false, sp: 0 });
      this.events.push({ type: 'blast', x: e.x, y: e.y, r: 90, color: 'elite' });
      this.events.push({ type: 'shake', amount: 0.4 });
    } else if (this.rng.next() < PICKUPS.medkitChance) {
      let n = 0;
      for (const it of this.items) if (it.kind === 'medkit') n++;
      if (n < PICKUPS.maxMedkits) this.items.push({ kind: 'medkit', x: e.x, y: e.y });
    }
    const v = e.type === 'worker' ? 5 : this.rng.next() < blue ? 5 : 1;
    this.gems.push({ x: e.x, y: e.y, v, magnet: false, sp: 0 });
    if (this.gems.length > XP.maxGems) {
      const old = this.gems.shift();
      this.gems[0].v += old.v; // 合併成一顆大的
    }
  }

  // ---------- 投射物 ----------
  updateBullets(dt) {
    const bs = this.bullets;
    for (let i = bs.length - 1; i >= 0; i--) {
      const b = bs[i];
      b.life -= dt;
      if (b.kind === 'missile') {
        if (!b.target || !b.target.alive || b.target.id !== b.tid) {
          b.target = this.nearest(b.x, b.y, 320, null);
          b.tid = b.target ? b.target.id : -1;
        }
        const sp = Math.min(560, Math.hypot(b.vx, b.vy) + 600 * dt);
        let a = Math.atan2(b.vy, b.vx);
        if (b.target) {
          const want = Math.atan2(b.target.y - b.y, b.target.x - b.x);
          let d = Math.atan2(Math.sin(want - a), Math.cos(want - a));
          const mt = 7 * dt;
          a += Math.max(-mt, Math.min(mt, d));
        }
        b.vx = Math.cos(a) * sp;
        b.vy = Math.sin(a) * sp;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let dead = b.life <= 0;
      if (!dead) {
        this.hash.query(b.x, b.y, b.r + 24, tmp);
        for (const e of tmp) {
          if (!e.alive || (b.hits && b.hits.has(e.id))) continue;
          const rr = b.r + e.r;
          if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 >= rr * rr) continue;
          if (b.explode) {
            this.aoe(b.x, b.y, b.explode, b.dmg, b.src, 80, 0);
            this.events.push({ type: 'blast', x: b.x, y: b.y, r: b.explode, color: 'missile' });
            dead = true;
            break;
          }
          if (b.hits) b.hits.add(e.id);
          this.damage(e, b.dmg, b.src, b.kind === 'rail' ? 60 : 0, 0);
          if (b.pierce-- <= 0) { dead = true; break; }
        }
      }
      if (dead) { bs[i] = bs[bs.length - 1]; bs.pop(); }
    }
  }

  // ---------- 數據點和升級 ----------
  updateGems(dt) {
    const P = this.player, pr = PLAYER.pickupRadius * this.stats.pickup;
    const gs = this.gems;
    for (let i = gs.length - 1; i >= 0; i--) {
      const g = gs[i];
      const dx = P.x - g.x, dy = P.y - g.y, d = Math.hypot(dx, dy) || 1;
      if (!g.magnet && d < pr) { g.magnet = true; g.sp = 120; }
      if (g.magnet) {
        g.sp += 1400 * dt;
        const step = Math.min(d, g.sp * dt);
        g.x += (dx / d) * step;
        g.y += (dy / d) * step;
        if (d < P.r + 6) {
          this.addXp(g.v);
          gs[i] = gs[gs.length - 1];
          gs.pop();
        }
      }
    }
  }

  updateItems() {
    const P = this.player, it = this.items;
    for (let i = it.length - 1; i >= 0; i--) {
      const d = it[i];
      const rr = P.r + 16;
      if ((d.x - P.x) ** 2 + (d.y - P.y) ** 2 > rr * rr) continue;
      it.splice(i, 1);
      if (d.kind === 'medkit') {
        const before = P.hp;
        P.hp = Math.min(P.maxHp, P.hp + PICKUPS.medkitHeal);
        this.events.push({ type: 'heal', x: P.x, y: P.y, v: Math.round(P.hp - before) });
      } else if (d.kind === 'chest') this.openChest();
    }
  }

  // 加密資料箱：隨機升級 1–3 項已有的武器或模組
  openChest() {
    let r = this.rng.next(), n = 1;
    for (const [k, p] of PICKUPS.chestUpgrades) { if (r < p) { n = k; break; } r -= p; }
    const names = [];
    for (let i = 0; i < n; i++) {
      const cands = [];
      for (const w of this.weapons) if (w.lv < SLOTS.maxLevel) cands.push({ kind: 'weapon', id: w.id });
      for (const id of this.moduleOrder) if (this.modules[id] < SLOTS.maxLevel) cands.push({ kind: 'module', id });
      if (!cands.length) break;
      const c = this.rng.pick(cands);
      if (c.kind === 'weapon') { this.weaponMap[c.id].lv++; names.push(`${WEAPONS[c.id].short} Lv${this.weaponMap[c.id].lv}`); }
      else { this.modules[c.id]++; names.push(`${MODULES[c.id].short} Lv${this.modules[c.id]}`); }
      this.picks.push({ t: Math.round(this.t), lv: this.level, kind: 'chest', id: c.id, to: c.kind === 'weapon' ? this.weaponMap[c.id].lv : this.modules[c.id] });
    }
    this.recomputeStats();
    if (!names.length) { this.runShards += 10; names.push('晶片碎片 +10'); }
    this.events.push({ type: 'warn', text: '資料箱：' + names.join('、') });
  }

  addXp(v) {
    this.xp += v;
    this.events.push({ type: 'pickup' });
    while (this.xp >= this.xpNeed) {
      this.xp -= this.xpNeed;
      this.level++;
      this.xpNeed = XP.need(this.level);
      this.pendingLevels++;
      if (this.level === CHARACTER.evo1.level) this.evolve(1);
      if (this.level === CHARACTER.evo2.level) this.evolve(2);
    }
  }

  evolve(n) {
    this.evo = n;
    this.slowmo = 0.4;
    const P = this.player, S = CHARACTER.evoShockwave;
    this.aoe(P.x, P.y, S.radius, S.dmg, 'evo', S.knock, 0.6);
    this.events.push({ type: 'evolve', n, name: n === 1 ? CHARACTER.evo1.name : CHARACTER.evo2.name, x: P.x, y: P.y, r: S.radius });
    this.events.push({ type: 'shake', amount: 0.8 });
  }

  openLevelUp() {
    this.state = 'levelup';
    this.offer = rollOptions(this, 3);
  }

  reroll() {
    if (this.state !== 'levelup' || this.rerolls <= 0) return;
    this.rerolls--;
    this.offer = rollOptions(this, 3);
  }

  choose(i) {
    if (this.state !== 'levelup' || !this.offer || !this.offer[i]) return;
    const o = this.offer[i];
    if (o.kind === 'heal') this.player.hp = Math.min(this.player.maxHp, this.player.hp + 20);
    else if (o.kind === 'shards') this.runShards += 3;
    else if (o.kind === 'weapon') {
      if (this.weaponMap[o.id]) this.weaponMap[o.id].lv++;
      else this.addWeapon(o.id);
    } else if (o.kind === 'module') {
      if (!this.modules[o.id]) this.moduleOrder.push(o.id);
      this.modules[o.id] = (this.modules[o.id] || 0) + 1;
      this.recomputeStats();
    }
    this.picks.push({ t: Math.round(this.t), lv: this.level - this.pendingLevels + 1, kind: o.kind, id: o.id || o.kind, to: o.lv || 0 });
    this.pendingLevels--;
    this.offer = null;
    this.state = 'play';
    if (this.pendingLevels > 0) this.openLevelUp();
  }

  addWeapon(id) {
    const w = createWeapon(id);
    this.weapons.push(w);
    this.weaponMap[id] = w;
  }

  cleanupTrail() {
    const tr = this.trail;
    while (this.trailHead < tr.length && tr[this.trailHead].die < this.t) this.trailHead++;
    if (this.trailHead > 512) { tr.splice(0, this.trailHead); this.trailHead = 0; }
  }

  // ---------- 結算 ----------
  finish(state) {
    this.state = state;
    const minutes = Math.floor(this.t / 60);
    const shards = minutes * SHARDS.perMinute + Math.floor(this.kills / 100) * SHARDS.per100Kills + this.runShards + (state === 'won' ? 200 : 0);
    const dmg = {};
    for (const k in this.dmgBy) dmg[k] = Math.round(this.dmgBy[k]);
    this.result = {
      version: 'v0.1-core',
      outcome: state === 'won' ? '撐過 15 分鐘' : '陣亡',
      time: Math.round(this.t),
      kills: this.kills,
      level: this.level,
      cause: this.deathCause || null,
      shards,
      weapons: this.weapons.map((w) => `${w.id}:${w.lv}`),
      modules: this.moduleOrder.map((id) => `${id}:${this.modules[id]}`),
      damage: dmg,
      picks: this.picks,
      seed: this.seed,
    };
  }
}
