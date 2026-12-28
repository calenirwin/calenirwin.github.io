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


PROJECTS = {
    "glatisant": ("Glatisant", "https://glatisant.ventures/"),
    "composable-engineering": ("Composable Engineering", "https://composable.engineering/"),
    "dumb-gull": ("Dumb Gull", "https://dumbgull.com/"),
}


def check_icon_links(container):
    links = container.locator(".outlets a")
    assert links.evaluate_all("links => links.map(a => a.ariaLabel)") == [
        "Email Calen", "Book a meeting on Cal.com", "View résumé (PDF)", "LinkedIn", "GitHub"
    ]
    assert links.evaluate_all("""links => links.every(a =>
        !a.innerText.trim() && a.querySelector('img[alt=""]')?.naturalWidth > 0 &&
        a.offsetWidth >= 44 && a.offsetHeight >= 44
    )""")
    return links.evaluate_all("links => links.map(a => [a.ariaLabel, a.href])")


def check_footer(page):
    weather = page.locator("#weather")
    weather.wait_for()
    assert weather.inner_text() == "-12°C"
    assert "Toronto · Snow" in weather.get_attribute("aria-label")
    assert page.locator(".tower[data-sky=snow] .precipitation").is_visible()
    assert page.locator("#clock").evaluate(r"""clock => {
        const when = new Date(clock.dateTime);
        const formatted = options => new Intl.DateTimeFormat('en-US', {
            timeZone: 'America/Toronto', hour: 'numeric', minute: '2-digit', ...options
        }).format(when).replaceAll('\u202f', ' ');
        return clock.textContent === formatted(innerWidth <= 350 ? {hourCycle: 'h23', hour: '2-digit'} : {});
    }""")
    assert page.locator(".location").evaluate("""el => el.getBoundingClientRect().right <=
        document.querySelector('.colophon .outlets').getBoundingClientRect().left""")
    # The fitted lettering can be narrower than the SVG element enclosing it.
    alignment = page.locator("#signature svg").evaluate("""el => {
        const transform = el.getScreenCTM(), box = el.viewBox.baseVal;
        const left = transform.e + box.x * transform.a;
        const right = left + box.width * transform.a;
        const tower = document.querySelector('.tower').getBoundingClientRect();
        const github = document.querySelector('.colophon .outlets a:last-child img').getBoundingClientRect();
        return [left - tower.left, right - github.right];
    }""")
    assert max(map(abs, alignment)) < 3, alignment
    return check_icon_links(page.locator(".colophon"))


def check_projects(page, width):
    page.goto(BASE + "/projects/")
    carousel = page.locator(".carousel.enhanced")
    carousel.wait_for()
    tiles = carousel.locator(".project-tile")
    assert tiles.evaluate_all("els => els.map(el => el.dataset.project)") == list(PROJECTS)
    assert not carousel.locator("button").count()
    assert carousel.locator(".project-preview img").evaluate_all("images => images.every(i => i.naturalWidth > 0)")
    assert carousel.locator(".project-tile:visible").count() == 3
    assert carousel.locator(".catalogue-products span").inner_text() == "Capture a thought"
    assert carousel.locator(".catalogue-dock img").count() == 13

    def check_front(slug):
        name, url = PROJECTS[slug]
        front = carousel.locator(f'.front[data-project="{slug}"]')
        front.wait_for()
        assert front.get_attribute("href") == url and front.get_attribute("target") == "_blank"
        assert "noopener" in front.get_attribute("rel")
        heading = carousel.locator(".front + figcaption h2.visually-hidden")
        assert heading.inner_text() == name and heading.bounding_box()["height"] <= 1
        caption = carousel.locator(".front + figcaption p")
        assert caption.inner_text().strip()
        assert caption.evaluate("p => p.offsetHeight <= parseFloat(getComputedStyle(p).lineHeight) + 1")
        assert carousel.locator("figcaption:visible").count() == 1
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        return front

    front = check_front("glatisant")
    front.focus()
    page.keyboard.press("ArrowRight")
    check_front("composable-engineering")
    page.screenshot(path=str(OUT / f"composable-{width}.png"), full_page=True, animations="disabled")
    carousel.get_by_role("button", name="Show Dumb Gull").click()
    check_front("dumb-gull")
    page.screenshot(path=str(OUT / f"dumb-gull-{width}.png"), full_page=True, animations="disabled")
    page.keyboard.press("ArrowRight")
    front = check_front("glatisant")
    # Verify a real new tab without contacting an external site.
    url = PROJECTS["glatisant"][1]
    page.context.route(url, lambda route: route.fulfill(body="Glatisant", content_type="text/plain"))
    with page.expect_popup() as popup:
        front.click()
    assert popup.value.url == url and page.url == BASE + "/projects/"
    popup.value.close()

    # A drag on the active screen rotates the carousel without opening a link.
    box = front.bounding_box()
    y = box["y"] + box["height"] / 2
    page.mouse.move(width * .68, y)
    page.mouse.down()
    page.mouse.move(width * .32, y, steps=5)
    page.mouse.up()
    check_front("composable-engineering")
    assert len(page.context.pages) == 1


