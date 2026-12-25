(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const name = (e, url) => {
    if (!e.viewTransition || !url) return;
    const link = [...document.querySelectorAll(':is(.entry,.first) h3 a')].find((a) => a.href === url);
    const picture = link ? link.closest('.entry,.first').querySelector('svg') : document.querySelector('.lead-picture>div');
    if (!picture) return;
    picture.style.viewTransitionName = 'picture';
    const clear = () => { picture.style.viewTransitionName = ''; };
    e.viewTransition.finished.then(clear, clear);
  };
  addEventListener('pageswap', (e) => name(e, e.activation?.entry?.url));
  addEventListener('pagereveal', (e) => name(e, globalThis.navigation?.activation?.from?.url));
})();
