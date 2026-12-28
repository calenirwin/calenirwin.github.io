"""Exercise cold, warm and interrupted appearance changes on the built site."""
import functools
import os
from pathlib import Path
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = root / ".visual-evidence"
out.mkdir(exist_ok=True)
pending = {}


class Preview(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if gate := pending.get(urlsplit(self.path).path):
            gate.wait(timeout=15)
        super().do_GET()


server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Preview, directory=str(root / "dist")))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}"
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None, args=["--no-sandbox"])
        for width in (1440, 390):
            errors = []
            page = browser.new_page(viewport={"width": width, "height": 844},
                                    is_mobile=width == 390, has_touch=width == 390)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.route('https://api.open-meteo.com/**', lambda route: route.abort())
            page.set_default_timeout(5000)
            page.goto(base + "/")
            page.locator("#arrival").wait_for(state="hidden")
            # The original theme changes landscapes with the selected art style.
            assert page.locator("html").get_attribute("data-skin") == "christmas"
            # Inspect the first frame synchronously, even on a slow CI runner.
            page.evaluate("""() => {
                const height = document.querySelector('.scenery').offsetHeight;
                window.addEventListener('skin', () => {
                    const layers = ['.panorama', '#pet', '.palette'].map(selector =>
                        document.querySelector(selector + ' > .outgoing-art'));
                    window.sceneFade = layers[0]?.offsetHeight === height && layers.every(node =>
                        node?.getAnimations().some(a => a.effect.getTiming().duration >= 450));
                }, { once: true });
            }""")
            page.keyboard.press("ArrowRight")
            page.locator('html[data-skin="dusk"]').wait_for()
            assert page.evaluate("window.sceneFade")
            def settled():
                # Wait on actual compositor cleanup, not a fixed number of CPU milliseconds.
                page.locator(".old-lettering, .outgoing-art, .old-tile").first.wait_for(
                    state="detached", timeout=1800
                )

            # Reverse a running dissolve. The latest choice wins and all layers retire.
            page.keyboard.press("ArrowLeft")
            page.locator('html[data-skin="christmas"]').wait_for()
            page.keyboard.press("ArrowRight")
            page.locator('html[data-skin="dusk"]').wait_for()
            settled()
            opener = page.get_by_role("button", name="Appearance", exact=True)
            assert opener.locator(".palette").evaluate("""async el => {
                const css = getComputedStyle(el);
                const img = new Image();
                img.src = css.backgroundImage.split('"')[1];
                await img.decode();
                return img.naturalWidth === 6 * img.naturalHeight &&
                    img.naturalHeight >= 88 && css.backgroundPositionX === '0%';
            }""")
            opener.click()
            panel = page.get_by_role("dialog", name="Appearance")
            page.wait_for_load_state("networkidle")
            assert panel.evaluate("el => el === document.activeElement")
            header = panel.locator(".looks-head")
            assert "Appearance" not in header.inner_text()
            buttons = header.locator("button")
            assert buttons.all_inner_texts() == ["Reset", "Roll all", ""]
            assert buttons.evaluate_all("""els => els.every(el =>
                el.offsetTop === els[0].offsetTop && el.offsetHeight >= 44 &&
                el.offsetWidth >= 44 && el.offsetWidth >= el.scrollWidth && el.querySelector("svg")
            )""")
            assert not panel.locator(".looks-actions").count()
            def portraits():
                return page.evaluate("""() => ['#pet .pair', '.look-pair', '.look-land'].map(selector => {
                    const node = document.querySelector(selector);
                    const style = getComputedStyle(node);
                    return [style.backgroundImage, style.backgroundSize, style.backgroundPosition,
                            node.offsetWidth, node.offsetHeight, node.childElementCount];
                })""")
            original = portraits()
            assert original[0][0] == original[1][0] and 'sculpt.webp' in original[0][0]
            first = pending["/portfolio/art/styles/chibi-pixel/home.webp"] = threading.Event()
            second = pending["/portfolio/art/styles/felt/nav.webp"] = threading.Event()
            panel.locator('[data-value="chibi-pixel"]').click()
            panel.locator('.look-preview[aria-busy="true"]').wait_for()
            assert page.locator("html").get_attribute("data-art") == "sculpt"
            page.wait_for_timeout(240)
            assert portraits() == original
            panel.locator('[data-value="felt"]').click()
            first.set()
            page.wait_for_timeout(260)
            # Neither the late response nor a grid-sized substitute can replace the full portrait.
            assert portraits() == original
            panel.screenshot(path=out / f"before-blend-{width}.png")
            second.set()
            page.locator('html[data-art="felt"]').wait_for()
            settled()
            final = portraits()
            assert final[0][0] == final[1][0] and 'styles/felt/home' in final[0][0]
            assert [item[1:] for item in final] == [item[1:] for item in original]
            panel.screenshot(path=out / f"after-blend-{width}.png")
            pending.clear()

            # A rapid burst ends on a warm selection, with no queued exits.
            panel.evaluate("""el => {
                for (const id of ['chibi-pixel', 'felt', 'chibi-pixel', 'felt', 'chibi-pixel'])
                    el.querySelector('[data-value="' + id + '"]').click();
            }""")
            page.locator('html[data-art="chibi-pixel"]').wait_for()
            settled()
            assert panel.locator(".look-pair").evaluate("el => getComputedStyle(el).backgroundImage.includes('chibi-pixel/home')")
            # Close mid-load. Home holds its sharp portrait until the new one arrives.
            before_close = portraits()[0]
            third = pending["/portfolio/art/styles/woodcut/home.webp"] = threading.Event()
            panel.locator('[data-value="woodcut"]').click()
            panel.locator('.look-preview[aria-busy="true"]').wait_for()
            page.keyboard.press("Escape")
            panel.wait_for(state="hidden")
            assert portraits()[0] == before_close
            third.set()
            page.locator('html[data-art="woodcut"]').wait_for()
            settled()
            assert page.locator("#pet .pair").evaluate("el => getComputedStyle(el).backgroundImage.includes('woodcut/home')")
            pending.clear()
            # The About header shares the chosen style. The greeting stays plain.
            page.goto(base + "/#about")
            page.locator("#greeting").wait_for()
            greeting = page.locator("#greeting").bounding_box()
            mast = page.locator("#mast").bounding_box()
            opener.click()
            panel.locator('[data-value="chibi-round"]').click()
            page.locator('html[data-art="chibi-round"]').wait_for()
            if width == 390:
                panel.locator('[data-part="font"]').click()
                panel.locator('[data-value="autograph"]').click()
            else:
                panel.locator("#next-font").click()
            page.locator('#font-proof[data-face="autograph"] svg').first.wait_for(state="attached")
            page.keyboard.press("Escape")
            settled()
            assert page.locator("#mast").bounding_box() == mast
            assert page.locator("#greeting").bounding_box() == greeting
            assert not page.locator("#bio .name-art").count()
            assert page.locator(".cast .atlas").evaluate("el => getComputedStyle(el).backgroundImage.includes('chibi-round/nav')")
            page.emulate_media(reduced_motion="reduce")
            opener.click()
            if width == 390:
                panel.locator('[data-part="theme"]').click()
            panel.locator('[data-value="coast"]').click()
            page.locator('html[data-skin="coast"]').wait_for()
            assert not page.locator(".old-tile, .outgoing-art").count()
            assert not errors, errors
            page.close()
            print(f"{width}px passed cold preview, late responses, rapid changes, close during load and About.", flush=True)
        browser.close()
finally:
    for gate in pending.values():
        gate.set()
    server.shutdown()
