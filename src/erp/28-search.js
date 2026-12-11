/* ============================================================
   محرك البحث الموحّد
   - يتجاهل فروق الكتابة: كبير/صغير، الهمزات، ة/ه، ى/ي، التشكيل، الأرقام العربية
   - الكلمات بأي ترتيب (كلها لازم تطابق)، وكلمة تبدأ بـ «-» تستبعد
   - الرقم بدون شرطات (03127 = 03-127)، المقاس بأي صيغة (200x300 = 2×3 = 300*200)
   - مرادفات (انجيلا/عشب = الإنجيلة الصناعية، مشمع = فينيل، بيج = BEIGE …)
   - ترتيب النتائج: الرقم المطابق تماماً، ثم اللي يبدأ بالنص، ثم اللي يحتويه
   - قائمة اقتراحات من أول حرف، وبحث عام (🔍 أو Ctrl+K)
   ============================================================ */
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩', FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
function normS(s) {
  return String(s ?? '').toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, d => AR_DIGITS.indexOf(d)).replace(/[۰-۹]/g, d => FA_DIGITS.indexOf(d))
    .replace(/[×✕*]/g, 'x').replace(/\s+/g, ' ').trim();
}
const compactS = s => String(s).replace(/[\s\-_/.,]/g, '');

/* المرادفات: كل مجموعة كلمات تعني نفس الشي */
const SEARCH_SYN = [
  ['انجيله', 'انجيلا', 'نجيل', 'عشب', 'grass'], ['مشمع', 'فينيل', 'vinyl', 'pvc'], ['سجاد', 'سجاده', 'زوليه', 'زولية', 'carpet'],
  ['موكيت', 'موكت', 'مكيت'], ['لباد', 'felt'], ['مصليه', 'مصليات', 'سجاده صلاه'], ['ممر', 'ممرات', 'runner'], ['بلاط', 'بلاطات', 'tile', 'tiles'],
  ['مسجد', 'مساجد', 'جامع'], ['براويز', 'برواز', 'اطار'], ['تركيب', 'تركيبات'], ['قطعه', 'قطع'], ['رول', 'رولات', 'لفه'],
  ['سكري', 'كريمي', 'cream'], ['حليبي', 'ابيض', 'اوف وايت', 'white'], ['جوزي', 'بني', 'brown'], ['رصاصي', 'رمادي', 'grey', 'gray'], ['زيتي', 'olive'], ['خمري', 'عنابي', 'bordo']
].map(g => g.map(normS));
/* أسماء الألوان العربية → كلماتها الإنجيزية في الأرقام (من قاموس الألوان) */
const SEARCH_COLOR = (() => { const m = {}; for (const [ar, en] of Object.entries(typeof COLOR_WORDS === 'object' ? COLOR_WORDS : {})) m[normS(ar)] = en.split(' ').filter(w => w.length >= 4).map(normS); return m; })();
function synOf(t) {
  const out = new Set([t]);
  for (const g of SEARCH_SYN) if (g.some(w => w === t || (t.length >= 3 && w.startsWith(t)))) g.forEach(w => out.add(w));
  for (const [ar, ens] of Object.entries(SEARCH_COLOR)) if (ar === t || (t.length >= 3 && ar.startsWith(t))) ens.forEach(w => out.add(w));
  const sz = t.match(/^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/); if (sz) out.add(sz[2] + 'x' + sz[1]);
  return [...out];
}
/** يحلل نص البحث إلى كلمات مطلوبة وكلمات مستبعدة (كل كلمة مع مرادفاتها) */
function parseQ(q) {
  const toks = normS(q).replace(/(\d)\s*x\s*(\d)/g, '$1x$2').split(' ').filter(Boolean), inc = [], exc = [];
  for (const t of toks) { if (t.length > 1 && t[0] === '-' && !/^-\d/.test(t)) exc.push(synOf(t.slice(1))); else inc.push(synOf(t)); }
  return { inc, exc, raw: normS(q), comp: compactS(normS(q)) };
}
const tokHit = (alts, hay, comp) => alts.some(a => hay.includes(a) || (/\d/.test(a) && a.length >= 3 && comp.includes(compactS(a))));
/** هل النص يطابق البحث؟ hay = نص مطبّع (من normS) أو نص خام */
function smartMatch(text, q, pq) {
  const P = pq || parseQc(q); if (!P.inc.length && !P.exc.length) return true;
  const hay = normS(text), comp = compactS(hay);
  return P.inc.every(a => tokHit(a, hay, comp)) && !P.exc.some(a => tokHit(a, hay, comp));
}
/** فلترة أي قائمة: fn ترجع نص الصف للبحث */
function smartFilter(rows, q, fn) {
  if (!String(q || '').trim()) return rows;
  const P = parseQ(q); return rows.filter(r => smartMatch(fn(r), null, P));
}

