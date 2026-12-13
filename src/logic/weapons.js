// 武器邏輯：每把武器一個 update(g, w, dt)。只處理平面座標。
import { CHARACTER } from './config.js';

const tmp = [];

export function createWeapon(id) {
  return { id, lv: 1, cd: 0.4, t: 0, on: false, angle: 0, dmgT: 0, cds: [] };
}

// 火痕參數（玩家留點時也要用）
export function trailParams(g) {
  const w = g.weaponMap.trail;
  if (!w) return null;
  const lv = w.lv;
  const evo1 = g.evo >= 1 ? CHARACTER.evo1 : null;
  return {
    dmg: 4 * (lv >= 2 ? 1.25 : 1) * (lv >= 5 ? 1.5 : 1),
    dur: (2 + (lv >= 3 ? 1 : 0) + (evo1 ? evo1.trailDur : 0)) * g.stats.dur,
    // 範圍加成對火痕加倍（用戶回饋：+10% 寬度感覺不到）
    r: 14 * (lv >= 4 ? 1.4 : 1) * (evo1 ? evo1.trailWidth : 1) * (1 + (g.stats.area - 1) * 2),
    ignite: lv >= 5,
  };
}

function segDist2(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const ex = x1 + dx * t - px, ey = y1 + dy * t - py;
  return ex * ex + ey * ey;
}

// 找敵人最密集的位置：抽樣附近敵人，數各自周圍的敵人數
function densestPoint(g, x, y, range) {
  g.hash.query(x, y, range, tmp);
  const cands = tmp.filter((e) => e.alive && (e.x - x) ** 2 + (e.y - y) ** 2 < range * range);
  if (!cands.length) return null;
  const pool = cands.slice();
  let best = null, bestN = -1;
  const n = Math.min(24, pool.length);
  for (let i = 0; i < n; i++) {
    const c = pool[Math.floor(g.rng.next() * pool.length)];
    let cnt = 0;
    for (const o of cands) if ((o.x - c.x) ** 2 + (o.y - c.y) ** 2 < 90 * 90) cnt++;
    if (cnt > bestN) { bestN = cnt; best = c; }
  }
  return { x: best.x, y: best.y };
}

export function spawnNanoCloud(g, x, y, small) {
  const w = g.weaponMap.nano;
  if (!w || g.clouds.length >= 40) return;
  const r = 55 * (w.lv >= 2 ? 1.25 : 1) * g.stats.area * (small ? 0.6 : 1);
  g.clouds.push({ x, y, r, die: g.t + (small ? 3 : 6) * g.stats.dur, born: g.t, dmgT: 0, small });
}

