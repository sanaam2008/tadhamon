/* =====================================================================
   التكلفة والأسعار (للمالك والمدير العام والمحاسب فقط)
   - التكلفة دائماً بدون ضريبة، وسعر البيع دائماً شامل الضريبة
   - لكل مجموعة: تكلفة وسعر للمتر المربع (القطع) أو للمتر الطولي (الرولات) أو للحبة
     والصنف = سعر رقم الصنف × مساحته (أو × 1)، مع استثناء صنف بسعر/تكلفة خاصة
   - تعديل مباشر لكل صنف مع الهامش، وكل تغيير يُسجَّل في «سجل الأسعار»
   - تغيير تكلفة صنف عليه رصيد = قيد إعادة تقييم تلقائي (مدين/دائن مخزون المجموعة ↔ الحساب المختار)
   - كل سعر تغيّر يُعلَّم «تحتاج طباعة» حتى تُطبع بطاقته
   ===================================================================== */
const gpAll = () => S.settings.groupPricing || (S.settings.groupPricing = {});
function itemAreaM2(it) {
  if (num(it.area) > 0 && it.unit !== 'م طولي') return num(it.area);
  const p = pieceSize(it); if (!p) return 0;
  const m = String(p.size).match(/(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)/); return m ? r3(m[1] * m[2] / 10000) : 0;
}
function costBasis(it) {
  if (it.unit === 'م طولي') return { k: 'm', t: 'متر طولي', f: 1 };
  const a = itemAreaM2(it); if (a > 0) return { k: 'm2', t: 'م²', f: a };
  return { k: 'u', t: it.unit || 'حبة', f: 1 };
}
const BASIS_T = { m: 'للمتر الطولي', m2: 'للمتر المربع', u: 'للحبة' };
const CV = { draftG: {}, draftI: {}, q: '', dept: '', group: '', st: '' };

/** تطبيق تغييرات التكلفة/السعر مع سجل وقيد إعادة تقييم — changes: [{ it, cost?, price? }] */
function costApply(changes, { reason = '', counter = 'openBal', date = today() } = {}) {
  PX(); const at = new Date().toISOString(), by = (me() || {}).name || '';
  const snap = { j: S.journals.length, m: S.moves.length, h: S.priceHist.length, items: changes.map(c => [c.it, { ...c.it }]) };
  try {
    const inv = []; let nP = 0, nC = 0, reval = 0;
    for (const c of changes) {
      const it = c.it;
      if (c.price != null && r2(c.price) !== r2(num(it.price))) {
        priceHistAdd(it, it.price, c.price, reason, { kind: 'price' });
        if (r2(c.price) >= num(it.oldPrice)) it.oldPrice = 0;
        it.price = r2(c.price); it.priceChangedAt = at; it.priceCost = num(c.cost ?? it.cost); it.needPrint = true; nP++;
      }
      if (c.cost != null && r2(c.cost) !== r2(num(it.cost))) {
        const old = num(it.cost), q = isStock(it) ? stockQty(it.id) : 0, delta = q > 0 ? r2(q * (num(c.cost) - old)) : 0;
        S.priceHist.push({ id: uid(), kind: 'cost', itemId: it.id, at, date, by, old: r2(old), new: r2(c.cost), cost: r2(c.cost), reason, qty: q, reval: delta });
        if (delta) {
          const byB = {}; for (const m of S.moves) if (m.itemId === it.id) byB[m.branch] = (byB[m.branch] || 0) + m.qty;
          const bs = Object.entries(byB).filter(([, x]) => x > 0.0001), tq = sum(bs, x => x[1]); let u = 0;
          bs.forEach(([b, x], k) => { const v = k < bs.length - 1 ? r2(delta * x / tq) : r2(delta - u); u = r2(u + v); if (v) addMove({ date, itemId: it.id, branch: b, qty: 0, cost: 0, val: v, refType: 'reval', refNo: 'إعادة تقييم', note: 'تعديل التكلفة ' + money(old) + ' ← ' + money(c.cost) }); });
          inv.push([DL(it.dept, 'inv'), delta]); reval = r2(reval + delta);
        }
        it.cost = r2(c.cost); if (!num(it.lastCost)) it.lastCost = it.cost;
        const b = costBasis(it); if (b.k === 'm2') it.costM2 = r2(it.cost / b.f);
        nC++;
      }
    }
    let je = null;
    if (Math.abs(reval) >= 0.01) {
      const m = {}; for (const [a, v] of inv) m[a] = r2((m[a] || 0) + v);
      const lines = Object.entries(m).filter(([, v]) => Math.abs(v) >= 0.01).map(([acc, v]) => v > 0 ? { acc, dr: v } : { acc, cr: -v });
      lines.push(reval > 0 ? { acc: L(counter), cr: reval } : { acc: L(counter), dr: -reval });
      je = postJE({ date, memo: 'إعادة تقييم المخزون — تعديل التكلفة' + (reason ? ' — ' + reason : ''), ref: 'إعادة تقييم', refType: 'reval', lines });
      for (const h of S.priceHist.slice(snap.h)) if (h.kind === 'cost' && h.reval) h.jeNo = je.no;
    }
    logAct('تعديل التكلفة والأسعار', `${nP} سعر، ${nC} تكلفة` + (je ? `، قيد ${je.no} بقيمة ${money(reval)}` : ''));
    return { nP, nC, reval, je };
  } catch (e) {
    S.journals.length = snap.j; S.moves.length = snap.m; S.priceHist.length = snap.h;
    for (const [it, o] of snap.items) { for (const k of Object.keys(it)) delete it[k]; Object.assign(it, o); }
    throw e;
  }
}