/* ---------- نص البحث للصنف (مخزّن مؤقتاً حتى يتغير الصنف) ---------- */
const ITEM_HAY = new WeakMap();
function itemHay(it) {
  const sig = [it.code, it.name, it.barcode, it.ean, it.color, it.colorCode, it.colorNo, it.group, it.groupName, it.model, it.dept, it.width, it.unit, it.origin, it.supplierId, it.size, (it.prevCodes || []).join(',')].join('|');
  const c = ITEM_HAY.get(it); if (c && c.sig === sig) return c;
  const ps = typeof pieceSize === 'function' ? pieceSize(it) : null, sz = [];
  if (ps && ps.size) { const m = String(ps.size).match(/(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)/); if (m) { const a = +m[1], b = +m[2]; sz.push(`${a}x${b}`, `${b}x${a}`, `${r2(a / 100)}x${r2(b / 100)}`, `${r2(b / 100)}x${r2(a / 100)}`); } }
  if (num(it.width)) sz.push(num(it.width) + 'م', 'عرض ' + num(it.width));
  const pc = typeof parseItemCode === 'function' ? parseItemCode(it.code) : null;
  const gname = it.groupName || (typeof groupName === 'function' ? groupName(it.group) : '') || '';
  const text = [it.code, it.barcode, it.ean, it.name, gname, it.dept, it.color, it.colorCode, pc && pc.colorName, it.colorNo, it.model, it.origin, (supp(it.supplierId) || {}).name, ...(it.prevCodes || []), ...sz].filter(Boolean).join(' ');
  const hay = normS(text), o = { sig, hay, comp: compactS(hay), code: normS(it.code), codeC: compactS(normS(it.code)), name: normS(it.name), bars: [it.barcode, it.ean].filter(Boolean).map(x => normS(x)) };
  ITEM_HAY.set(it, o); return o;
}
/** درجة تطابق الصنف (0 = ما يطابق) */
function itemScore(it, P) {
  const h = itemHay(it);
  if (!P.inc.every(a => tokHit(a, h.hay, h.comp)) || P.exc.some(a => tokHit(a, h.hay, h.comp))) return 0;
  let s = 1;
  if (P.raw && (h.code === P.raw || h.codeC === P.comp)) s += 1000;
  else if (h.bars.includes(P.raw)) s += 900;
  else if (P.raw && (it.prevCodes || []).includes(P.raw)) s += 800;
  else if (P.raw && (h.code.startsWith(P.raw) || (P.comp.length >= 3 && h.codeC.startsWith(P.comp)))) s += 500;
  if (P.raw && h.name.startsWith(P.raw)) s += 300;
  for (const alts of P.inc) {
    const a = alts[0];
    if (h.code.includes(a)) s += 40;
    if ((' ' + h.name).includes(' ' + a)) s += 30; else if (h.name.includes(a)) s += 10;
    if (alts.slice(1).some(x => h.hay.includes(x)) && !h.hay.includes(a)) s += 5;
  }
  if (it.active === false) s -= 200;
  return s;
}
/** يرجع الأصناف المطابقة مرتبة بالأهمية */
function searchItems(q, o = {}) {
  const list = o.list || S.items; if (!String(q || '').trim()) return o.limit ? list.slice(0, o.limit) : list;
  const P = parseQ(q), out = [];
  for (const it of list) { const s = itemScore(it, P); if (s > 0) out.push([s, it]); }
  out.sort((a, b) => b[0] - a[0] || String(a[1].code).localeCompare(String(b[1].code)));
  const r = out.map(x => x[1]); return o.limit ? r.slice(0, o.limit) : r;
}
let PQ_LAST = ['', null]; const parseQc = q => PQ_LAST[0] === q && PQ_LAST[1] ? PQ_LAST[1] : (PQ_LAST = [q, parseQ(q)])[1];
const itemMatches = (it, q) => !String(q || '').trim() || itemScore(it, parseQc(q)) > 0;

