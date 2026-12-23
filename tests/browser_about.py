"""Run against the static build. Hold individual assets to exercise real waiting states."""
import functools
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = root / ".visual-evidence"
out.mkdir(exist_ok=True)
pending = {}
requests = set()

class Preview(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        path = urlsplit(self.path).path
        requests.add(path)
        if event := pending.get(path):
            event.wait(timeout=10)
        super().do_GET()

server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Preview, directory=str(root / "dist")))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}"
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None, args=["--no-sandbox"])
        errors = []
        def new(width=390, **options):
            page = browser.new_page(viewport={"width":width, "height":844}, **options)
            page.set_default_timeout(5000)
            page.on("pageerror", lambda e: errors.append(str(e)))
            return page
        def no_map():
            assert not any('/vendor/' in path or path.endswith('/atlas.js') for path in requests), requests

        for width in (390, 1440):
            for route in ('/#about', '/about/'):
                requests.clear()
                page = new(width)
                page.goto(base + route)
                page.locator('[data-tab=bio][aria-current=true]').wait_for()
                assert page.locator(".about-tabs a").all_text_contents() == ["About", "Interests", "Story"]
                assert "creative technologist and builder" in page.locator("#bio").inner_text()
                page.locator("#arrival").wait_for(state="hidden")
                assert page.locator("#greeting").inner_text() == "Calen Irwin"
                assert not any(word in page.locator(".about-flow").text_content() for word in
                               ("Hnefatafl", "Tindur", "On the railway"))
                assert not page.locator(".credentials").evaluate("el => el.open")
                assert not page.locator("#story").is_visible()
                no_map()
                page.locator('.station').scroll_into_view_if_needed()
                page.locator(".station .rail:not([data-later])").wait_for()
                page.evaluate("document.fonts.ready")
                page.wait_for_timeout(500)
                page.screenshot(path=out / f"profile-{width}.png", full_page=True)
                page.locator(".credentials summary").click()
                assert page.locator("#cv #experience").is_visible()
                page.locator(".throw").click()
                loader = page.locator('#arrival[data-scene="fetch"][data-painted]')
                loader.wait_for()
                page.wait_for_timeout(840)
                page.screenshot(path=out / f"throw-{width}.png")
                page.keyboard.press('Escape')
                assert page.locator(".throw").evaluate("el => el === document.activeElement")
                assert not page.locator("#arrival").is_visible()
                page.locator("[data-tab=interests]").click()
                page.locator(".chair").wait_for()
                page.locator("[data-tab=story]").click()
                page.get_by_role("button", name="Show map").wait_for()
                assert page.locator("#story-toronto").is_visible()
                assert not page.locator(".story-map").is_visible()
                no_map()
                page.wait_for_timeout(400)
                page.screenshot(path=out / f"story-{width}.png")
                page.get_by_role("button", name="Show map").click()
                page.locator("#story-map canvas").wait_for()
                page.get_by_role("button", name="Zoom in").click()
                page.wait_for_timeout(500)
                page.screenshot(path=out / f"map-{width}.png")
                page.get_by_role("button", name="Hide map").click()
                assert page.locator("#story-map canvas").count() == 0
                page.locator("[data-tab=bio]").click()
                page.locator("#bio").wait_for()
                assert not page.locator(".credentials").evaluate("el => el.open")
                page.go_back()
                page.get_by_role("button", name="Show map").wait_for()
                assert not page.locator(".story-map").is_visible()
                page.close()
                print("Profile, CV access, tab history and map", width, route, flush=True)
        for route, key, scene in (("", "sculpt", "fetch"), ("#about", "work", "fetch"), ("#about/story", "rail", "story"),
                                  ("#projects", "gull", "work"), ("#writing", "writing", "writing"),
                                  ("#about/interests", "nook-dusk", "reading")):
            page = new(is_mobile=True, has_touch=True)
            event = pending["/portfolio/art/light/" + key + ".webp"] = threading.Event()
            page.goto(base + "/" + route, wait_until="domcontentloaded")
            loader = page.locator(f'#arrival[data-scene="{scene}"]')
            loader.locator("canvas").wait_for()
            page.locator('#arrival[data-painted]').wait_for()
            assert loader.bounding_box() == {"x": 0, "y": 0, "width": 390, "height": 844}
            page.wait_for_timeout(560)
            page.screenshot(path=out / f"wait-{key}.png")
            if not route:
                # A stale completion must not dismiss or displace the next navigation.
                page.locator("#arrival .skip-film").tap()
                page.get_by_role("link", name="About", exact=True).tap()
                page.wait_for_url("**/#about", wait_until="commit", timeout=600)
                page.locator("#bio").wait_for()
            event.set()
            loader.wait_for(state='hidden')
            page.close()
            pending.clear()
            print("Delayed art", route, flush=True)
        # A fresh tab sees one skippable introduction. The next home
        # visit and reduced motion skip it. No other scene is fetched.
        requests.clear()
        page = new()
        page.goto(base + "/")
        page.locator('#arrival[data-painted]').wait_for()
        assert '/portfolio/films/jasper-small.avif' in requests
        assert not any('story-small' in item or 'reading-small' in item for item in requests)
        page.locator('#arrival').wait_for(state="hidden")
        assert not page.locator('html[data-staging]').count()
        page.reload()
        page.wait_for_load_state("networkidle")
        assert not page.locator("#arrival").is_visible()
        page.close()

        requests.clear()
        page = new(reduced_motion="reduce")
        page.goto(base + "/")
        page.wait_for_load_state("networkidle")
        assert not any('/portfolio/films/' in item for item in requests)
        assert not page.locator("#arrival").is_visible()
        page.close()
        page = new()
        page.route("**/films/jasper-small.avif", lambda route: route.abort())
        page.goto(base + "/")
        page.locator('#arrival').wait_for(state="hidden")
        assert not page.locator('html[data-staging]').count()
        page.close()
        # Hold the shell, then abandon an in-flight map import. Neither late
        # response may replace the tab the visitor has since selected.
        requests.clear()
        page = new()
        shell = pending["/portfolio/main.js"] = threading.Event()
        page.goto(base + "/#about/story", wait_until="commit")
        page.locator('#arrival[data-scene="story"]').wait_for()
        assert "/portfolio/pages.js" in requests
        assert "/portfolio/art/sculpt.webp" not in requests
        no_map()
        shell.set()
        page.get_by_role("button", name="Show map").wait_for()
        slow_map = pending["/portfolio/atlas.js"] = threading.Event()
        page.get_by_role("button", name="Show map").click()
        page.get_by_role("button", name="Hide map").click()
        page.locator("[data-tab=bio]").click()
        page.locator("#bio").wait_for()
        slow_map.set()
        page.wait_for_load_state("networkidle")
        assert page.locator("#story-map canvas").count() == 0
        assert not any(path.endswith(".json") for path in requests)
        pending.clear()
        page.close()
        page = new(reduced_motion="reduce")
        page.goto(base + "/#about/queens")
        page.locator("#story-queens").wait_for()
        assert page.locator("#story-queens").bounding_box()["y"] < 95
        assert not page.locator(".story-map").is_visible()
        page.goto(base + "/#about")
        page.locator('#bio').wait_for()
        assert not page.locator(".throw").is_visible()
        page.close()
        assert not errors, errors
        browser.close()
        print("Reduced motion and chapter deep links passed.")
finally:
    for event in pending.values():
        event.set()
    server.shutdown()
