/* =====================================================================
   إعادة الطلب الذكية: مقترحات شراء من (الحد الأدنى/الأعلى) و(سرعة البيع × مدة التوريد + الأمان)
   ناقص الرصيد والوارد (أوامر شراء مؤكدة + تحويلات في الطريق) — ثم إنشاء أوامر شراء مسودة لكل مورد
   ===================================================================== */
function reorderPlan({ b, dept = '', supplier = '', method = 'auto', safety, days = 90 } = {}) {
  const F = { b }, to = today(), lead0 = num(S.settings.leadDays ?? 14), safe = safety ?? num(S.settings.safetyDays ?? 7);
  const om = outMap(F, addDays(to, -(days - 1)), to), inc = incomingMap(F), sm = stockMap(b);
  const rows = [];
  for (const i of S.items) {
    if (!isStock(i) || i.active === false || (dept && i.dept !== dept) || (supplier && i.supplierId !== supplier)) continue;
    const q = r3(sm[i.id] || 0), incoming = r3(inc[i.id] || 0), pos = r3(q + incoming), daily = ((om[i.id] || {}).q || 0) / days;
    const lt = num(i.leadDays) || lead0, mn = num(i.minQty), mx = num(i.maxQty) || (mn ? mn * 3 : 0);
    let need = 0, why = '';
    const byMin = mn > 0 && pos < mn ? r3(mx - pos) : 0;
    const byVel = daily > 0 ? r3(daily * (lt + safe) - pos) : 0;
    if (method !== 'vel' && byMin > 0) { need = byMin; why = 'تحت الحد الأدنى'; }
    if (method !== 'min' && byVel > need) { need = byVel; why = 'حسب سرعة البيع'; }
    if (need <= 0.0001) continue;
    if (i.unit === 'قطعة' || /حبة|قطعة/.test(i.unit || '')) need = Math.ceil(need); else need = Math.ceil(need * 10) / 10;
    const cost = num(i.lastCost || i.cost), cover = daily ? r2(q / daily) : null;
    rows.push({ it: i, q, incoming, daily: r2(daily), lt, mn, mx, need, why, cost, v: r2(need * cost), cover, urgent: q <= 0 || (cover != null && cover < lt) });
  }
  return rows.sort(by(r => (r.urgent ? '0' : '1') + ((supp(r.it.supplierId) || {}).name || 'ي') + r.it.code));
}

/** ينشئ أمر شراء مسودة لكل مورد من الأسطر المختارة؛ يرجع المستندات */
function reorderCreatePOs(rows, branch) {
  const groups = {};
  for (const r of rows) { const k = r.it.supplierId || ''; (groups[k] = groups[k] || []).push(r); }
  const out = [];
  for (const [sid, rs] of Object.entries(groups)) {
    const d = newDoc('po'); d.branch = branch; d.partner = sid || ((S.suppliers || [])[0] || {}).id || '';
    d.memo = 'مقترح إعادة الطلب ' + today(); d.auto = 'reorder';
    d.lines = rs.map(r => ({ itemId: r.it.id, qty: r.need, price: r2(r.cost), disc: 0 }));
    S.docs.push(d); out.push(d);
  }
  if (out.length) { logAct('إعادة الطلب', 'إنشاء ' + out.length + ' أمر شراء مسودة (' + rows.length + ' صنف)'); commit(); }
  return out;
}

