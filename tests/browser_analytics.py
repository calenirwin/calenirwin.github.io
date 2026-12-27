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
    if url.hostname in ('glatisant.ventures', 'composable.engineering', 'dumbgull.com') or (
            url.hostname == 'calenirwin.com' and url.path == '/files/calen-irwin-cv.pdf'):
        route.fulfill(status=200, content_type='text/html', body='<title>Intercepted</title>')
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
    page.context.route('**/*', serve)  # Intercept the first request of each new tab too.
    page.set_default_timeout(8000)

    def open_tab(link, url):
        with page.expect_popup() as popup:
            link.click()
        popup.value.wait_for_url(url)
        popup.value.close()

    page.goto('https://calenirwin.com/')
    page.wait_for_function("""() => document.querySelector('script[data-cf-beacon]') !== null""")
    page.wait_for_timeout(1200)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    pdf = 'https://calenirwin.com/files/calen-irwin-cv.pdf'
    open_tab(page.locator('.colophon .outlets a[href$=".pdf"]'), pdf)
    page.get_by_role('link',name='Projects',exact=True).click()
    page.locator('.project-tile.front[data-project="glatisant"]').wait_for()
    # Side tiles rotate the carousel. Only following a link should count as an open.
    destinations = [('composable-engineering', 'https://composable.engineering/'),
                    ('dumb-gull', 'https://dumbgull.com/'), ('glatisant', 'https://glatisant.ventures/')]
    for project, url in destinations:
        tile = page.locator(f'.project-tile[data-project="{project}"]')
        tile.press('Enter')
        page.locator(f'.project-tile.front[data-project="{project}"]').wait_for()
        open_tab(tile, url)
    page.get_by_role('button', name='Appearance', exact=True).click()
    page.locator('#roll').click()
    page.locator('#looks [data-part="theme"]').click()
    page.locator('#looks [data-axis="theme"]:not([aria-pressed="true"])').first.click()
    page.get_by_role('button',name='Close appearance').click()
    page.wait_for_timeout(400)
    assert sum(x['event']=='section_view' and x['section']=='projects' for x in events) == 1, events
    assert [x for x in events if x['event']=='project_open'] == [
        {'event':'project_open','section':'projects','detail':project} for project, _ in destinations
    ], events
    assert {x['event'] for x in events} >= {'active_time','appearance_roll','appearance_theme'}, events
    assert sum(x['event']=='appearance_theme' for x in events)==1, events
    assert not any(x['event'] in ('appearance_style','appearance_font') for x in events), events
    assert len(beacon_requests)==1, beacon_requests
    page.get_by_role('link', name='About', exact=True).click()
    open_tab(page.locator('#bio .outlets a[href$=".pdf"]'), pdf)
    page.goto('https://calenirwin.com/cv/')
    page.locator('.cvlinks a[href$=".pdf"]').click()
    page.wait_for_url(pdf)
    page.wait_for_timeout(100)
    assert [x for x in events if x['event']=='cv_click'] == [
        {'event':'cv_click','section':section} for section in ('home', 'about', 'about')
    ], events
    page.close()
    before_opens=sum(x['event']=='project_open' for x in events)
    for path in ('/#projects/glatisant', '/projects/glatisant/'):
        page=browser.new_page(); page.route('**/*',serve)
        page.goto('https://calenirwin.com'+path)
        page.locator('.project-tile.front[data-project="glatisant"]').wait_for()
        page.wait_for_timeout(100)
        page.close()
    assert sum(x['event']=='project_open' for x in events)==before_opens, events
    # Import failure must land on the static index without counting an unmounted project.
    before_opens=sum(x['event']=='project_open' for x in events)
    page=browser.new_page(); page.route('**/*',serve)
    page.route('**/portfolio/pages.js*', lambda route: route.abort())
    page.goto('https://calenirwin.com/#projects/glatisant',wait_until='domcontentloaded')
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
