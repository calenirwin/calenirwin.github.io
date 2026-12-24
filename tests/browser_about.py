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
                page.locator("#arrival").wait_for(state="hidden", timeout=3000)
                assert not page.locator(".credentials").evaluate("el => el.open")
                assert not page.locator("#story").is_visible()
                no_map()
                assert not page.locator(".throw, .night-train, .fetch-field").count()
                assert page.locator(".profile-name .name-art").is_visible()
                track = page.get_by_role("progressbar", name="Page progress")
                track.wait_for()
                start = page.locator("#mast").bounding_box()
                assert track.get_attribute("aria-valuenow") == "0"
                assert page.locator("#cards-story").is_visible()
                page.get_by_text("Games", exact=True).click()
                assert page.locator("#games-story").is_visible()
                page.keyboard.press("ArrowRight")
                assert page.locator("#books-story").is_visible()
                assert not page.locator("#games-story").is_visible()
                page.locator('.station').scroll_into_view_if_needed()
                page.locator(".station .rail:not([data-later])").wait_for()
                page.locator("#mast.compact").wait_for()
                assert 0 < int(track.get_attribute("aria-valuenow")) < 100
                page.keyboard.press("End")
                page.locator(".jasper-today:not([data-later])").wait_for()
                page.locator('.journey[aria-valuenow="100"]').wait_for()
                assert abs(page.locator("#mast").bounding_box()["y"] - start["y"]) <= 1
                assert page.locator(".jasper-age time").inner_text().endswith(" old")
                page.get_by_text("2 months", exact=True).click()
                page.locator(".jasper-puppy").wait_for()
                page.locator(".jasper-today").wait_for(state="hidden")
                assert page.locator(".puppy-age").is_visible()
                page.get_by_role("button", name="Pet Jasper").click()
                page.locator(".pet-jasper .heart").first.wait_for()
                page.wait_for_timeout(550)
                page.screenshot(path=out / f"puppy-{width}.png")
                page.locator(".puppy-switch").get_by_text("Today", exact=True).click()
                page.locator(".jasper-today").wait_for()
                page.keyboard.press("Home")
                page.mouse.move(0, 0)
                page.locator('.journey[aria-valuenow="0"]').wait_for()
                page.evaluate("document.fonts.ready")
                page.wait_for_timeout(560)
                page.screenshot(path=out / f"profile-{width}.png", full_page=True)
                assert page.locator(".current-age").is_visible()
                page.locator(".credentials summary").click()
                assert page.locator("#cv #experience").is_visible()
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
        for route, key in (("", "sculpt"), ("", "dusk"), ("#about", "atlas"), ("#about/story", "rail"),
                           ("#projects", "gull"), ("#writing", "writing"), ("#about/interests", "nook-dusk")):
            page = new(is_mobile=True, has_touch=True)
            event = pending["/portfolio/art/light/" + key + ".webp"] = threading.Event()
            page.goto(base + "/" + route, wait_until="domcontentloaded")
            loader = page.locator("#arrival")
            loader.wait_for()
            assert page.locator("html").get_attribute("data-signing") == "waiting"
            assert loader.locator("g[stroke] path").count() == 2
            page.wait_for_timeout(560)
            assert float(loader.locator(".nib").evaluate("el => getComputedStyle(el).opacity")) > 0
            page.screenshot(path=out / f"wait-{key}.png")
            if key == "sculpt":
                # A stale completion must not dismiss or displace the next navigation.
                page.get_by_role("link", name="About", exact=True).tap()
                page.wait_for_url("**/#about", wait_until="commit", timeout=600)
                page.locator("#bio").wait_for()
            event.set()
            if key != "sculpt":
                page.locator("html[data-signing=settling]").wait_for()
            loader.wait_for(state="hidden")
            assert page.locator("html").get_attribute("data-signing") is None
            assert page.locator(".signature-link svg").evaluate("el => getComputedStyle(el).opacity") == "1"
            page.close()
            pending.clear()
            print("Delayed art", route, flush=True)
        # A cached homepage still signs both initials before docking.
        page = new()
        page.goto(base + "/", wait_until="domcontentloaded")
        page.locator("#arrival").wait_for()
        page.locator("html[data-signing=settling]").wait_for()
        assert all(float(offset[:-2]) == 0 for offset in page.locator("#arrival g[stroke] path")
                   .evaluate_all("paths => paths.map(p => getComputedStyle(p).strokeDashoffset)"))
        assert page.evaluate("performance.now()") >= 1070
        page.locator("#arrival").wait_for(state="hidden")
        page.screenshot(path=out / "signed-home.png")
        page.close()
        # Hold the shell, then abandon an in-flight map import. Neither late
        # response may replace the tab the visitor has since selected.
        requests.clear()
        page = new()
        shell = pending["/portfolio/main.js"] = threading.Event()
        page.goto(base + "/#about/story", wait_until="commit")
        page.locator("#arrival").wait_for()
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
        target = page.locator("#story-queens").bounding_box()["y"]
        assert 100 <= target <= 157, target
        assert not page.locator(".story-map").is_visible()
        page.goto(base + "/#about")
        page.locator('#bio').wait_for()
        assert not page.locator(".express").is_visible()
        assert page.locator(".track-bed").is_visible()
        page.close()
        assert not errors, errors
        browser.close()
        print("Reduced motion and chapter deep links passed.")
finally:
    for event in pending.values():
        event.set()
    server.shutdown()