route('reorder', () => {
  guard('purchases'); setTitle('إعادة الطلب الذكية');
  const q = CUR.q, bs = myBranches(), cost = canCost();
  let B = q.get('b') || defaultBranch(); if (!bs.some(b => b.id === B)) B = (bs[0] || {}).id;
  const st = { d: q.get('d') || '', s: q.get('s') || '', m: q.get('m') || 'auto', sf: q.get('sf') ?? String(num(S.settings.safetyDays ?? 7)), u: q.get('u') === '1' };
  const rows = reorderPlan({ b: B, dept: st.d, supplier: st.s, method: st.m, safety: num(st.sf) }).filter(r => !st.u || r.urgent);
  const sel = new Map(rows.map(r => [r.it.id, r]));
  const sups = [...new Set(rows.map(r => r.it.supplierId || ''))];
  view().innerHTML = `<div class="card">
    <div class="kpis mini">${dkpi('أصناف مقترحة', rows.length)}${dkpi('عاجل (نافد أو أقل من مدة التوريد)', rows.filter(r => r.urgent).length, { cls: rows.some(r => r.urgent) ? 'warn' : 'ok' })}${dkpi('موردون', sups.length)}${cost ? dkpi('القيمة التقديرية', money(sum(rows, 'v'))) : ''}</div>
    <div class="toolbar">
      ${bs.length > 1 ? `<select id="ro-b">${bs.map(b => opt(b.id, b.name, B)).join('')}</select>` : ''}
      <select id="ro-m">${[['auto', 'الطريقتان (الأعلى)'], ['min', 'الحد الأدنى/الأعلى فقط'], ['vel', 'سرعة البيع فقط']].map(([v, t]) => opt(v, t, st.m)).join('')}</select>
      <select id="ro-d">${opt('', 'كل المجموعات', st.d)}${DEPTS.map(d => opt(d, d, st.d)).join('')}</select>
      <select id="ro-s">${opt('', 'كل الموردين', st.s)}${(S.suppliers || []).map(s => opt(s.id, s.name, st.s)).join('')}</select>
      <label class="small">أيام الأمان <input id="ro-sf" type="number" step="1" min="0" value="${esc(st.sf)}" style="width:70px"></label>
      <label class="small"><input type="checkbox" id="ro-u" ${st.u ? 'checked' : ''}> العاجل فقط</label>
    </div>
    <p class="muted small">المقترح = الأعلى بين: (الحد الأعلى − الرصيد − الوارد) إذا نزل تحت الحد الأدنى، و(متوسط البيع اليومي آخر 90 يوم × (مدة التوريد + أيام الأمان) − الرصيد − الوارد). عدّل الكمية ثم «إنشاء أوامر شراء» — ينشأ أمر مسودة لكل مورد للمراجعة والاعتماد.</p>
    <div class="tbl-wrap"><table class="tbl" id="ro-t"><thead><tr><th><input type="checkbox" id="ro-all" checked></th><th>الرقم</th><th>الصنف</th><th>المورد</th><th>الرصيد</th><th>الوارد</th><th>بيع/يوم</th><th>يغطي (يوم)</th><th>توريد</th><th>حد أدنى/أعلى</th><th>السبب</th><th>الكمية المقترحة</th>${cost ? '<th>التكلفة</th><th>القيمة</th>' : ''}</tr></thead><tbody>
    ${rows.slice(0, 500).map(r => `<tr class="${r.urgent ? 'warn-row' : ''}"><td><input type="checkbox" class="ro-c" data-id="${r.it.id}" checked></td><td><bdi dir="ltr">${esc(r.it.code)}</bdi></td><td>${esc(r.it.name)}</td><td>${esc((supp(r.it.supplierId) || {}).name || '—')}</td><td class="n">${fmtQ(r.q)}</td><td class="n">${fmtQ(r.incoming)}</td><td class="n">${fmtQ(r.daily)}</td><td class="n">${r.cover == null ? '—' : fmtQ(r.cover)}</td><td class="n">${r.lt}</td><td class="n">${r.mn || r.mx ? fmtQ(r.mn) + ' / ' + fmtQ(r.mx) : '—'}</td><td>${r.urgent ? '🔴 ' : ''}${esc(r.why)}</td><td><input class="ro-q" data-id="${r.it.id}" type="number" step="any" min="0" value="${r.need}" style="width:90px"></td>${cost ? `<td class="n">${money(r.cost)}</td><td class="n ro-v" data-id="${r.it.id}">${money(r.v)}</td>` : ''}</tr>`).join('') || `<tr><td colspan="14" class="muted">لا توجد أصناف تحتاج إعادة طلب حسب الإعدادات الحالية ✓</td></tr>`}
    </tbody></table></div>
    <div class="toolbar"><button class="btn primary" id="ro-go" ${rows.length ? '' : 'disabled'}>🛒 إنشاء أوامر شراء (<span id="ro-n">${rows.length}</span>)</button><a class="btn" href="#/reports?r=p-suggest">تقرير اقتراح الشراء</a><a class="btn" href="#/list/po">أوامر الشراء</a></div></div>`;
  const nav = () => { const p = new URLSearchParams(); const v = id => ($('#' + id) || {}).value; if (v('ro-b')) p.set('b', v('ro-b')); if (v('ro-m') !== 'auto') p.set('m', v('ro-m')); if (v('ro-d')) p.set('d', v('ro-d')); if (v('ro-s')) p.set('s', v('ro-s')); p.set('sf', v('ro-sf')); if ($('#ro-u').checked) p.set('u', '1'); location.hash = '#/reorder?' + p; };
  ['ro-b', 'ro-m', 'ro-d', 'ro-s', 'ro-sf', 'ro-u'].forEach(id => { const e = $('#' + id); if (e) e.onchange = nav; });
  const count = () => { $('#ro-n').textContent = $$('.ro-c').filter(c => c.checked).length; };
  $('#ro-all').onchange = e => { $$('.ro-c').forEach(c => c.checked = e.target.checked); count(); };
  $$('.ro-c').forEach(c => c.onchange = count);
  $$('.ro-q').forEach(i => i.oninput = () => { const r = sel.get(i.dataset.id); r.need = Math.max(0, num(i.value)); r.v = r2(r.need * r.cost); const v = $(`.ro-v[data-id="${i.dataset.id}"]`); if (v) v.textContent = money(r.v); });
  $('#ro-go').onclick = () => {
    const pick = $$('.ro-c').filter(c => c.checked).map(c => sel.get(c.dataset.id)).filter(r => r && r.need > 0);
    if (!pick.length) return toast('اختر صنفاً واحداً على الأقل', 'err');
    const docs = reorderCreatePOs(pick, B);
    toast('تم إنشاء ' + docs.length + ' أمر شراء مسودة: ' + docs.map(d => (supp(d.partner) || {}).name || '').join('، '));
    location.hash = docs.length === 1 ? '#/doc/po/' + docs[0].id : '#/list/po';
  };
});