/** تلوين الكلمات المطابقة (يتسامح مع الهمزات وة/ه وى/ي) — يرجع HTML آمن */
function hl(text, q) {
  const s = String(text ?? ''); if (!String(q || '').trim()) return esc(s);
  const CL = { 'ا': '[اأإآٱ]', 'ه': '[هة]', 'ي': '[يىئ]', 'و': '[وؤ]', 'x': '[x×*✕]' };
  const pats = normS(q).split(' ').filter(t => t && t[0] !== '-').flatMap(t => [t, compactS(t)]).filter((t, i, a) => t.length && a.indexOf(t) === i)
    .map(t => [...t].map(ch => CL[ch] || (/\d/.test(ch) ? `[${ch}${AR_DIGITS[ch]}]` : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('[\\u064B-\\u065F\\u0640]*'));
  if (!pats.length) return esc(s);
  let re; try { re = new RegExp('(' + pats.sort((a, b) => b.length - a.length).join('|') + ')', 'gi'); } catch { return esc(s); }
  let out = '', last = 0;
  for (const m of s.matchAll(re)) { if (!m[0]) continue; out += esc(s.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>'; last = m.index + m[0].length; }
  return out + esc(s.slice(last));
}

/* ---------- قائمة الاقتراحات من أول حرف ---------- */
const SG = { box: null, inp: null, res: [], act: -1, cfg: null };
function sgClose() { if (SG.box) SG.box.remove(); SG.box = null; SG.res = []; SG.act = -1; }
function sgPlace() {
  if (!SG.box || !SG.inp) return; const r = SG.inp.getBoundingClientRect(), w = Math.min(Math.max(r.width, 340), innerWidth - 16);
  const left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)), below = innerHeight - r.bottom;
  Object.assign(SG.box.style, { width: w + 'px', left: left + 'px', top: (below > 260 || below > r.top ? r.bottom + 4 : Math.max(8, r.top - 4 - Math.min(SG.box.offsetHeight, 360))) + 'px' });
}
function sgDraw() {
  if (!SG.box) return;
  SG.box.innerHTML = SG.res.length ? SG.res.map((x, i) => `<div class="sg-it${i === SG.act ? ' on' : ''}" data-i="${i}">${x.html}</div>`).join('') + (SG.more ? `<div class="sg-more">${SG.more}</div>` : '') : `<div class="sg-none">لا توجد نتائج — جرّب كلمة أقصر</div>`;
  $$('.sg-it', SG.box).forEach(d => { d.onmousedown = e => e.preventDefault(); d.onclick = () => sgPick(+d.dataset.i); });
  sgPlace();
}
function sgOpen(inp) {
  const cfg = inp._sg, q = inp.value; if (!cfg) return;
  if (!q.trim()) { sgClose(); return; }
  const r = cfg.source(q); SG.inp = inp; SG.cfg = cfg; SG.res = r.items || r; SG.more = r.more || ''; SG.act = cfg.autoFirst && SG.res.length ? 0 : -1;
  if (!SG.box) { SG.box = document.createElement('div'); SG.box.className = 'sg-box'; document.body.appendChild(SG.box); }
  sgDraw();
}
function sgPick(i) { const x = SG.res[i], cfg = SG.cfg, inp = SG.inp; sgClose(); if (x && cfg) cfg.onPick(x, inp); }
/** يربط قائمة اقتراحات بحقل: source(q) ترجع [{html, ...}] و onPick(x, input) */
function attachSuggest(inp, cfg) {
  if (!inp || inp._sg) { if (inp) inp._sg = cfg; return; }
  inp._sg = cfg; inp.setAttribute('autocomplete', 'off'); inp.removeAttribute('list');
  const deb = debounce(() => { if (document.activeElement === inp) sgOpen(inp); }, 110);
  inp.addEventListener('input', deb);
  inp.addEventListener('focus', () => { if (inp.value.trim() && cfg.openOnFocus) sgOpen(inp); });
  inp.addEventListener('blur', () => setTimeout(() => { if (SG.inp === inp) sgClose(); }, 150));
}
/* الأسهم وEnter وEsc — تلتقط قبل معالجات الحقل نفسه */
document.addEventListener('keydown', e => {
  if (!SG.box || e.target !== SG.inp) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = SG.res.length; if (!n) return; SG.act = e.key === 'ArrowDown' ? (SG.act + 1) % n : (SG.act - 1 + n) % n; sgDraw(); const on = $('.sg-it.on', SG.box); if (on) on.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); sgClose(); }
  else if (e.key === 'Enter') {
    const cfg = SG.cfg, v = SG.inp.value.trim();
    // باركود أو رقم صنف كامل: خلّه يمشي على المعالجة الأصلية (الماسح يكتب ويضغط Enter بسرعة)
    if (SG.act < 0 && cfg.passExact && cfg.passExact(v)) { sgClose(); return; }
    const i = SG.act >= 0 ? SG.act : (SG.res.length ? 0 : -1);
    if (i >= 0) { e.preventDefault(); e.stopImmediatePropagation(); sgPick(i); }
  }
}, true);
addEventListener('resize', () => sgPlace());
document.addEventListener('scroll', e => { if (SG.box && !SG.box.contains(e.target)) sgPlace(); }, true);

