/* =====================================================================
   رقم الصنف — المستوى الأساسي للأصناف (حسب طريقة المحل)
   الرقم يُقرأ من اليمين في الكلام: 01-003-01106
     01    = المجموعة (موكيت سادة، فينيل، موكيت سجاد، الإنجيلة، قطع سجاد…)
     003   = رقم الصنف (مثل «موكيت وطني الدمام»)
     01106 = اللون/المقاس (وفي الإنجيلة: ارتفاع الوبرة-اللون، وفي القطع: المقاس ± النقشة ± اللون)
   - سعر رقم الصنف يُورَث لكل ألوانه/مقاساته الحالية والجديدة (للمتر الطولي، أو للمتر المربع في القطع)
   - الصنف اللي تغيّر سعره يدوياً يتعلّم «سعر خاص» ويبقى بسعره
   - أصناف 993 متنوعة: ما لها رقم صنف، وكل صنف يتسعّر لحاله
   - أسعار الشراء: آخر سعر شراء (الأساسي) ومتوسط سعر الشراء المرجّح، ولكل فرع مع التحويلات
   ===================================================================== */
const T_GRP = 'المجموعة', T_PROD = 'رقم الصنف', T_VAR = 'اللون / المقاس';
const isMiscItem = it => !!it && (/^993/.test(String(it.code || '').trim()) || !!it.misc);
const PROD_RE = /^(\d{2})-(\d{3})(?=-|$)/;
function prodOf(it) {
  if (!it || isMiscItem(it)) return '';
  if (it.group && /^\d{2}-\d{3}$/.test(it.group)) return it.group;
  const m = PROD_RE.exec(String(it.code || '').trim()); return m ? m[0] : '';
}
const prodName = g => (g && groupName(g)) || '';
const prodLabel = g => g ? g + (prodName(g) ? ' ' + prodName(g) : '') : '—';
/** الجزء الأخير من الرقم (اللون/المقاس/الوبرة) */
const varOf = it => { const g = prodOf(it), c = String((it && it.code) || ''); return g && c.startsWith(g) ? c.slice(g.length).replace(/^-/, '') || '—' : c; };
/** فهرس رقم الصنف ← أصنافه (يتجدّد مع تغيّر الأصناف) */
let PIDX = { key: '', m: {} };
function prodIndex() {
  const key = S.items.length + ':' + ((S.items[0] || {}).id || '') + ':' + ((S.items[S.items.length - 1] || {}).id || '') + ':' + (S._prodV || 0);
  if (PIDX.key === key) return PIDX.m;
  const m = {}; for (const it of S.items) { const g = prodOf(it); if (g) (m[g] || (m[g] = [])).push(it); }
  for (const g in m) m[g].sort(by(i => String(i.code)));
  return (PIDX = { key, m }).m;
}
const prodItems = g => prodIndex()[g] || [];
const prodTouch = () => { S._prodV = (S._prodV || 0) + 1; };
/** أساس السعر لرقم الصنف = الأكثر بين أصنافه (متر طولي / م² / حبة) */
function prodBasis(g) {
  const xs = prodItems(g).filter(i => i.active !== false); if (!xs.length) return 'm';
  const c = {}; for (const i of xs) { const k = costBasis(i).k; c[k] = (c[k] || 0) + 1; }
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
}
const prodRate = g => num((gpAll()[g] || {}).price);
/** السعر الموروث للصنف من رقم الصنف (null = ما فيه سعر موحد أو الصنف خاص/متنوع) */
function prodInherit(it) {
  const g = prodOf(it), r = g ? prodRate(g) : 0; if (!r || !it || it.ownPrice) return null;
  const b = costBasis(it); if (b.k !== prodBasis(g) && !(b.k === 'm2' && prodBasis(g) === 'm2')) return null;
  return roundPrice(r * b.f);
}
/** سعر المتر المربع لقطعة (شامل الضريبة) */
function priceM2(it) { const b = costBasis(it); return b.k === 'm2' && b.f > 0 && num(it.price) > 0 ? r2(num(it.price) / b.f) : 0; }
/** عند حفظ صنف من بطاقته: الجديد بدون سعر ياخذ سعر رقم الصنف، والتعديل اليدوي يعلّمه «سعر خاص» */
function prodPriceOnSave(o, before, isNew) {
  const ip = prodInherit({ ...o, ownPrice: false }); if (ip == null) return;
  if (isNew && !(num(o.price) > 0)) { o.price = ip; o.ownPrice = false; return; }
  if (num(o.price) !== num(before.price)) { o.ownPrice = r2(num(o.price)) !== r2(ip); return; }
  if (!o.ownPrice && before.ownPrice && r2(num(o.price)) !== r2(ip)) o.price = ip;
}
/** صنف جديد من الاستيراد أو النماذج: يعبّى سعره من رقم الصنف إذا فاضي */
function prodFillNew(it) { if (!it || num(it.price) > 0) return; const ip = prodInherit(it); if (ip != null) it.price = ip; }

