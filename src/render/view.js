// 畫面層（原型：霓虹幾何風）。只讀邏輯層狀態，邏輯座標 (x, y) 對應 Three.js 的 XY 平面。
// 之後轉 2.5D 時只換這個檔案。
import * as THREE from 'three';
import { ENEMIES, WEAPONS } from '../logic/config.js';

const VIEW_SHORT = 520; // 畫面短邊顯示多少邏輯單位

const C = {
  player: new THREE.Color(0xffffff),
  cyan: new THREE.Color(0x22e8ff),
  gem1: new THREE.Color(0x3dff8a),
  gem5: new THREE.Color(0x3d9bff),
  gem25: new THREE.Color(0xc04dff),
  white: new THREE.Color(0xffffff),
  dark: new THREE.Color(0x0b0614),
  gold: new THREE.Color(0xffd23f),
  heal: new THREE.Color(0x5dff9a),
};
const FX_COLORS = {
  mine: new THREE.Color(0xffe040), bomber: new THREE.Color(0xff8a20), missile: new THREE.Color(0xffb020),
  boom: new THREE.Color(0x5fd0ff), evo: new THREE.Color(0x9ff4ff), kill: new THREE.Color(0xff2bd6),
  laser: new THREE.Color(0xff3355), zap: new THREE.Color(0xa8c8ff), rail: new THREE.Color(0xff4fd8),
  drone: new THREE.Color(0x50ffa0), phase: new THREE.Color(0xffffff), elite: new THREE.Color(0xffd23f),
};

function triGeo() {
  const s = new THREE.Shape();
  s.moveTo(1, 0); s.lineTo(-0.75, 0.8); s.lineTo(-0.75, -0.8); s.closePath();
  return new THREE.ShapeGeometry(s);
}
function arrowGeo() {
  const s = new THREE.Shape();
  s.moveTo(1.2, 0); s.lineTo(-0.9, 0.85); s.lineTo(-0.4, 0); s.lineTo(-0.9, -0.85); s.closePath();
  return new THREE.ShapeGeometry(s);
}

function haloTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