/* ---------- اقتراحات الأصناف ---------- */
function itemSugHtml(it, q) {
  const st = isStock(it) ? stockQty(it.id) : null, ps = pieceSizeT(it);
  const meta = [it.dept, ps || (num(it.width) ? 'عرض ' + num(it.width) + ' م' : ''), it.color, st != null ? `<span class="${st > 0 ? 'ok' : 'bad'}">رصيد ${fmtQ(st)}</span>` : '', num(it.price) ? money(it.price) : ''].filter(Boolean);
  return `<div class="sg-l"><bdi dir="ltr" class="sg-code">${hl(it.code, q)}</bdi><span class="sg-name">${hl(it.name, q)}</span></div><div class="sg-m">${meta.map(m => m.startsWith('<span') ? m : esc(m)).join(' · ')}</div>`;
}
function itemSource(q, o = {}) {
  const all = searchItems(q, { list: o.list || S.items.filter(i => i.active !== false) }), items = all.slice(0, o.limit || 10);
  return { items: items.map(it => ({ it, value: it.code, html: itemSugHtml(it, q) })), more: all.length > items.length ? `+ ${all.length - items.length} صنف آخر — زِد كلمة للتضييق` : '' };
}
/** يحوّل أي حقل صنف إلى بحث ذكي: يختار الصنف ويطلق حدث change برقمه */
function itemSuggest(inp, o = {}) {
  attachSuggest(inp, {
    source: q => itemSource(q, o), autoFirst: false,
    passExact: v => !!(itemByCode(v) || (typeof parseScan === 'function' && parseScan(v))),
    onPick: (x, el) => { el.value = x.value; if (o.onPick) return o.onPick(x.it, el); if (document.activeElement === el) el.blur(); else el.dispatchEvent(new Event('change', { bubbles: true })); } // الخروج من الخانة يطلق change مرة وحدة
  });
}
/* أي حقل مربوط بقائمة الأصناف القديمة (dl-items) يتحول تلقائياً عند التركيز */
document.addEventListener('focusin', e => { const t = e.target; if (t && t.tagName === 'INPUT' && (t.getAttribute('list') === 'dl-items' || t.dataset.sg === 'items') && !t._sg) itemSuggest(t); });

