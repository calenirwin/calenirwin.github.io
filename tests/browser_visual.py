import functools
import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / ".visual-evidence"
OUT.mkdir(exist_ok=True, parents=True)
server = ThreadingHTTPServer(
    ("127.0.0.1", 0),
    functools.partial(SimpleHTTPRequestHandler, directory=str(ROOT / "dist")),
)
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{server.server_port}"
report = []
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get("CHROMIUM") or None, args=["--no-sandbox"]
    )
    for w in [320, 390, 768, 1440]:
        page = b.new_page(viewport={"width": w, "height": 900 if w > 600 else 844})
        errors = []
        page.on("pageerror", lambda e, errors=errors: errors.append(str(e)))
        for route in [
            "",
            "blog/",
            "projects/",
            "projects/hnefatafl/",
            "about/",
            "breadcrumbs/",
            "breadcrumbs/patchbay/",
            "bulletin/",
        ]:
            page.goto(BASE + "/" + route)
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(300)
            assert page.evaluate(
                "document.documentElement.scrollWidth <= innerWidth"
            ), (w, route, "overflow")
            page.screenshot(
                path=str(
                    OUT / f"{route.strip('/').replace('/', '-') or 'home'}-{w}.png"
                ),
                full_page=True,
            )
        # Projects are rows: each one is a plain link that the keyboard can follow.
        page.goto(BASE + "/projects/")
        assert page.locator(".row").count() >= 3
        link = page.locator('.row[href="/projects/hnefatafl/"]')
        link.focus()
        page.keyboard.press("Enter")
        page.wait_for_url("**/projects/hnefatafl/")
        assert page.locator('a[href="https://calenirwin.com/gym-hnef/"]').count() == 1
        page.goto(BASE + "/")
        page.keyboard.press("Tab")
        page.keyboard.press("Enter")
        assert page.locator("#main").evaluate("(e)=>e===document.activeElement")
        page.emulate_media(reduced_motion="reduce")
        # Home enhances five real links and keeps the name still with reduced motion.
        assert page.locator(".site-header .site-nav a[data-scene]").count() == 5
        assert page.locator(".signature-link svg").is_visible()
        assert page.get_by_role("link", name="Library").get_attribute("href") == "#library"
        assert page.locator(".big-footer-name").is_visible()
        assert (
            page.locator(".big-footer-name").evaluate("(e)=>getComputedStyle(e).animationName")
            == "none"
        )
        page.goto(BASE + "/bulletin/")
        assert page.locator(".site-header .site-nav a").count() == 3
        page.goto(BASE + "/blog/")
        assert (
            page.locator(".index-header").evaluate("(e)=>getComputedStyle(e).animationName")
            == "none"
        )
        assert not errors, errors
        report.append(
            {
                "width": w,
                "portfolio": "routes, overflow, skip focus, project rows by keyboard, verified links, reduced motion passed",
                "pageErrors": errors,
            }
        )
        page.close()
    page = b.new_page(java_script_enabled=False)
    page.goto(BASE + "/projects/")
    page.locator('.row[href="/projects/hnefatafl/"]').click()
    assert page.locator('a[href="https://calenirwin.com/gym-hnef/"]').count() == 1
    page.goto(BASE + "/")
    assert page.locator(".big-footer-name").is_visible()
    assert page.get_by_role("link", name="Library").get_attribute("href") == "/library/"
    page.get_by_role("link", name="Library").click()
    assert page.get_by_role("link", name="Seba Jun on Spotify").is_visible()
    report.append({"noJavaScript": "project rows, destination links and the home footer passed"})
    b.close()
(OUT / "portfolio-qa.json").write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report, indent=2))

server.shutdown()
