// Runs before the navigation module, including on a slow direct link.
// Each wait owns its completion callback, so old image decodes cannot close a new wait.
window.portfolioArt.arrival = (() => {
  const root = document.documentElement;
  const loader = document.getElementById('arrival');
  const svg = loader.querySelector('svg');
  const nib = svg.querySelector('.nib');
  const glints = nib.querySelector('.glints');
  const strokes = [...svg.querySelectorAll('g[stroke] path')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mix = (a, b, p) => a + (b - a) * p;
  function ease(t, start, end) {
    const p = Math.max(0, Math.min(1, (t - start) / (end - start)));
    return p * p * (3 - 2 * p);
  }

  function draw(t, age, lengths) {
    // As the page becomes ready, finish any incomplete letters while moving home.
    const full = ease(age, .02, .49);
    const ink = [mix(ease(t, -.08, .72), 1, full), mix(ease(t, .818, 1.54), 1, full * full)];
    strokes.forEach((path, i) => {
      path.style.opacity = ink[i] ? '1' : '0';
      path.style.strokeDashoffset = lengths[i] * (1 - ink[i]);
      path.style.stroke = age > .55 ? 'currentColor' : 'url(#ink)';
    });
    nib.style.opacity = 1 - ease(age, .06, .55);
    if (age > .55) return;
    const [c, i] = strokes.map((path, n) => path.getPointAtLength(ink[n] * lengths[n]));
    const pass = ease(t, .717, .822);
    const lift = ease(t, 1.55, 2.105);
    const x = mix(mix(c.x, i.x, pass), 80 + 2 * Math.sin(t * 1.86), lift) + 6 * Math.sin(Math.PI * lift);
    const y = mix(mix(c.y, i.y, pass) - 1.9 * Math.sin(Math.PI * pass), 18.5 + 2.6 * Math.cos(t * 2.6 + 1), lift);
    const pulse = .88 + .12 * Math.sin(t * 3.5) + .25 * Math.sin(Math.PI * lift);
    nib.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + pulse + ')');
    glints.style.opacity = ease(t, 1.72, 2.03);
  }

  let active;
  function cancel() {
    if (!active) return;
    clearTimeout(active.delay);
    clearTimeout(active.expiry);
    cancelAnimationFrame(active.frame);
    active.host?.classList.remove('arriving');
    active = null;
    loader.hidden = true;
    if (loader.parentElement !== document.body) document.body.append(loader);
    svg.style.transform = '';
    delete root.dataset.signing;
  }

  function start(host, initial = false) {
    // Hand the same drawing from the HTML to the router and then to image decoding.
    if (active?.initial) return active.finish;
    cancel();
    const wait = active = { initial, host, finish };
    let startTime, leaving, target, lengths;
    if (initial) root.dataset.signing = 'waiting';
    wait.expiry = setTimeout(cancel, 7500);
    wait.delay = setTimeout(() => {
      if (host && (!host.isConnected || !host.getClientRects().length)) return cancel();
      host?.classList.add('arriving');
      host?.append(loader);
      loader.hidden = false;
      if (reduced.matches) {
        strokes.forEach(path => path.removeAttribute('style'));
        nib.style.opacity = 0;
        return;
      }
      lengths = strokes.map(path => path.getTotalLength());
      strokes.forEach((path, i) => { path.style.strokeDasharray = lengths[i]; });
      startTime = performance.now();
      render(startTime);
    }, 190);

    function render(now) {
      const t = (now - startTime) / 1000;
      const age = leaving ? (now - leaving) / 1000 : 0;
      if (age >= .812) return cancel();
      draw(t, age, lengths);
      const back = ease(age, .021, .812);
      const arc = Math.sin(back * Math.PI);
      const breath = 1 + .017 * Math.sin(t * 3.18 - .6);
      if (target) {
        const x = back * target.x - innerWidth * .036 * arc;
        const y = back * target.y + innerHeight * .055 * arc;
        svg.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + (-.045 * arc) +
          'rad) scale(' + mix(breath, target.scale, back) + ')';
      } else svg.style.transform = 'scale(' + breath + ')';
      wait.frame = requestAnimationFrame(render);
    }

    function finish() {
      if (active !== wait || leaving) return;
      if (!initial || !startTime || reduced.matches) return cancel();
      const logo = document.querySelector('.signature-link svg')?.getBoundingClientRect();
      if (!logo?.width) return cancel();
      svg.style.transform = '';
      const box = svg.getBoundingClientRect();
      target = {
        x: logo.x + logo.width / 2 - box.x - box.width / 2,
        y: logo.y + logo.height / 2 - box.y - box.height / 2,
        scale: Math.min(logo.width / box.width, logo.height / box.height),
      };
      leaving = performance.now();
      root.dataset.signing = 'settling';
    }
    return finish;
  }

  // The artwork never intercepts a click or makes a visitor wait to navigate.
  for (const event of ['pointerdown', 'keydown', 'wheel', 'pagehide']) {
    window.addEventListener(event, cancel, { passive: true, capture: true });
  }
  reduced.addEventListener('change', cancel);
  if (window.portfolioArt.opening && !reduced.matches) start(null, true);
  return { start, cancel, finish: () => active?.finish() };
})();
