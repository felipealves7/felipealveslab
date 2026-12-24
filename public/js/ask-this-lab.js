// Ask this lab: the live box on /lab/brazil-lockdown-power-load. A visitor picks a state and reads its
// overview, saved with the page, or types a question, which goes to the Worker's /ask-the-lab route. The
// starter and recorded answers are in the page's HTML, so the page is complete when the Worker is
// unreachable or the day's questions are used up.
(function () {
  var root = document.getElementById('ask-lab-live');
  if (!root) return;
  var api = root.getAttribute('data-api');
  var saved = document.getElementById('ask-lab-places');
  var places = saved ? JSON.parse(saved.textContent) : null;
  var FALLBACK = 'The answers on this page still stand, and you can still pick a state.';
  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function facts(out, list) {
    list = list.filter(function (f) { return f[1]; });
    if (!list.length) return;
    var dl = el('dl');
    list.forEach(function (f) { dl.appendChild(el('dt', f[0])); dl.appendChild(el('dd', f[1])); });
    out.appendChild(dl);
  }
  function overview(out, o) {
    out.appendChild(el('h4', o.title));
    o.facts.forEach(function (f) {
      var p = el('p', undefined, 'ask-answer');
      p.appendChild(el('strong', f[0] + '. '));
      p.appendChild(el('span', f[1]));
      out.appendChild(p);
    });
    facts(out, [['Worth knowing', o.note], ['Source', o.source]]);
  }
  function show(out, d) {
    if (d.synthetic) out.appendChild(el('p', 'Synthetic data: this answer comes from the Lab\u2019s synthetic ledger.', 'ask-note'));
    // A general question's answer is its overview; the overview's title says the rest.
    var general = d.outcome === 'answer' && d.overview;
    if (!general) out.appendChild(el('p', d.text, 'ask-answer'));
    if (d.note) out.appendChild(el('p', d.note, 'ask-answer'));
    if (!d.overview) facts(out, [['How it is measured', d.definition], ['Worth knowing', d.caveat], ['Source', d.source]]);
    if (d.overview) {
      if (!general) out.appendChild(el('p', 'Here is what it does have:', 'ask-answer'));
      overview(out, d.overview);
    }
    if (d.suggestions && d.suggestions.length) {
      var ul = el('ul', undefined, 'ask-next');
      d.suggestions.forEach(function (q) {
        var li = el('li');
        var b = el('button', q);
        b.type = 'button';
        b.addEventListener('click', function () { input.value = q; ask(q); });
        li.appendChild(b);
        ul.appendChild(li);
      });
      out.appendChild(ul);
    }
  }

  var form = el('form');
  var label = el('label', places ? 'Or ask in your own words. Any city or state in Brazil works.' : 'Ask in your own words. Any city or state in Brazil works.');
  label.setAttribute('for', 'ask-lab-q');
  var input = el('input'); input.id = 'ask-lab-q'; input.type = 'text'; input.maxLength = 300; input.autocomplete = 'off';
  input.placeholder = 'How was Balne\u00e1rio Cambori\u00fa?';
  var btn = el('button', 'Ask'); btn.type = 'submit';
  var live = el('div'); live.setAttribute('aria-live', 'polite');
  form.appendChild(label); form.appendChild(input); form.appendChild(btn);

  root.textContent = '';
  if (places) {
    var pick = el('div', undefined, 'ask-pick');
    var pickLabel = el('label', 'Pick a state to see how its 2020 went');
    pickLabel.setAttribute('for', 'ask-lab-place');
    var select = el('select'); select.id = 'ask-lab-place';
    var option = function (value, text) { var o = el('option', text); o.value = value; select.appendChild(o); };
    var name = function (o) { return o.title.replace(/ in 2020$/, '').replace(/^The /, ''); };
    option('', 'Choose a place');
    option('brazil', 'Brazil as a whole');
    Object.keys(places.states).sort(function (a, b) { return name(places.states[a]).localeCompare(name(places.states[b]), 'pt'); })
      .forEach(function (s) { option(s, name(places.states[s])); });
    select.addEventListener('change', function () {
      if (!select.value) return;
      turn += 1; // an answer still on its way belongs to an earlier question
      live.textContent = '';
      overview(live, select.value === 'brazil' ? places.brazil : places.states[select.value]);
    });
    pick.appendChild(pickLabel); pick.appendChild(select);
    root.appendChild(pick);
  }
  root.appendChild(form);
  root.appendChild(live);

  var turn = 0;
  function ask(q) {
    if (!q || btn.disabled) return;
    var mine = ++turn;
    var current = function () { return mine === turn; };
    if (select) select.value = '';
    live.textContent = 'Asking\u2026';
    btn.disabled = true;
    var stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, 40000);
    fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q }), signal: stop.signal })
      .then(function (r) { return r.json().then(function (d) { return [r.status, d]; }); })
      .then(function (res) {
        if (!current()) return;
        live.textContent = '';
        if (res[0] === 200 && res[1].text) { show(live, res[1]); return; }
        live.appendChild(el('p', (res[1].message || 'The live box could not answer.') + ' ' + FALLBACK));
      })
      .catch(function () { if (current()) live.textContent = 'The live box can\u2019t be reached just now. ' + FALLBACK; })
      .then(function () { clearTimeout(timer); btn.disabled = false; });
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); ask(input.value.trim()); });
})();