/* ---------- تحليل ABC-XYZ: القيمة × انتظام الطلب ---------- */
R('i-abcxyz', 'المخزون', 'تحليل ABC-XYZ (قيمة المبيعات × انتظام الطلب)', F => {
  const to = F.to || today(), from = addDays(to, -364), months = [];
  for (let k = 11; k >= 0; k--) months.push(addDays(to, -30 * k - 29));
  const per = {};
  for (const x of S.moves) {
    if (!(x.qty < 0 && SALE_OUT.includes(x.refType)) || !inB(x.branch, F) || x.date < from || x.date > to) continue;
    const it = item(x.itemId); if (!it || (F.dept && it.dept !== F.dept)) continue;
    const o = per[x.itemId] || (per[x.itemId] = { v: 0, m: Array(12).fill(0) });
    o.v = r2(o.v + num(it.price) * -x.qty);
    const mi = Math.min(11, Math.max(0, 11 - Math.floor(daysBetween(to, x.date) / 30)));
    o.m[mi] -= x.qty;
  }
  const list = Object.entries(per).map(([id, o]) => { const mean = sum(o.m, v => v) / 12, sd = Math.sqrt(sum(o.m, v => (v - mean) ** 2) / 12), cv = mean ? sd / mean : 9; return { it: item(id), v: o.v, cv: r2(cv), mean: r2(mean) }; }).sort((a, b) => b.v - a.v);
  const tot = sum(list, 'v') || 1; let acc = 0;
  const rows = list.map(r => { acc += r.v; const sh = acc / tot, a = sh <= 0.8 ? 'A' : sh <= 0.95 ? 'B' : 'C', x = r.cv <= 0.5 ? 'X' : r.cv <= 1 ? 'Y' : 'Z'; return { cls: a + x, code: r.it.code, name: r.it.name, dept: r.it.dept, v: r.v, share: r2(r.v / tot * 100), mean: r.mean, cv: r.cv, q: stockQty(r.it.id, F.b || undefined), tip: { AX: 'مخزون أمان منخفض، توريد منتظم', AY: 'مراجعة أسبوعية', AZ: 'طلب حسب الطلب — لا تكدّس', BX: 'إعادة طلب آلية', BY: 'مراجعة شهرية', BZ: 'كميات صغيرة', CX: 'طلب دفعات كبيرة', CY: 'مراجعة ربع سنوية', CZ: 'مرشح للتصفية' }[a + x] }; });
  const cnt = k => rows.filter(r => r.cls === k).length;
  return { kpis: [{ t: 'أصناف عليها بيع', v: rows.length }, { t: 'AX', v: cnt('AX'), cls: 'ok' }, { t: 'AZ', v: cnt('AZ') }, { t: 'CZ (مرشح تصفية)', v: cnt('CZ'), cls: cnt('CZ') ? 'warn' : '' }], cols: [C('cls', 'الفئة'), C('code', 'الرقم'), C('name', 'الصنف'), C('dept', 'المجموعة'), C('v', 'المبيعات بسعر البيع', 'money'), C('share', 'الحصة %', 'num'), C('mean', 'متوسط شهري', 'num'), C('cv', 'معامل التذبذب', 'num'), C('q', 'الرصيد', 'num'), C('tip', 'التوصية')], rows: F.opt ? rows.filter(r => r.cls[0] === F.opt) : rows, total: { v: r2(sum(rows, 'v')) }, note: 'ABC: 80% من المبيعات = A، 15% = B، الباقي C. XYZ حسب معامل التذبذب الشهري لآخر 12 شهر: ≤0.5 منتظم X، ≤1 متذبذب Y، أكثر = Z.' };
}, { f: ['dept', 'opt'], opts: ['الفئة', [['', 'الكل'], ['A', 'A'], ['B', 'B'], ['C', 'C']]] });
