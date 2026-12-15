# STAGING E2E: app (staging config) -> simulated staging backend. Device clock (browser) and server clock are set independently.
# Any request to script.google.com is aborted and counted: must stay 0.
import json, sys, threading, http.server, socketserver, functools, datetime, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright

REPO = sys.argv[1]
BASE = sys.argv[2] if len(sys.argv) > 2 else 'http://127.0.0.1:8766/'
STG = 'http://127.0.0.1:8787'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.TCPServer.allow_reuse_address = True
if BASE.startswith('http://127.0.0.1:8766'):
    srv = socketserver.TCPServer(('127.0.0.1', 8766), functools.partial(Q, directory=REPO))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
node = subprocess.Popen(['node', 'staging/server.js', '8787'], cwd=REPO)
time.sleep(1.2)

def api(path, method='GET'):
    r = urllib.request.Request(STG + path, method=method, data=b'' if method == 'POST' else None)
    return json.loads(urllib.request.urlopen(r).read())
def server_clock(hh, mm, ss=0):
    api('/__staging/clock?at=' + datetime.datetime(2026, 12, 15, hh, mm, ss, tzinfo=datetime.timezone(datetime.timedelta(hours=7))).astimezone(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'POST')
def queue(): return api('/__staging/queue')

res = []
def check(name, cond, extra=''):
    res.append((name, bool(cond))); print(('PASS ' if cond else 'FAIL ') + name + (' ' + str(extra) if extra else ''), flush=True)
def bkk(h, m, s=0): return datetime.datetime(2026, 12, 15, h, m, s, tzinfo=datetime.timezone(datetime.timedelta(hours=7)))

google_hits = []
def open_page(p, keep, device_at, config_patch=None, whoami_override=None):
    br = p.chromium.launch(channel='chrome')
    ctx = br.new_context(viewport={'width': 420, 'height': 900}, locale='th-TH', timezone_id='Asia/Bangkok')
    def block_google(route):
        google_hits.append(route.request.url); route.abort()
    ctx.route('**/script.google.com/**', block_google)
    ctx.route('**/script.googleusercontent.com/**', block_google)
    ctx.route('**/docs.google.com/**', lambda r: r.abort())
    if config_patch:
        def cfg(route):
            body = route.fetch().text()
            route.fulfill(status=200, content_type='application/javascript', body=body + '\n' + config_patch)
        ctx.route('**/js/config.js*', cfg)
    if whoami_override:
        def who(route):
            if 'action=whoami' in route.request.url: route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=whoami_override)
            else: route.continue_()
        ctx.route(STG + '/**', who)
    pg = ctx.new_page()
    pg.clock.install(time=device_at)
    pg.goto(BASE, wait_until='domcontentloaded')
    for _ in range(40):
        if pg.locator('#items [data-action=open]').count() > 150: break
        pg.clock.run_for(500); pg.wait_for_timeout(150)
    keep.append(br); return pg

def add(pg, iid):
    pg.evaluate("(id)=>{const e=document.createElement('span');e.dataset.action='quick-add';e.dataset.id=id;document.body.appendChild(e);e.click();e.remove()}", iid)
def to_checkout(pg):
    pg.click('#bar-go'); pg.wait_for_selector('#checkout:not([hidden]) [data-action=place]')
    pg.click('[data-action=pay][data-v=store]'); pg.fill('#room', 'TEST-0000'); pg.fill('#phone', '0000000000')
