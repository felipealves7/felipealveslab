// "Same title, different work" on /work/baggage-discovery. The page shows six synthetic people grouped by the
// work they do. This adds a switch that moves the same cards into groups by job title and back, and slides
// each card to its new place unless the reader prefers reduced motion. It reads everything from the page,
// loads nothing, and changes no words but the summary line.
(function () {
  var root = document.querySelector('[data-st]');
  if (!root) return;
  var bar = root.querySelector('[data-st-switch]');
  var summary = root.querySelector('[data-st-summary]');
  var other = root.querySelector('[data-st-other]');
  var buttons = root.querySelectorAll('[data-st-by]');
  var groups = root.querySelectorAll('[data-st-group]');
  var found = root.querySelectorAll('[data-st-person]');
  var cards = [];
  var i;
  for (i = 0; i < found.length; i++) cards.push(found[i]);
  var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function listFor(key) {
    for (var g = 0; g < groups.length; g++) {
      if (groups[g].getAttribute('data-st-group') === key) return groups[g].querySelector('[data-st-people]');
    }
    return null;
  }

  function show(by) {
    var before = [];
    var c;
    if (!calm) for (c = 0; c < cards.length; c++) before.push(cards[c].getBoundingClientRect());
    for (c = 0; c < groups.length; c++) groups[c].hidden = groups[c].getAttribute('data-st-group').indexOf(by + ':') !== 0;
    for (c = 0; c < cards.length; c++) {
      var list = listFor(by + ':' + cards[c].getAttribute('data-' + by));
      if (list) list.appendChild(cards[c]);
    }
    for (c = 0; c < buttons.length; c++) buttons[c].setAttribute('aria-pressed', String(buttons[c].getAttribute('data-st-by') === by));
    summary.textContent = summary.getAttribute('data-st-' + by);
    if (calm) return;
    // Each card starts where it was and slides to where it is now.
    var moved = [];
    for (c = 0; c < cards.length; c++) {
      var now = cards[c].getBoundingClientRect();
      var dx = before[c].left - now.left;
      var dy = before[c].top - now.top;
      if (!dx && !dy) continue;
      cards[c].style.transition = 'none';
      cards[c].style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      moved.push(cards[c]);
    }
    if (!moved.length) return;
    root.getBoundingClientRect();
    for (c = 0; c < moved.length; c++) {
      moved[c].style.transition = '';
      moved[c].style.transform = '';
    }
  }

  for (i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener('click', function (event) {
      var by = event.currentTarget.getAttribute('data-st-by');
      if (event.currentTarget.getAttribute('aria-pressed') !== 'true') show(by);
    });
  }
  bar.hidden = false;
  if (other) other.hidden = true;
})();
