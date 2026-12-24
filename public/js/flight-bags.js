// "Twelve bags, four moments" on /work/flight-status. The page shows how many bags are in each state at four
// moments, and the bags at one of them. This shows the buttons that change the moment and choose a state. Every word
// and number is already in the page; it loads nothing.
(function () {
  var root = document.querySelector('[data-fb]');
  if (!root) return;
  var moments = root.querySelectorAll('[data-fb-moment]');
  var filters = root.querySelectorAll('[data-fb-filter]');
  var groups = root.querySelectorAll('[data-fb-buttons]');
  var cells = root.querySelectorAll('[data-fb-col]');
  var bags = root.querySelectorAll('[data-fb-bag]');
  var moment = null;
  var filter = 'all';
  var i;

  function at(el, name) { return el.getAttribute(name).split('|')[Number(moment.getAttribute('data-fb-moment'))]; }

  function update() {
    var shown = 0;
    var n;
    for (n = 0; n < moments.length; n++) moments[n].setAttribute('aria-pressed', String(moments[n] === moment));
    for (n = 0; n < filters.length; n++) filters[n].setAttribute('aria-pressed', String(filters[n].getAttribute('data-fb-filter') === filter));
    for (n = 0; n < cells.length; n++) cells[n].setAttribute('data-fb-on', String(cells[n].getAttribute('data-fb-col') === moment.getAttribute('data-fb-moment')));
    for (n = 0; n < bags.length; n++) {
      var name = at(bags[n], 'data-fb-names');
      bags[n].querySelector('[data-fb-state]').textContent = name;
      bags[n].querySelector('[data-fb-last]').textContent = at(bags[n], 'data-fb-lasts');
      bags[n].setAttribute('data-fb-alert', String(name === 'Must come off'));
      bags[n].hidden = filter !== 'all' && at(bags[n], 'data-fb-states') !== filter;
      if (!bags[n].hidden) shown++;
    }
    root.querySelector('[data-fb-line]').textContent = moment.getAttribute('data-fb-text');
    root.querySelector('[data-fb-now]').textContent = moment.textContent;
    root.querySelector('[data-fb-none]').hidden = shown > 0;
  }

  for (i = 0; i < moments.length; i++) {
    if (moments[i].getAttribute('aria-pressed') === 'true') moment = moments[i];
    moments[i].addEventListener('click', function (event) { moment = event.currentTarget; update(); });
  }
  for (i = 0; i < filters.length; i++) {
    filters[i].addEventListener('click', function (event) { filter = event.currentTarget.getAttribute('data-fb-filter'); update(); });
  }
  for (i = 0; i < groups.length; i++) groups[i].hidden = false;
  update();
})();
