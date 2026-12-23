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
        requested = set()
        errors = []
        page.on("request", lambda request: requested.add(urlparse(request.url).path))
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(base + "/")
        page.locator("#arrival").wait_for(state="hidden")
        page.wait_for_timeout(350)
        assert "/portfolio/pages.js" not in requested
        assert "/portfolio/atlas.js" not in requested
        assert "/portfolio/vendor/geo.js" not in requested
        assert "/portfolio/art/boop.webp" not in requested
        about = page.get_by_role("link", name="About", exact=True)
        assert about.get_attribute("href") == "/about/"
        about.focus()
        page.keyboard.press("Enter")
        page.get_by_role("navigation", name="About", exact=True).wait_for()
        assert "/portfolio/pages.js" in requested
        assert page.locator("#main").evaluate("e => e === document.activeElement")
        page.goto(base + "/#home")
        page.get_by_role("button", name="Pet Jasper").focus()
        page.keyboard.press("Enter")
        page.locator("#pet .boop").wait_for(state="visible")
        assert "/portfolio/art/boop.webp" in requested
        assert not errors, errors
        browser.close()
        print("Initial mobile load, crawlable link, keyboard navigation and lazy animation passed.")
finally:
    server.shutdown()
