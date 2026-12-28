"""Check that visitors don't pay for interior features before using them."""
import functools
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(SimpleHTTPRequestHandler, directory=str(root / "dist")))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}"
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None, args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        page.route('https://api.open-meteo.com/**', lambda route: route.abort())
        requested = set()
        errors = []
        page.on("request", lambda request: requested.add(urlparse(request.url).path))
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(base + "/")
        page.wait_for_timeout(2000)  # Includes the home's first ambient animation cue.
        assert "/portfolio/pages.js" not in requested
        assert "/portfolio/atlas.js" not in requested
        assert "/portfolio/jasper.js" not in requested
        assert "/uploads/cale.webp" not in requested
        assert not any("jasper-poses" in asset or "dandelion-" in asset for asset in requested)
        assert "/portfolio/vendor/geo.js" not in requested
        assert "/portfolio/art/styles/wardrobe.webp" not in requested
        assert "/portfolio/art/boop.webp" not in requested
        assert "/portfolio/art/christmaspet.webp" not in requested
        assert "/portfolio/art/light/christmas.webp" in requested
        assert "/portfolio/art/christmas-portrait.webp" in requested
        assert not any(path.endswith(("/christmasland.webp", "/sculpt.webp")) for path in requested)
        assert not any("/art/styles/chibi" in path for path in requested)
        assert "/v1/forecast" in requested
        assert page.locator("#weather").is_hidden()
        assert page.locator("#clock").inner_text()
        about = page.get_by_role("link", name="About", exact=True)
        assert about.get_attribute("href") == "/about/"
        page.locator(".signature-link").focus()
        page.keyboard.press("Tab")
        page.wait_for_function("""getComputedStyle(document.querySelector('.cast a:focus-visible .navlabel')).opacity === '1'""")
        page.keyboard.press("Enter")
        page.locator("#bio #greeting").wait_for()
        assert "/portfolio/pages.js" in requested
        assert "/portfolio/jasper.js" in requested
        assert "/uploads/cale.webp" in requested
        assert "/portfolio/art/light/christmas1.webp" not in requested
        assert page.locator("#main").evaluate("e => e === document.activeElement")
        page.goto(base + "/#home")
        page.get_by_role("button", name="Pet Jasper").focus()
        page.keyboard.press("Enter")
        page.locator("#pet .boop").wait_for(state="visible")
        assert "/portfolio/art/christmaspet.webp" in requested
        page.get_by_role("button", name="Appearance", exact=True).click()
        page.locator('#looks [data-value="chibi-pixel"]').click()
        page.locator('html[data-art="chibi-pixel"] #pet .pair').wait_for()
        page.keyboard.press("Escape")
        page.reload()
        assert page.locator("html").get_attribute("data-art") == "chibi-pixel"
        hug = "/portfolio/art/styles/chibi-pixel/christmas-pet.webp"
        assert hug not in requested
        page.get_by_role("button", name="Pet Jasper").click()
        page.locator("#pet .boop").wait_for(state="visible")
        assert hug in requested
        page.locator("#pet .pair").wait_for(state="visible")
        page.goto(base + "/#writing")
        page.locator(".desk-art .still").wait_for()
        assert "/portfolio/art/styles/chibi-pixel/christmas-scenes.webp" in requested
        assert not errors, errors
        browser.close()
        print("Initial mobile load, crawlable link, keyboard navigation and lazy animation passed.")
finally:
    server.shutdown()
