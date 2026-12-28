"""Check every portrait, palette, miniature scene and Writing desk in the built site."""
import functools
import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
catalog = json.loads((root / "src/lib/appearance.json").read_text())
server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(SimpleHTTPRequestHandler, directory=str(root / "dist")))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}"
errors = []

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None, args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda r: errors.append(r.url) if r.status >= 400 and r.url.startswith(base) else None)
        page.route("https://api.open-meteo.com/**", lambda r: r.abort())
        page.set_default_timeout(5000)
        page.goto(base + "/")
        page.locator("#wardrobe").click()
        portraits, swatches, samples = set(), set(), set()
        for theme in catalog["themes"]:
            skin = theme["id"]
            page.locator(f'#looks [data-value="{skin}"]').evaluate("el => el.click()")
            for style in catalog["art"]:
                art = style["id"]
                page.locator(f'#looks [data-value="{art}"]').evaluate("el => el.click()")
                page.locator(f'html[data-art="{art}"][data-skin="{skin}"]').wait_for()
                pair, paint, sample = page.evaluate("""async () => {
                    const css = s => getComputedStyle(document.querySelector(s));
                    const decode = async selector => {
                        const img = new Image();
                        img.src = css(selector).backgroundImage.split('"')[1];
                        await img.decode();
                        return img.src;
                    };
                    const [pair, preview] = await Promise.all(
                        ['#pet .pair', '.look-pair', '.cast .atlas', '.cast .work', '.cast .writing'].map(decode)
                    );
                    if (pair !== preview) throw Error('Picker portrait differs from homepage');
                    const position = axis => css('.' + axis + '[aria-pressed=true] .main .sample').backgroundPosition;
                    if (position('style') !== position('theme')) throw Error('Picker thumbnails disagree');
                    return [pair, css('#wardrobe .palette').backgroundPosition, position('style')];
                }""")
                portraits.add(pair)
                swatches.add(paint)
                samples.add(sample)
            page.keyboard.press("Escape")
            page.goto(base + "/blog/")
            page.locator(".desk-art .writing").wait_for()
            assert page.locator("html").get_attribute("data-skin") == skin
            page.locator("#wardrobe").click()
            for style in catalog["art"]:
                art = style["id"]
                page.locator(f'#looks [data-value="{art}"]').evaluate("el => el.click()")
                page.locator(f'html[data-art="{art}"]').wait_for()
                desk = page.locator(".desk-art .writing").evaluate("""async el => {
                    const css = getComputedStyle(el);
                    const image = new Image();
                    image.src = css.backgroundImage.split('"')[1];
                    await image.decode();
                    return [new URL(image.src).pathname, css.backgroundPositionX, css.backgroundSize];
                }""")
                if art != "sculpt":
                    scene = "writing" if skin == "dusk" else skin + "-scenes"
                    assert desk[0].endswith(f"/styles/{art}/{scene}.webp"), desk
                    if skin != "dusk":
                        assert desk[1:] == ["100%", "300% 100%"], desk
            page.keyboard.press("Escape")
            page.goto(base + "/")
            page.locator("#wardrobe").click()
        count = len(catalog["art"]) * len(catalog["themes"])
        assert len(portraits) == len(samples) == count
        assert len(swatches) == len(catalog["themes"])
        assert not errors, errors
        browser.close()
        print(f"Verified {count} outfits, previews and desks, and {len(swatches)} palettes")
finally:
    server.shutdown()
