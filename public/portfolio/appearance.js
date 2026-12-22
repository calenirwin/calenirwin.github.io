// Apply only known choices, before the first paint. Keep the original keys and ?type= links.
(() => {
  const root = document.documentElement;
  const { art, themes, fonts } = JSON.parse(document.getElementById('appearance-options').textContent);
  const select = (items, value) => items.find((item) => item.id === value)?.id;
  const read = (key) => {
    try {
      return localStorage.getItem('ci:' + key);
    } catch {
      return null;
    }
  };
  const query = new URL(location.href).searchParams;
  root.dataset.skin = select(themes, read('skin')) || root.dataset.skin;
  root.dataset.art = select(art, read('art')) || root.dataset.art;
  root.dataset.type =
    select(fonts, query.get('type')) || select(fonts, read('type')) || root.dataset.type;
})();