/* ---------- أسعار الشراء ---------- */
/** آخر سعر شراء ومتوسط سعر الشراء المرجّح (بدون ضريبة) من الاستلامات وفواتير الموردين.
    branch: يحسب للفرع مع التحويلات الواردة له بتكلفتها. */
function buyStats(itemId, { branch, to } = {}) {
  let q = 0, v = 0, n = 0, last = null, tq = 0, tv = 0;
  for (const m of S.moves) {
    if (m.itemId !== itemId || (to && m.date > to)) continue;
    const isBuy = m.refType === 'grn' || m.refType === 'bill';
    if (isBuy && (!branch || m.branch === branch)) {
      if (m.qty > 0) { q += m.qty; v += m.qty * m.cost; n++; if (!last || m.date > last.date || (m.date === last.date && (m.at || '') >= (last.at || ''))) last = m; }
      else if (m.val) v += m.val; // فرق سعر بيان البيع عن الاستلام
    } else if (branch && m.refType === 'trf' && m.branch === branch && m.qty > 0) { tq += m.qty; tv += m.qty * m.cost; }
  }
  const avg = q > 0 ? r2(v / q) : 0, inQ = q + tq;
  return { qty: r3(q), n, avg, last: last ? r2(last.cost) : 0, lastDate: last ? last.date : '', lastRef: last ? last.refNo : '', trfQty: r3(tq), trfAvg: tq > 0 ? r2(tv / tq) : 0, inAvg: inQ > 0 ? r2((v + tv) / inQ) : 0 };
}
/** متوسط سعر الشراء لرقم الصنف لكل وحدة أساس (متر طولي / م² / حبة) */
function prodBuyStats(g) {
  let q = 0, v = 0, last = null;
  for (const it of prodItems(g)) {
    const f = costBasis(it).f || 1, s = buyStats(it.id);
    if (s.qty > 0) { q += s.qty * f; v += s.avg * s.qty; }
    if (s.lastDate && (!last || s.lastDate > last.d)) last = { d: s.lastDate, p: s.last / f };
  }
  return { avg: q > 0 ? r2(v / q) : 0, last: last ? r2(last.p) : 0, lastDate: last ? last.d : '' };
}

/* ---------- ملخص رقم الصنف ---------- */
function prodSummary(g, B) {
  const xs = prodItems(g).filter(i => i.active !== false), bs = myBranches(), sm = {}; for (const b of bs) sm[b.id] = stockMap(b.id);
  const k = prodBasis(g), rows = xs.map(it => {
    const per = {}; let t = 0; for (const b of bs) { const v = isStock(it) ? r3(sm[b.id][it.id] || 0) : 0; per[b.id] = v; t += v; }
    return { it, per, t: r3(t), q: B ? per[B] || 0 : r3(t), area: costBasis(it).k === 'm2' ? costBasis(it).f : 0 };
  });
  const tot = r3(sum(rows, 'q')), m2 = r3(sum(rows, r => r.q * r.area));
  const perB = Object.fromEntries(bs.map(b => [b.id, r3(sum(rows, r => r.per[b.id]))]));
  return { g, k, rows, tot, m2, perB, colours: rows.length, inStock: rows.filter(r => r.q > 0.0001).length, val: r2(sum(rows, r => Math.max(0, r.q) * num(r.it.cost))) };
}
const QUNIT = { m: 'م', m2: 'قطعة', u: 'حبة' };
const prodQtyT = s => s.k === 'm2' ? fmtQ(s.tot) + ' قطعة · ' + fmtQ(s.m2) + ' م²' : fmtQ(s.tot) + ' ' + (QUNIT[s.k] || '');
const canSetPrice = () => canCost() || isManager(me());