/** معاينة التغييرات ثم التأكيد */
async function costPreview(changes, after, o = {}) {
  if (!canCost()) {   // بدون صلاحية التكلفة: معاينة الأسعار فقط
    const ok = await prodPreview(changes.filter(c => c.price != null).map(c => ({ it: c.it, price: c.price })), o.reason || 'تعديل الأسعار', { force: o.force, note: o.note });
    if (ok) { commit(); if (after) after({}); } return !!ok;
  }
  changes = changes.filter(c => (c.price != null && r2(c.price) !== r2(num(c.it.price))) || (c.cost != null && r2(c.cost) !== r2(num(c.it.cost))));
  if (!changes.length) { if (o.force) { if (after) after({}); return true; } toast('ما فيه تغيير', 'warn'); return false; }
  const rows = changes.map(c => { const it = c.it, q = isStock(it) ? stockQty(it.id) : 0, nc = c.cost ?? num(it.cost), np = c.price ?? num(it.price); return { code: it.code, name: it.name, q, c0: num(it.cost), c1: nc, p0: num(it.price), p1: np, m1: marginOf(np, nc), rv: q > 0 && c.cost != null ? r2(q * (nc - num(it.cost))) : 0 }; });
  const rv = r2(sum(rows, 'rv')), nC = rows.filter(r => r.c0 !== r.c1).length, nP = rows.filter(r => r.p0 !== r.p1).length, low = rows.filter(r => r.p1 > 0 && r.m1 < minMargin()).length;
  const cols = [C('code', 'الرقم'), C('name', 'الصنف'), C('q', 'الرصيد', 'num'), C('c0', 'التكلفة قبل', 'money'), C('c1', 'التكلفة بعد', 'money'), C('p0', 'السعر قبل', 'money'), C('p1', 'السعر بعد', 'money'), C('m1', 'الهامش بعد', 'pct'), C('rv', 'إعادة التقييم', 'money')];
  const ok = await modal('معاينة قبل الاعتماد', `<div class="kpis">${[['أصناف', rows.length], ['تكلفة تتغير', nC], ['سعر يتغير', nP], ['قيد إعادة التقييم', money(rv)], ['تحت الحد الأدنى للهامش', low]].map(([t, v]) => `<div class="kpi"><small>${t}</small><b>${v}</b></div>`).join('')}</div>
    <div class="form-grid">${fld('السبب', '<input id="cp-r" placeholder="مثال: أسعار المورد الجديدة 2027">')}${Math.abs(rv) >= 0.01 ? fld('الطرف المقابل لقيد إعادة التقييم', `<select id="cp-a">${opt('openBal', 'تصحيح تكلفة افتتاحية — ' + accName(L('openBal')))}${opt('priceDiff', 'فروقات أسعار المخزون — ' + accName(L('priceDiff')))}</select>`) : ''}</div>
    <p class="muted small">التكلفة بدون ضريبة، والسعر شامل الضريبة. ${Math.abs(rv) >= 0.01 ? 'الأصناف اللي عليها رصيد يتعدّل مخزونها بقيد واحد: الفرق = الرصيد × (التكلفة الجديدة − القديمة).' : 'ما فيه أصناف عليها رصيد تتغير تكلفتها، فما فيه قيد.'} الأسعار المتغيرة تنعلّم «تحتاج طباعة».</p>
    <div class="tbl-wrap" style="max-height:45vh">${table(cols, rows.slice(0, 300))}</div>${rows.length > 300 ? `<p class="muted small">يعرض أول 300 من ${rows.length}</p>` : ''}`,
  { wide: true, actions: [{ label: 'اعتماد', cls: 'primary', onClick: ov => ({ reason: $('#cp-r', ov).value.trim(), counter: ($('#cp-a', ov) || {}).value || 'openBal' }) }, { label: 'إلغاء', value: null }] });
  if (!ok) return false;
  const r = costApply(changes, ok); commit();
  toast(`تم: ${r.nP} سعر و${r.nC} تكلفة` + (r.je ? ` — قيد ${r.je.no}` : ''), 'ok');
  if (after) after(r);
  return true;
}

