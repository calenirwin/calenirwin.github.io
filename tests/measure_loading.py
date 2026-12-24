"""Compare cold first views against another build with PORTFOLIO_DIST. No third-party requests."""
import functools
import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

dist = Path(os.environ.get("PORTFOLIO_DIST", Path(__file__).resolve().parents[1] / "dist"))
server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=str(dist)))
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = f"http://127.0.0.1:{server.server_port}"
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None, args=["--no-sandbox"])
        for view in ("", "#about", "#library", "#projects", "#writing", "about/"):
            page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            page.route('https://api.open-meteo.com/**', lambda route: route.abort())
            paths = set()
            def observe(request):
                if request.url.startswith(origin):
                    paths.add(urlsplit(request.url).path)
            page.on("request", observe)
            page.goto(origin + "/" + view)
            page.wait_for_load_state('networkidle')
            sizes = {}
            for path in sorted(paths):
                f = dist / path.lstrip("/")
                if f.is_dir():
                    f = f / "index.html"
                sizes[path] = f.stat().st_size if f.exists() else None
            print(json.dumps(dict(route="/" + view, bytes=sum(s or 0 for s in sizes.values()), resources=sizes)))
            page.close()
        browser.close()
finally:
    server.shutdown()
