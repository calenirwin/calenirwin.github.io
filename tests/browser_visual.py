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


def check_art(locator, file, position=None):
    locator.wait_for(state="visible")
    result = locator.evaluate(
        """async el => {
            const style = getComputedStyle(el);
            const image = new Image();
            image.src = style.backgroundImage.slice(5, -2);
            await image.decode();
            return [new URL(image.src).pathname, style.backgroundPosition,
                    image.naturalWidth, image.naturalHeight];
        }"""
    )
    path, placement, width, height = result
    assert path == f"/portfolio/art/{file}.webp", result
    assert width == height and width > 0, result
    if position:
        # Chromium may resolve zero offsets to pixels even on a percentage grid.
        offsets = ["0%" if offset == "0px" else offset for offset in placement.split()]
        assert offsets == position.split(), result


def check_picker_motion(page):
    """Only the centred modal should move, in either direction."""
    for trigger in ("#wardrobe", "#looks .dismiss"):
        result = page.evaluate(
            """async trigger => {
                const panel = document.querySelector('#looks');
                const stage = ['#pet', '#signature', '.horizon', '#mast .cast', '#wardrobe'];
                const frame = () => stage.flatMap(selector => {
                    const r = document.querySelector(selector).getBoundingClientRect();
                    return [r.x, r.y, r.width, r.height];
                });
                const start = frame();
                document.querySelector(trigger).click();
                const pop = panel.getAnimations().find(a => a.transitionProperty === 'transform');
                if (!pop) return {missing: trigger};
                let movement = 0, offset = 0;
                const sample = () => {
                    movement = Math.max(movement, ...frame().map((v, i) => Math.abs(v - start[i])));
                    const r = panel.getBoundingClientRect();
                    if (r.width) offset = Math.max(offset, Math.abs(r.x + (r.width - innerWidth) / 2),
                        Math.abs(r.y + (r.height - innerHeight) / 2));
                };
                while (pop.playState === 'running') {
                    sample();
                    await new Promise(requestAnimationFrame);
                }
                sample();
                return {movement, offset};
            }""",
            trigger,
        )
        assert not result.get("missing"), result
        assert result["movement"] < 0.5 and result["offset"] < 1, result
    assert page.locator("#wardrobe").evaluate("(e) => e === document.activeElement")


def check_appearance(page, width):
    """Exercise the same picker at desktop and phone sizes, then restore defaults."""
    panel = page.locator("#looks")
    open_picker = page.get_by_role("button", name="Appearance", exact=True)
    open_picker.click()
    assert not page.locator("#pet").evaluate("(el) => el.getAnimations().length")
    assert panel.locator('[data-axis="style"]').count() == 14
    assert panel.locator('[data-axis="font"]').count() == 18
    assert panel.locator('.theme .option-label').all_text_contents() == [
        "Original", "Gielinor", "Skyrim", "Leonida", "Camelot", "Christmas"
    ]
    assert "6 outfits" in panel.locator(".feature").inner_text()
    assert panel.locator('.theme[aria-pressed=true]').get_attribute('data-value') == 'christmas'
    assert panel.locator("#done").count() == 0
    assert panel.evaluate("(el) => parseFloat(getComputedStyle(el).borderBottomRightRadius) > 0")
    assert panel.evaluate("el => el.matches(':modal') && !el.getAnimations().length")
    assert panel.locator(".look-preview #font-proof svg").is_visible()
    panel.screenshot(path=str(OUT / f"appearance-{width}.png"))
    for variant in ("cel", "pixel", "round"):
        style = "chibi-" + variant
        panel.locator(f'[data-value="{style}"]').click()
        page.locator(f'html[data-art="{style}"] #pet .pair').wait_for()
        check_art(page.locator("#pet .pair"), f"styles/{style}/home")
        assert panel.locator(f'[data-value="{style}"] .sample').evaluate(
            "el => getComputedStyle(el).backgroundImage.includes('/styles/chibi.webp')"
        )
        assert page.locator(".cast .writing").evaluate(
            "(el, style) => getComputedStyle(el).backgroundImage.includes('/' + style + '/nav.webp')", style
        )
    assert page.evaluate("localStorage.getItem('ci:skin')") is None
    panel.locator('[data-value="duelist"]').click()
    if width < 900:
        panel.locator('[data-part="theme"]').click()
    assert panel.locator("#coverage").inner_text() == "Scenery only"
    panel.locator('[data-value="coast"]').click()
    if width < 900:
        panel.locator('[data-part="font"]').click()
    else:
        panel.locator("#next-font").click()
        assert "Autograph" in panel.locator("#face-name").inner_text()
        panel.locator("#all-fonts").click()
    panel.locator('[data-value="arcade"]').click()
    page.locator('html[data-art="duelist"][data-skin="coast"][data-type="arcade"] #signature svg').wait_for()
    panel.locator('#font-proof[data-face="arcade"] svg').wait_for()
    assert page.evaluate("""() => {
        const image = s => getComputedStyle(document.querySelector(s)).backgroundImage;
        return image('.look-pair') === image('#pet .pair') &&
            image('.look-land') === image('#home .scenery');
    }""")
    page.mouse.click(4, 4)
    panel.wait_for(state="hidden")
    page.reload()
    page.locator('html[data-art="duelist"][data-skin="coast"][data-type="arcade"] #signature svg').wait_for()
    open_picker.click()
    if width >= 900:
        panel.locator("#all-fonts").click()
        page.keyboard.press("Escape")
        panel.locator("#font-stepper").wait_for(state="visible")
    panel.locator("#roll").click()
    chosen = panel.locator('[data-axis][aria-pressed="true"]').evaluate_all(
        "(buttons) => buttons.map(b => b.dataset.value)"
    )
    assert len(chosen) == 3 and all(x != y for x, y in zip(chosen, ("duelist", "coast", "arcade")))
    page.keyboard.press("Escape")
    panel.wait_for(state="hidden")
    page.reload()
    assert page.locator("html").evaluate("(e)=>[e.dataset.art,e.dataset.skin,e.dataset.type]") == chosen
    open_picker.click()
    panel.locator("#reset").click()
    panel.get_by_role("button", name="Close appearance").click()
    page.locator('html[data-art="sculpt"][data-skin="christmas"][data-type="northstar"] #signature svg').wait_for()
    assert page.evaluate("localStorage.getItem('ci:skin')") is None