/* ---------- الشاشة ---------- */
/* ===== الشاشة الموحّدة لتعديل الأسعار =====
   المكان الوحيد لتغيير سعر البيع: حسب رقم الصنف (السعر الموحد) · صنف صنف · جماعي بنسبة/مبلغ/Excel · تحتاج طباعة
   التكلفة وأعمدتها تظهر فقط لصاحب صلاحية التكلفة */
const PE_VIEWS = [['g', 'حسب رقم الصنف'], ['i', 'صنف صنف'], ['b', 'جماعي (نسبة · مبلغ · Excel)'], ['p', 'تحتاج طباعة']];
function pCost(box) {
  if (!canSetPrice()) { box.innerHTML = '<div class="card"><p class="muted">تعديل الأسعار للمالك والمدير العام والمحاسب ومدير الفرع فقط.</p></div>'; return; }
  const v = CUR.q.get('v') || 'g', np = S.items.filter(i => i.needPrint).length, cost = canCost();
  const pg = CUR.q.get('g'), pq = CUR.q.get('q'); if (pg != null) { CV.group = pg; CV.dept = ''; } if (pq != null) CV.q = pq;
  box.innerHTML = `<div class="card pe-head"><h3>✏ تعديل الأسعار <small class="muted">الطريقة الوحيدة لتغيير الأسعار — كل تغيير يمر بمعاينة ثم اعتماد ويُسجَّل في سجل الأسعار</small></h3><div class="toolbar">${PE_VIEWS.map(([k, t]) => `<a class="btn ${k === v ? 'primary' : ''}" href="#/pricing?t=edit&v=${k}">${k === 'p' ? t + ' (' + np + ')' : t}</a>`).join('')}</div>
    <p class="muted small">${cost ? 'التكلفة <b>بدون ضريبة</b> • ' : ''}سعر البيع <b>شامل الضريبة ${r2(vatRate() * 100)}%</b>${cost ? ' • تغيير تكلفة صنف عليه رصيد يسوي قيد إعادة تقييم تلقائي' : ''}.</p></div><div id="cv"></div>`;
  ({ g: costGroups, i: costItems, b: pBulk, p: costPrint }[v] || costGroups)($('#cv'));
}
function costFilters(withGroup) {
  const depts = [...new Set(S.items.map(i => i.dept).filter(Boolean))].sort();
  return `<div class="toolbar"><input type="search" id="cf-q" placeholder="بحث ذكي: رقم، اسم، لون، مقاس…" value="${esc(CV.q)}" style="max-width:280px">
    <select id="cf-d">${opt('', 'كل المجموعات', CV.dept)}${depts.map(d => opt(d, d, CV.dept)).join('')}</select>
    ${withGroup ? `<select id="cf-g">${opt('', 'كل أرقام الأصناف', CV.group)}${[...new Set(S.items.filter(i => i.group && (!CV.dept || i.dept === CV.dept)).map(i => i.group))].sort().map(g => opt(g, g + ' ' + (groupName(g) || ''), CV.group)).join('')}</select>` : ''}
    <select id="cf-s">${[['', 'الكل'], ...(canCost() ? [['nocost', 'بدون تكلفة']] : []), ['noprice', 'بدون سعر'], ['stock', 'عليها رصيد'], ...(canCost() ? [['low', 'تحت الحد الأدنى للهامش']] : []), ['own', canCost() ? 'سعر/تكلفة خاصة' : 'سعر خاص']].map(([k, t]) => opt(k, t, CV.st)).join('')}</select></div>`;
}
function bindCostFilters(redraw) {
  liveInput($('#cf-q'), x => { CV.q = x.trim(); redraw(); });
  $('#cf-d').onchange = e => { CV.dept = e.target.value; CV.group = ''; redraw(true); };
  if ($('#cf-g')) $('#cf-g').onchange = e => { CV.group = e.target.value; redraw(); };
  $('#cf-s').onchange = e => { CV.st = e.target.value; redraw(); };
}
const costStMatch = (it, st) => !st || (st === 'nocost' ? !(num(it.cost) > 0) : st === 'noprice' ? !(num(it.price) > 0) : st === 'stock' ? isStock(it) && stockQty(it.id) > 0 : st === 'low' ? num(it.price) > 0 && num(it.cost) > 0 && marginOf(it.price, it.cost) < minMargin() : st === 'own' ? !!(it.ownCost || it.ownPrice) : true);

