// "Six ULDs, and the wrong six" on /work/uld-planning. The page shows one synthetic flight with the right number
// of ULDs and the wrong mix. This shows the buttons: a registered ULD goes back to the pool, and a ULD chosen in
// the pool takes an open slot, by button or by dragging. It reads everything from the page and loads nothing.
(function () {
  var root = document.querySelector('[data-um]');
  if (!root) return;
  var places = root.querySelectorAll('[data-um-place]');
  var units = root.querySelectorAll('[data-um-unit]');
  var rows = root.querySelectorAll('[data-um-class]');
  var line = root.querySelector('[data-um-line]');
  var help = root.querySelector('[data-um-help]');
  var reset = root.querySelector('[data-um-reset]');
  var total = root.querySelector('[data-um-total]');
  var home = [];
  var chosen = null;
  var dragged = null;
  var i;

  function place(id) {
    for (var p = 0; p < places.length; p++) if (places[p].getAttribute('data-um-place') === id) return places[p];
    return null;
  }
  function placeOf(unit) {
    for (var p = 0; p < places.length; p++) {
      var held = places[p].querySelectorAll('[data-um-unit]');
      for (var u = 0; u < held.length; u++) if (held[u] === unit) return places[p];
    }
    return null;
  }
  function idOf(el) { return el.getAttribute('data-um-place'); }
  function isSlot(el) { return idOf(el) !== 'pool' && idOf(el).indexOf('extra:') !== 0; }
  function isEmpty(el) { return !el.querySelector('[data-um-unit]'); }
  function classOf(id) { return id === 'pool' ? null : id.indexOf('extra:') === 0 ? id.slice(6) : id.replace(/-\d+$/, ''); }
  var pool = place('pool');

  function gap(short) { return short > 0 ? short + ' short' : short < 0 ? -short + ' extra' : 'matches'; }

  function update() {
    var count = {};
    var needed = 0;
    var registered = 0;
    var gaps = [];
    var n;
    for (n = 0; n < units.length; n++) {
      var cls = classOf(idOf(placeOf(units[n])));
      if (cls) { count[cls] = (count[cls] || 0) + 1; registered += 1; }
      var inPool = !cls;
      var act = units[n].querySelector('[data-um-act]');
      act.hidden = false;
      act.textContent = inPool ? (chosen === units[n] ? 'Chosen' : 'Choose') : 'Release';
      act.setAttribute('aria-label', act.textContent + ' ' + units[n].querySelector('[data-um-id]').textContent + (inPool ? '' : ' to the pool'));
      act.setAttribute('aria-pressed', String(chosen === units[n]));
      units[n].setAttribute('draggable', String(inPool));
    }
    for (n = 0; n < rows.length; n++) {
      var want = Number(rows[n].getAttribute('data-um-needed'));
      var have = count[rows[n].getAttribute('data-um-class')] || 0;
      var cell = rows[n].querySelector('[data-um-gap]');
      needed += want;
      rows[n].querySelector('[data-um-registered]').textContent = String(have);
      cell.textContent = gap(want - have);
      cell.setAttribute('data-um-off', String(want !== have));
      if (want !== have) gaps.push(rows[n].getAttribute('data-um-name').toLowerCase() + ' is ' + gap(want - have));
    }
    total.textContent = String(registered);
    line.textContent = registered + ' of ' + needed + ' ULDs registered'
      + (gaps.length ? (registered === needed ? ', but the mix is wrong' : '') + ': ' + gaps.join(', ') + '.' : ', and the mix is right.');
    for (n = 0; n < places.length; n++) {
      var empty = isEmpty(places[n]);
      var put = places[n].querySelector('[data-um-put]');
      var ready = empty && !!chosen && isSlot(places[n]);
      places[n].querySelector('[data-um-open]').hidden = !empty || ready;
      if (put) put.hidden = !ready;
    }
    help.textContent = !gaps.length ? 'The same six ULDs, and now the flight has what it asked for.'
      : chosen ? 'Now pick the open slot it should fill.'
      : isEmpty(pool) ? 'Release the extra ULD to the pool.'
      : 'Choose a ULD in the pool, or drag it to an open slot.';
  }

  function register(unit, slot) {
    if (!unit || placeOf(unit) !== pool || !isSlot(slot) || !isEmpty(slot)) return;
    slot.appendChild(unit);
    chosen = null;
    update();
    unit.querySelector('[data-um-act]').focus();
  }

  function onAct(unit) {
    return function () {
      if (placeOf(unit) === pool) {
        chosen = chosen === unit ? null : unit;
      } else {
        pool.appendChild(unit);
        chosen = null;
      }
      update();
      unit.querySelector('[data-um-act]').focus();
    };
  }
  function onDrag(unit) {
    return function (event) {
      dragged = unit;
      if (event.dataTransfer) event.dataTransfer.setData('text/plain', unit.querySelector('[data-um-id]').textContent);
    };
  }
  function wire(slot) {
    var put = slot.querySelector('[data-um-put]');
    if (put) put.addEventListener('click', function () { register(chosen, slot); });
    slot.addEventListener('dragover', function (event) { if (dragged && isSlot(slot) && isEmpty(slot)) event.preventDefault(); });
    slot.addEventListener('drop', function (event) { event.preventDefault(); register(dragged, slot); dragged = null; });
  }

  for (i = 0; i < units.length; i++) {
    home.push(placeOf(units[i]));
    units[i].querySelector('[data-um-act]').addEventListener('click', onAct(units[i]));
    units[i].addEventListener('dragstart', onDrag(units[i]));
    units[i].addEventListener('dragend', function () { dragged = null; });
  }
  for (i = 0; i < places.length; i++) wire(places[i]);
  reset.addEventListener('click', function () {
    chosen = null;
    for (var n = 0; n < units.length; n++) home[n].appendChild(units[n]);
    update();
  });
  reset.hidden = false;
  update();
})();