/* ---------- البحث العام (🔍 / Ctrl+K) ---------- */
function globalSources(q) {
  const P = parseQ(q), out = [], add = (grp, arr, lim) => { const xs = arr.slice(0, lim); if (xs.length) out.push({ grp, xs, n: arr.length }); };
  const pages = navVisible().flatMap(n => n.items ? n.items.map(([h, t]) => ({ h, t, sub: n.t })) : [{ h: n.href, t: n.t, sub: '' }]);
  add('الصفحات', pages.filter(p => smartMatch(p.t + ' ' + p.sub, null, P)).map(p => ({ html: `<b>${hl(p.t, q)}</b> <small class="muted">${esc(p.sub)}</small>`, act: () => go(p.h) })), 5);
  if (can('inventory') && typeof prodIndex === 'function') { const t = String(q).trim(), I = prodIndex(), nq = t.replace(/\s+/g, ''); const gs = Object.keys(I).filter(g => g === nq || (/^\d{2}-?\d{3}$/.test(nq) && g.replace('-', '') === nq.replace('-', '')) || (t.length >= 3 && !/^\d/.test(t) && smartMatch(g + ' ' + prodName(g), t))); add('أرقام الأصناف', gs.map(g => ({ html: `<b dir="ltr">${esc(g)}</b> ${esc(prodName(g))} <small class="muted">${I[g].length} لون/مقاس</small>`, act: () => go('#/product?g=' + g) })), 5); }
  if (can('inventory') || can('sales')) add('الأصناف', searchItems(q, { list: S.items }).map(it => ({ html: itemSugHtml(it, q), act: () => can('inventory') ? go('#/item/' + it.id) : go('#/items') })), 8);
  if (can('sales')) add('العملاء', smartFilter(S.customers, q, c => [c.no, c.name, c.phone, c.vatNo, c.city].join(' ')).map(c => ({ html: `<b>${hl(c.name, q)}</b> <small class="muted"><bdi dir="ltr">${hl(c.phone || '', q)}</bdi> ${esc(c.no || '')}</small>`, act: () => customerModal(c) })), 5);
  if (can('purchases')) add('الموردون', smartFilter(S.suppliers, q, s => [s.no, s.name, s.phone, s.vatNo].join(' ')).map(s => ({ html: `<b>${hl(s.name, q)}</b> <small class="muted">${esc(s.no || '')}</small>`, act: () => supplierModal(s) })), 5);
  const docs = S.docs.filter(d => can((DOC_TYPES[d.type] || {}).mod)); const P2 = P;
  add('المستندات', docs.filter(d => smartMatch([d.no, partnerName(d), d.memo, (DOC_TYPES[d.type] || {}).t].join(' '), null, P2)).sort(by(d => d.date || '', true)).map(d => ({ html: `<b><bdi dir="ltr">${hl(d.no, q)}</bdi></b> ${esc((DOC_TYPES[d.type] || {}).t || '')} · ${hl(partnerName(d) || '', q)} <small class="muted">${esc(d.date || '')}</small>`, act: () => go('#/doc/' + d.type + '/' + d.id) })), 6);
  if (can('accounting')) add('الحسابات', smartFilter(S.accounts, q, a => a.code + ' ' + a.name).map(a => ({ html: `<bdi dir="ltr">${hl(a.code, q)}</bdi> ${hl(a.name, q)}`, act: () => go('#/reports?r=acc-ledger&account=' + encodeURIComponent(a.code)) })), 5);
  if (can('reports') && typeof visibleReports === 'function') add('التقارير', smartFilter(visibleReports(), q, r => r.t + ' ' + r.cat).map(r => ({ html: `${hl(r.t, q)} <small class="muted">${esc(r.cat)}</small>`, act: () => go('#/reports?r=' + r.id) })), 5);
  return out;
}
function openGlobalSearch() {
  if ($('#gs-ov')) return;
  const ov = document.createElement('div'); ov.id = 'gs-ov'; ov.className = 'gs-ov';
  ov.innerHTML = `<div class="gs"><div class="gs-h"><input id="gs-q" type="search" placeholder="ابحث عن أي شي: صنف، رقم، عميل، بيان بيع، حساب، تقرير، صفحة…" autocomplete="off"><button class="btn sm" id="gs-x">إغلاق</button></div><div id="gs-r" class="gs-r"><p class="muted small" style="padding:10px">اكتب من أول حرف — الكلمات بأي ترتيب، والهمزات وة/ه ما تفرق، و«-كلمة» تستبعد. الأسهم للتنقل وEnter للفتح.</p></div></div>`;
  document.body.appendChild(ov);
  const inp = $('#gs-q'), box = $('#gs-r'); let flat = [], act = 0;
  const close = () => ov.remove();
  const draw = () => {
    const q = inp.value; if (!q.trim()) return;
    const groups = globalSources(q); flat = groups.flatMap(g => g.xs); act = Math.min(act, Math.max(0, flat.length - 1));
    let k = 0; box.innerHTML = groups.length ? groups.map(g => `<div class="gs-g">${esc(g.grp)} <small class="muted">${g.n > g.xs.length ? g.xs.length + ' من ' + g.n : g.n}</small></div>` + g.xs.map(x => `<div class="sg-it${k === act ? ' on' : ''}" data-k="${k++}">${x.html}</div>`).join('')).join('') : '<p class="muted" style="padding:12px">لا توجد نتائج</p>';
    $$('.sg-it', box).forEach(d => d.onclick = () => { close(); flat[+d.dataset.k].act(); });
  };
  inp.oninput = debounce(() => { act = 0; draw(); }, 100);
  inp.onkeydown = e => {
    if (e.key === 'Escape') return close();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!flat.length) return; act = (act + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length; $$('.sg-it', box).forEach(d => d.classList.toggle('on', +d.dataset.k === act)); const on = $('.sg-it.on', box); if (on) on.scrollIntoView({ block: 'nearest' }); }
    if (e.key === 'Enter' && flat[act]) { e.preventDefault(); close(); flat[act].act(); }
  };
  $('#gs-x').onclick = close; ov.onclick = e => { if (e.target === ov) close(); };
  inp.focus();
}
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.code === 'KeyK') && SESSION.userId) { e.preventDefault(); openGlobalSearch(); }
});
