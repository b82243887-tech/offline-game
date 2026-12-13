// 入口：固定 60Hz 邏輯更新 + 每幀畫面。
import './style.css';
import { Game } from './logic/game.js';
import { TICK } from './logic/config.js';
import { View } from './render/view.js';
import { Hud } from './ui/hud.js';
import { Input } from './input.js';
import { loadSave, saveSave } from './save.js';

const app = document.getElementById('app');
const view = new View(app);
const input = new Input(app);
const game = new Game();
let save = loadSave();
let mode = 'title'; // title | run
let speed = 1;
const debugOn = new URLSearchParams(location.search).has('debug');

const hud = new Hud(document.body, {
  onStart: startRun,
  onRestart: startRun,
  onChoose: (i) => { game.choose(i); afterChoice(); },
  onReroll: () => { game.reroll(); hud.showLevelUp(game); },
});

function applyView() {
  const v = view.resize();
  game.setView(v.w, v.h);
}
applyView();
window.addEventListener('resize', applyView);

function startRun() {
  game.reset();
  input.reset();
  view.numbers.length = 0;
  hud.hideOverlay();
  mode = 'run';
  shownState = 'play';
}

let shownState = 'play';
function afterChoice() {
  if (game.state === 'levelup') hud.showLevelUp(game);
  else { hud.hideOverlay(); shownState = 'play'; input.reset(); }
}

function onStateChange() {
  if (game.state === shownState) return;
  shownState = game.state;
  if (game.state === 'levelup') { input.reset(); hud.showLevelUp(game); }
  else if (game.state === 'dead' || game.state === 'won') {
    const gained = game.result.shards;
    save.shards += gained;
    save.runs.push({ at: new Date().toISOString(), ...game.result, picks: undefined });
    if (save.runs.length > 50) save.runs.shift();
    saveSave(save);
    hud.showResult(game, save, gained);
  }
}

// 除錯：?debug 開啟。L 升級、G 無敵、T 切換 4 倍速、K 時間 +60 秒
if (debugOn) {
  window.addEventListener('keydown', (e) => {
    if (mode !== 'run') return;
    if (e.code === 'KeyL') game.addXp(game.xpNeed - game.xp);
    if (e.code === 'KeyG') game.god = !game.god;
    if (e.code === 'KeyT') speed = speed === 1 ? 4 : 1;
    if (e.code === 'KeyK') game.t += 60;
  });
}
document.addEventListener('visibilitychange', () => { last = performance.now(); });

let last = performance.now(), acc = 0, fpsT = 0, fpsN = 0, fps = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (mode === 'run') {
    if (game.state === 'play') {
      game.input = input.read();
      let scale = speed;
      if (game.slowmo > 0) scale *= 0.25;
      acc += dt * scale;
      let steps = 0;
      while (acc >= TICK && steps < 8 * speed && game.state === 'play') { game.step(TICK); acc -= TICK; steps++; }
      if (steps >= 8 * speed) acc = 0;
    } else acc = 0;
    for (const ev of game.events) {
      if (ev.type === 'warn') hud.warn(ev.text);
      if (ev.type === 'evolve') hud.warn(`義體進化：${ev.name}`);
    }
    view.render(game, dt);
    game.events.length = 0;
    hud.update(game, save);
    onStateChange();
  } else {
    view.render(game, dt);
    game.events.length = 0;
  }
  fpsN++; fpsT += dt;
  if (fpsT >= 0.5) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
  if (debugOn) hud.debug(`fps ${fps}｜敵 ${game.enemyCount}｜彈 ${game.bullets.length}｜點 ${game.gems.length}｜火痕 ${game.trail.length - game.trailHead}${game.god ? '｜無敵' : ''}${speed > 1 ? '｜×' + speed : ''}`);
  requestAnimationFrame(frame);
}

hud.showTitle(save);
requestAnimationFrame(frame);

// 測試用
window.__game = game;
window.__api = { startRun, setSpeed: (s) => { speed = s; }, get fps() { return fps; } };
