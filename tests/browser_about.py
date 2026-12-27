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
        def new(width=390, height=844, **options):
            page = browser.new_page(viewport={"width":width, "height":height}, **options)
            page.set_default_timeout(5000)
            page.route("https://api.open-meteo.com/**", lambda route: route.abort())
            page.on("pageerror", lambda e: errors.append(str(e)))
            return page
        def no_map():
            assert not any('/vendor/' in path or path.endswith('/atlas.js') for path in requests), requests

        for width, height in ((320, 568), (390, 844), (1440, 844)):
            for route in ('/#about', '/about/'):
                requests.clear()
                page = new(width, height)
                page.goto(base + route)
                page.locator("#bio .meadow .jasper-dog").wait_for()
                page.locator("#arrival").wait_for(state="hidden", timeout=3000)
                page.evaluate("document.fonts.ready")
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, route)
                assert not page.locator(".station, #bio .rail").count()
                assert not any(path.endswith("/rail.webp") or (path.endswith("/christmas1.webp") and "/nav/" not in path) for path in requests)
                assert not page.locator(".about-tabs, #story, .story-map, #bio .entries, .reading-progress, .reading-star").count()
                assert page.locator("#greeting").text_content() == "Greetings, traveler! I’m Cale."
                assert "my fluffy boy Jasper" in page.locator(".jasper-spotlight p").inner_text()
                assert page.locator(".bio-copy a[href^='mailto:']").inner_text() == "calen[dot]irwin[at]gmail[dot]com"
                page.locator('.meadow[data-scene="sniff"]').wait_for()
                page.locator(".meadow .jasper-seed").first.wait_for(state="attached")
                page.locator(".bio-copy hr").evaluate("e => e.scrollIntoView({block:'center'})")
                stage = ".jasper-chase" if width < 900 else ".meadow"
                page.wait_for_function("""s => document.querySelector(s+' .jasper-dog').getAnimations().length > 0
                    && performance.getEntriesByType('resource').some(e=>e.name.includes('jasper-stride'))""", arg=stage)
                page.locator(".jasper-spotlight").scroll_into_view_if_needed()
                if width > 900:
                    page.locator('.meadow[data-scene="sleep"]').wait_for()
                else:
                    assert page.locator(".jasper-rest").is_visible()
                active = page.locator('.cast a[aria-current=page]')
                assert active.get_attribute('aria-label') == 'About'
                assert active.evaluate("""a => {
                    const stroke = getComputedStyle(a, '::after');
                    return stroke.width === '20px' && stroke.height === '3px' && stroke.transform !== 'none';
                }""")
                resume = page.get_by_role("link", name="View résumé (PDF)")
                assert resume.get_attribute("href") == "/files/calen-irwin-cv.pdf"
                assert resume.bounding_box()["width"] >= 44 and resume.bounding_box()["height"] >= 44
                resume.focus()
                assert resume.evaluate("a => a === document.activeElement")
                assert not any(path.endswith(("/atlas.webp", "/influences.webp")) and "/nav/" not in path for path in requests)
                page.mouse.click(2, 180)
                page.screenshot(path=out / f"profile-{width}.png", full_page=True)
                page.get_by_role("button", name="Pet Jasper").click()
                page.locator(".pet-jasper .heart").first.wait_for()
                page.locator(".library-link").click()
                page.wait_for_url("**/#library")
                page.locator(".chair").wait_for()
                page.go_back()
                page.locator("#bio").wait_for()
                no_map()
                page.close()
                print("Profile, dandelions, résumé and library", width, route, flush=True)
        for route, key in (("", "christmas"), ("", "christmas-portrait"), ("#about", "jasper-poses"),
                           ("#projects", "gull"), ("#writing", "christmas1"), ("#library", "nook-christmas")):
            page = new(is_mobile=True, has_touch=True)
            directory = "/portfolio/art/" if key == "christmas-portrait" else "/portfolio/art/light/"
            event = pending[directory + key + ".webp"] = threading.Event()
            page.goto(base + "/" + route, wait_until="domcontentloaded")
            loader = page.locator("#arrival")
            loader.wait_for()
            assert page.locator("html").get_attribute("data-signing") == "waiting"
            assert loader.locator("g[stroke] path").count() == 2
            page.wait_for_timeout(560)
            assert float(loader.locator(".nib").evaluate("el => getComputedStyle(el).opacity")) > 0
            page.screenshot(path=out / f"wait-{key}.png")
            if key == "christmas":
                # A stale completion must not dismiss or displace the next navigation.
                page.get_by_role("link", name="About", exact=True).tap()
                page.wait_for_url("**/#about", wait_until="commit", timeout=600)
                page.locator("#bio").wait_for()
                page.wait_for_function("""getComputedStyle(document.querySelector('.cast a[aria-current] .navlabel')).opacity === '0'""")
            event.set()
            if key != "christmas":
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
        # Earlier chapter links resolve to the profile, even with a late shell.
        requests.clear()
        page = new()
        shell = pending["/portfolio/main.js"] = threading.Event()
        page.goto(base + "/#about/story", wait_until="commit")
        page.locator("#arrival").wait_for()
        assert "/portfolio/pages.js" in requests
        assert not any(path.endswith(("/sculpt.webp", "/christmas.webp", "/christmas-portrait.webp")) for path in requests)
        shell.set()
        page.wait_for_url("**/#about")
        page.locator("#bio").wait_for()
        no_map()
        pending.clear()
        page.close()
        page = new(reduced_motion="reduce")
        page.goto(base + "/#about/queens")
        page.wait_for_url("**/#about")
        page.locator("#bio").wait_for()
        page.get_by_role("button", name="Pet Jasper").click()
        assert not page.locator("#bio .jasper-dog").evaluate_all("dogs => dogs.some(d=>d.getAnimations().length)")
        assert not page.locator("#bio .jasper-seed").count()
        for route in ["/#about/interests", "/about/#interests"]:
            page.goto(base + route, wait_until="commit")
            page.locator(".chair").wait_for()
            assert page.locator(".cast a[aria-current=location]").get_attribute("aria-label") == "About"
        for route in ["/#about/resume", "/about/#cv"]:
            page.goto(base + route, wait_until="commit")
            page.wait_for_url("**/cv/")
            page.locator("#cv #experience").wait_for()
            assert page.locator("#print").is_visible()
        # The header still fades in behind the initials as the document scrolls.
        mast = page.locator("#mast")
        mark = mast.locator(".signature-link svg")
        assert not mast.locator(".reading-star, .ink-stroke, [role=progressbar]").count()
        initial = mark.evaluate("e => e.outerHTML")
        start = mast.bounding_box()
        assert mast.evaluate("e => getComputedStyle(e, '::before').opacity") == "0"
        page.keyboard.press("End")
        page.wait_for_function("getComputedStyle(document.querySelector('#mast'), '::before').opacity === '1'")
        assert mast.bounding_box() == start
        assert mark.evaluate("e => e.outerHTML") == initial
        page.close()
        assert not errors, errors
        browser.close()
        print("Legacy bookmarks, reduced motion and static initials passed.")
finally:
    for event in pending.values():
        event.set()
    server.shutdown()
