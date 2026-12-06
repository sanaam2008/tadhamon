/* ===================== المرحلة 2: مخصص انخفاض المخزون وقفل الفترات ===================== */

/* ---------- صافي القيمة القابلة للتحقق (IAS 2) ---------- */
const nrvSellPct = () => num(S.settings.nrvSellPct ?? 10);
/** لكل صنف برصيد: التكلفة، سعر البيع قبل الضريبة، NRV = السعر × (1 − نسبة تكاليف البيع)، المخصص = max(0، التكلفة − NRV) × الكمية */
function nrvRows(asOf) {
  const vat = 1 + num(S.settings.vat) / 100, pct = nrvSellPct() / 100, q = {};
  for (const m of S.moves) if (!asOf || m.date <= asOf) q[m.itemId] = (q[m.itemId] || 0) + m.qty;
  return S.items.filter(i => isStock(i) && (q[i.id] || 0) > 0.0001).map(i => {
    const qty = r3(q[i.id]), cost = num(i.cost), sale = r2(num(i.price) / vat), nrv = r2(sale * (1 - pct));
    return { it: i, qty, cost, sale, nrv, prov: r2(Math.max(0, cost - nrv) * qty) };
  });
}
const nrvBooked = asOf => r2(-accBalance(L('nrvProv'), { to: asOf }));
/** ترحيل فرق المخصص لنهاية الشهر: زيادة ← مدين تكوين المخصص / دائن المخصص، نقص ← مدين المخصص / دائن رد المخصص */
function runNrv(month) {
  const end = [monthEnd(month), today()].sort()[0];
  if (isLocked(end)) throw new Error('الفترة مقفلة حتى ' + S.settings.lockTo);
  if (S.journals.some(j => j.refType === 'nrv' && j.ref === 'NRV-' + month && !j.reversedBy && !j.reversalOf)) throw new Error('مخصص ' + monthName(month) + ' مرحّل مسبقاً');
  const target = r2(sum(nrvRows(end), 'prov')), booked = nrvBooked(end), delta = r2(target - booked);
  if (Math.abs(delta) < 0.01) throw new Error('المخصص مطابق (' + money(target) + ') — لا يحتاج قيد');
  const lines = delta > 0 ? [{ acc: L('nrvExp'), dr: delta }, { acc: L('nrvProv'), cr: delta }] : [{ acc: L('nrvProv'), dr: -delta }, { acc: L('nrvRev'), cr: -delta }];
  postJE({ date: end, memo: (delta > 0 ? 'تكوين' : 'رد') + ' مخصص انخفاض المخزون ' + monthName(month) + ' (المطلوب ' + money(target) + ')', ref: 'NRV-' + month, refType: 'nrv', lines });
  logAct('مخصص انخفاض المخزون', monthName(month) + ': ' + money(delta));
  return { target, booked, delta };
}
function monthEnd(month) { const [y, m] = month.split('-').map(Number); return month + '-' + String(new Date(y, m, 0).getDate()).padStart(2, '0'); }

R('i-nrv', 'المخزون', 'صافي القيمة القابلة للتحقق ومخصص الانخفاض', F => {
  const to = F.to || today(), rows = nrvRows(to).filter(r => r.prov > 0).sort(by(r => r.prov, true)).map(r => ({ code: r.it.code, name: r.it.name, dept: r.it.dept, qty: r.qty, cost: r.cost, sale: r.sale, nrv: r.nrv, prov: r.prov }));
  const T = totals(rows, ['prov']), booked = nrvBooked(to);
  return { kpis: [{ t: 'المخصص المطلوب', v: money(T.prov) }, { t: 'المرحّل في ' + L('nrvProv'), v: money(booked) }, { t: 'الفرق', v: money(r2(T.prov - booked)), cls: Math.abs(T.prov - booked) < 1 ? 'ok' : 'warn' }],
    cols: [C('code', 'الرقم'), C('name', 'الصنف'), C('dept', 'المجموعة'), C('qty', 'الكمية', 'num'), C('cost', 'التكلفة', 'money'), C('sale', 'سعر البيع قبل الضريبة', 'money'), C('nrv', 'صافي القيمة القابلة للتحقق', 'money'), C('prov', 'المخصص', 'money')], rows, total: T,
    note: 'NRV = سعر البيع قبل الضريبة × (1 − ' + nrvSellPct() + '% تكاليف بيع). المخصص = (التكلفة − NRV) × الكمية للأصناف اللي تكلفتها أعلى. الترحيل الشهري من «القيود اليومية ← مخصص انخفاض المخزون».' };
}, { asOf: 1, cost: 1 });

/* ---------- قفل الفترات ---------- */
const isLocked = date => !!S.settings.lockTo && String(date || today()) <= S.settings.lockTo;
function setLock(date) {
  if (!['owner', 'gm'].includes((me() || {}).role)) throw new Error('قفل الفترة للمالك والمدير العام');
  if (date && date >= today()) throw new Error('ما ينفع تقفل اليوم أو المستقبل');
  const old = S.settings.lockTo || '';
  S.settings.lockTo = date || '';
  logAct(date ? 'قفل الفترة' : 'فتح الفترات', (old || '—') + ' ← ' + (date || 'مفتوحة'));
}
async function lockDialog() {
  const cur = S.settings.lockTo || '';
  const r = await modal('قفل الفترة', `<p>القيود والمستندات بتاريخ <b>حتى</b> التاريخ المختار يُمنع ترحيلها. الإلغاء بعد القفل يُرحّل عكسه بتاريخ اليوم.</p>
    <p>الحالي: <b>${cur ? 'مقفلة حتى ' + esc(cur) : 'كل الفترات مفتوحة'}</b></p>
    ${fld('قفل حتى تاريخ', `<input id="lk-d" type="date" value="${esc(cur || monthEnd(monthOf(addDays(today().slice(0, 8) + '01', -1))))}" max="${addDays(today(), -1)}">`)}`, {
    actions: [{ label: 'قفل', cls: 'primary', onClick: ov => { setLock($('#lk-d', ov).value); return true; } }, ...(cur ? [{ label: 'فتح كل الفترات', onClick: async () => { if (!(await managerPin('فتح الفترات المقفلة', u => u.role === 'owner'))) return false; setLock(''); return true; } }] : []), { label: 'إلغاء', value: null }]
  });
  if (r) { commit(); toast(S.settings.lockTo ? 'مقفلة حتى ' + S.settings.lockTo : 'الفترات مفتوحة'); }
  return r;
}
