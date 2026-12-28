"""Exercise Toronto weather, clock and calendar with controlled forecasts and dates."""
import functools
import os
import threading
from datetime import datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


class Preview(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Preview, directory=str(root / "dist")))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}"
endpoint = "https://api.open-meteo.com/**"
current = {}


def forecast(route):
    if current:
        route.fulfill(json={"current": current}, headers={"Access-Control-Allow-Origin": "*"})
    else:
        route.abort()


try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None, args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.set_default_timeout(8000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route(endpoint, forecast)
        now = datetime(2026, 12, 27, 14, 20, tzinfo=timezone.utc)
        page.clock.set_fixed_time(now)
        with page.expect_event("requestfailed", predicate=lambda request: "api.open-meteo.com" in request.url):
            page.goto(base + "/")
        skyline = page.locator(".tower")
        weather = page.locator("#weather")
        skyline.wait_for()
        assert page.locator("#clock").inner_text() == "9:20 AM"
        assert weather.is_hidden() and skyline.get_attribute("data-sky") is None
        assert skyline.locator("image").is_visible()
        assert not skyline.evaluate("el => el.getAnimations({subtree:true}).length")

        # Advance beyond the refresh interval without waiting 15 real minutes.
        # Changing conditions on the same page also catches stale weather layers.
        for code, day, description, layers in (
            (0, 1, "Sunny", {"sun"}),
            (1, 0, "Clear", {"moon"}),
            (2, 1, "Partly cloudy", {"sun", "near-cloud"}),
            (2, 0, "Partly cloudy", {"moon", "near-cloud"}),
            (3, 1, "Overcast", {"clouds", "near-cloud"}),
            (45, 0, "Fog", {"mist"}),
            (56, 1, "Freezing drizzle", {"clouds", "near-cloud", "rain"}),
            (67, 0, "Freezing rain", {"clouds", "near-cloud", "rain"}),
            (95, 1, "Thunderstorm", {"clouds", "near-cloud", "rain", "bolt"}),
            (71, 0, "Snow", {"clouds", "near-cloud", "snow"}),
        ):
            current.update(temperature_2m=-12.2, weather_code=code, is_day=day)
            now += timedelta(minutes=16)
            page.clock.set_fixed_time(now)
            page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            page.locator(f'#weather[aria-label^="Toronto · {description},"]').wait_for()
            page.locator(f'.tower[data-light="{"day" if day else "night"}"]').wait_for()
            assert weather.inner_text() == "-12°C"
            visible = {name for name in ("sun", "moon", "clouds", "near-cloud", "mist", "bolt")
                       if skyline.locator("." + name).is_visible()}
            if skyline.locator(".drop path").first.is_visible():
                visible.add("rain")
            if skyline.locator(".drop circle").first.is_visible():
                visible.add("snow")
            assert visible == layers, (code, visible, layers)
            assert skyline.evaluate("el => el.getAnimations({subtree:true}).length > 0")

        page.emulate_media(reduced_motion="reduce")
        page.wait_for_function("document.querySelector('.tower').getAnimations({subtree:true}).length === 0")
        assert skyline.locator(".drop circle").first.is_visible() and weather.is_visible()
        current.clear()
        now += timedelta(minutes=16)
        page.clock.set_fixed_time(now)
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        weather.wait_for(state="hidden")
        assert skyline.get_attribute("data-sky") is None
        assert skyline.is_visible() and page.locator("#clock").inner_text()

        # The contact calendar follows Toronto, even when the visitor is already in January.
        visitor = browser.new_page(timezone_id="Asia/Tokyo", reduced_motion="reduce")
        visitor.set_default_timeout(8000)
        visitor.on("pageerror", lambda error: errors.append(str(error)))
        visitor.route(endpoint, forecast)
        visitor.clock.install(time=datetime(2027, 1, 1, 4, 59, 30, tzinfo=timezone.utc))
        visitor.goto(base + "/")
        visitor.locator('.colophon .calendar-sheet[data-day="31"]').wait_for()
        visitor.clock.fast_forward(60_000)
        visitor.locator('.colophon .calendar-sheet[data-day="1"]').wait_for()
        assert visitor.locator("#clock").inner_text() == "12:00 AM"
        visitor.goto(base + "/#about")
        visitor.locator('.bio-opening .calendar-sheet[data-day="1"]').wait_for()
        visitor.goto(base + "/about/")
        visitor.locator('.bio-opening .calendar-sheet[data-day="1"]').wait_for()
        visitor.clock.set_fixed_time(datetime(2027, 7, 2, 4, 0, tzinfo=timezone.utc))
        visitor.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        visitor.locator('.bio-opening .calendar-sheet[data-day="2"]').wait_for()
        assert not errors, errors
        browser.close()
        print("Toronto weather, clock, calendar rollover, reduced motion and offline fallback passed.")
finally:
    server.shutdown()
