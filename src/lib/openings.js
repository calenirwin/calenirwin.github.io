// Inline so that a cold deep link has a screen while the route module is in transit.
// A request owns its timers, decode and frame loop. Never await a film to mount a page.
window.openings = (() => {
  const screen = document.getElementById('arrival');
  const posters = JSON.parse(screen.dataset.posters);
  screen.removeAttribute('data-posters');
  const canvas = screen.querySelector('canvas');
  const skip = screen.querySelector('.skip-film');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const { scene, first, initial, intro, constrained, once, size } = window.portfolioArt;
  const now = () => performance.now();
  let active;

  function stop(job) {
    if (!job || job !== active) return;
    active = null;
    for (const timer of job.timers) clearTimeout(timer);
    job.dispose?.();
    screen.hidden = true;
    delete document.documentElement.dataset.staging;
    delete screen.dataset.painted;
    delete screen.dataset.leaving;
    canvas.width = canvas.height = 1;
    if (job.trigger?.isConnected && (document.activeElement === skip || document.activeElement === document.body)) {
      job.trigger.focus({ preventScroll: true });
    }
  }
  function dismiss(job, instant = false) {
    if (!job || job !== active) return;
    if (instant) return stop(job);
    if (job.leaving) return;
    job.leaving = true;
    if (screen.hidden || motion.matches) return stop(job);
    delete document.documentElement.dataset.staging;
    screen.dataset.leaving = '';
    job.after(405, () => stop(job));
  }
  function reveal(job) {
    if (job !== active || job.leaving || !job.ready) return;
    // The first catch can finish on fast networks. Slow artwork, missing images,
    // return visits and every interior link release as soon as content is ready.
    if (job.intro && !job.started && !job.failed && now() - job.ready < 320) return;
    if (job.intro && job.started && !job.failed && job.ready - job.started < 1550) {
      const remaining = Math.min(job.started + 1550, job.ready + 1800) - now();
      if (remaining > 1) return job.after(remaining, () => dismiss(job));
    }
    dismiss(job);
  }
  async function decode(name) {
    const art = new Image();
    art.fetchPriority = 'high';
    art.src = '/portfolio/films/' + name;
    await art.decode();
    return art;
  }
  function start(page, sub, { intro, trigger } = {}) {
    stop(active);
    if (!first(page, sub)) return () => {};
    const kind = scene(page, sub);
    if (!trigger) document.documentElement.dataset.staging = '';
    const job = active = { timers: [], intro, trigger, after(ms, fn) {
      this.timers.push(setTimeout(() => { if (job === active) fn(); }, ms));
    } };
    async function show() {
      if (job.leaving) return;
      screen.dataset.scene = kind;
      screen.style.setProperty('--plate', 'url(' + posters[kind] + ')');
      screen.querySelector('[role=status]').textContent = trigger ? 'Jasper playing fetch' : 'Loading';
      screen.hidden = false;
      if (trigger) skip.focus({ preventScroll: true });
      if (constrained && !trigger) return;
      const suffix = size();
      try {
        const [{ project }, backdrop, actor] = await Promise.all([
          import('/portfolio/films.js'),
          decode(kind + suffix + '.avif'),
          kind === 'fetch' ? decode('jasper' + suffix + '.avif') :
            kind === 'story' ? decode('train.webp') : null,
        ]);
        if (active !== job || job.leaving) return;
        job.dispose = project(canvas, kind, backdrop, actor, motion.matches);
        job.started = now();
        screen.dataset.painted = '';
        if (intro) {
          try { sessionStorage.setItem(once, '1'); } catch { /* Optional. */ }
        }
        if (trigger) job.after(2610, () => dismiss(job));
      } catch {
        job.failed = true;
        if (trigger) dismiss(job);
      }
      reveal(job);
    }
    job.after(7800, () => dismiss(job));
    if (intro || trigger) show();
    else job.after(180, show);
    return () => {
      if (active !== job || job.leaving || job.ready) return;
      job.ready = now();
      if (intro && !job.started) job.after(330, () => reveal(job));
      reveal(job);
    };
  }
  screen.onclick = () => dismiss(active);
  document.addEventListener('keydown', e => {
    if (screen.hidden) return;
    if (e.key === 'Escape' || e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') {
      // Escape closes the film, never the chapter behind it.
      if (e.key !== 'Tab') {
        e.preventDefault();
        e.stopPropagation();
      }
      dismiss(active, true);
    }
  }, true);
  window.addEventListener('wheel', () => dismiss(active, true), { passive: true });
  screen.addEventListener('touchmove', () => dismiss(active, true), { passive: true });
  motion.addEventListener('change', () => stop(active));
  window.addEventListener('pagehide', () => stop(active));
  let boot = start(...initial, { intro });
  return {
    begin(page, sub) {
      const pending = boot;
      boot = null;
      return pending && page === initial[0] && (sub || '') === (initial[1] || '') ? pending : start(page, sub);
    },
    cancel() { stop(active); },
    replay(trigger) { start('home', '', { trigger }); },
  };
})();