class Batch {
  constructor(scene, geo, max, { additive = false, order = 0, map = null } = {}) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, map, transparent: true, depthTest: false, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.count = 0;
    this.max = max;
    this.m = this.mesh.instanceMatrix.array;
    this.c = this.mesh.instanceColor.array;
    this.n = 0;
    scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  // 2D 變換：位置、旋轉、x/y 縮放；顏色乘以 k
  add(x, y, rot, sx, sy, col, k = 1) {
    if (this.n >= this.max) return;
    const i = this.n++, o = i * 16, cs = Math.cos(rot), sn = Math.sin(rot), m = this.m;
    m[o] = cs * sx; m[o + 1] = sn * sx; m[o + 2] = 0; m[o + 3] = 0;
    m[o + 4] = -sn * sy; m[o + 5] = cs * sy; m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = 1; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = 0; m[o + 15] = 1;
    const c = this.c, p = i * 3;
    c[p] = col.r * k; c[p + 1] = col.g * k; c[p + 2] = col.b * k;
  }
  // 從 (x1,y1) 到 (x2,y2) 的光束（幾何是 x∈[0,1] 的方塊）
  beam(x1, y1, x2, y2, w, col, k = 1) {
    const dx = x2 - x1, dy = y2 - y1;
    this.add(x1, y1, Math.atan2(dy, dx), Math.hypot(dx, dy), w, col, k);
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

export class View {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.id = 'game-canvas';
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0614);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    this.camera.position.set(0, 0, 50);
    this.camX = 0; this.camY = 0;
    this.shake = 0;

    // 地面網格（跟著鏡頭移動，網格線用世界座標計算）
    const groundMat = new THREE.ShaderMaterial({
      depthWrite: false, depthTest: false,
      vertexShader: `varying vec2 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec2 vW;
        float grid(vec2 p, float s, float w){ vec2 g = abs(fract(p / s - 0.5) - 0.5) * s; return 1.0 - smoothstep(0.0, w, min(g.x, g.y)); }
        void main(){
          float a = grid(vW, 64.0, 1.3);
          float b = grid(vW, 320.0, 2.2);
          vec2 cell = floor(vW / 320.0);
          float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 col = vec3(0.043, 0.024, 0.078) + vec3(0.03, 0.0, 0.05) * step(0.6, h);
          col += vec3(0.0, 0.32, 0.42) * a * 0.32 + vec3(0.65, 0.12, 0.6) * b * 0.32;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), groundMat);
    this.ground.renderOrder = -10;
    this.scene.add(this.ground);

    const S = this.scene;
    const halo = haloTexture();
    const quad = new THREE.PlaneGeometry(2, 2);
    const beamGeo = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
    const circle = new THREE.CircleGeometry(1, 18);
    const tri = triGeo();
    const ring = new THREE.RingGeometry(0.86, 1, 48);
    const diamond = new THREE.CircleGeometry(1, 4);
    const hex = new THREE.CircleGeometry(1, 6);

    this.trailB = new Batch(S, circle, 4000, { additive: true, order: 1 });
    this.mineB = new Batch(S, hex, 64, { order: 2 });
    this.gemB = new Batch(S, diamond, 400, { order: 3 });
    this.itemB = new Batch(S, quad, 64, { order: 3 });
    // 敵人：亮色外形 + 深色內芯 = 霓虹描邊感
    this.enemyOuter = {
      tri: new Batch(S, tri, 700, { order: 4 }),
      quad: new Batch(S, quad, 700, { order: 4 }),
      circle: new Batch(S, circle, 300, { order: 4 }),
    };
    this.enemyInner = {
      tri: new Batch(S, tri, 700, { order: 5 }),
      quad: new Batch(S, quad, 700, { order: 5 }),
      circle: new Batch(S, circle, 300, { order: 5 }),
    };
    this.bulletB = new Batch(S, quad, 600, { additive: true, order: 6 });
    this.beamB = new Batch(S, beamGeo, 600, { additive: true, order: 7 });
    this.ringB = new Batch(S, ring, 300, { additive: true, order: 8 });
    this.droneB = new Batch(S, diamond, 16, { order: 9 });
    this.haloB = new Batch(S, quad, 1200, { additive: true, order: 9, map: halo });
    this.playerB = new Batch(S, arrowGeo(), 8, { order: 10 });

    this.enemyColors = {};
    for (const k in ENEMIES) this.enemyColors[k] = new THREE.Color(ENEMIES[k].color);
    this.weaponColors = {};
    for (const k in WEAPONS) this.weaponColors[k] = new THREE.Color(WEAPONS[k].color);

    this.fxRings = [];
    this.haloFx = [];
    this.fxBeams = [];
    this.numbers = [];

    // 傷害數字用 2D 疊加層
    this.numCanvas = document.createElement('canvas');
    this.numCanvas.id = 'num-canvas';
    container.appendChild(this.numCanvas);
    this.nctx = this.numCanvas.getContext('2d');

    this.resize();
  }

  resize() {
    const W = window.innerWidth, H = window.innerHeight;
    this.W = W; this.H = H;
    this.renderer.setSize(W, H);
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.numCanvas.width = W * dpr; this.numCanvas.height = H * dpr;
    this.numCanvas.style.width = W + 'px'; this.numCanvas.style.height = H + 'px';
    this.nctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (W < H) { this.vw = VIEW_SHORT; this.vh = (VIEW_SHORT * H) / W; }
    else { this.vh = VIEW_SHORT; this.vw = (VIEW_SHORT * W) / H; }
    const c = this.camera;
    c.left = -this.vw / 2; c.right = this.vw / 2; c.top = this.vh / 2; c.bottom = -this.vh / 2;
    c.updateProjectionMatrix();
    this.ground.scale.set(this.vw + 400, this.vh + 400, 1);
    return { w: this.vw, h: this.vh };
  }

  consume(g) {
    for (const ev of g.events) {
      switch (ev.type) {
        case 'num':
          if (this.numbers.length > 90) this.numbers.shift();
          this.numbers.push({ x: ev.x, y: ev.y, v: Math.round(ev.v), age: 0, dx: (Math.random() - 0.5) * 16 });
          break;
        case 'kill':
          this.fxRings.push({ x: ev.x, y: ev.y, r0: 4, r1: 28, age: 0, life: 0.3, col: this.enemyColors[ev.etype] });
          if (this.haloFx.length < 120) this.haloFx.push({ x: ev.x, y: ev.y, age: 0, life: 0.2, col: this.enemyColors[ev.etype] });
          break;
        case 'blast':
          this.fxRings.push({ x: ev.x, y: ev.y, r0: ev.r * 0.3, r1: ev.r, age: 0, life: 0.35, col: FX_COLORS[ev.color] });
          this.fxRings.push({ x: ev.x, y: ev.y, r0: ev.r * 0.1, r1: ev.r * 0.7, age: 0, life: 0.25, col: FX_COLORS[ev.color] });
          this.haloFx.push({ x: ev.x, y: ev.y, age: 0, life: 0.25, col: FX_COLORS[ev.color], r: ev.r * 1.6 });
          break;
        case 'zap': this.addZap(ev); break;
        case 'evolve':
          for (let i = 0; i < 3; i++) this.fxRings.push({ x: ev.x, y: ev.y, r0: 10, r1: ev.r * (1 + i * 0.3), age: -i * 0.12, life: 0.9, col: FX_COLORS.evo });
          break;
        case 'phase':
          this.fxRings.push({ x: ev.x, y: ev.y, r0: 40, r1: 8, age: 0, life: 0.3, col: FX_COLORS.phase });
          break;
        case 'heal':
          this.numbers.push({ x: ev.x, y: ev.y + 20, v: '+' + ev.v, age: 0, dx: 0, col: '#5dff9a' });
          this.fxRings.push({ x: ev.x, y: ev.y, r0: 10, r1: 50, age: 0, life: 0.4, col: C.heal });
          break;
        case 'hurt': this.shake = Math.max(this.shake, 0.3); this.hurtFlash = 0.25; break;
        case 'shake': this.shake = Math.max(this.shake, ev.amount); break;
      }
    }
  }

  addZap(ev) {
    // 鋸齒閃電：分成 5 段並加上隨機偏移
    const n = 5, dx = ev.x2 - ev.x1, dy = ev.y2 - ev.y1, L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L;
    let px = ev.x1, py = ev.y1;
    for (let i = 1; i <= n; i++) {
      const t = i / n, off = i === n ? 0 : (Math.random() - 0.5) * Math.min(26, L * 0.3);
      const x = ev.x1 + dx * t + nx * off, y = ev.y1 + dy * t + ny * off;
      this.fxBeams.push({ x1: px, y1: py, x2: x, y2: y, w: 3, age: 0, life: 0.18, col: FX_COLORS.zap });
      px = x; py = y;
    }
  }

  render(g, dt) {
    this.consume(g);
    const P = g.player;

    // 鏡頭跟隨 + 震動
    const k = 1 - Math.exp(-10 * dt);
    this.camX += (P.x - this.camX) * k;
    this.camY += (P.y - this.camY) * k;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const sh = this.shake * this.shake * 14;
    const cx = this.camX + (Math.random() - 0.5) * sh, cy = this.camY + (Math.random() - 0.5) * sh;
    this.camera.position.set(cx, cy, 50);
    this.ground.position.set(this.camX, this.camY, -1);

    for (const b of [this.trailB, this.mineB, this.gemB, this.itemB, this.bulletB, this.beamB, this.ringB, this.droneB, this.haloB, this.playerB]) b.begin();
    for (const k2 in this.enemyOuter) { this.enemyOuter[k2].begin(); this.enemyInner[k2].begin(); }

    // 火痕
    const tr = g.trail;
    for (let i = g.trailHead; i < tr.length; i++) {
      const p = tr[i];
      const life = (p.die - g.t) / (p.die - p.born);
      if (life <= 0) continue;
      this.trailB.add(p.x, p.y, 0, p.r, p.r, C.cyan, 0.05 + 0.11 * life);
    }

    // 地雷
    for (const m of g.mines) {
      const armed = m.arm <= g.t;
      const blink = armed && Math.sin(g.t * 10 + m.x) > 0.6 ? 1 : 0.6;
      this.mineB.add(m.x, m.y, g.t, 7, 7, this.weaponColors.mine, blink);
    }

    // 數據點
    for (const gm of g.gems) {
      const col = gm.v >= 25 ? C.gem25 : gm.v >= 5 ? C.gem5 : C.gem1;
      const s = gm.v >= 25 ? 8 : gm.v >= 5 ? 6 : 4.5;
      this.gemB.add(gm.x, gm.y, 0, s, s * 1.3, col);
      this.haloB.add(gm.x, gm.y, 0, s * 2.2, s * 2.2, col, 0.5);
    }

    // 臨時道具：醫療噴霧（白十字）、加密資料箱（金色方塊）
    for (const it of g.items) {
      const bob = 1 + Math.sin(g.t * 5 + it.x) * 0.12;
      if (it.kind === 'medkit') {
        this.itemB.add(it.x, it.y, 0, 9 * bob, 3 * bob, C.white);
        this.itemB.add(it.x, it.y, 0, 3 * bob, 9 * bob, C.white);
        this.haloB.add(it.x, it.y, 0, 30, 30, C.heal, 0.7);
      } else {
        this.itemB.add(it.x, it.y, g.t * 1.5, 9 * bob, 9 * bob, C.gold);
        this.itemB.add(it.x, it.y, g.t * 1.5, 5 * bob, 5 * bob, C.dark);
        this.haloB.add(it.x, it.y, 0, 44, 44, C.gold, 0.8);
      }
    }

    // 敵人
    for (const e of g.enemies) {
      if (!e.alive) continue;
      const base = this.enemyColors[e.type];
      let col = base, kk = 1;
      if (e.flash > 0) col = C.white;
      if (e.type === 'bomber' && e.state === 1 && Math.sin(g.t * 40) > 0) col = C.white;
      if (e.stun > 0) kk = 0.55;
      let shape = 'tri', sx = e.r, sy = e.r, rot = e.face;
      if (e.type === 'drone') { shape = 'quad'; sx = sy = e.r * 0.8; rot = g.t * 6; }
      else if (e.type === 'dog') { shape = 'quad'; sx = e.r * 1.3; sy = e.r * 0.5; }
      else if (e.type === 'bomber') { shape = 'circle'; }
      if (e.elite) {
        this.enemyOuter[shape].add(e.x, e.y, rot, sx * 1.22, sy * 1.22, C.gold, kk);
        this.haloB.add(e.x, e.y, 0, e.r * 3, e.r * 3, C.gold, 0.35);
      }
      this.enemyOuter[shape].add(e.x, e.y, rot, sx, sy, col, kk);
      this.enemyInner[shape].add(e.x, e.y, rot, sx * 0.62, sy * 0.62, C.dark);
    }

    // 投射物
    for (const b of g.bullets) {
      const col = FX_COLORS[b.kind];
      const a = Math.atan2(b.vy, b.vx);
      if (b.kind === 'rail') {
        this.beamB.add(b.x, b.y, a + Math.PI, 70, b.r, col, 1);
        this.beamB.add(b.x, b.y, a + Math.PI, 70, b.r * 0.35, C.white, 1);
      } else if (b.kind === 'missile') {
        this.bulletB.add(b.x, b.y, a, 6, 3, col);
        this.haloB.add(b.x, b.y, 0, 14, 14, col, 0.6);
      } else {
        this.bulletB.add(b.x, b.y, a, 4, 2, col);
        this.haloB.add(b.x, b.y, 0, 9, 9, col, 0.5);
      }
    }

    // 持續光束（鐳射）
    for (const bm of g.beams) {
      const col = FX_COLORS[bm.color];
      const fl = 0.8 + Math.random() * 0.2;
      this.beamB.beam(bm.x1, bm.y1, bm.x2, bm.y2, bm.w * 2.2, col, 0.45 * fl);
      this.beamB.beam(bm.x1, bm.y1, bm.x2, bm.y2, bm.w * 0.5, C.white, fl);
    }

    // 短暫特效
    for (let i = this.fxBeams.length - 1; i >= 0; i--) {
      const f = this.fxBeams[i];
      f.age += dt;
      if (f.age >= f.life) { this.fxBeams.splice(i, 1); continue; }
      const l = 1 - f.age / f.life;
      this.beamB.beam(f.x1, f.y1, f.x2, f.y2, f.w * 2.5, f.col, 0.5 * l);
      this.beamB.beam(f.x1, f.y1, f.x2, f.y2, f.w * 0.7, C.white, l);
    }
    for (let i = this.fxRings.length - 1; i >= 0; i--) {
      const f = this.fxRings[i];
      f.age += dt;
      if (f.age >= f.life) { this.fxRings.splice(i, 1); continue; }
      if (f.age < 0) continue;
      const t = f.age / f.life, r = f.r0 + (f.r1 - f.r0) * (1 - (1 - t) * (1 - t));
      this.ringB.add(f.x, f.y, 0, r, r, f.col, 1 - t);
    }

    // 重力井：向內收縮的圓環 + 中心光暈
    const wc = this.weaponColors.well;
    for (const wl of g.wells) {
      const life = Math.min(1, (wl.die - g.t) / 0.3, (g.t - wl.born) / 0.2);
      for (let i = 0; i < 3; i++) {
        const ph = ((g.t * 1.4 + i / 3) % 1);
        this.ringB.add(wl.x, wl.y, 0, wl.r * (1 - ph), wl.r * (1 - ph), wc, 0.7 * ph * life);
      }
      this.ringB.add(wl.x, wl.y, 0, wl.r, wl.r, wc, 0.5 * life);
      this.haloB.add(wl.x, wl.y, 0, wl.r * 0.9, wl.r * 0.9, wc, 0.35 * life);
    }
    // 奈米蟲群：幾團晃動的綠色光霧
    const nc = this.weaponColors.nano;
    for (let ci = 0; ci < g.clouds.length; ci++) {
      const c = g.clouds[ci];
      const life = Math.min(1, (c.die - g.t) / 0.5, (g.t - c.born) / 0.2);
      for (let i = 0; i < 5; i++) {
        const a = g.t * (1.5 + i * 0.3) + i * 1.3 + ci;
        this.haloB.add(c.x + Math.cos(a) * c.r * 0.45, c.y + Math.sin(a * 1.3) * c.r * 0.45, 0, c.r * 0.9, c.r * 0.9, nc, 0.22 * life);
      }
      this.ringB.add(c.x, c.y, 0, c.r, c.r, nc, 0.25 * life);
    }

    for (let i = this.haloFx.length - 1; i >= 0; i--) {
      const f = this.haloFx[i];
      f.age += dt;
      if (f.age >= f.life) { this.haloFx.splice(i, 1); continue; }
      const r = f.r || 30;
      this.haloB.add(f.x, f.y, 0, r, r, f.col, 0.9 * (1 - f.age / f.life));
    }

    // 無人機
    for (const d of g.drones) {
      this.droneB.add(d.x, d.y, g.t * 4, 6, 6, this.weaponColors.drone);
      this.haloB.add(d.x, d.y, 0, 16, 16, this.weaponColors.drone, 0.5);
    }

    // 殘影和玩家
    for (const gh of g.ghosts) this.playerB.add(gh.x, gh.y, P.face, 13, 13, C.cyan, 0.45);
    const blink = P.iframe > 0 && Math.sin(g.t * 50) > 0 ? 0.35 : 1;
    const ps = 13 * (g.evo >= 1 ? 1.15 : 1);
    this.playerB.add(P.x, P.y, P.face, ps, ps, C.player, blink);
    this.haloB.add(P.x, P.y, 0, 46, 46, C.cyan, 0.35 + P.stacks * 0.05);

    for (const b of [this.trailB, this.mineB, this.gemB, this.itemB, this.bulletB, this.beamB, this.ringB, this.droneB, this.haloB, this.playerB]) b.end();
    for (const k2 in this.enemyOuter) { this.enemyOuter[k2].end(); this.enemyInner[k2].end(); }

    this.renderer.render(this.scene, this.camera);
    this.drawNumbers(dt, cx, cy);
  }

  drawNumbers(dt, cx, cy) {
    const x = this.nctx, W = this.W, H = this.H;
    x.clearRect(0, 0, W, H);
    if (this.hurtFlash > 0) {
      this.hurtFlash -= dt;
      x.fillStyle = `rgba(255,30,80,${Math.max(0, this.hurtFlash) * 0.8})`;
      x.fillRect(0, 0, W, H);
    }
    x.font = '700 13px system-ui, sans-serif';
    x.textAlign = 'center';
    x.lineWidth = 3;
    x.strokeStyle = 'rgba(11,6,20,0.85)';
    const sx = W / this.vw, sy = H / this.vh;
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i];
      n.age += dt;
      if (n.age > 0.6) { this.numbers.splice(i, 1); continue; }
      const px = (n.x + n.dx * n.age - cx) * sx + W / 2;
      const py = H / 2 - (n.y + n.age * 40 - cy) * sy;
      x.globalAlpha = 1 - Math.max(0, n.age - 0.35) / 0.25;
      x.strokeText(n.v, px, py);
      x.fillStyle = n.col || '#fff';
      x.fillText(n.v, px, py);
    }
    x.globalAlpha = 1;
  }
}
