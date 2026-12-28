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
                page.locator("#bio [data-action=sniff] .jasper-play").wait_for()
                page.locator("#arrival").wait_for(state="hidden", timeout=3000)
                page.evaluate("document.fonts.ready")
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, route)
                assert not page.locator(".station, #bio .rail").count()
                assert not any(path.endswith("/rail.webp") or (path.endswith("/christmas1.webp") and "/nav/" not in path) for path in requests)
                assert not page.locator(".about-tabs, #story, .story-map, #bio .entries, .reading-progress, .reading-star").count()
                assert page.locator("#greeting").text_content() == "Greetings, traveler! I’m Cale."
                assert "my fluffy boy Jasper" in page.locator(".jasper-spotlight p").inner_text()
                assert page.locator(".bio-copy a[href^='mailto:']").inner_text() == "calen[dot]irwin[at]gmail[dot]com"
                assert page.title() == "About Cale"
                assert page.locator(".bio-opening .outlets a").count() == 5
                assert page.locator(".bio-portrait img").evaluate("img=>img.naturalWidth>0")
                assert not page.locator('a[href*="library"]').count()
                assert not any('library.js' in path or 'puppy.js' in path for path in requests)
                assert not page.locator(".jasper-scene canvas").count()
                assert any(path.endswith('/jasper-poses.webp') for path in requests)
                boxes = page.locator(".bio-copy").evaluate_all("items=>items.map(i=>i.getBoundingClientRect().left)")
                assert len(boxes) == 4
                if width >= 900:
                    assert boxes[0] > boxes[1] and boxes[0] == boxes[2] and boxes[1] == boxes[3]
                else:
                    assert len(set(boxes)) == 1
                for action in ['sniff', 'chase', 'pounce', 'sleep']:
                    scene = page.locator(f'[data-action="{action}"]')
                    scene.locator("button").focus()
                    page.keyboard.press("Enter")
                    page.wait_for_function(
                        "action => document.querySelector(`[data-action=${action}] .jasper-dog`).getAnimations().length",
                        arg=action)
                    assert scene.evaluate("s=>s.hasAttribute('data-playing')")
                assert any(path.endswith('/jasper-stride.webp') for path in requests)
                assert boxes == page.locator(".bio-copy").evaluate_all("items=>items.map(i=>i.getBoundingClientRect().left)")
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                page.emulate_media(reduced_motion="reduce")
                page.locator(".jasper-play:disabled").first.wait_for()
                page.wait_for_function("!document.querySelector('[data-playing], .jasper-seed')")
                assert page.locator('.jasper-play:disabled').count() == 4
                assert not page.locator('.jasper-poster').evaluate_all(
                    'scenes => scenes.some(s => s.getAnimations({subtree: true}).length)')
                active = page.locator('.cast a[aria-current=page]')
                assert active.get_attribute('aria-label') == 'About'
                assert active.evaluate("""a => {
                    const stroke = getComputedStyle(a, '::after');
                    return stroke.content === 'none' && getComputedStyle(a.querySelector('.navlabel')).opacity === '1';
                }""")
                resume = page.get_by_role("link", name="View résumé (PDF)")
                assert resume.get_attribute("href") == "/files/calen-irwin-cv.pdf"
                assert resume.bounding_box()["width"] >= 44 and resume.bounding_box()["height"] >= 44
                resume.focus()
                assert resume.evaluate("a => a === document.activeElement")
                assert not any(path.endswith(("/atlas.webp", "/influences.webp")) and "/nav/" not in path for path in requests)
                page.mouse.click(2, 180)
                page.screenshot(path=out / f"profile-{width}.png", full_page=True)
                if route == "/#about":
                    page.locator('.cast a[data-route="projects"]').click()
                    page.locator(".carousel.enhanced").wait_for()
                    assert page.title() == "Cale's Projects"
                    page.locator('.cast a[data-route="writing"]').click()
                    page.locator('.writing-desk').wait_for()
                    assert page.title() == "Cale's Blog"
                    page.locator('.signature-link').click()
                    page.locator("#home").wait_for()
                    assert page.title() == "Calen Irwin"
                    assert not page.locator("#bio").count()
                no_map()
                page.close()
                print("Profile, interactive illustrations, résumé and titles", width, route, flush=True)
        for route, key in (("", "christmas"), ("", "christmas-portrait"), ("#about", "cale"),
                           ("#projects", "projects/glatisant"), ("#writing", "christmas1")):
            page = new(is_mobile=True, has_touch=True)
            directory = ("/uploads/" if key == "cale" else "/portfolio/art/" if key in
                         ("christmas-portrait", "projects/glatisant") else "/portfolio/art/light/")
            event = pending[directory + key + ".webp"] = threading.Event()
            page.goto(base + "/" + route, wait_until="domcontentloaded")
            loader = page.locator("#arrival")
            loader.wait_for()
            assert page.locator("html").get_attribute("data-signing") == "waiting"
            assert loader.locator("g[stroke] path").count() == 2
            page.wait_for_timeout(560)
            assert float(loader.locator(".nib").evaluate("el => getComputedStyle(el).opacity")) > 0
            page.screenshot(path=out / f"wait-{key.split('/')[-1]}.png")
            if key == "christmas":
                # A stale completion must not dismiss or displace the next navigation.
                page.get_by_role("link", name="About", exact=True).tap()
                page.wait_for_url("**/#about", wait_until="commit", timeout=600)
                page.locator("#bio").wait_for()
                page.wait_for_function("""getComputedStyle(document.querySelector('.cast a[aria-current] .navlabel')).opacity === '1'""")
            event.set()
            if key != "christmas":
                page.locator("html[data-signing=settling]").wait_for()
            loader.wait_for(state="hidden")
            assert page.locator("html").get_attribute("data-signing") is None
            assert page.locator(".signature-link svg").evaluate("el => getComputedStyle(el).opacity") == "1"
            page.close()
            pending.clear()
            print("Delayed art", route, flush=True)
        # A pending gallery must not clear the page. The next link should
        # accept a real pointer click even while the old viewport fades.
        page = new(width=1280, height=800)
        page.goto(base + "/")
        page.locator("#arrival").wait_for(state="hidden")
        ridge = pending["/portfolio/art/projects/glatisant.webp"] = threading.Event()
        page.locator('a[data-route="projects"]').click()
        page.wait_for_url("**/#projects", wait_until="commit")
        page.wait_for_timeout(220)
        assert page.locator("#home").is_visible() and not page.locator(".carousel").count()
        ridge.set()
        page.locator(".front .ridge").wait_for()
        assert page.locator(".front .ridge").evaluate("img => img.naturalWidth > 0")
        page.locator('a[data-route="about"]').click(timeout=2000)
        page.locator("#bio").wait_for()
        page.go_back()
        page.locator(".carousel.enhanced").wait_for()
        page.locator("html[data-blending]").wait_for(state="detached")
        assert page.locator("#main").evaluate("el => document.activeElement === el")
        page.close()
        pending.clear()
        print("Delayed gallery, interrupted navigation and history passed.", flush=True)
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
        page.locator(".jasper-play:disabled").first.wait_for()
        assert not page.locator("#bio [data-playing]").count()
        for route in ["/#about/interests", "/about/#interests"]:
            page.goto(base + route, wait_until="commit")
            page.locator("#bio").wait_for()
            assert page.locator(".cast a[aria-current=page]").get_attribute("aria-label") == "About"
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
