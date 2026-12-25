// Steps through "Same question, two answers" on /lab/ask-the-ledger. The questions are already in the page
// (src/lib/lab/pairs.mjs), so this only shows one at a time and adds the buttons. Nothing is loaded.
(() => {
  const box = document.querySelector('[data-pairs]');
  const step = box && box.querySelector('.pairs-step');
  if (!step) return;
  const pairs = [...box.querySelectorAll('.pair')];
  let at = 0;

  const count = document.createElement('span');
  count.setAttribute('aria-live', 'polite');
  const button = (text, by) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'button';
    b.textContent = text;
    b.addEventListener('click', () => show(at + by));
    return b;
  };
  const show = (to) => {
    at = (to + pairs.length) % pairs.length;
    pairs.forEach((pair, i) => { pair.hidden = i !== at; });
    count.textContent = `Question ${at + 1} of ${pairs.length}`;
  };
  step.replaceChildren(count, button('Previous', -1), button('Next question', 1));
  show(0);
})();
