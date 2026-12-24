// Ask this lab: the live box on /lab/brazil-lockdown-power-load. It posts one question to the Worker's
// /ask-the-lab route and shows the governed answer. The recorded answers above it are in the page's
// HTML, so the page is complete when the Worker is unreachable or the day's questions are used up.
(function () {
  var root = document.getElementById('ask-lab-live');
  if (!root) return;
  var api = root.getAttribute('data-api');
  var FALLBACK = 'The recorded answers above still stand.';
  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function show(out, d) {
    if (d.synthetic) out.appendChild(el('p', 'Synthetic data: this answer comes from the Lab\u2019s synthetic ledger.', 'ask-note'));
    out.appendChild(el('p', d.text, 'ask-answer'));
    var facts = [['How it is measured', d.definition], ['Worth knowing', d.caveat], ['Source', d.source]]
      .filter(function (f) { return f[1]; });
    if (!facts.length) return;
    var dl = el('dl');
    facts.forEach(function (f) { dl.appendChild(el('dt', f[0])); dl.appendChild(el('dd', f[1])); });
    out.appendChild(dl);
  }

  var form = el('form');
  var label = el('label', 'Your question about Brazil\u2019s power use, economic activity or lockdowns');
  label.setAttribute('for', 'ask-lab-q');
  var input = el('input'); input.id = 'ask-lab-q'; input.type = 'text'; input.maxLength = 300; input.autocomplete = 'off';
  input.placeholder = 'Which state had the strictest lockdown in May 2020?';
  var btn = el('button', 'Ask'); btn.type = 'submit';
  var live = el('div'); live.setAttribute('aria-live', 'polite');
  form.appendChild(label); form.appendChild(input); form.appendChild(btn);
  root.textContent = '';
  root.appendChild(form);
  root.appendChild(live);

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = input.value.trim();
    if (!q || btn.disabled) return;
    live.textContent = 'Asking\u2026';
    btn.disabled = true;
    var stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, 40000);
    fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q }), signal: stop.signal })
      .then(function (r) { return r.json().then(function (d) { return [r.status, d]; }); })
      .then(function (res) {
        live.textContent = '';
        if (res[0] === 200 && res[1].text) { show(live, res[1]); return; }
        live.appendChild(el('p', (res[1].message || 'The live box could not answer.') + ' ' + FALLBACK));
      })
      .catch(function () { live.textContent = 'The live box can\u2019t be reached just now. ' + FALLBACK; })
      .then(function () { clearTimeout(timer); btn.disabled = false; });
  });
})();
