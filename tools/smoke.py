import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv = subprocess.Popen('npx vite --port 5199 --strictPort', shell=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
try:
    time.sleep(4)
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = b.new_page(viewport={'width':390,'height':844})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:5199/'); pg.wait_for_timeout(2000)
        print('game loaded:', pg.evaluate('typeof window.__game'), 'errors:', errs)
        pg.screenshot(path='tools/smoke.png'); b.close()
finally:
    subprocess.run(f'taskkill /F /T /PID {srv.pid}', shell=True, capture_output=True)
