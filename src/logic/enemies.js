// 敵人生成和行為
import { ENEMIES, SPAWN, ENEMY_BASE_SPEED, RUN_LENGTH, ELITE } from './config.js';

const tmp = [];

export function spawnEnemy(g, type, x, y) {
  if (g.enemyCount >= SPAWN.maxEnemies) return null;
  let e = g.free.pop();
  if (!e) { e = {}; g.enemies.push(e); }
  const d = ENEMIES[type];
  const hpMul = 1 + SPAWN.hpPerMin * (g.t / 60);
  e.id = ++g.nextId;
  e.type = type;
  e.alive = true;
  e.x = x; e.y = y;
  e.kx = 0; e.ky = 0;
  e.hp = e.maxHp = d.hp * hpMul;
  e.r = d.radius;
  e.speed = d.speed * ENEMY_BASE_SPEED;
  e.dmg = d.dmg;
  e.stun = 0; e.burn = 0; e.burnTick = 0;
  e.trailMark = -1; e.flash = 0;
  e.dx = 0; e.dy = 0; e.face = 0;
  e.state = 0; e.timer = 0; e.side = 0;
  e.elite = false;
  g.enemyCount++;
  return e;
}

function spawnRadius(g) {
  return Math.hypot(g.viewW / 2, g.viewH / 2) + 50;
}

function pickStreamType(g) {
  let total = 0;
  const W = SPAWN.streamWeights;
  for (const k in W) if (g.t >= ENEMIES[k].from) total += W[k];
  let r = g.rng.next() * total;
  for (const k in W) {
    if (g.t < ENEMIES[k].from) continue;
    r -= W[k];
    if (r <= 0) return k;
  }
  return 'citizen';
}

export function updateSpawns(g, dt) {
  const P = g.player, R = spawnRadius(g), rng = g.rng;
  const f = Math.min(1, g.t / RUN_LENGTH);
  const rate = SPAWN.rateStart + (SPAWN.rateEnd - SPAWN.rateStart) * Math.pow(f, SPAWN.rateExp);
  g.spawnAcc += rate * dt;
  while (g.spawnAcc >= 1) {
    g.spawnAcc -= 1;
    const a = rng.range(0, Math.PI * 2);
    spawnEnemy(g, pickStreamType(g), P.x + Math.cos(a) * R, P.y + Math.sin(a) * R);
  }

  // 外送無人機群：直線飛過
  const sw = SPAWN.droneSwarm;
  if (g.t >= sw.from && g.t >= g.nextSwarm) {
    g.nextSwarm = g.t + sw.every;
    const a = rng.range(0, Math.PI * 2);
    const cx = P.x + Math.cos(a) * R, cy = P.y + Math.sin(a) * R;
    const dx = -Math.cos(a), dy = -Math.sin(a);
    const n = rng.int(sw.size[0], sw.size[1]);
    for (let i = 0; i < n; i++) {
      const e = spawnEnemy(g, 'drone', cx + rng.range(-50, 50), cy + rng.range(-50, 50));
      if (e) { e.dx = dx; e.dy = dy; }
    }
  }

  // 機械犬群：從左右兩側包抄
  const dp = SPAWN.dogPack;
  if (g.t >= dp.from && g.t >= g.nextPack) {
    g.nextPack = g.t + dp.every;
    const side = rng.next() < 0.5 ? -1 : 1;
    const n = rng.int(dp.size[0], dp.size[1]);
    for (let i = 0; i < n; i++) {
      const e = spawnEnemy(g, 'dog', P.x + side * (g.viewW / 2 + 60), P.y + rng.range(-g.viewH / 3, g.viewH / 3));
      if (e) e.side = i % 2 ? 1 : -1;
    }
  }

  // 精英：體型 2 倍、生命 10 倍、金色外框
  if (g.t >= ELITE.from && g.t >= g.nextElite) {
    g.nextElite = g.t + ELITE.every;
    const types = ELITE.types.filter((k) => g.t >= ENEMIES[k].from);
    const a = rng.range(0, Math.PI * 2);
    const e = spawnEnemy(g, rng.pick(types), P.x + Math.cos(a) * R, P.y + Math.sin(a) * R);
    if (e) {
      e.elite = true;
      e.hp = e.maxHp = e.maxHp * ELITE.hpMul;
      e.r *= ELITE.sizeMul;
      e.dmg *= ELITE.dmgMul;
      e.speed *= ELITE.speedMul;
      g.events.push({ type: 'warn', text: '精英出現！' });
    }
  }

  // 包圍網
  if (g.encircleIdx < SPAWN.encircle.length && g.t >= SPAWN.encircle[g.encircleIdx]) {
    g.encircleIdx++;
    const n = SPAWN.encircleCount;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      spawnEnemy(g, 'citizen', P.x + Math.cos(a) * R, P.y + Math.sin(a) * R);
    }
    g.events.push({ type: 'warn', text: '包圍網！' });
  }
}