export const WEAPON_UPDATE = {
  well(g, w, dt) {
    const s = g.stats, lv = w.lv, P = g.player;
    w.cd -= dt;
    if (w.cd <= 0) {
      const p = densestPoint(g, P.x, P.y, 380);
      if (!p) w.cd = 0.3;
      else {
        w.cd = (6 - (lv >= 5 ? 2 : 0)) * s.cd;
        g.wells.push({
          x: p.x, y: p.y, r: 120 * (lv >= 2 ? 1.2 : 1) * s.area, born: g.t,
          die: g.t + (3 + (lv >= 3 ? 1 : 0)) * s.dur, pull: 150 * (lv >= 4 ? 1.5 : 1), dmgT: 0,
        });
      }
    }
    for (let i = g.wells.length - 1; i >= 0; i--) {
      const wl = g.wells[i];
      if (wl.die < g.t) { g.wells.splice(i, 1); continue; }
      wl.dmgT -= dt;
      const doDmg = wl.dmgT <= 0;
      if (doDmg) wl.dmgT += 0.5;
      g.hash.query(wl.x, wl.y, wl.r + 20, tmp);
      for (const e of tmp) {
        if (!e.alive) continue;
        const dx = wl.x - e.x, dy = wl.y - e.y, d = Math.hypot(dx, dy);
        if (d > wl.r + e.r) continue;
        if (d > 6 && !(e.elite && lv < 4)) {
          const step = Math.min(d - 4, wl.pull * (e.type === 'worker' && lv < 4 ? 0.4 : 1) * (0.5 + 0.5 * d / wl.r) * dt);
          e.x += (dx / d) * step;
          e.y += (dy / d) * step;
        }
      }
      if (doDmg) {
        const list = tmp.slice();
        for (const e of list) {
          if (e.alive && (wl.x - e.x) ** 2 + (wl.y - e.y) ** 2 < (wl.r + e.r) ** 2) g.damage(e, 5, 'well');
        }
      }
    }
  },

  nano(g, w, dt) {
    const s = g.stats, lv = w.lv, P = g.player;
    w.cd -= dt;
    if (w.cd <= 0) {
      w.cd = 5 * s.cd;
      const n = 1 + (lv >= 3 ? 1 : 0);
      for (let i = 0; i < n; i++) spawnNanoCloud(g, P.x + g.rng.range(-20, 20), P.y + g.rng.range(-20, 20), false);
    }
    const dmg = 4 * (lv >= 5 ? 1.6 : 1);
    for (let i = g.clouds.length - 1; i >= 0; i--) {
      const c = g.clouds[i];
      if (c.die < g.t) { g.clouds.splice(i, 1); continue; }
      // 飄向最近的敵人
      const tgt = g.nearest(c.x, c.y, 400, null);
      if (tgt) {
        const dx = tgt.x - c.x, dy = tgt.y - c.y, L = Math.hypot(dx, dy) || 1;
        const sp = c.small ? 110 : 80;
        c.x += (dx / L) * Math.min(L, sp * dt);
        c.y += (dy / L) * Math.min(L, sp * dt);
      }
      c.dmgT -= dt;
      if (c.dmgT > 0) continue;
      c.dmgT += 0.5;
      g.hash.query(c.x, c.y, c.r + 20, tmp);
      const list = tmp.slice();
      for (const e of list) {
        if (e.alive && (c.x - e.x) ** 2 + (c.y - e.y) ** 2 < (c.r + e.r) ** 2) g.damage(e, dmg, 'nano');
      }
    }
  },

  trail(g, w, dt) {
    w.t -= dt;
    if (w.t > 0) return;
    // 冷卻加成令火痕傷害跳得更密（用戶回饋：原本冷卻對火痕沒用）
    w.t += 0.25 * g.stats.cd;
    const p = trailParams(g);
    const tick = ++g.trailTick;
    const tr = g.trail;
    for (let i = g.trailHead; i < tr.length; i++) {
      const pt = tr[i];
      if (pt.die < g.t) continue;
      g.hash.query(pt.x, pt.y, pt.r + 20, tmp);
      for (let k = 0; k < tmp.length; k++) {
        const e = tmp[k];
        if (!e.alive || e.trailMark === tick) continue;
        const dx = e.x - pt.x, dy = e.y - pt.y, rr = pt.r + e.r;
        if (dx * dx + dy * dy < rr * rr) {
          e.trailMark = tick;
          if (p.ignite) e.burn = 2;
          g.damage(e, p.dmg, 'trail');
        }
      }
    }
  },

  arc(g, w, dt) {
    w.cd -= dt;
    if (w.cd > 0) return;
    const s = g.stats, lv = w.lv, P = g.player;
    let cur = g.nearest(P.x, P.y, 260 * s.area, null);
    if (!cur) { w.cd = 0.2; return; }
    w.cd = 2 * (lv >= 4 ? 0.8 : 1) * s.cd;
    const jumps = 3 + (lv >= 2 ? 1 : 0) + (lv >= 5 ? 2 : 0) + s.proj;
    const dmg = 12 * (lv >= 3 ? 1.3 : 1);
    const stun = lv >= 5 ? 0.5 * s.dur : 0;
    const hit = new Set();
    let fx = P.x, fy = P.y;
    for (let k = 0; k < jumps && cur; k++) {
      g.events.push({ type: 'zap', x1: fx, y1: fy, x2: cur.x, y2: cur.y });
      hit.add(cur.id);
      fx = cur.x; fy = cur.y;
      g.damage(cur, dmg, 'arc', 0, stun);
      cur = g.nearest(fx, fy, 140 * s.area, hit);
    }
  },

  rail(g, w, dt) {
    w.cd -= dt;
    if (w.cd > 0) return;
    const s = g.stats, lv = w.lv, P = g.player;
    // 找敵人最多的方向：24 個方向分桶
    const B = 24, counts = g._buckets || (g._buckets = new Float32Array(B));
    counts.fill(0);
    g.hash.query(P.x, P.y, 520, tmp);
    let any = false;
    for (const e of tmp) {
      if (!e.alive) continue;
      const dx = e.x - P.x, dy = e.y - P.y;
      if (dx * dx + dy * dy > 520 * 520) continue;
      let a = Math.atan2(dy, dx);
      const b = ((Math.round((a / (Math.PI * 2)) * B) % B) + B) % B;
      counts[b]++;
      any = true;
    }
    if (!any) { w.cd = 0.3; return; }
    let best = 0, bestScore = -1;
    for (let b = 0; b < B; b++) {
      const sc = counts[b] * 2 + counts[(b + 1) % B] + counts[(b + B - 1) % B];
      if (sc > bestScore) { bestScore = sc; best = b; }
    }
    const base = (best / B) * Math.PI * 2;
    w.cd = 3 * (lv >= 5 ? 0.7 : 1) * s.cd;
    const shots = 1 + (lv >= 3 ? 1 : 0) + s.proj;
    const width = 9 * (lv >= 4 ? 1.5 : 1) * s.area;
    const dmg = 40 * (lv >= 2 ? 1.3 : 1);
    for (let i = 0; i < shots; i++) {
      const a = base + (i - (shots - 1) / 2) * 0.17;
      g.bullets.push({
        kind: 'rail', src: 'rail', x: P.x, y: P.y, vx: Math.cos(a) * 1100, vy: Math.sin(a) * 1100,
        r: width, dmg, life: 0.8, pierce: Infinity, hits: new Set(), target: null, explode: 0,
      });
    }
    g.events.push({ type: 'shot', kind: 'rail', x: P.x, y: P.y });
  },

  laser(g, w, dt) {
    const s = g.stats, lv = w.lv, P = g.player;
    w.t -= dt;
    if (w.t <= 0) {
      if (w.on) { w.on = false; w.t = 3 * s.cd; }
      else {
        const tgt = g.nearest(P.x, P.y, 380 * s.area, null);
        if (!tgt) w.t = 0.2;
        else { w.on = true; w.t = (3 + (lv >= 2 ? 1 : 0)) * s.dur; w.angle = Math.atan2(tgt.y - P.y, tgt.x - P.x); }
      }
    }
    if (!w.on) return;
    const tgt = g.nearest(P.x, P.y, 380 * s.area, null);
    if (tgt) {
      const want = Math.atan2(tgt.y - P.y, tgt.x - P.x);
      let d = want - w.angle;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const maxTurn = 2.5 * dt;
      w.angle += Math.max(-maxTurn, Math.min(maxTurn, d));
    }
    const len = 320 * s.area, width = 8 * (lv >= 3 ? 1.5 : 1) * s.area;
    const n = lv >= 4 ? 2 : 1;
    w.dmgT -= dt;
    const doDmg = w.dmgT <= 0;
    if (doDmg) w.dmgT += 0.1;
    for (let i = 0; i < n; i++) {
      const a = w.angle + i * Math.PI;
      const x2 = P.x + Math.cos(a) * len, y2 = P.y + Math.sin(a) * len;
      g.beams.push({ x1: P.x, y1: P.y, x2, y2, w: width, color: 'laser' });
      if (!doDmg) continue;
      g.hash.query((P.x + x2) / 2, (P.y + y2) / 2, len / 2 + 24, tmp);
      const dmg = 30 * (lv >= 5 ? 1.5 : 1) * 0.1;
      for (const e of tmp) {
        if (!e.alive) continue;
        const rr = width / 2 + e.r;
        if (segDist2(e.x, e.y, P.x, P.y, x2, y2) < rr * rr) g.damage(e, dmg, 'laser');
      }
    }
  },

  missile(g, w, dt) {
    w.cd -= dt;
    if (w.cd > 0) return;
    const s = g.stats, lv = w.lv, P = g.player;
    g.hash.query(P.x, P.y, 450, tmp);
    const cands = tmp.filter((e) => e.alive && (e.x - P.x) ** 2 + (e.y - P.y) ** 2 < 450 * 450);
    if (!cands.length) { w.cd = 0.3; return; }
    w.cd = 4 * s.cd;
    const count = 3 + (lv >= 2 ? 1 : 0) + (lv >= 4 ? 2 : 0) + s.proj;
    const dmg = 15 * (lv >= 3 ? 1.3 : 1);
    const ex = 40 * (lv >= 5 ? 1.5 : 1) * s.area;
    for (let i = 0; i < count; i++) {
      const tgt = cands[Math.floor(g.rng.next() * cands.length)];
      const a = g.rng.range(0, Math.PI * 2);
      g.bullets.push({
        kind: 'missile', src: 'missile', x: P.x, y: P.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260,
        r: 6, dmg, life: 3, pierce: 0, hits: null, target: tgt, tid: tgt.id, explode: ex,
      });
    }
  },

  drone(g, w, dt) {
    const s = g.stats, lv = w.lv, P = g.player;
    const n = 1 + (lv >= 2 ? 1 : 0) + (lv >= 4 ? 1 : 0) + s.proj;
    w.angle += 2.6 * dt;
    const interval = (0.5 / (lv >= 3 ? 1.3 : 1)) * s.cd;
    for (let i = 0; i < n; i++) {
      const a = w.angle + (i / n) * Math.PI * 2;
      const d = g.drones[i] || (g.drones[i] = { x: 0, y: 0 });
      d.x = P.x + Math.cos(a) * 56;
      d.y = P.y + Math.sin(a) * 56;
      w.cds[i] = (w.cds[i] ?? g.rng.range(0, interval)) - dt;
      if (w.cds[i] > 0) continue;
      const tgt = g.nearest(d.x, d.y, 320, null);
      if (!tgt) { w.cds[i] = 0.1; continue; }
      w.cds[i] = interval;
      const dx = tgt.x - d.x, dy = tgt.y - d.y, L = Math.hypot(dx, dy) || 1;
      g.bullets.push({
        kind: 'drone', src: 'drone', x: d.x, y: d.y, vx: (dx / L) * 560, vy: (dy / L) * 560,
        r: 4, dmg: 6, life: 0.7, pierce: lv >= 5 ? 1 : 0, hits: lv >= 5 ? new Set() : null, target: null, explode: 0,
      });
    }
    g.drones.length = n;
  },

  mine(g, w, dt) {
    const s = g.stats, lv = w.lv, P = g.player;
    const max = 8 + (lv >= 3 ? 4 : 0) + s.proj * 2;
    w.cd -= dt;
    if (w.cd <= 0 && g.mines.length < max) {
      w.cd = 2 * (lv >= 5 ? 0.6 : 1) * s.cd;
      g.mines.push({ x: P.x, y: P.y, die: g.t + 10 * s.dur, arm: g.t + 0.3 });
    }
    const r = 60 * s.area, dmg = 25 * (lv >= 4 ? 1.5 : 1), stun = (1 + (lv >= 2 ? 0.5 : 0)) * s.dur;
    for (let i = g.mines.length - 1; i >= 0; i--) {
      const m = g.mines[i];
      if (m.die < g.t) { g.mines.splice(i, 1); continue; }
      if (m.arm > g.t) continue;
      g.hash.query(m.x, m.y, 40, tmp);
      let trig = false;
      for (const e of tmp) {
        if (!e.alive) continue;
        const rr = 16 + e.r;
        if ((e.x - m.x) ** 2 + (e.y - m.y) ** 2 < rr * rr) { trig = true; break; }
      }
      if (trig) {
        g.mines.splice(i, 1);
        g.aoe(m.x, m.y, r, dmg, 'mine', 120, stun);
        g.events.push({ type: 'blast', x: m.x, y: m.y, r, color: 'mine' });
      }
    }
  },
};