/* ===== حسب رقم الصنف ===== */
function costGroups(box) {
  const draw = full => {
    if (full) return costGroups(box);
    const sm = stockMap(), its = S.items.filter(i => i.active !== false && i.group && (!CV.dept || i.dept === CV.dept) && costStMatch(i, CV.st));
    const G = groupBy(CV.q ? searchItems(CV.q, { list: its }) : its, i => i.group);
    const rows = Object.entries(G).map(([g, xs]) => {
      const bs = groupBy(xs, i => costBasis(i).k), k = Object.entries(bs).sort((a, b) => b[1].length - a[1].length)[0][0];
      const cs = xs.filter(i => num(i.cost) > 0 && costBasis(i).k === k).map(i => num(i.cost) / costBasis(i).f), ps = xs.filter(i => num(i.price) > 0 && costBasis(i).k === k).map(i => num(i.price) / costBasis(i).f);
      const rate = gpAll()[g] || {}, d = CV.draftG[g] || {};
      return { g, name: groupName(g) || xs[0].groupName || '', dept: xs[0].dept, k, n: xs.length, noc: xs.filter(i => !(num(i.cost) > 0)).length, val: r2(sum(xs, i => Math.max(0, sm[i.id] || 0) * num(i.cost))), cNow: cs.length ? r2(sum(cs) / cs.length) : 0, pNow: ps.length ? r2(sum(ps) / ps.length) : 0, cost: d.cost ?? rate.cost ?? '', price: d.price ?? rate.price ?? '' };
    }).sort(by(r => r.g));
    const K = canCost();
    $('#cg-t').innerHTML = rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>رقم الصنف</th><th>المجموعة</th><th>الأساس</th><th>الأصناف</th>${K ? '<th>بدون تكلفة</th><th>قيمة المخزون</th><th>متوسط التكلفة الحالي</th><th>التكلفة بدون ضريبة</th>' : ''}<th>متوسط السعر الحالي</th><th>السعر الموحد شامل الضريبة</th>${K ? '<th>الهامش</th>' : ''}<th></th></tr></thead><tbody>${rows.map(r => `<tr data-g="${esc(r.g)}"><td><b dir="ltr">${esc(r.g)}</b> ${esc(r.name)}</td><td>${esc(r.dept)}</td><td>${BASIS_T[r.k]}</td><td class="n">${r.n}</td>${K ? `<td class="n">${r.noc ? `<span class="badge warn">${r.noc}</span>` : '0'}</td><td class="n">${money(r.val)}</td><td class="n muted">${r.cNow ? money(r.cNow) : '—'}</td><td><input class="cg-c" type="number" step="0.01" min="0" value="${esc(r.cost)}" style="width:100px"></td>` : ''}<td class="n muted">${r.pNow ? money(r.pNow) : '—'}</td><td><input class="cg-p" type="number" step="0.01" min="0" value="${esc(r.price)}" style="width:100px"></td>${K ? `<td class="n cg-m">${r.cost && r.price ? pct(marginOf(r.price, r.cost)) : '—'}</td>` : ''}<td><a class="btn sm" href="#/pricing?t=edit&v=i&g=${encodeURIComponent(r.g)}" title="أسعار الألوان/المقاسات صنف صنف">الألوان ←</a></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">لا توجد أرقام أصناف مطابقة</p>';
    $$('#cg-t tr[data-g]').forEach(tr => {
      const g = tr.dataset.g, upd = () => { const c = $('.cg-c', tr) ? $('.cg-c', tr).value : '', p = $('.cg-p', tr).value; CV.draftG[g] = { cost: c === '' ? '' : num(c), price: p === '' ? '' : num(p) }; if ($('.cg-m', tr)) $('.cg-m', tr).textContent = c && p ? pct(marginOf(p, c)) : '—'; $('#cg-n').textContent = Object.keys(CV.draftG).length; };
      if ($('.cg-c', tr)) $('.cg-c', tr).oninput = upd; $('.cg-p', tr).oninput = upd;
    });
  };
  box.innerHTML = `<div class="card">${costFilters(false)}<p class="muted small">اكتب ${canCost() ? 'تكلفة و/أو ' : ''}سعر رقم الصنف ${'(للمتر المربع لقطع السجاد، وللمتر الطولي للرولات)'} — يتطبق على كل أصنافها × مساحة الصنف، ما عدا الأصناف المعلّمة «سعر/تكلفة خاصة». اترك الخانة فاضية إذا ما تبي تغيّرها.</p>
    <div id="cg-t"></div><div class="toolbar"><button class="btn primary" id="cg-go">معاينة وتطبيق (<span id="cg-n">${Object.keys(CV.draftG).length}</span> مجموعة)</button><button class="btn" id="cg-clr">إلغاء التعديلات</button></div></div>`;
  bindCostFilters(draw); draw();
  $('#cg-clr').onclick = () => { CV.draftG = {}; draw(); $('#cg-n').textContent = 0; };
  $('#cg-go').onclick = () => {
    const ch = [], firstOwn = [];
    for (const [g, d] of Object.entries(CV.draftG)) {
      const hasC = d.cost !== '' && d.cost != null, hasP = d.price !== '' && d.price != null; if (!hasC && !hasP) continue;
      if (hasP && !num((gpAll()[g] || {}).price)) {   // أول سعر موحد: الألوان اللي سعرها يختلف عن الأغلبية تبقى «سعر خاص»
        const act = S.items.filter(i => i.group === g && i.active !== false), u = {};
        for (const it of act) if (num(it.price) > 0) { const k = r2(num(it.price) / (costBasis(it).f || 1)); u[k] = (u[k] || 0) + 1; }
        const top = Object.entries(u).sort((a, b) => b[1] - a[1])[0];
        if (top && Object.keys(u).length > 1) for (const it of act) if (!it.ownPrice && num(it.price) > 0 && r2(num(it.price) / (costBasis(it).f || 1)) !== +top[0]) { it.ownPrice = true; firstOwn.push(it); }
      }
      for (const it of S.items.filter(i => i.group === g && i.active !== false)) {
        const b = costBasis(it), c = { it };
        if (hasC && !it.ownCost) c.cost = r2(num(d.cost) * b.f);
        if (hasP && !it.ownPrice) c.price = roundPrice(num(d.price) * b.f);
        if (c.cost != null || c.price != null) ch.push(c);
      }
    }
    const any = Object.values(CV.draftG).some(d => (d.cost !== '' && d.cost != null) || (d.price !== '' && d.price != null));
    costPreview(ch, () => { for (const [g, d] of Object.entries(CV.draftG)) { const o = gpAll()[g] = { ...(gpAll()[g] || {}) }; if (d.cost !== '' && d.cost != null) o.cost = num(d.cost); if (d.price !== '' && d.price != null) o.price = num(d.price); o.at = today(); o.by = (me() || {}).name || ''; } CV.draftG = {}; commit(); costGroups(box); },
      { force: any, reason: 'السعر الموحد لرقم الصنف', note: firstOwn.length ? `${firstOwn.length} صنف سعره يختلف عن أغلب الألوان يبقى «سعر خاص»: ${firstOwn.slice(0, 6).map(i => varOf(i)).join('، ')}${firstOwn.length > 6 ? '…' : ''}` : '' })
      .then(ok => { if (!ok) for (const it of firstOwn) delete it.ownPrice; });
  };
}

/* ===== حسب الصنف ===== */
function costItems(box) {
  const draw = full => {
    if (full) return costItems(box);
    const base = S.items.filter(i => i.active !== false && (!CV.dept || i.dept === CV.dept) && (!CV.group || i.group === CV.group) && costStMatch(i, CV.st));
    const K = canCost();
    const all = CV.q ? searchItems(CV.q, { list: base }) : base.slice().sort(by(i => String(i.code))), xs = all.slice(0, 300), sm = stockMap();
    $('#ci-t').innerHTML = `<p class="muted small">${all.length} صنف${all.length > 300 ? ' — يعرض أول 300، ضيّق البحث' : ''}</p>` + (xs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>الرقم</th><th>الصنف</th><th>الأساس</th><th>الرصيد</th>${K ? '<th>التكلفة بدون ضريبة</th>' : ''}<th>السعر شامل الضريبة</th>${K ? '<th>الهامش</th>' : ''}<th>${K ? 'للمتر (تكلفة / سعر)' : 'سعر المتر'}</th><th title="ما يتغير مع تطبيق سعر رقم الصنف">سعر خاص</th></tr></thead><tbody>${xs.map(it => {
      const d = CV.draftI[it.id] || {}, b = costBasis(it), c = d.cost ?? num(it.cost), p = d.price ?? num(it.price), m = c > 0 && p > 0 ? marginOf(p, c) : null;
      return `<tr data-id="${it.id}"${d.cost != null || d.price != null ? ' class="hl"' : ''}><td><bdi dir="ltr">${hl(it.code, CV.q)}</bdi></td><td>${hl(it.name, CV.q)}${it.needPrint ? ' <span class="badge warn">تحتاج طباعة</span>' : ''}</td><td>${b.k === 'm2' ? r3(b.f) + ' م²' : esc(b.t)}</td><td class="n">${isStock(it) ? fmtQ(sm[it.id] || 0) : '—'}</td>
        ${K ? `<td><input class="ci-c" type="number" step="0.01" min="0" value="${c || ''}" style="width:100px"></td>` : ''}<td><input class="ci-p" type="number" step="0.01" min="0" value="${p || ''}" style="width:100px"></td>
        ${K ? `<td class="n ci-m ${m != null && m < minMargin() ? 'bad' : ''}">${m == null ? '—' : pct(m)}</td>` : ''}<td class="n muted ci-u">${b.f === 1 ? '—' : K ? (c ? money(c / b.f) + ' / ' + money(p / b.f) : '—') : (p ? money(p / b.f) : '—')}</td><td><input class="ci-o" type="checkbox" ${it.ownCost || it.ownPrice ? 'checked' : ''}></td></tr>`;
    }).join('')}</tbody></table></div>` : '<p class="muted">لا توجد أصناف مطابقة</p>');
    $$('#ci-t tr[data-id]').forEach(tr => {
      const it = item(tr.dataset.id), b = costBasis(it);
      const upd = () => {
        const c = $('.ci-c', tr) ? $('.ci-c', tr).value : '', p = $('.ci-p', tr).value, d = CV.draftI[it.id] = { ...(CV.draftI[it.id] || {}) };
        if (c !== '' && r2(num(c)) !== r2(num(it.cost))) d.cost = r2(num(c)); else delete d.cost;
        if (p !== '' && r2(num(p)) !== r2(num(it.price))) d.price = r2(num(p)); else delete d.price;
        if (d.cost == null && d.price == null) delete CV.draftI[it.id];
        const m = num(c) > 0 && num(p) > 0 ? marginOf(p, c) : null; if ($('.ci-m', tr)) { $('.ci-m', tr).textContent = m == null ? '—' : pct(m); $('.ci-m', tr).classList.toggle('bad', m != null && m < minMargin()); }
        $('.ci-u', tr).textContent = b.f === 1 ? '—' : $('.ci-c', tr) ? (num(c) ? money(num(c) / b.f) + ' / ' + money(num(p) / b.f) : '—') : (num(p) ? money(num(p) / b.f) : '—');
        tr.classList.toggle('hl', !!CV.draftI[it.id]); $('#ci-n').textContent = Object.keys(CV.draftI).length;
      };
      if ($('.ci-c', tr)) $('.ci-c', tr).oninput = upd; $('.ci-p', tr).oninput = upd;
      $('.ci-o', tr).onchange = e => { it.ownPrice = e.target.checked; if (canCost()) it.ownCost = e.target.checked; commit(); toast(e.target.checked ? 'الصنف صار بسعر/تكلفة خاصة — ما يتغير مع رقم الصنف' : 'الصنف يتبع سعر رقم الصنف', 'ok'); };
    });
  };
  box.innerHTML = `<div class="card">${costFilters(true)}<div id="ci-t"></div><div class="toolbar"><button class="btn primary" id="ci-go">معاينة وحفظ (<span id="ci-n">${Object.keys(CV.draftI).length}</span> صنف)</button><button class="btn" id="ci-clr">إلغاء التعديلات</button></div></div>`;
  bindCostFilters(draw); draw();
  $('#ci-clr').onclick = () => { CV.draftI = {}; draw(); $('#ci-n').textContent = 0; };
  $('#ci-go').onclick = () => { const ch = Object.entries(CV.draftI).map(([id, d]) => ({ it: item(id), ...d })).filter(c => c.it);
    costPreview(ch, () => { for (const c of ch) if (c.price != null) { const ip = prodInherit({ ...c.it, ownPrice: false }); if (ip != null) c.it.ownPrice = r2(ip) !== r2(num(c.it.price)); } CV.draftI = {}; commit(); costItems(box); }, { reason: 'تعديل سعر صنف' }); };
}

/* ===== تحتاج طباعة ===== */
function costPrint(box) {
  const xs = S.items.filter(i => i.needPrint).sort(by(i => i.priceChangedAt || '', true));
  box.innerHTML = `<div class="card"><div class="toolbar"><button class="btn primary" id="cp-print" ${xs.length ? '' : 'disabled'}>🏷 طباعة بطاقات الأسعار (${xs.length})</button><button class="btn" id="cp-done" ${xs.length ? '' : 'disabled'}>تمّت الطباعة — شيل العلامة</button></div>
    ${table([{ k: 'code', t: 'الرقم' }, { k: 'name', t: 'الصنف' }, { k: 'price', t: 'السعر الجديد', f: 'money' }, { k: 'd', t: 'تاريخ التغيير', v: i => (i.priceChangedAt || '').slice(0, 10) }], xs, { empty: 'ما فيه أصناف تحتاج طباعة — كل البطاقات محدّثة' })}</div>`;
  if (!xs.length) return;
  $('#cp-print').onclick = () => openLabels('price', xs.map(it => ({ item: it, qty: 1 })));
  $('#cp-done').onclick = async () => { if (!await confirmBox(`تأكيد طباعة بطاقات ${xs.length} صنف وشيل علامة «تحتاج طباعة»؟`)) return; for (const it of xs) it.needPrint = false; logAct('طباعة بطاقات الأسعار', xs.length + ' صنف'); commit(); costPrint(box); };
}
