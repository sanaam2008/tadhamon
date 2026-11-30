/* موقع التضامن الأول — يُبنى كله من قسم التحكم أعلى الملف */
(function () {
  'use strict';
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var E = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return E[c]; }); };
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fmt = function (n) { return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); };
  var intl = function (p) { p = String(p).replace(/\D/g, ''); return p.charAt(0) === '0' ? '966' + p.slice(1) : p; };

  /* البيانات الثابتة */
  $$('[data-site]').forEach(function (el) { el.textContent = SITE[el.getAttribute('data-site')] || ''; });
  $$('[data-site-email]').forEach(function (a) { a.textContent = SITE.email; a.href = 'mailto:' + SITE.email; });
  $('#f-map').href = SITE.mapUrl;
  $('#yr').textContent = new Date().getFullYear();
  $$('[data-show]').forEach(function (el) { if (SHOW[el.getAttribute('data-show')] === false) el.hidden = true; });
  $('#f-phones').innerHTML = SITE.phones.map(function (p) { return '<li><a href="tel:' + esc(p) + '">' + esc(p) + '</a> · <a href="https://wa.me/' + intl(p) + '" target="_blank" rel="noopener">واتساب</a></li>'; }).join('');
  if (SHOW.qr) {
    $('#qr').innerHTML = [['tiktok', 'تيك توك'], ['instagram', 'انستقرام'], ['snapchat', 'سناب شات']].map(function (x) {
      return '<a href="' + esc(SITE.social[x[0]]) + '" target="_blank" rel="noopener"><img src="img/qr-' + x[0] + '.svg" onerror="this.onerror=null;this.src=\'img/qr-' + x[0] + '.png\'" alt="رمز QR ' + x[1] + '" width="96" height="96" loading="lazy">' + x[1] + '</a>';
    }).join('');
  }

  /* واتساب برسالة جاهزة + اختيار الرقم */
  var pick = $('#wa-pick');
  function openWa(text) {
    if (SITE.phones.length === 1) return window.open('https://wa.me/' + intl(SITE.phones[0]) + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
    $('#wa-list').innerHTML = SITE.phones.map(function (p, i) { return '<a href="https://wa.me/' + intl(p) + '?text=' + encodeURIComponent(text) + '" target="_blank" rel="noopener"><b>رقم ' + (i + 1) + '</b><span>' + esc(p) + '</span></a>'; }).join('');
    if (pick.showModal) pick.showModal(); else pick.setAttribute('open', '');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-wa]'); if (b) { e.preventDefault(); openWa(b.getAttribute('data-wa')); }
    var c = e.target.closest('[data-close]'); if (c) c.closest('dialog').close();
    if (e.target.tagName === 'DIALOG') e.target.close();
    if (e.target.closest('#wa-list a')) pick.close();
  });

  /* الترويسة والقائمة */
  var hdr = $('#hdr');
  var onScroll = function () { hdr.classList.toggle('solid', window.scrollY > 60); };
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  $('#menu').addEventListener('click', function () { var o = document.body.classList.toggle('menu-open'); this.setAttribute('aria-expanded', o); });
  $$('#nav a').forEach(function (a) { a.addEventListener('click', function () { document.body.classList.remove('menu-open'); }); });

  /* السلايدر */
  var slides = $('#slides'), dots = $('#dots'), cur = 0, timer;
  slides.innerHTML = SLIDES.map(function (s, i) { return '<div class="slide' + (i ? '' : ' on') + '"><img src="' + esc(s.img) + '" alt="" ' + (i ? 'loading="lazy"' : 'fetchpriority="high"') + ' width="1920" height="1080"></div>'; }).join('');
  dots.innerHTML = SLIDES.map(function (s, i) { return '<button role="tab" aria-label="الشريحة ' + (i + 1) + '" aria-selected="' + (i === 0) + '"></button>'; }).join('');
  function show(i) {
    cur = (i + SLIDES.length) % SLIDES.length;
    $$('.slide', slides).forEach(function (s, k) { s.classList.toggle('on', k === cur); });
    $$('button', dots).forEach(function (d, k) { d.setAttribute('aria-selected', k === cur); });
    $('#hero-t').textContent = SLIDES[cur].title; $('#hero-p').textContent = SLIDES[cur].text;
  }
  function auto() { clearInterval(timer); if (!RM && SLIDES.length > 1) timer = setInterval(function () { show(cur + 1); }, 7000); }
  $$('button', dots).forEach(function (d, k) { d.addEventListener('click', function () { show(k); auto(); }); });
  show(0); auto();

  /* الأقسام (موزاييك بدون فراغات) */
  var spans = ['t-a', 't-b', 't-c', 't-d', 't-e', 't-f', 't-g', 't-h', 't-i'];
  $('#mosaic').innerHTML = SECTIONS.map(function (s, i) {
    return '<article class="tile rv ' + (spans[i] || 't-i') + '"><img src="' + esc(s.img) + '" alt="' + esc(s.name) + '" loading="lazy" width="1200" height="900"><div class="tile-in"><h3>' + esc(s.name) + '</h3><p>' + esc(s.text) + '</p>'
      + '<span class="more"><button class="link" data-sec="' + esc(s.key) + '">عرض المنتجات ←</button> · <button class="link" data-wa="' + esc('أهلاً، أبغى أستفسر عن قسم: ' + s.name) + '">واتساب</button></span></div></article>';
  }).join('');
  // آخر صف يأخذ العرض كاملاً لو عدد الأقسام تغيّر
  var tiles = $$('.tile'); if (SECTIONS.length !== 9 && tiles.length) tiles[tiles.length - 1].classList.add('t-i');

  /* المنتجات */
  var active = 'all';
  var secName = function (k) { var s = SECTIONS.filter(function (x) { return x.key === k; })[0]; return s ? s.name : ''; };
  $('#filters').innerHTML = '<button role="tab" data-f="all" aria-selected="true">الكل</button>' + SECTIONS.filter(function (s) { return PRODUCTS.some(function (p) { return p.section === s.key; }); }).map(function (s) { return '<button role="tab" data-f="' + esc(s.key) + '" aria-selected="false">' + esc(s.name) + '</button>'; }).join('');
  function drawProducts() {
    var list = PRODUCTS.filter(function (p) { return active === 'all' || p.section === active; });
    $('#plist').innerHTML = list.map(function (p) {
      var price = SHOW.prices && Number(p.price) > 0 ? '<div class="price">' + fmt(p.price) + ' ' + esc(SITE.currency) + (p.unit ? ' <small>/ ' + esc(p.unit) + '</small>' : '') + '</div>' : '<div class="price"><small>السعر عند الطلب</small></div>';
      var msg = 'أهلاً، أبغى أستفسر عن: ' + p.name + (p.id ? ' (رقم ' + p.id + ')' : '');
      return '<div class="prow"><img src="' + esc(p.img) + '" alt="' + esc(p.name) + '" loading="lazy" width="120" height="84"><div><h3>' + esc(p.name) + '</h3><p>' + esc(secName(p.section)) + (p.desc ? ' · ' + esc(p.desc) : '') + '</p></div>' + price + '<button class="btn line" data-wa="' + esc(msg) + '">اطلب عبر واتساب</button></div>';
    }).join('') || '<p class="muted" style="text-align:center;padding:30px">لا توجد منتجات في هذا القسم حالياً — راسلنا واتساب.</p>';
  }
  function setFilter(k) { active = k; $$('#filters button').forEach(function (b) { b.setAttribute('aria-selected', b.getAttribute('data-f') === k); }); drawProducts(); }
  $('#filters').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setFilter(b.getAttribute('data-f')); });
  $('#mosaic').addEventListener('click', function (e) { var b = e.target.closest('[data-sec]'); if (b) { setFilter(b.getAttribute('data-sec')); $('#products').scrollIntoView({ behavior: RM ? 'auto' : 'smooth' }); } });
  drawProducts();

  /* الحاسبة: نفس قواعد النظام (TCalc) — الحساب عند الضغط على «احسب» فقط */
  var mode = 'room', rooms = [{ w: '', l: '' }];
  var inp = function (id, label, val, step) { return '<label class="cfld">' + esc(label) + '<input id="' + id + '" type="number" inputmode="decimal" min="0" step="' + (step || '0.01') + '" value="' + esc(val || '') + '"></label>'; };
  function drawForm() {
    var f = $('#cform'), h = '';
    if (mode === 'room') h = '<div class="cgrid">' + inp('c-w', 'العرض (م)') + inp('c-l', 'الطول (م)') + '</div>';
    if (mode === 'rooms') h = rooms.map(function (r, i) { return '<div class="room-row" data-i="' + i + '"><b>غرفة ' + (i + 1) + '</b>' + inp('rw' + i, 'العرض', r.w) + inp('rl' + i, 'الطول', r.l) + (i ? '<button type="button" class="rm" aria-label="حذف">×</button>' : '<span></span>') + '</div>'; }).join('') + '<button type="button" class="add-room">+ أضف غرفة</button>';
    if (mode === 'l') h = '<p class="note muted" style="margin-top:0">قسّم الغرفة لمستطيلين بدون تداخل.</p><div class="cgrid">' + inp('l-a', 'الجزء الأول: العرض') + inp('l-b', 'الجزء الأول: الطول') + inp('l-c', 'الجزء الثاني: العرض') + inp('l-d', 'الجزء الثاني: الطول') + '</div>';
    if (mode === 'stairs') h = '<div class="cgrid">' + inp('s-n', 'عدد الدرجات', '', '1') + inp('s-w', 'عرض الدرجة (م)') + inp('s-t', 'عمق النائمة (م)', '0.30') + inp('s-r', 'ارتفاع القائمة (م)', '0.17') + '</div>';
    if (mode === 'mosque') h = '<div class="cgrid">' + inp('m-w', 'عرض جدار القبلة (م)') + inp('m-d', 'عمق المصلى (م)') + '</div>';
    f.innerHTML = h + '<button class="calc-go" type="submit">احسب</button>';
    $$('.room-row', f).forEach(function (row) {
      var i = +row.getAttribute('data-i');
      $('#rw' + i, row).addEventListener('input', function (e) { rooms[i].w = e.target.value; });
      $('#rl' + i, row).addEventListener('input', function (e) { rooms[i].l = e.target.value; });
      var rm = $('.rm', row); if (rm) rm.addEventListener('click', function () { rooms.splice(i, 1); drawForm(); });
    });
    var add = $('.add-room', f); if (add) add.addEventListener('click', function () { rooms.push({ w: '', l: '' }); drawForm(); });
    $('#cres').innerHTML = '';
  }
  $$('.ctabs button').forEach(function (b) { b.addEventListener('click', function () { $$('.ctabs button').forEach(function (x) { x.classList.toggle('on', x === b); }); mode = b.getAttribute('data-m'); drawForm(); }); });
  var v = function (id) { var el = $('#' + id); return el ? el.value : ''; };
  function staffBox(msg) { return '<div class="staff"><b>' + esc(msg) + '</b><p class="note">المقاس كبير أو يحتاج تفصيل خاص — أرسل المقاس للموظف ويحسبه لك بدقة.</p><button class="btn gold" data-wa="' + esc('أهلاً، أبغى حساب مقاس كبير: ' + describe()) + '">أرسل المقاس للموظف</button></div>'; }
  function describe() {
    if (mode === 'room') return v('c-w') + '×' + v('c-l') + ' م';
    if (mode === 'rooms') return rooms.map(function (r) { return r.w + '×' + r.l; }).join(' + ') + ' م';
    if (mode === 'l') return v('l-a') + '×' + v('l-b') + ' + ' + v('l-c') + '×' + v('l-d') + ' م';
    if (mode === 'stairs') return v('s-n') + ' درجة بعرض ' + v('s-w') + ' م';
    return 'جدار القبلة ' + v('m-w') + ' م × عمق ' + v('m-d') + ' م';
  }
  function result(meters, area, rule, extra, drawing, label) {
    var felt = Math.ceil(area - 1e-9), cart = Math.ceil(area / 5 - 1e-9);
    var msg = 'أهلاً، حسبت من الموقع:\n' + (label || 'المقاس') + ': ' + describe() + '\nالأمتار المطلوبة: ' + fmt(meters) + ' م طولي (عرض الرول 4 م)\nالمساحة: ' + fmt(area) + ' م²\nأبغى عرض سعر.';
    return '<div class="big"><b>' + fmt(meters) + '</b><span>متر طولي من رول عرضه 4 م</span></div><p class="rule">' + esc(rule) + '</p>'
      + '<div class="facts"><div><span>المساحة</span><b>' + fmt(area) + ' م²</b></div><div><span>لباد</span><b>' + felt + ' م²</b></div><div><span>أو بلاطات موكيت</span><b>' + cart + ' كرتون</b></div></div>'
      + (extra || '') + (drawing || '') + '<p class="note">الحساب تقديري ويتأكد منه الموظف عند القياس. مكان الوصلة بالخط الأحمر.</p>'
      + '<button class="btn gold" data-wa="' + esc(msg) + '">أرسل النتيجة واتساب واطلب عرض سعر</button>';
  }
  $('#cform').addEventListener('submit', function (e) {
    e.preventDefault();
    var out = $('#cres'), r;
    if (mode === 'room') {
      r = TCalc.rect(v('c-w'), v('c-l'));
      if (!r.ok) { out.innerHTML = r.staff ? staffBox(r.error) : '<p class="staff">' + esc(r.error) + '</p>'; return; }
      var opts = r.options.length ? '<p class="note">' + r.options.map(function (o) { return esc(o.label) + ': ' + fmt(o.meters) + ' م'; }).join(' · ') + '</p>' : '';
      out.innerHTML = result(r.meters, r.area, 'الغرفة ' + r.width + ' × ' + r.length + ' م — ' + r.rule, opts, TCalc.svg(r, { color: '#17432a' }));
    } else if (mode === 'rooms') {
      var parts = rooms.map(function (x) { return TCalc.rect(x.w, x.l); });
      var bad = parts.filter(function (p) { return !p.ok; })[0];
      if (bad) { out.innerHTML = bad.staff ? staffBox(bad.error) : '<p class="staff">' + esc(bad.error) + ' (كل الغرف)</p>'; return; }
      var m = 0, a = 0; parts.forEach(function (p) { m += p.meters; a += p.area; });
      var list = '<table class="cost">' + parts.map(function (p, i) { return '<tr><td>غرفة ' + (i + 1) + ': ' + p.width + '×' + p.length + '</td><td>' + fmt(p.meters) + ' م</td></tr>'; }).join('') + '<tr><td>المجموع</td><td>' + fmt(m) + ' م</td></tr></table>';
      out.innerHTML = result(Math.round(m * 100) / 100, Math.round(a * 100) / 100, 'مجموع ' + parts.length + ' غرف — كل غرفة تُحسب على حدة', list, '', 'الغرف');
    } else if (mode === 'l') {
      r = TCalc.lshape(v('l-a'), v('l-b'), v('l-c'), v('l-d'));
      if (!r.ok) { out.innerHTML = r.staff ? staffBox(r.error) : '<p class="staff">' + esc(r.error) + '</p>'; return; }
      out.innerHTML = result(r.meters, r.area, r.rule + ': ' + fmt(r.parts[0].meters) + ' + ' + fmt(r.parts[1].meters) + ' م', '', r.parts.map(function (p) { return TCalc.svg(p, { color: '#17432a' }); }).join(''), 'غرفة L');
    } else if (mode === 'stairs') {
      r = TCalc.stairs(v('s-n'), v('s-w'), v('s-t'), v('s-r'));
      if (!r.ok) { out.innerHTML = r.staff ? staffBox(r.error) : '<p class="staff">' + esc(r.error) + '</p>'; return; }
      out.innerHTML = result(r.meters, Math.round(r.steps * r.piece * TCalc.up(v('s-w')) * 100) / 100, r.rule + ' (قطعة الدرجة ' + r.piece + ' م)', '', '', 'الدرج');
    } else {
      r = TCalc.mosque(v('m-w'), v('m-d'));
      if (!r.ok) { out.innerHTML = '<p class="staff">' + esc(r.error) + '</p>'; return; }
      out.innerHTML = result(r.meters, r.area, r.rows + ' صف صلاة ← ' + r.strips + ' شريحة بعرض 4 م — ' + r.rule, '', '', 'المسجد');
    }
    if (!RM) out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  drawForm();

  /* السياسة */
  $('#pol-b').innerHTML = POLICY.map(function (s) { return '<h3>' + esc(s[0]) + '</h3><ol>' + s[1].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>'; }).join('')
    + '<p class="muted" style="margin-top:18px">للاعتراض على السياسة أو التوظيف: الرقم الموحد ' + esc(SITE.unified) + '</p>';
  var pol = $('#policy');
  $('#open-policy').addEventListener('click', function () { if (pol.showModal) pol.showModal(); else pol.setAttribute('open', ''); });

  /* الظهور عند التمرير */
  if ('IntersectionObserver' in window && !RM) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    $$('.rv').forEach(function (el) { io.observe(el); });
  } else $$('.rv').forEach(function (el) { el.classList.add('in'); });
})();