with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get("CHROMIUM") or None, args=["--no-sandbox"]
    )
    for w in [320, 390, 768, 1440]:
        page = b.new_page(viewport={"width": w, "height": 900 if w > 600 else 844})
        page.route("https://api.open-meteo.com/**", lambda route: route.fulfill(
            json={"current": {"temperature_2m": -12.2, "weather_code": 71, "is_day": 0}},
            headers={"Access-Control-Allow-Origin": "*"},
        ))
        errors = []
        page.on("pageerror", lambda e, errors=errors: errors.append(str(e)))
        for route in [
            "",
            "blog/",
            "projects/",
            "projects/hnefatafl/",
            "projects/dumb-gull/",
            "projects/composable-engineering/",
            "projects/pellinore/",
            "about/",
        ]:
            page.goto(BASE + "/" + route)
            page.locator("#arrival").wait_for(state="hidden")
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(300)
            if route == "":
                weather = page.locator("#weather")
                weather.wait_for()
                assert weather.inner_text() == "-12°C"
                assert "Toronto · Snow" in weather.get_attribute("aria-label")
                assert page.locator("#clock").evaluate("""clock => {
                    const time = new Intl.DateTimeFormat('en-US', {
                        timeZone: 'America/Toronto', hour: 'numeric', minute: '2-digit'
                    }).format(new Date(clock.dateTime));
                    return time.replaceAll('\\u202f', ' ') === clock.textContent;
                }""")
                assert page.locator(".outlets a svg").count() == 4
                assert page.locator(".outlets a").evaluate_all("""links => links.every(a =>
                    a.ariaLabel && !a.innerText.trim() && a.offsetWidth >= 44 && a.offsetHeight >= 44
                )""")
                assert page.locator(".location").evaluate("""el => el.getBoundingClientRect().right <
                    document.querySelector('.outlets').getBoundingClientRect().left""")
            assert page.evaluate(
                "document.documentElement.scrollWidth <= innerWidth"
            ), (w, route, "overflow")
            page.screenshot(
                path=str(
                    OUT / f"{route.strip('/').replace('/', '-') or 'home'}-{w}.png"
                ),
                full_page=True,
            )
        # Covers and their details are keyboard accessible.
        page.goto(BASE + "/projects/")
        assert page.locator(".volume").count() == 4
        link = page.get_by_role("link", name="Pellinore", exact=True)
        link.focus()
        page.keyboard.press("Enter")
        page.wait_for_url("**/#projects/pellinore")
        page.get_by_role("heading", name="Pellinore").wait_for()
        assert page.locator(".project-status").inner_text() == "Coming soon"
        page.get_by_role("link", name="All projects").click()
        page.locator('.front[href="/projects/pellinore/"]').wait_for()
        page.get_by_role("button", name="Next project").click()
        page.locator('.front[href="/projects/dumb-gull/"]').wait_for()
        assert page.locator(".project-status").inner_text() == "Coming soon"
        page.get_by_role("button", name="Next project").click()
        page.locator('.front[href="/projects/composable-engineering/"]').wait_for()
        assert page.locator(".carousel .volume:visible").count() == 3
        assert page.get_by_role("link", name="Open project").get_attribute("href") == "https://composable.engineering/"
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT / f"composable-{w}.png"), full_page=True)
        page.get_by_role("button", name="Toffle").click()
        page.locator('.front[href="/projects/hnefatafl/"]').wait_for()
        assert page.get_by_role("link", name="Play prototype").get_attribute("href") == "https://calenirwin.com/toffle/"
        assert page.locator(".project-summary").evaluate(
            "(e) => ['left', 'start'].includes(getComputedStyle(e).textAlign)"
        )
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT / f"carousel-{w}.png"), full_page=True)
        page.goto(BASE + "/projects/hnefatafl/")
        assert page.locator('a[href="https://calenirwin.com/toffle/"]').count() == 1
        page.goto(BASE + "/")
        assert page.locator("audio, #sound").count() == 0
        # The portrait returns after Jasper's animation, including for keyboard users.
        pet = page.get_by_role("button", name="Pet Jasper")
        assert page.locator("#pet .pair").is_visible()
        if w in (390, 1440):
            pet.focus()
            page.keyboard.press("Enter")
            page.locator("#pet .boop").wait_for(state="visible", timeout=5000)
            assert page.locator("#pet .pair").is_hidden()
            page.locator("#pet .pair").wait_for(state="visible", timeout=5000)
            assert page.locator("#pet .boop").is_hidden()
            page.reload()
        page.keyboard.press("Tab")
        page.keyboard.press("Enter")
        assert page.locator("#main").evaluate("(e)=>e===document.activeElement")
        if w in (390, 1440):
            check_picker_motion(page)
        page.emulate_media(reduced_motion="reduce")
        pet.click()
        assert page.locator("#pet .pair").is_visible()
        assert page.locator("#pet .boop").is_hidden()
        if w in (390, 1440):
            check_appearance(page, w)
        if w == 1440:
            for theme in ["quest", "north", "coast", "folly", "dusk", "christmas"]:
                page.get_by_role("button", name="Appearance", exact=True).click()
                page.locator(f'#looks [data-axis="theme"][data-value="{theme}"]').click()
                page.mouse.click(4, 4)
                page.locator(f'html[data-skin="{theme}"] #pet .pair').wait_for()
                portrait = "sculpt" if theme == "dusk" else theme
                check_art(page.locator("#pet .pair"), portrait)
                page.screenshot(path=str(OUT / f"theme-{theme}.png"))
                # The paired themes put Projects in the lower row.
                oxford = theme == "dusk"
                for scene in ("atlas", "work", "writing"):
                    sheet = scene if oxford else theme + ("1" if scene == "writing" else "0")
                    origin = "0% 100%" if not oxford and scene == "work" else "0% 0%"
                    check_art(page.locator(f".cast .{scene}"), "nav/" + sheet, origin)
                page.goto(BASE + "/#about")
                meadow = page.locator("#bio .meadow")
                check_art(meadow.locator(".jasper-dog"), "jasper-poses", "0% 0%")
                assert "Jasper" in meadow.get_attribute("aria-label")
                assert not page.locator("#bio .rail, #bio .station").count()
                assert not meadow.evaluate("e => e.getAnimations({subtree:true}).length")
                meadow.screenshot(path=str(OUT / f"jasper-{theme}.png"))
                page.goto(BASE + "/#library")
                check_art(page.locator(".chair"), "nook-" + theme)
                page.locator(".chair").screenshot(path=str(OUT / f"reading-{theme}.png"))
                page.goto(BASE + "/#home")
                page.locator("#pet").wait_for()
        # Home enhances three real links and keeps the name still with reduced motion.
        assert page.locator(".site-header .site-nav a[data-scene]").count() == 3
        assert page.locator(".signature-link svg").is_visible()
        assert page.get_by_role("link", name="About").get_attribute("href") == "/about/"
        assert page.locator(".big-footer-name").is_visible()
        assert (
            page.locator(".big-footer-name").evaluate("(e)=>getComputedStyle(e).animationName")
            == "none"
        )
        if w >= 768:
            icons = page.locator(".cast a")
            icons.first.hover()
            sprite = page.locator(".projection .still").element_handle()
            for i in range(1, icons.count()):
                prev = icons.nth(i - 1).bounding_box()
                nxt = icons.nth(i).bounding_box()
                x = (prev["x"] + prev["width"] + nxt["x"]) / 2
                page.mouse.move(x, nxt["y"] + nxt["height"] / 2)
                page.wait_for_timeout(200)
                assert sprite.evaluate("(el)=>el.isConnected")
                icons.nth(i).hover()
                assert sprite.evaluate("(el)=>el.isConnected")
                assert page.locator(".stage.preview").count() == 1
            page.mouse.move(0, 0)
            page.locator(".projection .still").wait_for(state="detached")
        page.goto(BASE + "/blog/")
        assert page.locator(".site-header .site-nav a").count() == 3
        # Handwritten labels sit above and to the left without clipping the top edge.
        for icon in page.locator(".cast a").all():
            icon.hover()
            label = icon.locator("svg.navlabel")
            page.wait_for_function("el => getComputedStyle(el).opacity === '1'", arg=label.element_handle())
            box, tag = icon.bounding_box(), label.bounding_box()
            assert 0 <= tag["x"] < box["x"] and 0 <= tag["y"] < box["y"], (w, tag)
        # A legacy CV link opens the full printable document.
        page.goto(BASE + "/#cv")
        page.wait_for_url("**/cv/")
        page.locator("#inside .about-cv").wait_for()
        assert page.locator("#inside .about-cv h2", has_text="Experience").count() == 1
        assert page.locator("#inside .about-cv #research-and-patents").is_visible()
        assert page.locator(".about-cv .cvlinks a[href='/files/calen-irwin-cv.pdf']").is_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.evaluate("document.fonts.ready")
        page.screenshot(path=str(OUT / f"resume-{w}.png"), full_page=True)
        if w == 1440:
            page.emulate_media(media="print")
            assert page.locator(".about-cv .print-name").is_visible()
            assert page.locator(".about-cv #experience").is_visible()
            assert not page.locator(".bio-opening").is_visible()
            page.pdf(
                path=str(OUT / "calen-irwin-cv.pdf"), format="Letter",
                prefer_css_page_size=True, tagged=True,
            )
        assert not errors, errors
        report.append(
            {
                "width": w,
                "portfolio": "routes, overflow, skip focus, carousel, project links, silent portrait, reduced motion and resume passed",
                "pageErrors": errors,
            }
        )
        page.close()
    page = b.new_page(java_script_enabled=False)
    page.goto(BASE + "/projects/")
    page.locator('.volume[href="/projects/composable-engineering/"]').click()
    assert page.get_by_role("heading", name="Composable Engineering").is_visible()
    assert page.get_by_role("link", name="Open project").get_attribute("href") == "https://composable.engineering/"
    page.goto(BASE + "/projects/")
    page.locator('.volume[href="/projects/hnefatafl/"]').click()
    assert page.locator('a[href="https://calenirwin.com/toffle/"]').count() == 1
    page.goto(BASE + "/")
    assert page.locator(".big-footer-name").is_visible()
    check_art(page.locator("#pet .pair"), "christmas")
    assert page.get_by_role("link", name="About").get_attribute("href") == "/about/"
    page.get_by_role("link", name="About").click()
    assert "my fluffy boy Jasper" in page.locator(".jasper-spotlight").inner_text()
    assert "Last Month in AI" in page.locator(".bio-copy").inner_text()
    assert page.locator(".meadow .jasper-dog").is_visible()
    assert page.locator(".pet-jasper").is_hidden()
    assert page.get_by_role("link", name="View résumé (PDF)").is_visible()
    page.get_by_role("link", name="Books & music").click()
    assert page.get_by_role("link", name="Seba Jun on Spotify").is_visible()
    page.goto(BASE + "/cv/")
    assert page.locator("#cv h2", has_text="Experience").is_visible()
    report.append({"noJavaScript": "project covers, destination links and the home footer passed"})
    b.close()
(OUT / "portfolio-qa.json").write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report, indent=2))

server.shutdown()