/* ---------- شاشة: قائمة أرقام الأصناف ---------- */
route('products', () => {
  guard('inventory'); setTitle('أرقام الأصناف');
  const q0 = CUR.q.get('q') || '', d0 = CUR.q.get('d') || '';
  view().innerHTML = `<div class="card"><div class="toolbar"><input type="search" id="pr-q" placeholder="ابحث: 003 أو 01-003 أو «الدمام»" value="${esc(q0)}" style="max-width:320px">
    <select id="pr-d">${opt('', 'كل المجموعات', d0)}${DEPTS.map(d => opt(d, (deptCodeOf(d) ? deptCodeOf(d) + ' ' : '') + d, d0)).join('')}</select><span class="muted small" id="pr-n"></span></div>
    <p class="muted small">رقم الصنف = أول رقمين (${T_GRP}) + الثلاثة اللي بعدها، مثل <bdi dir="ltr">01-003</bdi>. اضغط على أي رقم صنف يفتح بطاقته: الكمية الكاملة وكمية كل لون، السعر الموحد، أسعار الشراء والمبيعات.</p><div id="pr-t"></div></div>`;
  const draw = () => {
    const q = $('#pr-q').value.trim(), d = $('#pr-d').value, I = prodIndex(), cost = canCost();
    let gs = Object.keys(I).filter(g => !d || (I[g][0] || {}).dept === d).sort();
    if (q) { const nq = normS(q).replace(/\s+/g, ''); gs = gs.filter(g => g.includes(nq) || g.replace('-', '').includes(nq) || g.slice(3) === nq.padStart(3, '0') || smartMatch(g + ' ' + prodName(g) + ' ' + ((I[g][0] || {}).dept || ''), q)); }
    const rows = gs.map(g => { const s = prodSummary(g); return { g, name: prodName(g), dept: (I[g][0] || {}).dept || '', n: s.colours, ins: s.inStock, q: prodQtyT(s), qn: s.tot, rate: prodRate(g), k: s.k, val: s.val }; });
    $('#pr-n').textContent = rows.length + ' رقم صنف';
    $('#pr-t').innerHTML = table([{ k: 'g', t: T_PROD, f: 'html', v: r => `<bdi dir="ltr"><b>${esc(r.g)}</b></bdi>` }, { k: 'name', t: 'الاسم' }, { k: 'dept', t: T_GRP }, { k: 'n', t: 'الألوان/المقاسات', f: 'num' }, { k: 'ins', t: 'منها متوفر', f: 'num' }, { k: 'q', t: 'الكمية الكاملة' }, { k: 'rate', t: 'السعر الموحد', f: 'html', v: r => r.rate ? money(r.rate) + ' <small class="muted">' + BASIS_T[r.k] + '</small>' : '<span class="muted">—</span>' }, ...(cost ? [{ k: 'val', t: 'قيمة المخزون', f: 'money' }] : [])], rows.slice(0, 500), { onRow: 1, empty: 'لا توجد أرقام أصناف مطابقة' });
    bindRows($('#pr-t'), rows.slice(0, 500), r => go('#/product?g=' + r.g));
  };
  liveInput($('#pr-q'), draw); $('#pr-d').onchange = draw; draw();
});

