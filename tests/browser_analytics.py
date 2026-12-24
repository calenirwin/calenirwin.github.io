"""Opt-in browser integration against an isolated, intercepted static build.

Run after building with a dummy 32-hex PUBLIC_CF_WEB_ANALYTICS_TOKEN and
PUBLIC_PORTFOLIO_EVENTS=true. All requests are intercepted: never hit Cloudflare.
"""
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright

root = Path(os.environ.get('ANALYTICS_TEST_DIST', Path(__file__).resolve().parents[1] / 'dist')).resolve()
events, beacon_requests, unexpected = [], [], []

def serve(route):
    req = route.request
    url = urlparse(req.url)
    if url.hostname == 'api.open-meteo.com' and url.path == '/v1/forecast':
        route.abort()
        return
    if url.hostname == 'calenirwin.calen-irwin.workers.dev' and url.path == '/api/analytics/event':
        events.append(json.loads(req.post_data))
        route.fulfill(status=204, headers={'Access-Control-Allow-Origin':'https://calenirwin.com'})
        return
    if url.hostname == 'static.cloudflareinsights.com' and url.path == '/beacon.min.js':
        beacon_requests.append(req.url)
        route.fulfill(status=200, content_type='text/javascript', body='export {};')
        return
    if url.hostname not in ('calenirwin.com','calenirwin.calen-irwin.workers.dev'):
        unexpected.append(url.hostname); route.abort(); return
    file = (root / unquote(url.path).lstrip('/')).resolve()
    if file.is_dir(): file = file / 'index.html'
    if not file.is_relative_to(root) or not file.is_file(): route.fulfill(status=404,body='Not found'); return
    ctype = mimetypes.guess_type(str(file))[0] or 'application/octet-stream'
    route.fulfill(status=200, path=str(file), content_type=ctype)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width':390,'height':844}, reduced_motion='reduce')
    page.route('**/*', serve)
    page.goto('https://calenirwin.com/')
    page.wait_for_function("""() => document.querySelector('script[data-cf-beacon]') !== null""")
    page.wait_for_timeout(1200)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.get_by_role('link',name='Projects',exact=True).click()
    page.locator('.carousel-caption h2 a').wait_for()
    page.locator('.carousel-caption h2 a').click()
    page.get_by_role('heading',name='Dumb Gull',exact=True).wait_for()
    page.get_by_role('button', name='Appearance', exact=True).click()
    page.locator('#roll').click()
    page.locator('#looks [data-part="theme"]').click()
    page.locator('#looks [data-axis="theme"]:not([aria-pressed="true"])').first.click()
    page.get_by_role('button',name='Close appearance').click()
    page.wait_for_timeout(400)
    assert sum(x['event']=='section_view' and x['section']=='projects' for x in events) == 1, events
    assert {'event':'project_open','section':'projects','detail':'dumb-gull'} in events, events
    assert {x['event'] for x in events} >= {'active_time','appearance_roll','appearance_theme'}, events
    assert sum(x['event']=='appearance_theme' for x in events)==1, events
    assert not any(x['event'] in ('appearance_style','appearance_font') for x in events), events
    assert len(beacon_requests)==1, beacon_requests
    page.close()
    for path in ('/#projects/hnef', '/projects/hnefatafl/'):
        page=browser.new_page(); page.route('**/*',serve)
        page.goto('https://calenirwin.com'+path)
        page.get_by_role('heading',name='Hnefatafl',exact=True).wait_for()
        page.wait_for_timeout(100)
        page.close()
    assert sum(x['event']=='project_open' and x.get('detail')=='hnefatafl' for x in events)==2, events
    # Import failure must land on the static index without counting an unmounted project.
    before_opens=sum(x['event']=='project_open' for x in events)
    page=browser.new_page(); page.route('**/*',serve)
    page.route('**/portfolio/pages.js*', lambda route: route.abort())
    page.goto('https://calenirwin.com/#projects/pellinore',wait_until='domcontentloaded')
    page.wait_for_url('https://calenirwin.com/projects/')
    page.wait_for_timeout(100)
    assert sum(x['event']=='project_open' for x in events)==before_opens, events
    page.close()
    before = len(events), len(beacon_requests)
    page = browser.new_page()
    page.route('**/*',serve)
    page.add_init_script("Object.defineProperty(navigator, 'globalPrivacyControl', {value:true})")
    page.goto('https://calenirwin.com/')
    page.wait_for_timeout(500)
    assert (len(events),len(beacon_requests)) == before
    page.close()
    page = browser.new_page()
    page.route('**/*',serve)
    page.goto('https://calenirwin.calen-irwin.workers.dev/')
    page.wait_for_timeout(500)
    assert (len(events),len(beacon_requests)) == before
    browser.close()
assert not unexpected, unexpected
print('Mocked canonical production browser: one RUM beacon, section/project/appearance/time events, no preview or GPC tracking; all requests intercepted.')