def check_reading_scene(page, landscape=None):
    scene = page.locator("#inside").evaluate("""el => {
        const layer = getComputedStyle(el, '::before');
        return [layer.backgroundImage, layer.maskImage, layer.pointerEvents];
    }""")
    image, mask, events = scene
    assert image != "none" and mask != "none" and events == "none", scene
    if landscape is not None:
        assert image == landscape, (image, landscape)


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
    if file.startswith("styles/"):
        assert min(width, height) >= 280 and 0.55 < width / height < 1.25, result
    else:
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
    assert panel.locator(".themes .sample:not([hidden])").count() == 6
    assert panel.locator('.theme[aria-pressed=true]').get_attribute('data-value') == 'christmas'
    assert panel.locator('.styles button').evaluate_all("""buttons => buttons.every(b =>
        b.querySelectorAll('.sample').length === 1 && Math.abs(b.offsetWidth - buttons[0].offsetWidth) <= 1
    )""")
    assert panel.locator("#done").count() == 0
    assert panel.evaluate("(el) => parseFloat(getComputedStyle(el).borderBottomRightRadius) > 0")
    assert panel.evaluate("el => el.matches(':modal') && !el.getAnimations().length")
    assert panel.locator(".look-preview #font-proof svg").is_visible()
    panel.screenshot(path=str(OUT / f"appearance-{width}.png"))
    for variant in ("cel", "pixel", "round"):
        style = "chibi-" + variant
        panel.locator(f'[data-value="{style}"]').click()
        page.locator(f'html[data-art="{style}"] #pet .pair').wait_for()
        check_art(page.locator("#pet .pair"), f"styles/{style}/christmas")
        assert panel.locator(f'[data-value="{style}"] .sample').evaluate(
            "el => getComputedStyle(el).backgroundImage.includes('/styles/wardrobe.webp')"
        )
        assert page.locator(".cast .writing").evaluate(
            "(el, style) => getComputedStyle(el).backgroundImage.includes('/' + style + '/christmas-scenes.webp')", style
        )
    assert page.evaluate("localStorage.getItem('ci:skin')") is None
    panel.locator('[data-value="duelist"]').click()
    if width < 900:
        panel.locator('[data-part="theme"]').click()
    assert panel.locator('.themes button').evaluate_all(
        "buttons => buttons.every(b => !b.hasAttribute('aria-label') && b.querySelectorAll('.sample').length === 1)"
    )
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
        titles = {"": "Calen Irwin", "blog/": "Cale's Blog", "projects/": "Cale's Projects", "about/": "About Cale"}
        for route in [*titles, *(f"projects/{slug}/" for slug in PROJECTS)]:
            page.goto(BASE + "/" + route)
            # Interior loads delay revealing the signature, so a hidden SVG
            # alone does not guarantee that the page is ready for a screenshot.
            page.locator("html.interactive:not([data-signing]) #arrival[hidden]").wait_for(state="attached")
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(300)
            if route in titles:
                assert page.title() == titles[route]
            if route in ("about/", "blog/"):
                check_reading_scene(page)
            assert not page.locator('a[href*="/library/"], a[href="#library"]').count()
            if route == "":
                home_links = check_footer(page)
            elif route == "about/":
                assert check_icon_links(page.locator(".bio-opening")) == home_links
                assert page.locator(".bio-portrait img").evaluate("img => !!img.alt && img.naturalWidth > 0")
                assert page.locator("#greeting").evaluate("e => ['left', 'start'].includes(getComputedStyle(e).textAlign)")
                columns = page.locator(".bio-row .bio-copy").evaluate_all("els => els.map(el => el.getBoundingClientRect().x)")
                assert len(columns) >= 2
                if w > 820:
                    assert all((x > y) == (i % 2 == 0) for i, (x, y) in enumerate(zip(columns, columns[1:])))
                else:
                    assert max(columns) - min(columns) < 1
            elif route.startswith("projects/"):
                slug = route.split("/")[1] or "glatisant"
                page.locator(f'.carousel.enhanced .front[data-project="{slug}"]').wait_for()
            assert page.evaluate(
                "document.documentElement.scrollWidth <= innerWidth"
            ), (w, route, "overflow")
            page.screenshot(
                path=str(
                    OUT / f"{route.strip('/').replace('/', '-') or 'home'}-{w}.png"
                ),
                full_page=True,
            )
        check_projects(page, w)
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
                landscape = page.locator("#home .scenery").evaluate("el => getComputedStyle(el).backgroundImage")
                page.goto(BASE + "/#about")
                scenes = page.locator(".bio-row .jasper-scene")
                scenes.first.locator(".jasper-play").wait_for()
                check_reading_scene(page, landscape)
                assert scenes.count() == page.locator(".bio-row").count()
                assert scenes.locator(".jasper-play:disabled:visible").count() == scenes.count()
                assert not scenes.evaluate_all("els => els.some(el => el.getAnimations({subtree:true}).length)")
                scenes.first.screenshot(path=str(OUT / f"jasper-{theme}.png"))
                page.goto(BASE + "/#writing")
                check_art(page.locator(".desk-art .writing"), "writing" if oxford else theme + "1")
                check_reading_scene(page, landscape)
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
            assert icons.first.locator(".navlabel").evaluate("el => getComputedStyle(el).opacity === '1'")
            sprite = page.locator(".projection .still").element_handle()
            for i in range(1, icons.count()):
                prev = icons.nth(i - 1).bounding_box()
                nxt = icons.nth(i).bounding_box()
                x = (prev["x"] + prev["width"] + nxt["x"]) / 2
                page.mouse.move(x, nxt["y"] + nxt["height"] / 2)
                page.wait_for_timeout(200)
                assert sprite.evaluate("(el)=>el.isConnected")
                icons.nth(i).hover()
                assert icons.nth(i).locator(".navlabel").evaluate("el => getComputedStyle(el).opacity === '1'")
                assert sprite.evaluate("(el)=>el.isConnected")
                assert page.locator(".stage.preview").count() == 1
            page.mouse.move(0, 0)
            page.locator(".projection .still").wait_for(state="detached")
            # Tabbing out must release both the lettering and the scene on Home.
            page.keyboard.press("Tab")
            icons.last.focus()
            assert icons.last.locator(".navlabel").evaluate("el => getComputedStyle(el).opacity === '1'")
            assert page.locator(".stage.preview").count() == 1
            page.keyboard.press("Tab")
            assert page.locator(".stage.preview, .cast a.held").count() == 0
            assert icons.last.locator(".navlabel").evaluate("el => getComputedStyle(el).opacity === '0'")
        page.goto(BASE + "/blog/")
        assert page.locator(".site-header .site-nav a").count() == 3
        # Hover temporarily moves the handwritten label, never the current page.
        active = page.locator('.cast a[aria-current="page"]')
        assert active.get_attribute("aria-label") == "Writing"
        assert active.evaluate("el => getComputedStyle(el, '::after').content === 'none'")
        for i, icon in enumerate(page.locator(".cast a").all()):
            icon.hover()
            assert page.locator(".cast .navlabel").evaluate_all(
                "els => els.map(el => getComputedStyle(el).opacity)"
            ) == ["1" if n == i else "0" for n in range(3)]
        page.mouse.move(0, 0)
        page.wait_for_function("""getComputedStyle(document.querySelector('.cast a[aria-current] .navlabel')).opacity === '1'""")
        active.hover()
        box, tag = active.bounding_box(), active.locator("svg.navlabel").bounding_box()
        # The lettering sits in front of the top of the artwork, even when it lifts.
        assert 0 <= tag["y"] < box["y"]
        overlap = (tag["y"] + tag["height"] - box["y"]) / box["height"]
        assert 0.16 <= overlap <= 0.35, (w, tag, box)
        assert tag["x"] < box["x"] + box["width"] < tag["x"] + tag["width"]
        assert active.locator("svg.navlabel").evaluate("el => Number(getComputedStyle(el).zIndex) > 0")
        # A legacy CV link opens the full printable document.
        page.goto(BASE + "/#cv")
        page.wait_for_url("**/cv/")
        page.locator("#inside .about-cv").wait_for()
        check_reading_scene(page)
        assert page.locator("#inside .about-cv h2", has_text="Experience").count() == 1
        assert page.locator("#inside .about-cv #research-and-patents").is_visible()
        assert page.locator(".about-cv .cvlinks a[href='/files/calen-irwin-cv.pdf']").is_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.evaluate("document.fonts.ready")
        page.screenshot(path=str(OUT / f"resume-{w}.png"), full_page=True)
        if w == 1440:
            page.emulate_media(media="print")
            assert page.locator("#inside").evaluate("el => getComputedStyle(el, '::before').backgroundImage") == "none"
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
    assert page.locator(".carousel .project-tile").count() == len(PROJECTS)
    for slug, (name, url) in PROJECTS.items():
        link = page.locator(f'.project-tile[data-project="{slug}"]')
        assert link.is_visible() and link.get_attribute("href") == url
        assert link.get_attribute("target") == "_blank"
        assert page.get_by_role("heading", name=name, exact=True).is_visible()
    page.goto(BASE + "/")
    assert page.locator(".big-footer-name").is_visible()
    home_links = check_icon_links(page.locator(".colophon"))
    check_art(page.locator("#pet .pair"), "christmas")
    assert page.get_by_role("link", name="About").get_attribute("href") == "/about/"
    page.get_by_role("link", name="About").click()
    assert "my fluffy boy Jasper" in page.locator(".jasper-spotlight").inner_text()
    assert "Last Month in AI" in page.locator("#bio").inner_text()
    assert page.locator(".jasper-poster:visible").count() == page.locator(".bio-row").count() > 0
    assert not page.locator(".jasper-play:visible").count()
    assert check_icon_links(page.locator(".bio-opening")) == home_links
    assert page.get_by_role("link", name="View résumé (PDF)").is_visible()
    assert not page.get_by_role("link", name="Books & music").count()
    page.goto(BASE + "/cv/")
    assert page.locator("#cv h2", has_text="Experience").is_visible()
    report.append({"noJavaScript": "project previews, destination links and the home footer passed"})
    b.close()
(OUT / "portfolio-qa.json").write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report, indent=2))

server.shutdown()
