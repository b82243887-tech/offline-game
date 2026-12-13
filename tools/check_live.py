"""檢查線上版：開頁、按開始、玩幾秒、截圖。用法：python tools/check_live.py [網址]"""
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'https://b82243887-tech.github.io/offline-game/'
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 390, 'height': 844})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(2500)
    pg.click('#btn-start')
    pg.keyboard.down('KeyD'); pg.wait_for_timeout(3000); pg.keyboard.up('KeyD')
    print('t =', round(pg.evaluate('window.__game.t'), 1), 'enemies =', pg.evaluate('window.__game.enemyCount'), 'errors:', errs)
    pg.screenshot(path='tools/shot-live.png'); b.close()