/* ---------- شاشة: بطاقة رقم الصنف ---------- */
route('product', () => {
  guard('inventory');
  const g = CUR.q.get('g') || '', xs = prodItems(g);
  if (!g || !xs.length) { setTitle(T_PROD); view().innerHTML = `<div class="card empty">رقم الصنف «${esc(g)}» غير موجود. <a href="#/products">كل أرقام الأصناف</a></div>`; return; }
  let B = CUR.q.get('b') || ''; const bs = myBranches(); if (B && !bs.some(b => b.id === B)) B = '';
  const s = prodSummary(g, B), cost = canCost(), setP = canSetPrice(), dept = xs[0].dept || '', dc = g.slice(0, 2), pc = g.slice(3);
  const rate = prodRate(g), gp = gpAll()[g] || {}, pb = cost ? prodBuyStats(g) : null;
  setTitle(T_PROD + ' ' + g);
  const sbs = bs.filter(b => (B ? b.id === B : s.perB[b.id] !== 0)); if (!sbs.length) sbs.push(bs.find(b => b.id === (B || defaultBranch())) || bs[0]);
  const from = addDays(today(), -89), sl = {}; for (const d of docsOf('inv', d => live(d) && d.date >= from && (!B || d.branch === B))) for (const l of d.lines || []) if (xs.some(i => i.id === l.itemId)) sl[l.itemId] = r3((sl[l.itemId] || 0) + num(l.qty));
  const sold = r3(sum(Object.values(sl))), unit = QUNIT[s.k] || '';
  const crumbs = `<div class="pcode"><span><small>${T_GRP}</small><b dir="ltr">${esc(dc)}</b><em>${esc(dept)}</em></span><i>←</i><span class="on"><small>${T_PROD}</small><b dir="ltr">${esc(pc)}</b><em>${esc(prodName(g) || '—')}</em></span><i>←</i><span><small>${T_VAR}</small><b>${s.colours}</b><em>${s.inStock} متوفر</em></span></div>`;
  const ks = [dkpi('الكمية الكاملة', prodQtyT(s), { cls: 'hero', s: B ? branchName(B) : 'كل الفروع' }), ...(bs.length > 1 ? sbs.slice(0, 4).map(b => dkpi(b.name, fmtQ(s.perB[b.id]) + ' ' + unit)) : []),
    dkpi('السعر الموحد', rate ? money(rate) : 'غير محدد', { s: BASIS_T[s.k] + ' — شامل الضريبة', cls: rate ? 'ok' : 'warn' }), dkpi('مبيعات 90 يوم', fmtQ(sold) + ' ' + unit),
    ...(cost ? [dkpi('متوسط سعر الشراء', pb.avg ? money(pb.avg) : '—', { s: BASIS_T[s.k] + ' — بدون ضريبة' }), dkpi('آخر سعر شراء', pb.last ? money(pb.last) : '—', { s: pb.lastDate || '' }), dkpi('قيمة المخزون (تكلفة)', money(s.val))] : [])];
  const priceBox = setP ? `<div class="card"><h3>السعر الموحد لرقم الصنف <small class="muted">${BASIS_T[s.k]} — شامل الضريبة</small></h3>
    <div class="toolbar"><input type="number" id="pp-rate" step="0.01" min="0" value="${rate || ''}" placeholder="مثال: ${s.k === 'm2' ? '120 للمتر المربع' : '45 للمتر'}" style="max-width:200px"><button class="btn primary" id="pp-go">معاينة وتطبيق على كل ${s.k === 'm2' ? 'المقاسات' : 'الألوان'}</button>${gp.at ? `<span class="muted small">آخر تحديد ${esc(gp.at)} — ${esc(gp.by || '')}</span>` : ''}</div>
    <p class="muted small">${s.k === 'm2' ? 'سعر القطعة = سعر المتر المربع × مساحتها (يتقرّب حسب إعداد التقريب).' : 'كل الألوان تاخذ نفس السعر.'} الأصناف المعلّمة «خاص» تبقى بسعرها، وتقدر تعدّل سعر أي لون يدوياً من الجدول تحت فيصير «خاص». الأصناف الجديدة لهذا الرقم تاخذ السعر تلقائياً.</p></div>` : '';
  const cols = [{ k: 'v', t: T_VAR, f: 'html', v: r => `<bdi dir="ltr"><b>${esc(varOf(r.it))}</b></bdi>` }, { k: 'n', t: 'الاسم', cls: 'pp-nm', v: r => r.it.name }, ...(s.k === 'm2' ? [{ k: 'sz', t: 'المقاس', v: r => { const p = pieceSize(r.it); return p ? szT(p.size) : ''; } }, { k: 'a', t: 'م²', f: 'num', v: r => r.area }] : []),
    ...sbs.map(b => ({ k: 'b_' + b.id, t: b.name, f: 'num', v: r => r.per[b.id] })), ...(sbs.length > 1 && !B ? [{ k: 't', t: 'الإجمالي', f: 'num' }] : []),
    { k: 'sold', t: 'مبيعات 90 يوم', f: 'num', v: r => sl[r.it.id] || 0 },
    ...(cost ? [{ k: 'lb', t: 'آخر شراء', f: 'money', v: r => buyStats(r.it.id).last }, { k: 'ab', t: 'متوسط الشراء', f: 'money', v: r => buyStats(r.it.id).avg }] : []),
    { k: 'p', t: s.k === 'm2' ? 'سعر القطعة' : 'السعر', f: 'html', v: r => setP ? `<input class="pp-ip" data-id="${r.it.id}" type="number" step="0.01" min="0" value="${num(r.it.price) || ''}" style="width:96px">` : money(r.it.price) },
    ...(s.k === 'm2' ? [{ k: 'pm', t: 'سعر م²', f: 'money', v: r => priceM2(r.it) }] : []),
    { k: 'own', t: 'خاص', f: 'html', v: r => setP ? `<input type="checkbox" class="pp-own" data-id="${r.it.id}" ${r.it.ownPrice ? 'checked' : ''} title="سعر خاص — ما يتغير مع السعر الموحد">` : (r.it.ownPrice ? '✔' : '') }];
  const tot = { v: 'الإجمالي', n: s.colours + ' صنف', t: s.tot, sold, ...Object.fromEntries(bs.map(b => ['b_' + b.id, s.perB[b.id]])), a: s.m2 };
  view().innerHTML = `<div class="toolbar"><a class="btn sm" href="#/products">→ كل أرقام الأصناف</a><select id="pp-b">${bs.length > 1 ? opt('', 'كل الفروع', B) : ''}${bs.map(b => opt(b.id, b.name, B)).join('')}</select>
      <button class="btn sm" id="pp-lbl">🏷 بطاقات السعر (${s.colours})</button><a class="btn sm" href="#/reports?r=s-prod&prod=${encodeURIComponent(g)}">📊 مبيعاته</a><a class="btn sm" href="#/reports?r=i-prod&prod=${encodeURIComponent(g)}">📦 مخزونه</a></div>
    <div class="card">${crumbs}<div class="kpis">${ks.join('')}</div></div>${priceBox}
    <div class="card"><h3>${s.k === 'm2' ? 'المقاسات' : 'الألوان'} والكميات <small class="muted">${B ? branchName(B) : 'الفروع اللي فيها رصيد'}</small></h3><div id="pp-t">${table(cols, s.rows, { total: tot })}</div>${setP ? '<div class="toolbar"><button class="btn primary" id="pp-save" disabled>حفظ الأسعار المعدّلة (<span id="pp-n">0</span>)</button></div>' : ''}</div>`;
  $('#pp-b').onchange = e => go('#/product?g=' + g + (e.target.value ? '&b=' + e.target.value : ''));
  $('#pp-lbl').onclick = () => openLabels('price', xs.filter(i => i.active !== false).map(it => ({ item: it, qty: 1 })));
  if (!setP) return;
  const draft = {};
  $$('.pp-ip').forEach(inp => inp.oninput = () => { const it = item(inp.dataset.id), v = inp.value; if (v !== '' && r2(num(v)) !== r2(num(it.price))) draft[it.id] = r2(num(v)); else delete draft[it.id]; inp.closest('tr').classList.toggle('hl', draft[it.id] != null); $('#pp-n').textContent = Object.keys(draft).length; $('#pp-save').disabled = !Object.keys(draft).length; });
  $('#pp-save').onclick = async () => {
    const ch = Object.entries(draft).map(([id, p]) => ({ it: item(id), price: p }));
    if (!await prodPreview(ch, 'تعديل يدوي من بطاقة رقم الصنف ' + g)) return;
    for (const c of ch) { const ip = prodInherit({ ...c.it, ownPrice: false }); c.it.ownPrice = ip != null && r2(ip) !== r2(c.price); }
    commit(); ROUTES.product();
  };
  $$('.pp-own').forEach(cb => cb.onchange = async () => {
    const it = item(cb.dataset.id);
    if (cb.checked) { it.ownPrice = true; commit(); toast('صار «سعر خاص» — ما يتغير مع السعر الموحد', 'ok'); return; }
    it.ownPrice = false; const ip = prodInherit(it);
    if (ip != null && r2(ip) !== r2(num(it.price))) { if (await prodPreview([{ it, price: ip }], 'رجوع للسعر الموحد ' + g)) { commit(); ROUTES.product(); } else { it.ownPrice = true; cb.checked = true; } }
    else { commit(); toast('يتبع السعر الموحد', 'ok'); }
  });
  $('#pp-go').onclick = async () => {
    const r = num($('#pp-rate').value); if (!(r > 0)) return toast('اكتب السعر الموحد', 'err');
    const act = xs.filter(i => i.active !== false), first = !prodRate(g);
    // أول مرة: الألوان اللي سعرها يختلف عن أغلب الألوان تُعتبر «خاص» وتبقى
    if (first) { const u = {}; for (const it of act) if (num(it.price) > 0) { const k = r2(num(it.price) / (costBasis(it).f || 1)); u[k] = (u[k] || 0) + 1; } const top = Object.entries(u).sort((a, b) => b[1] - a[1])[0]; if (top && Object.keys(u).length > 1) for (const it of act) if (num(it.price) > 0 && r2(num(it.price) / (costBasis(it).f || 1)) !== +top[0]) it.ownPrice = true; }
    const own = act.filter(i => i.ownPrice), ch = act.filter(i => !i.ownPrice).map(it => ({ it, price: roundPrice(r * costBasis(it).f) }));
    const ok = await prodPreview(ch, 'السعر الموحد لرقم الصنف ' + g + ' = ' + money(r) + ' ' + BASIS_T[s.k], { note: own.length ? `${own.length} صنف بسعر خاص يبقى بسعره: ${own.slice(0, 6).map(i => varOf(i)).join('، ')}${own.length > 6 ? '…' : ''}` : '', force: true });
    if (!ok) { if (first) for (const it of own) delete it.ownPrice; return; }
    gpAll()[g] = { ...(gpAll()[g] || {}), price: r, at: today(), by: (me() || {}).name || '' };
    commit(); ROUTES.product();
  };
});
/** معاينة تغيير الأسعار فقط (بدون تكلفة) ثم الاعتماد */
async function prodPreview(changes, reason, o = {}) {
  changes = changes.filter(c => c.it && r2(c.price) !== r2(num(c.it.price)));
  if (!changes.length && !o.force) { toast('ما فيه تغيير', 'warn'); return false; }
  const cost = canCost(), rows = changes.map(c => ({ code: c.it.code, name: c.it.name, p0: num(c.it.price), p1: c.price, m: cost && num(c.it.cost) > 0 ? marginOf(c.price, c.it.cost) : null }));
  const low = cost ? rows.filter(r => r.m != null && r.m < minMargin()).length : 0;
  const ok = await modal('معاينة الأسعار', `<div class="kpis">${dkpi('أصناف يتغير سعرها', rows.length)}${cost ? dkpi('تحت الحد الأدنى للهامش', low, { cls: low ? 'bad' : 'ok' }) : ''}</div>${o.note ? `<div class="alert info">${esc(o.note)}</div>` : ''}
    <div class="tbl-wrap" style="max-height:45vh">${table([C('code', 'الرقم'), C('name', 'الصنف'), C('p0', 'السعر قبل', 'money'), C('p1', 'السعر بعد', 'money'), ...(cost ? [C('m', 'الهامش بعد', 'pct')] : [])], rows.slice(0, 300), { empty: 'كل الأسعار مطابقة — يُحفظ السعر الموحد فقط' })}</div><p class="muted small">الأسعار شاملة الضريبة. كل سعر يتغير يُسجَّل في «سجل الأسعار» وينعلّم «تحتاج طباعة».</p>`,
    { wide: true, actions: [{ label: 'اعتماد', cls: 'primary', value: true }, { label: 'إلغاء', value: null }] });
  if (!ok) return false;
  if (changes.length) costApply(changes.map(c => ({ it: c.it, price: c.price })), { reason });
  toast('تم تحديث ' + changes.length + ' سعر', 'ok'); return true;
}

