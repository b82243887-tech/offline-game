// HTML 介面：上方資訊、生命、經驗條、欄位、升級卡片、開始和結算畫面
import { WEAPONS, MODULES, SLOTS, CHARACTER } from '../logic/config.js';
import { describeOption } from '../logic/upgrades.js';

const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const fmtTime = (t) => {
  const s = Math.max(0, Math.floor(t));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export class Hud {
  constructor(root, handlers) {
    this.h = handlers;
    root.insertAdjacentHTML('beforeend', `
      <div id="hud" class="hidden">
        <div class="top">
          <div class="stat"><span class="lbl">擊倒</span><b id="h-kills">0</b></div>
          <div id="h-time">00:00</div>
          <div class="stat right"><span class="lbl">碎片</span><b id="h-shards">0</b></div>
        </div>
        <div class="hpbar"><i id="h-hp"></i><span id="h-hptxt"></span></div>
        <div id="h-momentum"></div>
        <div id="h-warn"></div>
        <div class="bottom">
          <div class="slots" id="h-weapons"></div>
          <div class="slots" id="h-modules"></div>
          <div class="xprow"><b id="h-lv">Lv1</b><div class="xpbar"><i id="h-xp"></i></div></div>
        </div>
      </div>
      <div id="overlay"></div>
      <div id="debug" class="hidden"></div>
    `);
    this.el = (id) => document.getElementById(id);
    this.hud = this.el('hud');
    this.overlay = this.el('overlay');
    this.debugEl = this.el('debug');
    this.lastKey = '';
    this.warnT = 0;
  }

  showTitle(save) {
    this.hud.classList.add('hidden');
    this.overlay.innerHTML = `
      <div class="panel title">
        <div class="logo">斷線者<small>OFFLINE</small></div>
        <p class="sub">新港城 2087｜天啟更新之夜</p>
        <div class="howto">
          <div><b>拖動</b>手指（或 WASD／方向鍵）移動</div>
          <div>你走過的路會留下<b>電漿火痕</b>，敵人踩上去就受傷</div>
          <div>升級時選<b>新武器</b>，它們會自動攻擊</div>
          <div>持續移動會疊「慣性加速」，越走越快越痛</div>
        </div>
        <p class="sub">角色：${CHARACTER.name}｜晶片碎片：${save.shards}</p>
        <button class="btn primary" id="btn-start">開始</button>
        <p class="ver">原型 v0.1 · 核心循環</p>
      </div>`;
    this.overlay.className = 'show';
    this.el('btn-start').onclick = () => this.h.onStart();
  }

  hideOverlay() {
    this.overlay.className = '';
    this.overlay.innerHTML = '';
    this.lastKey = '';
  }

  showLevelUp(g) {
    this.hud.classList.remove('hidden');
    const cards = g.offer.map((o, i) => {
      const d = describeOption(o);
      return `<button class="card" data-i="${i}" style="--c:${hex(d.color)}">
        <span class="tag">${d.tag}</span><span class="name">${d.title}</span><span class="desc">${d.text}</span></button>`;
    }).join('');
    this.overlay.innerHTML = `
      <div class="panel levelup">
        <div class="lvtitle">升級！<span>Lv${g.level - g.pendingLevels + 1}</span></div>
        <div class="cards">${cards}</div>
        <button class="btn" id="btn-reroll" ${g.rerolls > 0 ? '' : 'disabled'}>重抽（剩 ${g.rerolls} 次）</button>
      </div>`;
    this.overlay.className = 'show dim';
    this.overlay.querySelectorAll('.card').forEach((b) => {
      b.onclick = () => this.h.onChoose(+b.dataset.i);
    });
    this.el('btn-reroll').onclick = () => this.h.onReroll();
  }

  showResult(g, save, gained) {
    const r = g.result;
    this.overlay.innerHTML = `
      <div class="panel result">
        <div class="lvtitle">${g.state === 'won' ? '撐過 15 分鐘' : '斷線'}</div>
        <div class="rows">
          <div><span>存活時間</span><b>${fmtTime(r.time)}</b></div>
          <div><span>擊倒數</span><b>${r.kills}</b></div>
          <div><span>最高等級</span><b>Lv${r.level}</b></div>
          ${r.cause ? `<div><span>死因</span><b>${r.cause}</b></div>` : ''}
          <div><span>武器</span><b>${g.weapons.map((w) => `${WEAPONS[w.id].short} ${w.lv}`).join('、')}</b></div>
          <div class="gold"><span>獲得碎片</span><b>+${gained}（共 ${save.shards}）</b></div>
        </div>
        <button class="btn primary" id="btn-again">再來一局</button>
        <button class="btn" id="btn-copy">複製本局數據</button>
      </div>`;
    this.overlay.className = 'show dim';
    this.el('btn-again').onclick = () => this.h.onRestart();
    this.el('btn-copy').onclick = async () => {
      const txt = JSON.stringify(r);
      try { await navigator.clipboard.writeText(txt); this.el('btn-copy').textContent = '已複製'; }
      catch { window.prompt('複製以下數據：', txt); }
    };
  }

  warn(text) {
    const w = this.el('h-warn');
    w.textContent = text;
    w.classList.remove('on'); void w.offsetWidth; w.classList.add('on');
  }

  update(g, save) {
    this.hud.classList.remove('hidden');
    const P = g.player;
    this.el('h-time').textContent = fmtTime(g.t);
    this.el('h-kills').textContent = g.kills;
    this.el('h-shards').textContent = save.shards + g.runShards;
    this.el('h-hp').style.width = `${(P.hp / P.maxHp) * 100}%`;
    this.el('h-hptxt').textContent = `${Math.ceil(P.hp)} / ${Math.round(P.maxHp)}`;
    this.el('h-xp').style.width = `${Math.min(100, (g.xp / g.xpNeed) * 100)}%`;
    this.el('h-lv').textContent = `Lv${g.level}`;
    const m = this.el('h-momentum');
    m.textContent = P.stacks > 0 ? `慣性 ×${P.stacks}` : '';

    const key = g.weapons.map((w) => w.id + w.lv).join() + '|' + g.moduleOrder.map((id) => id + g.modules[id]).join() + g.evo;
    if (key !== this.lastKey) {
      this.lastKey = key;
      const slot = (name, lv, color) => `<div class="slot" style="--c:${hex(color)}"><span>${name}</span><i>${lv}</i></div>`;
      const ws = g.weapons.map((w) => slot(WEAPONS[w.id].short, w.lv, WEAPONS[w.id].color));
      while (ws.length < SLOTS.weapons) ws.push('<div class="slot empty"></div>');
      const ms = g.moduleOrder.map((id) => slot(MODULES[id].short, g.modules[id], MODULES[id].color));
      while (ms.length < SLOTS.modules) ms.push('<div class="slot empty"></div>');
      this.el('h-weapons').innerHTML = ws.join('');
      this.el('h-modules').innerHTML = ms.join('');
    }
  }

  debug(text) {
    this.debugEl.classList.remove('hidden');
    this.debugEl.textContent = text;
  }
}