def settle(pg, ms=2500):
    for _ in range(ms // 250): pg.clock.run_for(250); pg.wait_for_timeout(100)

try:
  with sync_playwright() as p:
    keep = []
    pg = open_page(p, keep, bkk(20, 30))
    info = pg.evaluate("""async () => { const d = (await (await fetch('data/menuData.json')).json()).items; const o = {};
      for (const i of d) { const st = Menu.stationOf(i); const req = (Menu.modifiersFor(i)||[]).some(g => g.required);
        if (req) continue; if (st === 'PIZZA' && !o.pizza) o.pizza = i.id; if (st === 'KITCHEN' && !o.kitchen) o.kitchen = i.id; if (st === 'BAR' && !o.bar) o.bar = i.id; } return o; }""")
    PZ, KT, BR = info['pizza'], info['kitchen'], info['bar']
    check('staging banner visible on app', pg.evaluate("!!document.getElementById('stagingbar')"), pg.locator('#stagingbar').count())
    for b in keep: b.close()
    keep.clear()

    # --- A: server 21:00, device clock SLOW (20:30). Server must be the authority.
    api('/__staging/reset', 'POST'); server_clock(21, 0, 0)
    pg = open_page(p, keep, bkk(20, 30))
    add(pg, PZ); add(pg, KT); add(pg, BR); to_checkout(pg)
    check('A device (20:30) shows place enabled (device thinks pizza open)', not pg.locator('[data-action=place]').is_disabled())
    pg.click('[data-action=place]'); settle(pg)
    q = queue()
    check('A server rejected: 0 sheet rows, 0 queue orders', q['rows'] == 0 and len(q['orders']) == 0, q['rows'])
    check('A UI shows closed pizza line + remove button', pg.locator('.co-closed-items').count() == 1 and pg.locator('.line-closed').count() == 1)
    check('A place disabled until removed', pg.locator('[data-action=place]').is_disabled())
    pg.click('[data-action=remove-closed]'); pg.wait_for_function("document.querySelectorAll('.co-closed-items').length===0")
    check('A after remove: 2 lines left', pg.locator('#checkout .line').count() == 2)
    pg.fill('#room', 'TEST-0000'); pg.fill('#phone', '0000000000')
    pg.dblclick('[data-action=place]'); settle(pg, 3000)
    q = queue()
    check('A remaining items accepted, double click = exactly 1 queue order', len(q['orders']) == 1, len(q['orders']))
    if q['orders']:
        names = ' '.join(i['name'] for i in q['orders'][0]['items'])
        check('A queue read-back has kitchen+bar lines and no pizza', len(q['orders'][0]['items']) == 2 and 'Pizza' not in names, names[:120])
        check('A queue rows = 2 (no duplicates)', q['rows'] == 2, q['rows'])
    for b in keep: b.close()
    keep.clear()

    # --- B: server 21:30, device slow → whole shop closed message, nothing written
    api('/__staging/reset', 'POST'); server_clock(21, 30, 0)
    pg = open_page(p, keep, bkk(20, 30))
    add(pg, KT); to_checkout(pg); pg.click('[data-action=place]'); settle(pg)
    check('B server 21:30: rejected, 0 rows', queue()['rows'] == 0)
    check('B UI shows closed message', 'closed' in pg.locator('#checkout').inner_text().lower() or 'ปิด' in pg.locator('#checkout').inner_text() or 'นอกเวลา' in pg.locator('#checkout').inner_text())
    for b in keep: b.close()
    keep.clear()

    # --- C: server 20:59, device FAST (21:40) → device blocks before sending (conservative); no order
    api('/__staging/reset', 'POST'); server_clock(20, 59, 0)
    pg = open_page(p, keep, bkk(21, 40))
    check('C device-fast: no add buttons (device refuses)', pg.locator('[data-action=quick-add]').count() == 0)
    check('C nothing reached server', queue()['rows'] == 0)
    for b in keep: b.close()
    keep.clear()

    # --- D: server 20:59 and device 20:59: pizza order accepted end to end
    api('/__staging/reset', 'POST'); server_clock(20, 59, 0)
    pg = open_page(p, keep, bkk(20, 59, 0))
    add(pg, PZ); add(pg, KT); to_checkout(pg); pg.click('[data-action=place]'); settle(pg)
    q = queue()
    check('D 20:59 pizza+kitchen accepted', len(q['orders']) == 1 and q['rows'] == 2, q['rows'])
    for b in keep: b.close()
    keep.clear()

    # --- E: guard — config pointing to the production Apps Script host
    api('/__staging/reset', 'POST'); server_clock(20, 30, 0)
    prod = "window.CONFIG.appsScriptUrl='https://script.google.com/macros/s/PRODUCTION_PLACEHOLDER/exec';"
    pg = open_page(p, keep, bkk(20, 30), config_patch=prod)
    add(pg, KT); to_checkout(pg); pg.click('[data-action=place]'); settle(pg)
    check('E guard blocks production URL: UI says staging guard', 'STAGING GUARD' in pg.locator('#checkout').inner_text())
    check('E no order/POST went to any Google host (only an aborted read-only images GET to the placeholder URL)', all('action=images' in u for u in google_hits), google_hits)
    check('E staging queue untouched', queue()['rows'] == 0)
    for b in keep: b.close()
    keep.clear()

    # --- F: guard — allow-listed URL but endpoint does not identify as staging
    pg = open_page(p, keep, bkk(20, 30), whoami_override='{"status":"error","message":"unknown action"}')
    add(pg, KT); to_checkout(pg); pg.click('[data-action=place]'); settle(pg)
    check('F non-staging endpoint refused', 'STAGING GUARD' in pg.locator('#checkout').inner_text() and queue()['rows'] == 0)
    for b in keep: b.close()
    keep.clear()

    check('no request to the REAL production Apps Script id in whole run', not any('AKfycbwXXEVJ' in u for u in google_hits), google_hits)
finally:
    node.terminate()
fails = [n for n, ok in res if not ok]
print(f'\nSTAGING E2E: {len(res)-len(fails)}/{len(res)} passed'); print('FAILED:', fails) if fails else None
sys.exit(1 if fails else 0)
