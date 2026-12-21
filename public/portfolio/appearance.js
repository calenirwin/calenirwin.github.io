try {
  const theme = localStorage.getItem('ci:skin');
  if (['dusk', 'quest', 'north', 'coast', 'folly'].includes(theme))
    document.documentElement.dataset.skin = theme;
  const style = new URL(location.href).searchParams.get('type') || localStorage.getItem('ci:type');
  if (['folio', 'novel', 'storybook', 'legend', 'marquee', 'classic'].includes(style)) document.documentElement.dataset.type = style;
} catch {}