/* ---------- تقارير رقم الصنف ---------- */
R('s-prod', 'المبيعات', 'المبيعات حسب رقم الصنف', F => {
  const ls = saleLines(F).filter(l => prodOf(item(l.itemId))), rows = [];
  for (const [g, xs] of Object.entries(groupBy(ls, l => prodOf(item(l.itemId))))) {
    let bq = 0; const ps = [];
    for (const l of xs) { const f = costBasis(item(l.itemId)).f || 1; bq += l.qty * f; if (l.qty > 0) ps.push(l.total / l.qty / f); }
    rows.push({ g, name: prodName(g), dept: (item(xs[0].itemId) || {}).dept, n: new Set(xs.map(l => l.itemId)).size, qty: r3(sum(xs, 'qty')), bq: r3(bq), k: BASIS_T[prodBasis(g)], total: r2(sum(xs, 'total')), net: r2(sum(xs, 'net')), ...(canCost() ? { gp: r2(sum(xs, 'net') - sum(xs, 'cost')) } : {}), avgp: bq ? r2(sum(xs, 'total') / bq) : 0, minp: ps.length ? r2(Math.min(...ps)) : 0, maxp: ps.length ? r2(Math.max(...ps)) : 0 });
  }
  rows.sort(by(r => r.total, true)); const T = sum(rows, 'total'); rows.forEach(r => r.share = T ? r2(r.total / T * 100) : 0);
  return { cols: [C('g', 'رقم الصنف'), C('name', 'الاسم'), C('dept', 'المجموعة'), C('n', 'ألوان/مقاسات مباعة', 'num'), C('qty', 'الكمية', 'num'), C('bq', 'بالمتر / م²', 'num'), C('k', 'الأساس'), C('total', 'الإجمالي شامل الضريبة', 'money'), C('net', 'قبل الضريبة', 'money'), ...(canCost() ? [C('gp', 'مجمل الربح', 'money')] : []), C('avgp', 'متوسط سعر البيع للوحدة', 'money'), C('minp', 'أقل سعر', 'money'), C('maxp', 'أعلى سعر', 'money'), C('share', 'النسبة', 'pct')], rows, total: totals(rows, ['qty', 'total', 'net', ...(canCost() ? ['gp'] : [])]), note: 'رقم الصنف = أول خانتين + الثلاث اللي بعدها (مثل 01-003). الأسعار للمتر الطولي أو للمتر المربع (القطع) شاملة الضريبة. أصناف 993 المتنوعة ما تدخل.' };
}, { f: ['dept', 'prod'] });
R('i-prod', 'المخزون', 'المخزون حسب رقم الصنف والألوان', F => {
  const bs = F.b ? [S.branches.find(b => b.id === F.b)].filter(Boolean) : myBranches(), sm = Object.fromEntries(bs.map(b => [b.id, stockMap(b.id)]));
  const gs = Object.keys(prodIndex()).filter(g => (!F.prod || g === F.prod) && (!F.dept || (prodItems(g)[0] || {}).dept === F.dept)).sort(), rows = [], detail = !!F.prod;
  for (const g of gs) {
    const xs = prodItems(g).filter(i => i.active !== false && isStock(i)); if (!xs.length) continue;
    const per = it => Object.fromEntries(bs.map(b => ['b_' + b.id, r3(sm[b.id][it.id] || 0)]));
    const ir = xs.map(it => { const p = per(it); const q = r3(sum(Object.values(p))); return { g: detail ? varOf(it) : g, name: it.name, ...p, q, m2: costBasis(it).k === 'm2' ? r3(q * costBasis(it).f) : '', price: num(it.price), own: it.ownPrice ? 'خاص' : '', val: r2(Math.max(0, q) * num(it.cost)) }; });
    if (detail) { rows.push(...ir); continue; }
    const tot = { g, name: prodName(g), n: xs.length, ins: ir.filter(r => r.q > 0).length, q: r3(sum(ir, 'q')), m2: prodBasis(g) === 'm2' ? r3(sum(ir, r => num(r.m2))) : '', price: prodRate(g) || '', val: r2(sum(ir, 'val')) };
    for (const b of bs) tot['b_' + b.id] = r3(sum(ir, 'b_' + b.id)); rows.push(tot);
  }
  const bc = bs.map(b => C('b_' + b.id, b.name, 'num')), cost = canCost();
  const cols = detail ? [C('g', 'اللون / المقاس'), C('name', 'الصنف'), ...bc, C('q', 'الإجمالي', 'num'), C('m2', 'م²', 'num'), C('price', 'السعر', 'money'), C('own', 'سعر خاص'), ...(cost ? [C('val', 'القيمة بالتكلفة', 'money')] : [])]
    : [C('g', 'رقم الصنف'), C('name', 'الاسم'), C('n', 'الألوان/المقاسات', 'num'), C('ins', 'متوفر', 'num'), ...bc, C('q', 'الكمية الكاملة', 'num'), C('m2', 'م² (للقطع)', 'num'), C('price', 'السعر الموحد', 'money'), ...(cost ? [C('val', 'القيمة بالتكلفة', 'money')] : [])];
  return { cols, rows, total: totals(rows, ['q', ...bs.map(b => 'b_' + b.id), ...(cost ? ['val'] : [])]), note: detail ? 'كمية كل لون/مقاس لرقم الصنف ' + F.prod + ' في كل فرع.' : 'الكمية الكاملة لكل رقم صنف وتوزيعها على الفروع. اختر رقم صنف من الفلتر يطلع لك كل لون بكميته.' };
}, { f: ['dept', 'prod'], asOf: true });
R('p-buy-avg', 'المشتريات', 'سعر الشراء الأساسي والمتوسط المرجّح', F => {
  const ids = new Set(); for (const m of S.moves) if ((m.refType === 'grn' || m.refType === 'bill' || (F.b && m.refType === 'trf' && m.branch === F.b)) && m.qty > 0 && (!F.b || m.branch === F.b) && (!F.to || m.date <= F.to)) ids.add(m.itemId);
  const rows = [...ids].map(id => item(id)).filter(it => it && (!F.prod || prodOf(it) === F.prod) && (!F.dept || it.dept === F.dept) && (!F.item || it.id === F.item)).map(it => {
    const s = buyStats(it.id, { branch: F.b, to: F.to }); return { code: it.code, name: it.name, prod: prodOf(it) || '—', qty: s.qty, last: s.last, ld: s.lastDate, ref: s.lastRef, avg: s.avg, tq: s.trfQty, ta: s.trfAvg, ia: s.inAvg, cur: r2(num(it.cost)), price: num(it.price), m: num(it.price) && s.last ? marginOf(it.price, s.last) : null };
  }).sort(by(r => r.code));
  return { cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('prod', 'رقم الصنف'), C('qty', 'كمية الشراء', 'num'), C('last', 'آخر سعر شراء (الأساسي)', 'money'), C('ld', 'تاريخه'), C('ref', 'المستند'), C('avg', 'متوسط سعر الشراء', 'money'), ...(F.b ? [C('tq', 'وارد بالتحويل', 'num'), C('ta', 'متوسط التحويل', 'money'), C('ia', 'متوسط الوارد للفرع', 'money')] : []), C('cur', 'متوسط التكلفة الحالي', 'money'), C('price', 'سعر البيع', 'money'), C('m', 'الهامش على آخر شراء', 'pct')], rows,
    note: 'الأسعار بدون ضريبة. «الأساسي» = آخر سعر شراء من الاستلام أو فاتورة المورد. «المتوسط» مرجّح بالكمية ويشمل فروق أسعار الفواتير. اختر فرع ليظهر الوارد له بالتحويل المخزني بتكلفته ومتوسط كل الوارد.' };
}, { f: ['dept', 'prod', 'item'], cost: true, asOf: true });
/* فلتر «رقم الصنف» لكل تقرير يعتمد على سطور المبيعات/المرتجعات/المشتريات/أصناف المخزون */
for (const r of REPORTS) if (!r.f.includes('prod') && /saleLines|retLines|buyLines|stockItems/.test(String(r.run))) r.f.push('prod');