export function updateEnemies(g, dt) {
  const P = g.player;
  const knockDecay = Math.exp(-8 * dt);
  const list = g.enemies;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e.alive) continue;
    if (e.flash > 0) e.flash -= dt;
    if (e.timer > 0) e.timer -= dt;

    if (e.burn > 0) {
      e.burn -= dt;
      e.burnTick -= dt;
      if (e.burnTick <= 0) {
        e.burnTick = 0.5;
        g.damage(e, 4, 'trail');
        if (!e.alive) continue;
      }
    }

    const dxp = P.x - e.x, dyp = P.y - e.y;
    const distP = Math.hypot(dxp, dyp) || 1;
    if (distP > SPAWN.despawnDist) { g.removeEnemy(e); continue; }

    let mx = 0, my = 0, sp = e.speed;
    if (e.stun > 0) {
      e.stun -= dt;
      sp = 0;
    } else {
      switch (e.type) {
        case 'drone':
          mx = e.dx; my = e.dy;
          break;
        case 'dog': {
          // 側翼偏移隨距離縮小，形成包抄
          const off = Math.min(distP * 0.6, 180) * e.side;
          const tx = P.x + (-dyp / distP) * off, ty = P.y + (dxp / distP) * off;
          const ddx = tx - e.x, ddy = ty - e.y, L = Math.hypot(ddx, ddy) || 1;
          mx = ddx / L; my = ddy / L;
          break;
        }
        case 'worker':
          mx = dxp / distP; my = dyp / distP;
          if (e.state === 1) {
            sp *= ENEMIES.worker.chargeMul;
            if (e.timer <= ENEMIES.worker.chargeCd - ENEMIES.worker.chargeTime) e.state = 0;
          }
          break;
        case 'bomber': {
          const B = ENEMIES.bomber;
          if (e.state === 0) {
            mx = dxp / distP; my = dyp / distP;
            if (distP < B.triggerDist + P.r) { e.state = 1; e.timer = B.fuse; }
          } else {
            sp *= 0.2;
            mx = dxp / distP; my = dyp / distP;
            if (e.timer <= 0) {
              const r = B.blastRadius;
              g.removeEnemy(e, true);
              g.events.push({ type: 'blast', x: e.x, y: e.y, r, color: 'bomber' });
              g.events.push({ type: 'shake', amount: 0.35 });
              if ((P.x - e.x) ** 2 + (P.y - e.y) ** 2 < (r + P.r) ** 2) g.hurtPlayer(e.dmg, '自爆者');
              g.aoe(e.x, e.y, r, e.dmg, 'bomber', 200, 0);
              continue;
            }
          }
          break;
        }
        default:
          mx = dxp / distP; my = dyp / distP;
      }
    }
    if (mx || my) e.face = Math.atan2(my, mx);
    e.x += (mx * sp + e.kx) * dt;
    e.y += (my * sp + e.ky) * dt;
    e.kx *= knockDecay;
    e.ky *= knockDecay;
  }

  // 分離：避免疊成一點（無人機飛過頭頂，不參與）
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e.alive || e.type === 'drone') continue;
    g.hash.query(e.x, e.y, e.r * 2 + 4, tmp);
    for (let k = 0; k < tmp.length; k++) {
      const o = tmp[k];
      if (o.id <= e.id || !o.alive || o.type === 'drone') continue;
      const dx = o.x - e.x, dy = o.y - e.y;
      const rr = (e.r + o.r) * 0.9;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (rr - d) * 0.5 / d;
      e.x -= dx * push; e.y -= dy * push;
      o.x += dx * push; o.y += dy * push;
    }
  }
}
