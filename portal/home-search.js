/* جستجوی پزشک در هیروی صفحهٔ اصلی: پیشنهاد زنده (تخصص‌ها و پزشک‌ها) از /api/doctor-suggest.
   بدون جاوااسکریپت هم کار می‌کند: فرم به /doctors?q=… می‌رود. */
(function () {
  'use strict';
  var form = document.getElementById('h3Search');
  if (!form) return;
  var input = document.getElementById('h3SearchInput');
  var list = document.getElementById('h3SearchList');
  var timer = 0, seq = 0, active = -1, items = [];

  var esc = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };
  var ICON_SPEC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6 6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/><path d="M8 15v1a6 6 0 0 0 6 6 6 6 0 0 0 6-6v-4"/><circle cx="20" cy="10" r="2"/></svg>';
  var ICON_DOC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
  var ICON_ALL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

  function close() {
    list.hidden = true;
    list.innerHTML = '';
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    items = [];
    active = -1;
  }

  function setActive(i) {
    items.forEach(function (a, j) { a.setAttribute('aria-selected', j === i ? 'true' : 'false'); });
    active = i;
    if (i >= 0 && items[i]) {
      input.setAttribute('aria-activedescendant', items[i].id);
      items[i].scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function row(id, href, icon, title, sub, cls) {
    return '<li role="none"><a role="option" id="' + id + '" href="' + esc(href) + '"' + (cls ? ' class="' + cls + '"' : '') + ' aria-selected="false">' +
      '<span class="h3-sg-ico">' + icon + '</span><span class="h3-sg-txt"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></a></li>';
  }

  function render(q, data) {
    var html = '', n = 0;
    var specs = (data && data.specialties) || [];
    var docs = (data && data.doctors) || [];
    if (specs.length) {
      html += '<li class="h3-sg-head" role="presentation">تخصص‌ها</li>';
      specs.forEach(function (s) { html += row('h3sg' + (n++), s.url, ICON_SPEC, s.title, '', ''); });
    }
    if (docs.length) {
      html += '<li class="h3-sg-head" role="presentation">پزشکان</li>';
      docs.forEach(function (d) {
        var img = d.avatar ? '<img src="' + esc(d.avatar) + '" alt="" loading="lazy">' : ICON_DOC;
        html += row('h3sg' + (n++), d.url, img, d.name, [d.title, d.city].filter(Boolean).join(' · '), '');
      });
    }
    html += row('h3sg' + (n++), '/doctors?q=' + encodeURIComponent(q), ICON_ALL, 'جستجوی «' + q + '» در همهٔ پزشکان', '', 'h3-sg-all');
    list.innerHTML = html;
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    items = Array.prototype.slice.call(list.querySelectorAll('a[role="option"]'));
    setActive(-1);
  }

  function lookup() {
    var q = input.value.trim();
    if (q.length < 2) { close(); return; }
    var mine = ++seq;
    fetch('/api/doctor-suggest?q=' + encodeURIComponent(q), { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) { if (mine === seq && input.value.trim() === q) render(q, data); })
      .catch(function () { if (mine === seq) render(q, null); });
  }

  input.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(lookup, 180);
  });

  input.addEventListener('keydown', function (e) {
    if (list.hidden || !items.length) {
      if (e.key === 'ArrowDown' && input.value.trim().length >= 2) { lookup(); e.preventDefault(); }
      return;
    }
    if (e.key === 'ArrowDown') { setActive((active + 1) % items.length); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { setActive(active <= 0 ? items.length - 1 : active - 1); e.preventDefault(); }
    else if (e.key === 'Escape') { close(); }
    else if (e.key === 'Enter' && active >= 0 && items[active]) { e.preventDefault(); window.location.href = items[active].href; }
  });

  form.addEventListener('submit', function (e) {
    if (!input.value.trim()) { e.preventDefault(); input.focus(); }
  });

  document.addEventListener('pointerdown', function (e) {
    if (!form.contains(e.target)) close();
  });
  input.addEventListener('blur', function () {
    setTimeout(function () { if (!form.contains(document.activeElement)) close(); }, 120);
  });
})();
