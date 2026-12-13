"""自動試玩：開 Vite、按開始，用機器人輸入快速模擬一局，期間截圖並檢查錯誤。
用法（PowerShell，先按 CLAUDE.md 設定 PYTHONPATH 等環境變數）：
    python tools/play.py [模擬秒數] [god]
"""
import subprocess, time, sys, json
from playwright.sync_api import sync_playwright

SECONDS = int(sys.argv[1]) if len(sys.argv) > 1 else 300
GOD = len(sys.argv) > 2 and sys.argv[2] == 'god'
GIVE = sys.argv[3].split(',') if len(sys.argv) > 3 else []  # 開局直接給的武器，例如 well,nano

# 在頁面裡直接推進邏輯：機器人繞圈走、遇到升級選第 1 張卡
SIM = """
([secs, god, give]) => {
  const g = window.__game;
  g.god = god;
  for (const id of give) if (!g.weaponMap[id]) g.addWeapon(id);
  const out = [];
  const end = g.t + secs;
  let maxEnemies = 0, steps = 0;
  const t0 = performance.now();
  while (g.t < end && (g.state === 'play' || g.state === 'levelup')) {
    if (g.state === 'levelup') { g.choose(0); continue; }
    // 繞大圈，偶爾換方向，避開最近的敵人
    const a = g.t * 0.9 + Math.sin(g.t * 0.13) * 2;
    let ix = Math.cos(a), iy = Math.sin(a);
    const e = g.nearest(g.player.x, g.player.y, 70, null);
    if (e) { const dx = g.player.x - e.x, dy = g.player.y - e.y, L = Math.hypot(dx, dy) || 1; ix += dx / L * 1.5; iy += dy / L * 1.5; }
    g.input = { x: ix, y: iy };
    g.step(1 / 60);
    g.events.length = 0;
    steps++;
    if (g.enemyCount > maxEnemies) maxEnemies = g.enemyCount;
    if (steps % 3600 === 0) out.push({ t: Math.round(g.t), lv: g.level, hp: Math.round(g.player.hp), kills: g.kills, enemies: g.enemyCount });
  }
  const ms = performance.now() - t0;
  return { state: g.state, t: Math.round(g.t), lv: g.level, kills: g.kills, maxEnemies, evo: g.evo,
    msPerStep: +(ms / steps).toFixed(3), log: out, result: g.result,
    chests: g.picks.filter(p => p.kind === 'chest').length, items: g.items.map(i => i.kind),
    weapons: g.weapons.map(w => w.id + ':' + w.lv), modules: g.moduleOrder.map(id => id + ':' + g.modules[id]) };
}
"""

srv = subprocess.Popen('npx vite --port 5199 --strictPort', shell=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
try:
    time.sleep(4)
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = b.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        pg.goto('http://localhost:5199/?debug')
        pg.wait_for_timeout(1500)
        pg.screenshot(path='tools/shot-title.png')
        pg.click('#btn-start')
        # 真實輸入：按住 D 鍵走 2 秒，確認鍵盤移動有效
        pg.keyboard.down('KeyD'); pg.wait_for_timeout(2000); pg.keyboard.up('KeyD')
        x = pg.evaluate('window.__game.player.x')
        print('keyboard move x =', round(x, 1))
        pg.screenshot(path='tools/shot-start.png')
        r = pg.evaluate(SIM, [SECONDS, GOD, GIVE])
        print(json.dumps({k: v for k, v in r.items() if k != 'result'}, ensure_ascii=False, indent=1))
        if r['result']:
            print('result:', json.dumps(r['result'], ensure_ascii=False))
        pg.wait_for_timeout(800)
        pg.screenshot(path='tools/shot-sim.png')
        if r['state'] == 'play':
            # 停在戰鬥中：讓畫面跑一下，再截一張
            pg.wait_for_timeout(1500)
            print('fps (swiftshader):', pg.evaluate('window.__api.fps'))
            pg.screenshot(path='tools/shot-combat.png')
        print('errors:', errs)
        b.close()
finally:
    subprocess.run(f'taskkill /F /T /PID {srv.pid}', shell=True, capture_output=True)
