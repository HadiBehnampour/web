/* صفحهٔ اصلی سه‌بعدی پزشکآن (three.js r128)
   یک بدن شیشه‌ای (اسکلت، دیسک‌ها، قلب و خط دور بدن) ثابت پشت صفحه رسم می‌شود و با اسکرول،
   دوربین از سر تا پا بین «ایستگاه»‌ها حرکت می‌کند. هر بخش صفحه با data-stop به یک ایستگاه وصل است.
   مدل: anatomy-hi.bin / anatomy-lo.bin (ساخته‌شده با tools/anatomy/build-model.mjs از BodyParts3D، مجوز CC BY 4.0).
   بدون WebGL یا در صورت خطا، صفحه بدون صحنه کامل کار می‌کند. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var host = doc.getElementById('h3Scene');
  var secs = Array.prototype.slice.call(doc.querySelectorAll('[data-stop]'));
  if (!secs.length) return;
  root.classList.add('h3-js');
  window.__h3run = true;                                                     // نگهبان index.html: اسکریپت اجرا شد، h3-js بماند

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ── ورود نرم محتوا ── */
  var reveals = doc.querySelectorAll('.h3-reveal');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { threshold: 0.18 });
    reveals.forEach(function (el) { io.observe(el); });
  } else reveals.forEach(function (el) { el.classList.add('is-in'); });

  /* ── کارت‌های ناحیهٔ بدن (۲ پزشک دستی + ۳ مقاله) و مقالات مجله؛ همه از /api/home-regions ── */
  function faNum(v) { return String(v).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.charAt(+d); }); }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function slotText(s) {
    if (!s) return '';
    if (typeof s === 'string') return faNum(s);
    var p = String(s.date || '').split('/');
    return faNum((p.length === 3 ? Number(p[2]) + '/' + Number(p[1]) : (s.date || '')) + (s.time ? ' ساعت ' + s.time : ''));
  }
  function safeUrl(u) { u = String(u || ''); return /^(\/(?!\/)|https?:\/\/)/i.test(u) ? u : ''; }
  function thumb(src, alt, cls, eager) {
    var box = el('span', cls), url = safeUrl(src);
    if (url) {
      var img = doc.createElement('img');
      img.loading = eager ? 'eager' : 'lazy'; img.decoding = 'async'; img.alt = alt || '';
      img.onerror = function () { img.remove(); };
      img.src = url;
      box.appendChild(img);
    }
    return box;
  }
  var ICO = {
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v4M16 2v4"/><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18"/></svg>',
    go: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>'
  };
  function meta(cls, icon, text) { var m = el('small', cls); m.innerHTML = ICO[icon]; m.appendChild(doc.createTextNode(text)); return m; }
  function fillRegion(sec, r) {
    var docs = sec.querySelector('[data-part="doctors"]'), arts = sec.querySelector('[data-part="articles"]'), more = sec.querySelector('.h3-rmore');
    if (docs && r.doctors && r.doctors.length) {
      var dl = docs.querySelector('.h3-rlist');
      r.doctors.slice(0, 2).forEach(function (d) {
        var a = el('a', 'h3-doc'), tx = el('span', 'h3-doc-tx'), slot = slotText(d.nextSlot), go = el('span', 'h3-row-go');
        a.href = safeUrl(d.url) || '/doctors';
        var av = thumb(d.avatar, '', 'h3-doc-av');
        if (!av.firstChild) av.textContent = String(d.name || '').trim().charAt(0);
        tx.appendChild(el('b', '', d.name || ''));
        tx.appendChild(el('small', '', d.title || d.place || ''));
        tx.appendChild(meta('h3-doc-slot', 'cal', slot ? 'اولین نوبت: ' + slot : 'مشاهدهٔ پروفایل و نوبت‌ها'));
        go.innerHTML = ICO.go;
        a.appendChild(av); a.appendChild(tx); a.appendChild(go);
        dl.appendChild(a);
      });
      docs.hidden = false;
    }
    if (arts && r.articles && r.articles.length) {
      var al = arts.querySelector('.h3-rlist');
      r.articles.slice(0, 3).forEach(function (p) {
        var a = el('a', 'h3-art'), tx = el('span', 'h3-art-tx');
        a.href = safeUrl(p.url) || '/mag';
        tx.appendChild(el('b', '', p.title || ''));
        tx.appendChild(meta('', 'clock', (p.readTime ? p.readTime + ' مطالعه' : p.category) || ''));
        a.appendChild(thumb(p.image, p.imageAlt, 'h3-art-im')); a.appendChild(tx);
        al.appendChild(a);
      });
      arts.hidden = false;
    }
    if (more && r.doctorsUrl) more.href = safeUrl(r.doctorsUrl) || more.href;
    /* موبایل: کارت کوتاه می‌ماند تا بدن دیده شود؛ پزشکان و مقاله‌ها در دو زبانه */
    if (docs && arts && !docs.hidden && !arts.hidden) {
      var card = sec.querySelector('.h3-rcard'), tabs = el('div', 'h3-rtabs');
      tabs.setAttribute('role', 'tablist');
      [['doctors', 'پزشکان'], ['articles', 'مقاله‌ها']].forEach(function (t) {
        var b = el('button', '', t[1]);
        b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('data-tab', t[0]);
        b.setAttribute('aria-selected', t[0] === 'doctors' ? 'true' : 'false');
        b.addEventListener('click', function () {
          card.setAttribute('data-tab', t[0]);
          Array.prototype.forEach.call(tabs.children, function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
        });
        tabs.appendChild(b);
      });
      card.setAttribute('data-tab', 'doctors');
      docs.parentNode.insertBefore(tabs, docs);
    }
    if (docs && docs.hidden && arts && arts.hidden) {
      var note = el('p', 'h3-p h3-rempty', 'پزشکان و مقاله‌های این ناحیه به‌زودی اضافه می‌شوند.');
      more.parentNode.insertBefore(note, more);
    }
  }
  function fillMag(list) {
    var sec = doc.getElementById('homeMag'), grid = doc.getElementById('h3MagGrid');
    if (!sec || !grid || !list || !list.length || grid.childElementCount > 0) return;
    list.slice(0, 3).forEach(function (p, idx) {
      var a = el('a', 'h3-post'), fig = thumb(p.image, p.imageAlt, 'h3-post-im', true), box = el('div'), foot = el('span', 'h3-post-foot');
      a.href = safeUrl(p.url) || '/mag';
      a.style.setProperty('--mag-d', (idx * 90) + 'ms');
      fig.appendChild(el('span', 'h3-post-cat', p.category || 'مجله سلامت'));
      box.appendChild(el('h3', '', p.title || ''));
      if (p.summary) box.appendChild(el('p', '', p.summary));
      foot.appendChild(meta('', 'clock', p.readTime ? p.readTime + ' مطالعه' : ''));
      var go = el('span', 'h3-post-go', 'خواندن مقاله'); go.insertAdjacentHTML('beforeend', ICO.go);
      foot.appendChild(go);
      box.appendChild(foot);
      a.appendChild(fig); a.appendChild(box); grid.appendChild(a);
    });
    sec.hidden = false;
    var cards = Array.prototype.slice.call(grid.querySelectorAll('.h3-post'));
    if ('IntersectionObserver' in window && !reduce) {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          var magIo = new IntersectionObserver(function (es) {
            es.forEach(function (e) {
              if (e.isIntersecting) {
                cards.forEach(function (c) { c.classList.add('is-in'); });
                magIo.disconnect();
              }
            });
          }, { threshold: 0.06, rootMargin: '0px 0px -40px 0px' });
          magIo.observe(grid);
        });
      });
    } else {
      cards.forEach(function (c) { c.classList.add('is-in'); });
    }
  }
  (function () {
    if (!window.fetch) return;
    fetch('/api/home-mag').then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
      if (data && data.latest) {
        fillMag(data.latest);
        measure();
      }
    }).catch(function () {});
    fetch('/api/home-regions').then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
      var by = {};
      ((data && data.regions) || []).forEach(function (r) { by[r.key] = r; });
      Array.prototype.forEach.call(doc.querySelectorAll('[data-region]'), function (sec) {
        fillRegion(sec, by[sec.getAttribute('data-region')] || {});
      });
      fillMag(data && data.latest);
      measure();
    }).catch(function () {
      Array.prototype.forEach.call(doc.querySelectorAll('[data-region]'), function (sec) { fillRegion(sec, {}); });
    });
  })();

  /* ── ایستگاه‌ها: هدف دوربین (متر)، فاصله، زاویه، جابه‌جایی قاب و گروه‌های برجسته ── */
  var STOPS = {
    hero:   { t: [0, 1.50, 0],        d: 1.55, yaw: -0.7,  myaw: -0.78, pitch: 0.04, sx: -0.42, op: 1, dim: 0, mk: ['head', 'eye', 'ent', 'mouth'] },   // سه‌رخ: صورت برجسته و بی‌هم‌پوشانی
    book:   { t: [0, 1.50, -0.03],    d: 0.72, yaw: 1.15,  pitch: 0.02, sx: 0.42,  op: 1, dim: 0.6, accent: ['cervical'], mk: ['neck', 'shoulder'] },
    emr:    { t: [0.02, 1.31, 0],     d: 0.86, yaw: -0.35, pitch: 0.05, sx: -0.42, op: 1, dim: 0.62, focus: ['heart'], mk: ['heart', 'lungs', 'chest'] },
    physio: { t: [0, 1.035, -0.015],  d: 0.50, yaw: 1.35,  pitch: 0.03, sx: 0.42,  op: 1, dim: 0.62, focus: ['lumbar'], hot: ['disc'], mk: ['spine', 'abdomen', 'kidney'], msx: 0.2 },
    sms:    { t: [0, 0.92, -0.02],    d: 1.0,  yaw: -0.6,  pitch: 0.08, sx: -0.42, op: 1, dim: 0.55, accent: ['pelvis'], mk: ['pelvis', 'hand'] },
    pay:    { t: [0.03, 0.46, 0],     d: 0.82, yaw: 0.55,  pitch: 0.04, sx: 0.42,  op: 1, dim: 0.55, focus: ['legs'], accent: ['knee'], mk: ['knee', 'bones_joints'] },
    foot:   { t: [-0.03, 0.085, 0.04], d: 0.64, yaw: -0.75, pitch: 0.16, sx: -0.42, op: 1, dim: 0.55, focus: ['legs'], mk: ['foot'] },
    mag:    { t: [0, 0.88, 0],        d: 3.6,  yaw: 0,     pitch: 0.02, sx: 0,     op: 0.24, dim: 0, spin: 1, wide: 1 }
  };
  /* مارک‌های ناحیهٔ بدن: کلید = کلید ناحیه در اپ (core.constants.BODY_REGIONS)؛ کلیک ← /doctors?region=<کلید>.
     p: نقطه روی بدن (متر)، side: برچسب به بیرون صفحه (out) یا سمت محتوا (in)، ms: سمت برچسب در موبایل (۱ راست، -۱ چپ)، len: طول خط در دسکتاپ.
     مارک‌ها روی حرکت دوربین و برجسته‌سازی اثری ندارند؛ تخصص‌های هر ناحیه در جدول تخصص‌های اپ مدیریت می‌شود. */
  var MARKS = {
    head:         { p: [0, 1.672, -0.01],         side: 'out', ms: -1, len: 90 },
    eye:          { p: [-0.031, 1.596, 0.062],    side: 'in', ms:  1,  len: 70 },
    ent:          { p: [-0.078, 1.585, -0.012],   side: 'out', ms: -1, len: 60 },
    mouth:        { p: [0, 1.543, 0.082],         side: 'in', ms:  1,  len: 60 },
    neck:         { p: [0, 1.487, -0.03],         side: 'in', ms:  1 },
    shoulder:     { p: [0.165, 1.40, -0.012],     side: 'out', ms:  1, len: 70 },
    heart:        { p: [0.03, 1.30, 0.04],        side: 'in', ms:  1,  len: 110 },
    lungs:        { p: [-0.08, 1.37, 0.03],       side: 'out', ms: -1, len: 80 },
    chest:        { p: [0, 1.42, 0.075],           side: 'in', ms:  1,  len: 80 },
    spine:        { p: [0, 1.02, 0.002],          side: 'out', ms:  1 },
    abdomen:      { p: [0.02, 1.085, 0.065],      side: 'out', ms: -1, len: 60 },
    kidney:       { p: [0.06, 1.105, -0.02],      side: 'in', ms:  1,  len: 70 },
    pelvis:       { p: [0.105, 0.975, 0.0],       side: 'in', ms:  1,  len: 60 },
    hand:         { p: [0.265, 0.84, 0.03],       side: 'out', ms:  1, len: 40 },
    knee:         { p: [0.081, 0.459, 0.02],      side: 'in', ms:  1,  len: 70 },
    bones_joints: { p: [0.075, 0.34, 0.01],       side: 'in', ms:  1,  len: 70 },
    foot:         { p: [-0.085, 0.075, 0.0],      side: 'in', ms:  1,  len: 70 }
  };
  var SKULL_BACK = 0.16;                            // روشنایی سطح‌های پشتی جمجمه نسبت به سطح جلو
  var OCCLUDED = 0.2;                               // روشنایی بخش‌های پشت جمجمه (گردن، پوست پشت سر…) از دید دوربین
  var ACCENT = [0.22, 0.68, 0.74], HOT = [0.90, 0.16, 0.26];
  var LOOK = {
    skin:  { a: 0.20, base: 0.0,  pow: 2.6, col: [0.50, 0.70, 0.74], rim: [0.72, 0.90, 0.93] },
    heart: { a: 0.80, base: 0.035, pow: 1.9, col: [0.70, 0.10, 0.20], rim: [1.0, 0.46, 0.50] },
    discs: { a: 0.62, base: 0.26, pow: 1.1, col: [0.34, 0.62, 0.66], rim: [0.70, 0.94, 0.96] },
    disc:  { a: 0.62, base: 0.26, pow: 1.1, col: [0.34, 0.62, 0.66], rim: [0.70, 0.94, 0.96] },
    bone:  { a: 0.58, base: 0.05, pow: 1.5, col: [0.58, 0.64, 0.68], rim: [0.93, 0.97, 1.0] },
    skull: { a: 0.80, base: 0.08, pow: 1.4, col: [0.58, 0.64, 0.68], rim: [0.93, 0.97, 1.0] }   // فقط لایهٔ جلویی رسم می‌شود؛ کمی پرنورتر
  };

  /* ── اندازه‌گیری جای بخش‌ها ── */
  var anchors = [], vh = window.innerHeight, rail = doc.getElementById('h3Rail');
  function measure() {
    vh = window.innerHeight;
    var sy = window.scrollY || window.pageYOffset || 0;
    anchors = secs.filter(function (s) { return !s.hidden && STOPS[s.getAttribute('data-stop')]; }).map(function (s) {
      var r = s.getBoundingClientRect();
      return { el: s, key: s.getAttribute('data-stop'), y: Math.max(0, r.top + sy + r.height / 2 - vh / 2) };
    });
    if (anchors.length) anchors[0].y = 0;
    buildRail();
  }
  function buildRail() {
    if (!rail || rail.childElementCount === anchors.length) return;
    rail.textContent = '';
    anchors.forEach(function (a, i) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', a.el.getAttribute('aria-label') || ('بخش ' + (i + 1)));
      b.addEventListener('click', function () {
        if (window.lenis && window.lenis.scrollTo) window.lenis.scrollTo(anchors[i].y);
        else window.scrollTo({ top: anchors[i].y, behavior: reduce ? 'auto' : 'smooth' });
      });
      rail.appendChild(b);
    });
  }
  /* موقعیت اسکرول → (شمارهٔ ایستگاه، کسر بین دو ایستگاه) با مکث در هر ایستگاه */
  function progress() {
    var y = window.scrollY || window.pageYOffset || 0, n = anchors.length, i = 0;
    if (n < 2 || y < 2 || (!pageReady && !userMoved)) return { i: 0, f: 0 };   // تا لود کامل دوربین روی ایستگاه اول می‌ماند (اسکرول بازگردانده‌شده دوربین را جابه‌جا نکند)           // بالای صفحه همیشه ایستگاه اول؛ قبل از چیده‌شدن صفحه همهٔ y ها صفرند و بدون این شرط ایستگاه آخر انتخاب می‌شد
    while (i < n - 2 && y >= anchors[i + 1].y) i++;
    var span = Math.max(1, anchors[i + 1].y - anchors[i].y), f = Math.min(1, Math.max(0, (y - anchors[i].y) / span));
    f = Math.min(1, Math.max(0, (f - 0.2) / 0.6));
    return { i: i, f: f * f * (3 - 2 * f) };
  }
  var railIdx = -1;
  function markRail(idx) {
    if (!rail || idx === railIdx) return;
    railIdx = idx;
    for (var k = 0; k < rail.children.length; k++) rail.children[k].setAttribute('aria-current', k === idx ? 'true' : 'false');
  }
  /* موبایل: کارت‌ها پایین صفحه ثابت‌اند؛ با اسکرول کارت فعلی محو و کارت ایستگاه بعدی ظاهر می‌شود.
     کارت فعال با «مکث» (۰٫۶ ایستگاه) عوض می‌شود تا وسط اسکرول چشمک نزند. بخش مجله و فوتر در جریان عادی صفحه‌اند. */
  var mqMob = window.matchMedia ? window.matchMedia('(max-width: 820px)') : { matches: false };
  var footer = doc.querySelector('.h3-footer'), activeIdx = -1, shownSec = null, cardTick = false;
  /* لود: تا کامل‌شدن صفحه و فونت‌ها فقط کارت هیرو (بالای صفحه) نشان داده می‌شود و نشانگرها نمی‌آیند؛ اسکرول قدیمی مرورگر هم صفر می‌شود */
  var pageReady = false, userMoved = false;
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (ev) { window.addEventListener(ev, function () { userMoved = true; }, { passive: true, once: true }); });
  function topReset() { if (!userMoved && (window.scrollY || window.pageYOffset || 0) > 2) window.scrollTo(0, 0); }
  topReset();
  function markReady() { if (pageReady) return; topReset(); pageReady = true; queueCards(); }
  function whenLoaded() {
    var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    fonts.then(function () { requestAnimationFrame(markReady); }, markReady);
    setTimeout(markReady, 2500);
  }
  if (document.readyState === 'complete') whenLoaded(); else window.addEventListener('load', whenLoaded);
  function syncCards() {
    cardTick = false;
    var show = null;
    if (mqMob.matches && anchors.length && !pageReady) {
      if (!userMoved) show = anchors[0].el;                              // هنوز در حال لود: فقط کارت هیرو
    } else if (mqMob.matches && anchors.length) {
      var y = window.scrollY || window.pageYOffset || 0, n = anchors.length, i = 0, pos;
      while (i < n - 1 && y >= anchors[i + 1].y) i++;
      pos = i < n - 1 ? i + Math.min(1, Math.max(0, (y - anchors[i].y) / Math.max(1, anchors[i + 1].y - anchors[i].y))) : i;
      if (activeIdx < 0 || activeIdx >= n || Math.abs(pos - activeIdx) > 0.6) activeIdx = Math.round(pos);
      var magAt = -1; for (var m = 0; m < n; m++) if (anchors[m].key === 'mag') { magAt = m; break; }
      if (magAt > 0 && pos > magAt - 1 + 0.08) activeIdx = magAt;           // رسیدن به مجله: کارت آخرین ایستگاه فوراً برود، روی کارت‌های مقاله نماند
      else if (magAt > 0 && activeIdx === magAt) activeIdx = magAt - 1;     // برگشت از مجله: کارت ایستگاه آخر زود برگردد
      if (y < 2) activeIdx = 0;
      var a = anchors[activeIdx];
      var footerIn = footer && footer.getBoundingClientRect().top < vh * 0.82;
      if (a && a.key !== 'mag' && !footerIn) show = a.el;
    }
    if (show === shownSec) return;
    if (shownSec) shownSec.classList.remove('is-on');
    if (show) show.classList.add('is-on');
    shownSec = show;
    var ae = doc.activeElement;                                              // فوکوس روی کارتِ پنهان‌شده نماند
    if (ae && ae.closest && ae.closest('.h3-sec:not(.h3-sec--mid)') && !(show && show.contains(ae))) ae.blur();
  }
  function queueCards() { if (!cardTick) { cardTick = true; requestAnimationFrame(syncCards); } }
  window.addEventListener('scroll', queueCards, { passive: true });
  window.addEventListener('resize', queueCards);
  if (mqMob.addEventListener) mqMob.addEventListener('change', queueCards);
  window.addEventListener('pageshow', queueCards);
  [400, 1200, 2500].forEach(function (ms) { setTimeout(syncCards, ms); });   // بعد از پیش‌بارگذار و بازگرداندن اسکرول

  /* ── اسکرول بخش‌به‌بخش: هر حرکت چرخ یا انگشت = یک بخش، بدون توقف بین بخش‌ها ──
     با Lenis (دسکتاپ): حرکت چرخ رهگیری می‌شود و نرم به ایستگاه بعدی می‌رود؛ لختی تاچ‌پد تا آرام‌شدن نادیده گرفته می‌شود.
     بدون Lenis (موبایل و دستگاه لمسی): scroll-snap بومی مرورگر (کلاس h3-snap). مجله و فوتر آزاد اسکرول می‌شوند. */
  var pagingDone = false;
  function setupPaging() {                                                   // Lenis در DOMContentLoaded فایل shared.js ساخته می‌شود؛ بعد از آن اجرا شود
    if (pagingDone) return;
    pagingDone = true;
    var L = window.lenis;
    if (!L || !L.options) { root.classList.add('h3-snap'); return; }
    var busy = false, lastWheel = 0;
    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function release() { if (performance.now() - lastWheel > 220) busy = false; else setTimeout(release, 80); }
    L.options.virtualScroll = function (e) {
      var ev = e.event, dy = e.deltaY;
      if (!ev || ev.ctrlKey || ev.type !== 'wheel' || anchors.length < 2) return true;
      var y = L.targetScroll != null ? L.targetScroll : (window.scrollY || 0), last = anchors[anchors.length - 1].y;
      if (y > last + 4) return true;                                         // داخل فوتر/انتهای صفحه: اسکرول آزاد
      lastWheel = performance.now();
      if (busy) { ev.preventDefault(); return false; }
      if (Math.abs(dy) < 3) return true;
      var idx = 0, best = Infinity;
      anchors.forEach(function (a, k) { var dd = Math.abs(a.y - y); if (dd < best) { best = dd; idx = k; } });
      var to = idx + (dy > 0 ? 1 : -1);
      if (best > 8 && ((dy > 0 && anchors[idx].y > y) || (dy < 0 && anchors[idx].y < y))) to = idx;   // بین دو بخش: اول به نزدیک‌ترین در همان جهت
      if (to >= anchors.length) return true;                                 // از آخرین بخش رو به پایین: ورود عادی به فوتر
      if (to < 0) { ev.preventDefault(); return false; }
      ev.preventDefault();
      busy = true;
      var tok = {}; busy = tok;
      L.scrollTo(anchors[to].y, { duration: 1.15, easing: ease, lock: true, force: true, onComplete: release });
      setTimeout(function () { if (busy === tok) busy = false; }, 1900);     // اگر onComplete نیامد، قفل نماند
      return false;
    };
  }
  /* اسکریپت‌های defer پیش از DOMContentLoaded (در حالت interactive) اجرا می‌شوند؛ پس منتظر همان رویداد می‌مانیم */
  if (doc.readyState === 'complete') setupPaging();
  else { doc.addEventListener('DOMContentLoaded', setupPaging); window.addEventListener('load', setupPaging); }

  var _measure = measure;
  measure = function () { _measure(); queueCards(); };
  measure();
  window.addEventListener('load', measure);
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(doc.body);

  if (!host) return;

  /* ناحیهٔ تناسلی مدل خنثی است: مثلث‌های جلوی کشالهٔ ران را کامل برمی‌داریم (در مدل، پوست آنجا پهن شده بود و خط‌های ریز می‌انداخت) */
  var GROIN_Y0 = 0.62, GROIN_Y1 = 0.89, GROIN_X = 0.05, GROIN_Z = -0.012;
  function cullGroin(pos, idx) {
    var keep = [], t, k, cx, cy, cz;
    for (t = 0; t < idx.length; t += 3) {
      cx = 0; cy = 0; cz = 0;
      for (k = 0; k < 3; k++) { cx += pos[idx[t + k] * 3]; cy += pos[idx[t + k] * 3 + 1]; cz += pos[idx[t + k] * 3 + 2]; }
      cx /= 3; cy /= 3; cz /= 3;
      if (Math.abs(cx) < GROIN_X && cy > GROIN_Y0 && cy < GROIN_Y1 && cz > GROIN_Z) continue;
      if (Math.abs(cx) < 0.04 && cy > 0.05 && cy < GROIN_Y0) continue;   // درز بین دو ران
      if (cy > 0.45 && cy < GROIN_Y1 && Math.min(Math.abs(pos[idx[t] * 3]), Math.abs(pos[idx[t + 1] * 3]), Math.abs(pos[idx[t + 2] * 3])) < 0.036) continue;   // لبهٔ بالای درز
      keep.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    return new Uint16Array(keep);
  }

  /* ── بارگذاری و بازکردن مدل ── */
  function loadModel(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('model ' + r.status); return r.arrayBuffer(); }).then(function (buf) {
      var b = new Uint8Array(buf, 0, 2);
      if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;                       // سرور خودش gzip را باز کرده
      if (!('DecompressionStream' in window)) throw new Error('no gzip support');
      return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }).then(function (buf) {
      var dv = new DataView(buf);
      if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'PZB1') throw new Error('bad model');
      var jl = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl))), off = 8 + jl, out = [];
      meta.groups.forEach(function (g) {
        var q = new Uint16Array(buf, off, g.vc * 3); off += g.vc * 6;
        var qi = new Uint16Array(buf, off, g.ic); off += g.ic * 2;
        var pos = new Float32Array(g.vc * 3), idx = new Uint16Array(g.ic), acc = [0, 0, 0], i, a, v;
        for (i = 0; i < g.vc; i++) for (a = 0; a < 3; a++) {
          v = q[i * 3 + a]; acc[a] = (acc[a] + ((v >>> 1) ^ -(v & 1))) & 0xffff;
          pos[i * 3 + a] = meta.bmin[a] + acc[a] / 65535 * meta.bsize[a];
        }
        var p = 0;
        for (i = 0; i < g.ic; i++) { v = qi[i]; p = (p + ((v >>> 1) ^ -(v & 1))) & 0xffff; idx[i] = p; }
        if (g.n === 'skin') idx = cullGroin(pos, idx);
        out.push({ name: g.n, pos: pos, idx: idx, c: g.c });
      });
      return out;
    });
  }

  function start() {
    if (typeof THREE === 'undefined') { setTimeout(start, 80); return; }
    var small = window.innerWidth < 821, conn = navigator.connection || {};
    var lite = small || conn.saveData || (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    loadModel(lite ? '/anatomy-lo.bin?v=2' : '/anatomy-hi.bin?v=2').then(build).catch(function (e) {
      root.classList.add('h3-nogl');
      if (window.console) console.warn('home3d:', e);
    });
  }

  function build(parts) {
    var V3 = THREE.Vector3;
    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);
    var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.05, 30);

    var VS = 'varying vec3 vN; varying vec3 vE; varying float vZ; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vE = normalize(-mv.xyz); vZ = -mv.z; gl_Position = projectionMatrix * mv; }';
    var FS = [
      'uniform vec3 uCol; uniform vec3 uRim; uniform float uA; uniform float uK; uniform float uBase; uniform float uPow; uniform float uDist; uniform float uDepth;',
      'varying vec3 vN; varying vec3 vE; varying float vZ;',
      'void main() {',
      '  float ndv = abs(dot(normalize(vN), normalize(vE)));',
      '  float f = pow(1.0 - ndv, uPow);',
      '  float far = smoothstep(uDist - uDepth * 0.25, uDist + uDepth, vZ);',   // سمت دور بدن کم‌نورتر: حس عمق
      '  gl_FragColor = vec4(mix(uCol, uRim, f), (uBase + f) * uA * uK * (1.0 - 0.62 * far));',
      '}'
    ].join('\n');

    var G = {};
    parts.forEach(function (p) {
      var look = LOOK[p.name] || LOOK.bone, geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
      geo.setIndex(new THREE.BufferAttribute(p.idx, 1));
      geo.computeVertexNormals();
      var mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: {
          uCol: { value: new V3().fromArray(look.col) }, uRim: { value: new V3().fromArray(look.rim) },
          uA: { value: look.a }, uBase: { value: look.base }, uPow: { value: look.pow }, uDist: { value: 2 }, uDepth: { value: 0.3 }, uK: { value: 1 }
        },
        vertexShader: VS, fragmentShader: FS
      });
      var mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      scene.add(mesh);
      if (p.name === 'skull') {
        /* سر خلوت: اول عمق جمجمه نوشته می‌شود؛ سطح رو به دوربین کامل و سطح‌های پشت آن (پشت سر، داخل) خیلی کم‌رنگ رسم می‌شوند
           تا جلو و پشت سر از هم تشخیص داده شود. */
        var pre = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
        pre.frustumCulled = false; pre.renderOrder = -1;
        scene.add(pre);
        mat.depthTest = true; mat.depthFunc = THREE.LessEqualDepth;
        var back = mat.clone();
        Object.keys(mat.uniforms).forEach(function (k) { back.uniforms[k] = mat.uniforms[k]; });
        back.uniforms.uK = { value: SKULL_BACK };
        back.depthFunc = THREE.GreaterDepth;
        var bm = new THREE.Mesh(geo, back);
        bm.frustumCulled = false;
        scene.add(bm);
      }
      var occ = null;
      if (p.name !== 'skull') {
        /* پوشش صورت: عمق جمجمه (لایهٔ pre) قبل از همه نوشته می‌شود؛ هر بخشی که پشت سطح جلوی جمجمه است
           (گردن، دیسک‌ها، پوست پشت سر و…) در گذر دوم کم‌نور رسم می‌شود تا روی صورت جمع نشود. جاهایی که جمجمه نیست دست نمی‌خورد. */
        mat.depthTest = true; mat.depthFunc = THREE.LessEqualDepth;
        var hid = mat.clone();
        Object.keys(mat.uniforms).forEach(function (k) { hid.uniforms[k] = mat.uniforms[k]; });
        occ = hid.uniforms.uK = { value: OCCLUDED };
        hid.depthFunc = THREE.GreaterDepth;
        var hm = new THREE.Mesh(geo, hid);
        hm.frustumCulled = false;
        mesh.add(hm);                                                          // فرزند: تپش قلب و بزرگ‌شدن دیسک را دنبال می‌کند
      }
      G[p.name] = { mesh: mesh, look: look, c: p.c, bright: 1, tint: 0, hot: 0, occ: occ };
    });

    /* نشانگرها */
    var markers = Array.prototype.slice.call(doc.querySelectorAll('.h3-marker')).map(function (el) {
      var a = MARKS[el.getAttribute('data-anchor')];
      return a ? { el: el, key: el.getAttribute('data-anchor'), p: new V3().fromArray(a.p), side: a.side, ms: a.ms || 0, dlen: a.len || 0, w: 0, lw: 0 } : null;
    }).filter(Boolean);

    var W = 1, H = 1, mobile = false;
    function resize() {
      var w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      if (w === W && Math.abs(h - H) < 120) return;                          // نوار نشانی موبایل: بدون بازسازی
      W = w; H = h; mobile = w < 821;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      markers.forEach(function (m) { m.lw = 0; });
    }
    window.addEventListener('resize', resize);
    resize();

    /* مقدار یک ایستگاه با درنظرگرفتن موبایل: بدن وسط و بالای کارت */
    function stopVal(key) {
      var s = STOPS[key] || STOPS.hero;
      if (!mobile) return { t: s.t, d: s.d * (camera.aspect < 1.5 ? 1.12 : 1), yaw: s.yaw, pitch: s.pitch, sx: s.sx, sy: 0, op: s.op, spin: s.spin || 0, s: s };
      // موبایل: بدن کوچک‌تر (دوربین دورتر) و در فضای بالای کارتِ پایین صفحه
      return fitAbove(key, { t: s.t, d: s.d * (s.wide ? 1.2 : 1.65), yaw: s.myaw != null ? s.myaw : s.yaw * 0.85, pitch: s.pitch, sx: (s.msx || 0) * 0.7, sy: s.wide ? 0 : 0.3, op: s.wide ? s.op * 0.7 : s.op, spin: s.spin || 0, s: s });
    }

    /* موبایل: نشانگرهای هر ایستگاه باید بین هدر و بالای کارت همان ایستگاه بیفتند، نه زیر کارت.
       در صفحه‌های کوتاه که کارت سهم بیشتری از ارتفاع دارد، بدن بالاتر می‌رود و اگر لازم شد کمی دورتر می‌شود.
       نتیجه برای هر اندازهٔ صفحه و ارتفاع کارت یک بار حساب و نگه داشته می‌شود. */
    var fitCache = {}, fcam = new THREE.PerspectiveCamera(30, 1, 0.05, 30), fv = new V3();
    // بالای کارت هر ایستگاه؛ فقط با تغییر اندازهٔ کارت (پر شدن پزشکان/مقاله‌ها) یا صفحه دوباره خوانده می‌شود، نه هر فریم
    var cardTops = {};
    function cardTopOf(key) {
      if (cardTops[key] != null) return cardTops[key];
      // از ارتفاع چیدمان (بدون transform) تا scale کارتِ پنهان اندازه را عوض نکند و بدن موقع آمدن کارت جابه‌جا نشود
      var w = doc.querySelector('.h3-sec[data-stop="' + key + '"] > .h3-wrap');
      var v = !w || !w.offsetHeight ? H : window.innerHeight - (parseFloat(window.getComputedStyle(w).bottom) || 0) - w.offsetHeight;
      return (cardTops[key] = v);
    }
    window.addEventListener('resize', function () { cardTops = {}; });
    if ('ResizeObserver' in window) {
      var cardRO = new ResizeObserver(function () { cardTops = {}; });
      Array.prototype.forEach.call(doc.querySelectorAll('.h3-sec > .h3-wrap'), function (w) { cardRO.observe(w); });
    }
    function markRange(v, sy, dm, pts) {
      var d = v.d * dm, cp = Math.cos(v.pitch);
      fcam.aspect = W / H; fcam.updateProjectionMatrix();
      fcam.position.set(v.t[0] + Math.sin(v.yaw) * cp * d, v.t[1] + Math.sin(v.pitch) * d, v.t[2] + Math.cos(v.yaw) * cp * d);
      fcam.lookAt(v.t[0], v.t[1], v.t[2]); fcam.updateMatrixWorld();
      fcam.projectionMatrix.elements[8] = -v.sx; fcam.projectionMatrix.elements[9] = -sy;
      var lo = Infinity, hi = -Infinity, xl = Infinity, xr = -Infinity;
      pts.forEach(function (p) {
        fv.fromArray(p).project(fcam);
        var y = (-fv.y * 0.5 + 0.5) * H, x = (fv.x * 0.5 + 0.5) * W;
        lo = Math.min(lo, y); hi = Math.max(hi, y); xl = Math.min(xl, x); xr = Math.max(xr, x);
      });
      return [lo, hi, xl, xr];
    }
    function fitAbove(key, v) {
      var pts = (v.s.mk || []).map(function (k) { return MARKS[k] && MARKS[k].p; }).filter(Boolean);
      if (!pts.length || H < 50) return v;
      var top = 84, ct = cardTopOf(key), bot = ct - 14, pad = 24;      // هدر ~۷۰ پیکسل؛ نیم‌ارتفاع برچسب ~۲۰ پیکسل
      var ck = key + '|' + W + '|' + H + '|' + Math.round(ct / 8), c = fitCache[ck];
      if (!c) {
        c = { sy: v.sy, dm: 1 };
        // کوچک‌ترین دوری دوربین که همهٔ نقطه‌ها در عرض صفحه و در ارتفاع آزاد بالای کارت جا شوند (حداکثر ۱٫۸ برابر)
        var avail = bot - top, r;
        for (var dm = 1; dm <= 1.8001; dm += 0.05) {
          c.dm = dm; r = markRange(v, c.sy, dm, pts);
          if ((avail < 60 || r[1] - r[0] + 2 * pad <= avail) && r[2] >= 16 && r[3] <= W - 16) break;
        }
        var shift = 0;                                                       // پیکسل؛ مثبت = پایین
        if (r[0] - pad < top && r[1] + pad > bot) shift = (top + bot) / 2 - (r[0] + r[1]) / 2;
        else if (r[1] + pad > bot) shift = bot - (r[1] + pad);
        else if (r[0] - pad < top) shift = top - (r[0] - pad);
        c.sy -= shift * 2 / H;
        fitCache[ck] = c;
      }
      v.sy = c.sy; v.d *= c.dm;
      return v;
    }
    function has(list, name) { return !!list && list.indexOf(name) !== -1; }
    function lerp(a, b, f) { return a + (b - a) * f; }

    var calmAt = 0;
    var cur = null, lastOp = '', spin = 0, mx = 0, my = 0, smx = 0, smy = 0, last = performance.now(), running = true;
    if (finePointer && !reduce) window.addEventListener('pointermove', function (e) {
      mx = (e.clientX / window.innerWidth) * 2 - 1; my = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
    doc.addEventListener('visibilitychange', function () { running = !doc.hidden; last = performance.now(); if (running) requestAnimationFrame(frame); });

    var tmp = new V3(), names = Object.keys(G);
    function frame(now) {
      if (!running) return;
      // زمان فریم اول گاهی کمی قبل از last است؛ dt منفی نشانگرها را یک لحظه باز می‌کرد
      var dt = Math.max(0, Math.min(0.05, (now - last) / 1000)), t = now / 1000; last = now;
      var pr = progress(), A = stopVal(anchors[pr.i] ? anchors[pr.i].key : 'hero'), B = stopVal((anchors[pr.i + 1] || anchors[pr.i] || { key: 'hero' }).key), f = pr.f;
      markRail(f > 0.5 ? pr.i + 1 : pr.i);

      var tgt = {
        tx: lerp(A.t[0], B.t[0], f), ty: lerp(A.t[1], B.t[1], f), tz: lerp(A.t[2], B.t[2], f),
        d: lerp(A.d, B.d, f), yaw: lerp(A.yaw, B.yaw, f), pitch: lerp(A.pitch, B.pitch, f),
        sx: lerp(A.sx, B.sx, f), sy: lerp(A.sy, B.sy, f), op: lerp(A.op, B.op, f), spin: lerp(A.spin, B.spin, f)
      };
      var snap = reduce || window.__h3snap, k = snap || !cur ? 1 : 1 - Math.exp(-dt * 8), key;   // __h3snap: بدون نرم‌سازی (برای آزمون)
      if (!cur) cur = tgt; else for (key in tgt) cur[key] += (tgt[key] - cur[key]) * k;
      /* نشانگرها فقط وقتی باز می‌شوند که دوربین به ایستگاه رسیده و ساکن است (حرکت باقی‌مانده زیر حدود ۲ پیکسل)؛
         پس نقطه هیچ‌وقت همراه دوربین روی صفحه نمی‌لغزد. با شروع حرکت، نشانگر سریع جمع می‌شود. */
      var mv = Math.abs(tgt.tx - cur.tx) + Math.abs(tgt.ty - cur.ty) + Math.abs(tgt.tz - cur.tz) + Math.abs(tgt.d - cur.d) +
        Math.abs(tgt.yaw - cur.yaw) + Math.abs(tgt.pitch - cur.pitch) + Math.abs(tgt.sx - cur.sx) + Math.abs(tgt.sy - cur.sy);
      if (!pageReady || !host.classList.contains('is-ready') || mv > 0.003 || W !== host.clientWidth) calmAt = now;
      var calm = snap ? pageReady : now - calmAt > 80;      spin += cur.spin * 0.16 * dt * (reduce ? 0 : 1);
      smx += (mx - smx) * (1 - Math.exp(-dt * 4)); smy += (my - smy) * (1 - Math.exp(-dt * 4));
      // چرخش آرام فقط در نمای کلی اثر دارد؛ با برگشتن به ایستگاه‌های بدن، زاویه به حالت اصلی همان ایستگاه برمی‌گردد
      var turn = Math.round(spin / 6.2832) * 6.2832, spinNow = turn + (spin - turn) * Math.min(1, Math.max(0, cur.spin));
      var yaw = cur.yaw + spinNow + smx * 0.12 + (reduce ? 0 : Math.sin(t * 0.35) * 0.035), pitch = cur.pitch + smy * 0.06;
      camera.position.set(cur.tx + Math.sin(yaw) * Math.cos(pitch) * cur.d, cur.ty + Math.sin(pitch) * cur.d, cur.tz + Math.cos(yaw) * Math.cos(pitch) * cur.d);
      camera.lookAt(cur.tx, cur.ty, cur.tz);
      camera.projectionMatrix.elements[8] = -cur.sx;                          // جابه‌جایی قاب: بدن کنار محتوا
      camera.projectionMatrix.elements[9] = -cur.sy;
      var ops = cur.op.toFixed(2);
      if (ops !== lastOp) { lastOp = ops; host.style.setProperty('--h3-op', ops); }

      /* برجسته‌سازی گروه‌ها */
      var beat = reduce ? 0 : Math.pow(Math.max(0, Math.sin(t * 5.6)), 8) + 0.5 * Math.pow(Math.max(0, Math.sin(t * 5.6 - 0.9)), 8);
      var kk = snap ? 1 : 1 - Math.exp(-dt * 6);
      names.forEach(function (name) {
        var g = G[name], u = g.mesh.material.uniforms;
        function val(S) {
          var s = S.s, on = has(s.focus, name) || has(s.accent, name) || has(s.hot, name);
          return { b: on ? 1.5 : 1 - (s.dim || 0) * (name === 'skin' ? 0.55 : 1), tint: has(s.accent, name) ? 1 : 0, hot: has(s.hot, name) ? 1 : 0 };
        }
        var a = val(A), b = val(B);
        g.bright += (lerp(a.b, b.b, f) - g.bright) * kk;
        g.tint += (lerp(a.tint, b.tint, f) - g.tint) * kk;
        g.hot += (lerp(a.hot, b.hot, f) - g.hot) * kk;
        var L = g.look, pulse = 1 + g.hot * 0.3 * Math.sin(t * 3.2);
        u.uA.value = L.a * g.bright * pulse;
        u.uCol.value.set(L.col[0], L.col[1], L.col[2]).lerp(tmp.fromArray(ACCENT), g.tint * 0.85).lerp(tmp.fromArray(HOT), g.hot);
        u.uRim.value.set(L.rim[0], L.rim[1], L.rim[2]).lerp(tmp.set(0.42, 0.90, 0.94), g.tint * 0.6).lerp(tmp.set(1, 0.46, 0.50), g.hot);
        u.uBase.value = L.base + g.hot * 0.05 + g.tint * 0.015;
        u.uDist.value = cur.d; u.uDepth.value = Math.min(0.45, 0.16 + cur.d * 0.1);
        if (g.occ) g.occ.value = OCCLUDED + (0.75 - OCCLUDED) * Math.max(g.tint, g.hot);   // بخش برجستهٔ ایستگاه پشت جمجمه هم دیده شود
      });
      /* دیسک آسیب‌دیده سر جای آناتومیک خودش (بین مهره‌های چهارم و پنجم کمری) می‌ماند؛ قلب می‌تپد */
      if (G.disc) { var h = G.disc.hot, dm = G.disc.mesh, dc = G.disc.c, ds = 1 + h * 0.05; dm.scale.setScalar(ds); dm.position.set(dc[0] * (1 - ds), dc[1] * (1 - ds), dc[2] * (1 - ds)); }
      if (G.heart) { var hs = 1 + beat * 0.035, hm = G.heart.mesh, hc = G.heart.c; hm.scale.setScalar(hs); hm.position.set(hc[0] * (1 - hs), hc[1] * (1 - hs), hc[2] * (1 - hs)); }

      renderer.render(scene, camera);

      /* نشانگرها: فقط نزدیک ایستگاه خودشان دیده می‌شوند */
      markers.forEach(function (m) {
        var w = (has(A.s.mk, m.key) ? 1 - f : 0) + (has(B.s.mk, m.key) ? f : 0);
        w = Math.min(1, Math.max(0, (w - 0.62) / 0.3));
        var want = calm && w > 0.5 ? 1 : 0;
        if (m.intro == null) m.intro = has(STOPS.hero.mk, m.key);           // فقط چهار نشانگر بالای صفحه، فقط هنگام لود
        if (m.intro && !want && m.w > 0) m.intro = false;                    // کاربر قبل از تمام‌شدن رفت: حالت عادی
        // همهٔ نشانگرها همیشه به خود بدن چسبیده‌اند (دوربین واقعی) و فقط وقتی دیده می‌شوند که دوربین کاملاً ایستاده؛
        // پس هیچ‌وقت در حال لغزیدن دیده نمی‌شوند. با شروع حرکت همان لحظه پنهان می‌شوند.
        w = w > 0.98 ? 1 : 0;
        want = calm && w ? 1 : 0;
        if (want && !m.fit) { m.fit = 1; m.lw = 0; }                      // عرض برچسب بعد از آماده‌شدن فونت دوباره اندازه‌گیری شود
        if (m.intro && !want && m.w > 0) m.intro = false;                    // کاربر قبل از تمام‌شدن رفت: حالت عادی
        if (snap) m.w = want;
        else if (m.intro) { m.w = want ? Math.min(1, m.w + dt / 0.6) : 0; if (m.w >= 1) m.intro = false; }   // لود: دایره ← خط ← نوشته در ۰٫۶ ثانیه
        else m.w = want ? Math.min(1, m.w + dt / 0.2) : 0;                   // رفتن: فوری، تا همراه دوربین روی صفحه کشیده نشود
        if (m.w < 0.01) { if (m.on !== 0) { m.on = 0; m.el.style.opacity = '0'; m.el.style.visibility = 'hidden'; } return; }
        if (m.on !== 1) { m.on = 1; m.el.style.visibility = 'visible'; }
        tmp.copy(m.p);
        tmp.project(camera);
        var x = (tmp.x * 0.5 + 0.5) * W, y = (-tmp.y * 0.5 + 0.5) * H, dir;
        if (x < 10 || x > W - 10 || y < 70 || y > H - 10) { if (m.on !== 0) { m.on = 0; m.el.style.opacity = '0'; m.el.style.visibility = 'hidden'; } return; }   // نقطه بیرون قاب
        if (mobile) {
          // موبایل: برچسب به لبهٔ نزدیک‌تر صفحه می‌چسبد و خط از نقطه تا آن کشیده می‌شود تا روی اندام نیفتد
          if (!m.lw) m.lw = (m.el.querySelector('span') || m.el).offsetWidth;
          dir = m.ms || (x > W / 2 ? 1 : -1);
          var len = (dir > 0 ? W - x : x) - m.lw - 8 - 26;
          if (len < 2) { dir = -dir; len = 28; }                            // لبهٔ نزدیک جا ندارد: برچسب سمت دیگر، کنار نقطه
          if (Math.abs(len - (m.len || 0)) > 0.5) { m.len = len; m.el.style.setProperty('--len', len.toFixed(1) + 'px'); }
        } else {
          if (m.len !== m.dlen) { m.len = m.dlen; if (m.dlen) m.el.style.setProperty('--len', m.dlen + 'px'); else m.el.style.removeProperty('--len'); }
          dir = (cur.sx < 0 ? -1 : 1) * (m.side === 'in' ? -1 : 1);
        }
        if (m.dir !== dir) { m.dir = dir; m.el.setAttribute('data-dir', dir); }
        m.el.style.opacity = Math.min(1, m.intro ? m.w * 6 : m.w).toFixed(3);
        m.el.style.setProperty('--p', m.intro ? m.w.toFixed(3) : '1');     // مراحل ورود فقط در لود: اول دایره، بعد خط، بعد برچسب
        m.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      });
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    requestAnimationFrame(function () { host.classList.add('is-ready'); });
    setTimeout(function () { host.classList.add('is-live'); }, 1700);        // پس از ورود نرم، شفافیت بدون تأخیر دنبال اسکرول می‌رود
  }

  /* پشتیبانی WebGL */
  try {
    var c = doc.createElement('canvas');
    if (!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')))) throw new Error('no webgl');
  } catch (e) { root.classList.add('h3-nogl'); return; }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})();
