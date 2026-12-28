// Runs before navigation. Downloading the artwork and signing happen concurrently.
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

  const penUp = 920, hold = 150, travel = 520;
  function draw(t, age, lengths) {
    const ink = [ease(t, -48, 430), ease(t, 485, penUp)];
    strokes.forEach((path, i) => {
      path.style.opacity = ink[i] ? '1' : '0';
      path.style.strokeDashoffset = lengths[i] * (1 - ink[i]);
      path.style.stroke = age > 285 ? 'currentColor' : 'url(#ink)';
    });
    nib.style.opacity = 1 - ease(age, 0, 270);
    if (age > 270) return;
    const [c, i] = strokes.map((path, n) => path.getPointAtLength(ink[n] * lengths[n]));
    const pass = ease(t, 430, 485);
    const lift = ease(t, penUp, 1160);
    const x = mix(mix(c.x, i.x, pass), 79, lift) + 4 * Math.sin(Math.PI * lift);
    const y = mix(mix(c.y, i.y, pass) - 2 * Math.sin(Math.PI * pass), 17, lift);
    const pulse = .88 + .1 * Math.sin(t / 290) + .28 * Math.sin(Math.PI * lift);
    nib.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + pulse + ')');
    glints.style.opacity = ease(t, penUp, 1070);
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

  function destination() {
    const logo = document.querySelector('.signature-link svg')?.getBoundingClientRect();
    if (!logo?.width) return;
    svg.style.transform = '';
    const box = svg.getBoundingClientRect();
    return {
      x: logo.x + logo.width / 2 - box.x - box.width / 2,
      y: logo.y + logo.height / 2 - box.y - box.height / 2,
      scale: Math.min(logo.width / box.width, logo.height / box.height),
    };
  }

  function start(host, initial = false) {
    if (active?.initial) return active.finish;
    cancel();
    const wait = active = { initial, host, finish };
    let startTime, leaving, target, lengths;
    if (initial) root.dataset.signing = 'waiting';
    wait.expiry = setTimeout(cancel, 7500);
    function reveal() {
      if (host && (!host.isConnected || !host.getClientRects().length)) return cancel();
      host?.classList.add('arriving');
      host?.append(loader);
      loader.hidden = false;
      // In an illustration slot use the finished monogram. No stroke can be
      // interrupted when the requested artwork arrives during navigation.
      if (!initial || reduced.matches) {
        strokes.forEach(path => path.removeAttribute('style'));
        nib.style.opacity = 0;
        return;
      }
      lengths = strokes.map(path => path.getTotalLength());
      strokes.forEach((path, i) => { path.style.strokeDasharray = lengths[i]; });
      draw(0, 0, lengths);
      wait.frame = requestAnimationFrame(render);
    }

    function render(now) {
      startTime ??= now;
      const t = now - startTime;
      // An early decode never speeds up either stroke. A slow one holds the signed mark.
      if (wait.ready && !target && t >= penUp + hold) {
        target = destination();
        if (!target) return cancel();
        leaving = now;
        root.dataset.signing = 'settling';
      }
      const age = target ? now - leaving : 0;
      if (age >= travel) return cancel();
      draw(t, age, lengths);
      if (target) {
        const back = ease(age, 0, travel);
        const arc = Math.sin(back * Math.PI);
        const x = back * target.x - innerWidth * .025 * arc;
        const y = back * target.y + innerHeight * .036 * arc;
        svg.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + (-.045 * arc) +
          'rad) scale(' + mix(1, target.scale, back) + ')';
      }
      wait.frame = requestAnimationFrame(render);
    }

    function finish() {
      if (active !== wait) return;
      if (!initial || loader.hidden || reduced.matches) return cancel();
      wait.ready = true;
    }
    // Always sign on arrival at home. Fast inner pages and navigation skip the overlay.
    if (initial && root.dataset.page === 'home' && !root.dataset.opening) reveal();
    else wait.delay = setTimeout(reveal, 190);
    return finish;
  }

  for (const event of ['pointerdown', 'keydown', 'wheel', 'pagehide']) {
    window.addEventListener(event, cancel, { passive: true, capture: true });
  }
  let blending;
  function stopBlend() {
    blending?.skipTransition();
    blending = null;
    delete root.dataset.blending;
  }
  // Use the same outgoing viewport for hash routes and full page links.
  // Restore capture before another route, even if this blend was cut short.
  function blend(transition) {
    blending = transition;
    root.dataset.blending = '';
    const done = () => {
      if (blending !== transition) return;
      blending = null;
      delete root.dataset.blending;
    };
    transition.finished.then(done, done);
  }
  reduced.addEventListener('change', () => { cancel(); stopBlend(); });
  window.addEventListener('pageswap', stopBlend);
  window.addEventListener('pagereveal', event => {
    if (!event.viewTransition) return;
    cancel();
    blend(event.viewTransition);
  });
  if (window.portfolioArt.opening && !reduced.matches) start(null, true);
  return { start, cancel, finish: () => active?.finish(), blend, stopBlend };
})();
