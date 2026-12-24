// "The same 40 flights, two ways" on /work/bags-at-risk. The page shows 40 synthetic flights by stage of handling, and
// the same flights as a list under them. This adds a switch that shows one view at a time, starting with the
// stages. It reads everything from the page, loads nothing and changes no words.
(function () {
  var root = document.querySelector('[data-fs]');
  if (!root) return;
  var buttons = root.querySelectorAll('[data-fs-by]');
  var views = root.querySelectorAll('[data-fs-view]');

  function show(by) {
    var i;
    for (i = 0; i < views.length; i++) views[i].hidden = views[i].getAttribute('data-fs-view') !== by;
    for (i = 0; i < buttons.length; i++) buttons[i].setAttribute('aria-pressed', String(buttons[i].getAttribute('data-fs-by') === by));
  }

  for (var b = 0; b < buttons.length; b++) {
    buttons[b].addEventListener('click', function (event) { show(event.currentTarget.getAttribute('data-fs-by')); });
  }
  root.querySelector('[data-fs-switch]').hidden = false;
  show('stage');
})();
