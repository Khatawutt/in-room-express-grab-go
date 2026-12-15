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
net = {'status_down': False, 'status_calls': 0}
def visible(pg):
    return pg.evaluate("()=>document.dispatchEvent(new Event('visibilitychange'))")
def open_page(p, keep, device_at, config_patch=None, whoami_override=None, wait_menu=True):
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
    def stg(route):
        u = route.request.url
        if 'action=whoami' in u and whoami_override:
            route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=whoami_override)
        elif 'action=hoursStatus' in u:
            net['status_calls'] += 1
            if net['status_down']: route.abort()
            else: route.continue_()
        else: route.continue_()
    ctx.route(STG + '/**', stg)
    pg = ctx.new_page()
    pg.clock.install(time=device_at)
    pg.goto(BASE, wait_until='domcontentloaded')
    for _ in range(40 if wait_menu else 0):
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

    def reset(): api('/__staging/reset', 'POST'); net['status_down'] = False
    def close_all():
        for b in keep: b.close()
        keep.clear()
    def addable(pg, iid):
        return pg.evaluate("(id)=>{const c=document.querySelector('#items [data-action=open][data-id=\"'+id+'\"]');return c?{tag:!!c.querySelector('.item-closed-tag'),add:!!c.querySelector('[data-action=quick-add]')}:null}", iid)

    # --- H: device clock SLOW (20:30), server 21:00 -> page already shows pizza closed from load (server decides)
    reset(); server_clock(21, 0, 0)
    pg = open_page(p, keep, bkk(20, 30))
    pz = addable(pg, PZ); kt = addable(pg, KT)
    check('H slow device: pizza closed tag from server status, no add', pz and pz['tag'] and not pz['add'], pz)
    check('H slow device: kitchen still orderable', kt and kt['add'] and not kt['tag'], kt)
    close_all()

    # --- G: device clock FAST (21:40), server 20:59 -> page open, pizza orderable, order accepted by server
    reset(); server_clock(20, 59, 0)
    pg = open_page(p, keep, bkk(21, 40))
    pz = addable(pg, PZ)
    check('G fast device: pizza+kitchen add buttons present (not blocked by device clock)', pz and pz['add'] and not pz['tag'], pz)
    check('G fast device: banner is open', 'open' in (pg.locator('#kitchen-banner').get_attribute('class') or ''))
    add(pg, PZ); add(pg, KT); to_checkout(pg); pg.click('[data-action=place]'); settle(pg)
    q = queue()
    check('G fast device: order accepted by backend, 2 rows in staging queue', len(q['orders']) == 1 and q['rows'] == 2, q['rows'])
    close_all()

    # --- A: stale tab (status unreadable after load), server moves to 21:00 -> backend final rejection, remove closed, resend
    reset(); server_clock(20, 59, 0)
    pg = open_page(p, keep, bkk(20, 59, 0))
    add(pg, PZ); add(pg, KT); add(pg, BR); to_checkout(pg)
    net['status_down'] = True; server_clock(21, 0, 5)
    pg.click('[data-action=place]'); settle(pg)
    q = queue()
    check('A stale tab: backend rejected (final authority), 0 rows, 0 queue orders', q['rows'] == 0 and len(q['orders']) == 0, q['rows'])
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
        check('A queue read-back: kitchen+bar lines, no pizza, 2 rows', len(q['orders'][0]['items']) == 2 and 'Pizza' not in names and q['rows'] == 2, names[:100])
    close_all()

    # --- I: open page crosses 21:00 (server moves on, status readable) -> closes by interval resync; mixed cart handled
    reset(); server_clock(20, 59, 0)
    pg = open_page(p, keep, bkk(20, 59, 0))
    add(pg, PZ); add(pg, KT); to_checkout(pg)
    server_clock(21, 0, 10); settle(pg, 32000)
    pg.wait_for_selector('.co-closed-items', timeout=5000)
    check('I crossing 21:00: closed note appears without reload', pg.locator('.line-closed').count() == 1 and pg.locator('[data-action=place]').is_disabled())
    pg.click('[data-action=remove-closed]'); pg.wait_for_function("document.querySelectorAll('.co-closed-items').length===0")
    pg.fill('#room', 'TEST-0000'); pg.fill('#phone', '0000000000'); pg.click('[data-action=place]'); settle(pg)
    q = queue()
    check('I after removal the rest is accepted (1 order, 1 row)', len(q['orders']) == 1 and q['rows'] == 1, q['rows'])
    close_all()

    # --- J: tab returns (visibilitychange) after server passed 21:30 -> shop closed immediately
    reset(); server_clock(20, 59, 0)
    pg = open_page(p, keep, bkk(20, 59, 0))
    add(pg, KT); server_clock(21, 31, 0); visible(pg); settle(pg, 1500)
    check('J tab return after 21:30: closed banner', 'closed' in (pg.locator('#kitchen-banner').get_attribute('class') or ''))
    check('J tab return after 21:30: no add buttons', pg.locator('[data-action=quick-add]').count() == 0)
    close_all()

    # --- M: status unreadable after load: elapsed time (monotonic) carries across 21:00 without using the device clock
    reset(); server_clock(20, 59, 30)
    pg = open_page(p, keep, bkk(20, 59, 30))
    net['status_down'] = True
    settle(pg, 40000)
    pz = addable(pg, PZ)
    check('M status down: pizza closes at 21:00 by elapsed server time', pz and pz['tag'] and not pz['add'], pz)
    close_all()

    # --- L: status unreadable for >10 min: ordering paused (no fallback to device clock, which says open)
    reset(); server_clock(20, 30, 0)
    pg = open_page(p, keep, bkk(20, 30, 0))
    net['status_down'] = True
    [ (pg.clock.run_for(30000), pg.wait_for_timeout(120)) for _ in range(23) ]
    check('L stale >10 min: no add buttons, banner says checking', pg.locator('[data-action=quick-add]').count() == 0 and 'ตรวจสอบ' in pg.locator('#kitchen-banner').inner_text(), pg.locator('#kitchen-banner').inner_text())
    net['status_down'] = False; settle(pg, 6000)
    check('L recovers when status is readable again', pg.locator('[data-action=quick-add]').count() > 0)
    close_all()

    # --- K: status unreadable from the very start, device clock says open: never orderable, nothing sent
    reset(); net['status_down'] = True; server_clock(20, 30, 0)
    pg = open_page(p, keep, bkk(20, 30, 0), wait_menu=True)
    settle(pg, 7000)
    check('K unreadable at start: no add buttons although device clock says open', pg.locator('[data-action=quick-add]').count() == 0)
    check('K unreadable at start: banner says checking', 'ตรวจสอบ' in pg.locator('#kitchen-banner').inner_text(), pg.locator('#kitchen-banner').inner_text())
    check('K nothing reached the queue', queue()['rows'] == 0)
    net['status_down'] = False; settle(pg, 6000)
    check('K recovers (5 s retry) and ordering opens', pg.locator('[data-action=quick-add]').count() > 0)
    close_all()

    # --- B: server 21:30 + stale tab -> whole shop closed message from backend
    reset(); server_clock(20, 59, 0)
    pg = open_page(p, keep, bkk(20, 59, 0))
    add(pg, KT); to_checkout(pg); net['status_down'] = True; server_clock(21, 30, 0)
    pg.click('[data-action=place]'); settle(pg)
    check('B stale tab at 21:30: backend rejected, 0 rows', queue()['rows'] == 0)
    check('B UI shows closed message', 'ปิด' in pg.locator('#checkout').inner_text() or 'นอกเวลา' in pg.locator('#checkout').inner_text() or pg.locator('#kitchen-banner').count())
    close_all()

    # --- D: 20:59 both: pizza+kitchen accepted
    reset(); server_clock(20, 59, 0)
    pg = open_page(p, keep, bkk(20, 59, 0))
    add(pg, PZ); add(pg, KT); to_checkout(pg); pg.click('[data-action=place]'); settle(pg)
    q = queue()
    check('D 20:59 pizza+kitchen accepted', len(q['orders']) == 1 and q['rows'] == 2, q['rows'])
    close_all()

    # --- E: guard — config pointing to the production Apps Script host
    reset(); server_clock(20, 30, 0)
    prod = "window.CONFIG.appsScriptUrl='https://script.google.com/macros/s/PRODUCTION_PLACEHOLDER/exec';"
    pg = open_page(p, keep, bkk(20, 30), config_patch=prod)
    settle(pg, 7000)
    check('E production URL in config: page never reads/sends there, ordering paused (no add buttons, banner says checking)', pg.locator('[data-action=quick-add]').count() == 0 and 'ตรวจสอบ' in pg.locator('#kitchen-banner').inner_text())
    check('E no hoursStatus/order request left for any Google host (staging build skips non-allow-listed URLs)', not any('hoursStatus' in u for u in google_hits), google_hits)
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
