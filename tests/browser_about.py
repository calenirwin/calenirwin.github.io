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
                page.locator("#arrival").wait_for(state="hidden", timeout=3000)
                assert not page.locator("#story").is_visible()
                no_map()
                assert not page.locator(".throw, .night-train, .fetch-field, #bio details, .puppy-switch, .profile-name, .influences, .journey").count()
                assert page.locator("#greeting").inner_text().startswith("Hi, I’m Cal")
                assert page.locator("#bio .bio-heading h2").all_text_contents() == ["Experience", "Education"]
                resume = page.get_by_role("link", name="View résumé (PDF)")
                assert resume.get_attribute("href") == "/files/calen-irwin-cv.pdf"
                assert not resume.inner_text()
                assert resume.bounding_box()["width"] >= 44 and resume.bounding_box()["height"] >= 44
                resume.focus()
                assert resume.evaluate("a => a === document.activeElement")
                assert not any(path.endswith(("/atlas.webp", "/influences.webp")) and "/nav/" not in path for path in requests)
                marker = page.get_by_role("progressbar", name="Page progress")
                marker.wait_for()
                start = page.locator("#mast").bounding_box()
                assert marker.get_attribute("aria-valuenow") == "0"
                assert page.locator("#mast").evaluate("e => getComputedStyle(e, '::before').opacity") == "0"
                star = page.locator(".signature-link .reading-star")
                star.wait_for()
                first = star.get_attribute("transform")
                assert first.startswith("translate(34.5 ")
                # Travel in both directions, crossing the pen lift between the letters.
                for percent in [25, 52, 80, 35, 100]:
                    page.evaluate("p => scrollTo(0, p / 100 * (document.documentElement.scrollHeight - innerHeight))", percent)
                    page.locator(f'.reading-progress[aria-valuenow="{percent}"]').wait_for()
                    assert page.locator("#mast").bounding_box() == start
                    assert page.locator("#mast").evaluate("e => getComputedStyle(e, '::before').opacity") == "1"
                    assert star.get_attribute("transform") != first
                    error = star.evaluate("""(el, p) => {
                        const guide = document.querySelector('.pen-guide');
                        const expected = guide.getPointAtLength(guide.getTotalLength() * p / 100);
                        const actual = el.transform.baseVal.getItem(0).matrix;
                        return Math.hypot(expected.x - actual.e, expected.y - actual.f);
                    }""", percent)
                    assert error < 0.55, (width, percent, error)
                page.locator(".jasper-today:not([data-later])").wait_for()
                assert "year-old Australian Shepherd" in page.locator(".jasper-spotlight p").inner_text()
                assert "months" not in page.locator(".jasper-spotlight").inner_text()
                assert all(value=="0" for value in page.locator(".ink-stroke").evaluate_all("strokes=>strokes.map(s=>s.style.strokeDashoffset)"))
                page.get_by_role("button", name="Pet Jasper").click()
                page.locator(".pet-jasper .heart").first.wait_for()
                page.wait_for_timeout(550)
                page.screenshot(path=out / f"dedication-{width}.png")
                page.keyboard.press("Home")
                page.mouse.click(2, 180)
                page.locator('.reading-progress[aria-valuenow="0"]').wait_for()
                assert star.get_attribute("transform") == first
                page.evaluate("document.fonts.ready")
                page.wait_for_timeout(400)
                page.screenshot(path=out / f"profile-{width}.png", full_page=True)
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
                assert page.locator("#bio .entries").first.is_visible()
                page.go_back()
                page.get_by_role("button", name="Show map").wait_for()
                assert not page.locator(".story-map").is_visible()
                page.close()
                print("Profile, CV access, tab history and map", width, route, flush=True)
        for route, key in (("", "sculpt"), ("", "dusk"), ("#about/story", "rail"),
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
        assert not page.locator(".reading-star").is_visible()
        page.keyboard.press("End")
        page.locator('.reading-progress[aria-valuenow="100"]').wait_for()
        assert page.locator(".ink-stroke").last.is_visible()
        for route in ["/#about/resume", "/about/#cv"]:
            page.goto(base + route, wait_until="commit")
            page.wait_for_url("**/cv/")
            assert page.locator("#cv #experience").is_visible()
            assert page.locator("#print").is_visible()
        page.close()
        assert not errors, errors
        browser.close()
        print("Reduced motion and chapter deep links passed.")
finally:
    for event in pending.values():
        event.set()
    server.shutdown()
