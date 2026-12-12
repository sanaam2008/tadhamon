/* =====================================================================
   استيراد المستندات من Excel لكل عمليات الإدخال + اللصق من Excel داخل السطور
   قالب ← تعبئة ← معاينة (أخطاء لكل مستند) ← ترحيل ذرّي أو حفظ كمسودات
   ===================================================================== */
const PAY_AR = { 'نقدي': 'cash', 'نقد': 'cash', 'كاش': 'cash', 'cash': 'cash', 'مدى': 'mada', 'شبكة': 'mada', 'mada': 'mada', 'تحويل': 'transfer', 'تحويل بنكي': 'transfer', 'transfer': 'transfer', 'تابي': 'tabby', 'tabby': 'tabby', 'تمارا': 'tamara', 'tamara': 'tamara', 'آجل': 'credit', 'اجل': 'credit', 'credit': 'credit', 'مقسم': 'split', 'مقسّم': 'split', 'نقدي + مدى': 'split', 'نقدي+مدى': 'split', 'split': 'split' };
const DI_ITEM_TYPES = ['inv', 'quote', 'so', 'po', 'bill', 'trf', 'adj', 'iss', 'ob'];
const DI_TYPES = [...DI_ITEM_TYPES, 'rv', 'pv', 'mj'];
const diS = v => enDigits(String(v ?? '')).trim();
const diN = v => num(diS(v).replace(/,/g, ''));

/** أعمدة قالب كل نوع: [العنوان, المفتاح, مثال] — الأمثلة وهمية فقط */
function diCols(type) {
  const T = DOC_TYPES[type], sale = T.side === 'sale', buy = T.side === 'buy';
  if (type === 'mj') return [['رقم القيد*', 'key', 'Q1'], ['التاريخ', 'date', today()], ['رمز الحساب*', 'acc', L('miscExp')], ['مدين', 'dr', 100], ['دائن', 'cr', 0], ['البيان', 'memo', 'مثال']];
  if (type === 'rv' || type === 'pv') return [['رقم السند*', 'key', 'S1'], ['التاريخ', 'date', today()], ['نوع الطرف (عميل/مورد/حساب)', 'pt', type === 'rv' ? 'عميل' : 'حساب'], ['الطرف* (اسم، جوال أو رمز حساب)', 'party', type === 'rv' ? '0500000000' : L('miscExp')], ['المبلغ*', 'amount', 100], ['طريقة الدفع', 'method', 'نقدي'], ['البيان', 'memo', 'مثال']];
  const c = [['رقم المستند*', 'key', 'F1'], ['التاريخ', 'date', today()]];
  if (!oneBranch()) c.push(['الفرع', 'branch', '']);
  if (sale) c.push(['العميل (اسم أو جوال)', 'party', 'عميل تجريبي'], ['جوال العميل', 'phone', '0500000000']);
  if (buy) c.push(['المورد*', 'party', '']);
  if (type === 'bill') c.push(['رقم فاتورة المورد', 'ref', '']);
  if (type === 'trf') c.push(['إلى فرع*', 'to', '']);
  if (type === 'adj' || type === 'iss') c.push(['السبب', 'reason', type === 'adj' ? ADJ_REASONS[0] : ISS_REASONS[0]]);
  c.push(['رقم الصنف*', 'code', (S.items.find(i => i.active !== false) || {}).code || ''], [type === 'adj' ? 'الكمية* (+ زيادة / − نقص)' : 'الكمية*', 'qty', 1]);
  if (!['trf', 'adj', 'iss'].includes(type)) c.push([type === 'ob' ? 'التكلفة للوحدة' : buy ? 'السعر (غير شامل)' : 'السعر (شامل)', 'price', '']);
  if (sale) c.push(['خصم %', 'disc', '']);
  if (ROLL_IN.includes(type)) c.push(['أطوال الرولات (مثال 30, 25)', 'rolls', '']);
  if (type === 'inv') c.push(['طريقة الدفع (نقدي/مدى/مقسّم/تحويل/تابي/تمارا/آجل)', 'method', 'نقدي'], ['مدفوع نقداً', 'cash', ''], ['مدفوع مدى', 'mada', '']);
  c.push(['ملاحظات', 'notes', '']);
  return c;
}

function docImportTemplate(type) {
  if (!window.XLSX) throw new Error('مكتبة Excel غير محمّلة');
  const cols = diCols(type), T = DOC_TYPES[type];
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
  const ws = XLSX.utils.aoa_to_sheet([cols.map(c => c[0]), cols.map(c => c[2])]); ws['!cols'] = cols.map(c => ({ wch: Math.max(12, c[0].length + 2) }));
  XLSX.utils.book_append_sheet(wb, ws, 'البيانات');
  const help = [['استيراد ' + T.t + ' — ' + S.settings.company], [],
    ['• كل سطر = سطر صنف (أو سطر قيد). السطور اللي لها نفس «رقم المستند» تصير مستنداً واحداً.'],
    ['• الأعمدة اللي عليها * إلزامية. لا تغيّر العناوين. احذف سطر المثال قبل الرفع.'],
    ['• التاريخ بصيغة 2026-01-31، والأرقام إنجليزية أو عربية (تتحول تلقائياً).'],
    ...(T.side === 'sale' ? [['• العميل: يُبحث بالجوال ثم بالاسم؛ غير موجود ← يُنشأ عميل سريع بالاسم والجوال. فاضي ← العميل النقدي.']] : []),
    ...(type === 'inv' ? [['• الدفع المقسّم: اكتب «مقسّم» أو عبّ «مدفوع نقداً» و«مدفوع مدى» (على أول سطر من بيان البيع). نقدي/مدى بدون مبلغ = كامل بيان البيع.']] : []),
    ['• الرولات تُختار تلقائياً (نفس التشغيلة أولاً). المعاينة تبيّن أي خطأ قبل الترحيل، والترحيل ذرّي: خطأ واحد يلغي الدفعة كاملة.']];
  const hs = XLSX.utils.aoa_to_sheet(help); hs['!cols'] = [{ wch: 110 }]; XLSX.utils.book_append_sheet(wb, hs, 'تعليمات');
  XLSX.writeFile(wb, 'قالب-' + T.t + '.xlsx');
}

const diBranch = v => { v = diS(v); return !v ? null : S.branches.find(b => b.name === v || b.code === v || b.id === v); };
const diItem = v => { v = diS(v); if (!v) return null; const sc = parseScan(v); return (sc && sc.item && sc.kind !== 'loc' ? sc.item : null) || S.items.find(i => i.code === v || i.name === v); };
const diCust = (name, phone) => { const ph = normPhone(phone || (/^[\d٠-٩+ ]{9,}$/.test(diS(name)) ? name : '')); return (ph && S.customers.find(c => normPhone(c.phone) === ph)) || (diS(name) && S.customers.find(c => c.name === diS(name))) || null; };
const diSupp = v => { v = diS(v); return v ? S.suppliers.find(s => s.name === v || s.no === v || normPhone(s.phone) === normPhone(v)) : null; };

/** يحوّل الصفوف إلى مستندات مسودة مع أخطاء كل مستند — بدون أي تعديل على البيانات */
function docImportPlan(type, raw) {
  const cols = diCols(type), T = DOC_TYPES[type], sale = T.side === 'sale', buy = T.side === 'buy';
  const rows = raw.map(r => { const o = {}; for (const [h, k] of cols) { const hit = Object.keys(r).find(x => x.replace(/\*/g, '').trim() === h.replace(/\*/g, '').trim()); o[k] = hit != null ? r[hit] : ''; } return o; }).filter(o => Object.values(o).some(v => diS(v)));
  const groups = new Map(); rows.forEach((o, i) => { const k = diS(o.key) || ('#' + (i + 2)); if (!groups.has(k)) groups.set(k, []); groups.get(k).push({ ...o, _row: i + 2 }); });
  const out = [];
  for (const [key, rs] of groups) {
    const f = rs[0], errs = [], W = newDoc(type); W.importKey = key;
    const d = xlDate(f.date); if (d === null) errs.push('التاريخ غير صحيح'); else if (d) W.date = d;
    if (f.branch !== undefined && diS(f.branch)) { const b = diBranch(f.branch); if (!b) errs.push('فرع غير معروف: ' + diS(f.branch)); else W.branch = b.id; }
    if (type === 'mj') {
      W.memo = diS(f.memo) || 'قيد مستورد ' + key;
      W.jl = rs.map(r => { const a = diS(r.acc); if (!acc(a)) errs.push('سطر ' + r._row + ': حساب غير موجود ' + a); return { acc: a, dr: diN(r.dr) || '', cr: diN(r.cr) || '', memo: diS(r.memo) }; });
      const dd = r2(sum(W.jl, l => num(l.dr))), cc = r2(sum(W.jl, l => num(l.cr))); if (Math.abs(dd - cc) > 0.001) errs.push('القيد غير متوازن: ' + fmt(dd) + ' / ' + fmt(cc));
      out.push({ key, W, errs, total: dd, n: W.jl.length }); continue;
    }
    if (type === 'rv' || type === 'pv') {
      const pt = diS(f.pt), m = PAY_AR[diS(f.method)] || (diS(f.method) ? null : 'cash');
      W.amount = r2(diN(f.amount)); if (!(W.amount > 0)) errs.push('المبلغ مطلوب'); if (!m || m === 'credit' || m === 'split') errs.push('طريقة دفع غير صالحة: ' + diS(f.method)); else W.method = m;
      W.memo = diS(f.memo) || ''; W.partyType = /مورد/.test(pt) ? 'supplier' : /حساب/.test(pt) ? 'account' : /عميل/.test(pt) ? 'customer' : (acc(diS(f.party)) ? 'account' : type === 'rv' ? 'customer' : 'account');
      if (W.partyType === 'account') { if (!acc(diS(f.party))) errs.push('حساب غير موجود: ' + diS(f.party)); else W.acc = diS(f.party); }
      else if (W.partyType === 'supplier') { const s = diSupp(f.party); if (!s) errs.push('مورد غير موجود: ' + diS(f.party)); else W.partner = s.id; }
      else { const c = diCust(f.party); if (!c) errs.push('عميل غير موجود: ' + diS(f.party)); else W.partner = c.id; }
      out.push({ key, W, errs, total: W.amount, n: 1 }); continue;
    }
    // مستندات الأصناف
    if (sale) { const c = diCust(f.party, f.phone); if (c) W.partner = c.id; else if (diS(f.party) || diS(f.phone)) { const ph = normPhone(f.phone || f.party); if (ph && !/^05\d{8}$/.test(ph) && diS(f.phone)) errs.push('جوال غير صحيح: ' + diS(f.phone)); W._newCust = { name: /^[\d٠-٩+ ]+$/.test(diS(f.party)) ? '' : diS(f.party), phone: /^05\d{8}$/.test(ph) ? ph : '' }; } }
    if (buy) { const s = diSupp(f.party); if (!s) errs.push('مورد غير موجود: ' + (diS(f.party) || '—')); else W.partner = s.id; }
    if (type === 'bill') W.supplierRef = diS(f.ref);
    if (type === 'trf') { const b = diBranch(f.to); if (!b) errs.push('حدد «إلى فرع»'); else W.toBranch = b.id; }
    if (type === 'adj' && diS(f.reason)) { if (!ADJ_REASONS.includes(diS(f.reason))) errs.push('سبب غير معروف: ' + diS(f.reason)); else W.reason = diS(f.reason); }
    if (type === 'iss' && diS(f.reason)) { if (!ISS_REASONS.includes(diS(f.reason))) errs.push('سبب غير معروف: ' + diS(f.reason)); else W.reason = diS(f.reason); }
    W.notes = diS(f.notes);
    for (const r of rs) {
      const it = diItem(r.code); if (!it) { errs.push('سطر ' + r._row + ': صنف غير موجود ' + (diS(r.code) || '—')); continue; }
      const q = diN(r.qty); if (!q || (q < 0 && type !== 'adj')) { errs.push('سطر ' + r._row + ': الكمية غير صحيحة'); continue; }
      const pr = diS(r.price) ? diN(r.price) : buy ? (it.lastCost || it.cost || 0) : type === 'ob' ? (it.cost || 0) : it.price;
      const l = { itemId: it.id, qty: q, price: pr, disc: diN(r.disc) || 0 };
      if (type === 'ob') l.cost = pr; if (ROLL_IN.includes(type) && diS(r.rolls)) l.rolls = diS(r.rolls);
      W.lines.push(l);
    }
    if (STOCK_OUT.includes(type) && type !== 'adj') W.lines = autoRolls(W.lines, W.branch, W.partner);
    if (type === 'inv') {
      const m = diS(f.method) ? PAY_AR[diS(f.method)] : null, cash = diN(f.cash), mada = diN(f.mada);
      if (diS(f.method) && !m) errs.push('طريقة دفع غير معروفة: ' + diS(f.method));
      if (m === 'split' || (cash > 0 && mada > 0)) { W.method = 'split'; W.pays = [{ m: 'cash', a: r2(cash) }, { m: 'mada', a: r2(mada) }].filter(p => p.a > 0); W.paid = r2(cash + mada); }
      else if (m === 'credit') { W.method = 'credit'; W.paid = r2(cash + mada); }
      else { W.method = m || (mada > 0 ? 'mada' : 'cash'); W.paid = cash + mada > 0 ? r2(cash + mada) : null; }
      if (W.method === 'credit' && !W.partner && !(W._newCust && (W._newCust.name || W._newCust.phone))) errs.push('بيان البيع الآجل تحتاج عميل');
    }
    if (sale && typeof applyPricing === 'function') applyPricing(W);
    const t = ['trf', 'adj', 'iss'].includes(type) ? null : docTotals(W);
    if (type === 'inv') { if (W.paid == null && W.method !== 'credit') W.paid = t.total; if (W.method === 'split' && Math.abs(W.paid - t.total) > 0.01 && W.paid > t.total) errs.push('المدفوع أكبر من الإجمالي (' + fmt(W.paid) + ' > ' + fmt(t.total) + ')'); }
    if (STOCK_OUT.includes(type) && type !== 'adj' && W.lines.length) { const v = validateStockOut(W, W.branch); errs.push(...v.errs); }
    if (!W.lines.length && !errs.length) errs.push('لا توجد سطور');
    out.push({ key, W, errs, total: t ? t.total : sum(W.lines, l => num(l.qty)), n: W.lines.length });
  }
  return out;
}

/** تنفيذ ذرّي: أي خطأ يرجّع الحالة كاملة كما كانت */
function docImportRun(type, plan, mode) {
  if (plan.some(p => p.errs.length)) throw new Error('صحّح الأخطاء أولاً');
  const snap = JSON.stringify(S), done = [];
  try {
    for (const p of plan) {
      const W = p.W;
      if (W._newCust) { const nc = W._newCust; const ex = diCust(nc.name, nc.phone); if (ex) W.partner = ex.id; else { const c = { id: uid(), no: nextNo('C', 4), name: nc.name || ('عميل ' + nc.phone), phone: nc.phone, terms: 0, limit: 0, active: true, quick: true, createdAt: today() }; S.customers.push(c); W.partner = c.id; } delete W._newCust; }
      W.imported = true; S.docs.push(W);
      if (mode === 'post') { try { postDoc(W); } catch (e) { throw new Error('المستند ' + p.key + ': ' + e.message); } }
      done.push(W);
    }
    logAct('استيراد ' + DOC_TYPES[type].t + ' من Excel', done.length + ' مستند (' + (mode === 'post' ? 'مرحّل' : 'مسودات') + ')');
    commit(); return done;
  } catch (e) { S = JSON.parse(snap); throw e; }
}

async function docImportFlow(type) {
  try {
    const f = await new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.xlsx,.xls,.csv'; i.onchange = () => res(i.files[0]); i.click(); });
    if (!f) return;
    const wb = await xlsxRead(await f.arrayBuffer(), { type: 'array', cellDates: true });
    const ws = wb.Sheets['البيانات'] || wb.Sheets[wb.SheetNames[0]];
    const plan = docImportPlan(type, XLSX.utils.sheet_to_json(ws, { defval: '', raw: true }));
    if (!plan.length) return toast('الملف فاضي', 'err');
    const bad = plan.filter(p => p.errs.length).length, T = DOC_TYPES[type];
    const cols = [{ k: 'key', t: 'رقم المستند' }, { k: 'date', t: 'التاريخ', v: p => p.W.date }, { k: 'p', t: 'الطرف', v: p => p.W._newCust ? '🆕 ' + (p.W._newCust.name || p.W._newCust.phone) : partnerName(p.W) || accName(p.W.acc) || '' }, { k: 'n', t: 'السطور', f: 'num' }, { k: 'total', t: 'الإجمالي', f: 'money' }];
    if (type === 'inv') cols.push({ k: 'm', t: 'الدفع', v: p => payLabel(p.W) });
    cols.push({ k: 'e', t: 'الحالة', f: 'html', v: p => p.errs.length ? `<span class="bad small">${p.errs.map(esc).join('<br>')}</span>` : '✔' });
    const mode = await modal('معاينة استيراد ' + T.t, `${kpis([{ t: 'المستندات', v: plan.length }, { t: 'سليمة', v: plan.length - bad }, { t: 'فيها أخطاء', v: bad }, { t: 'الإجمالي', v: money(sum(plan, 'total')) }])}${table(cols, plan)}`,
      { wide: true, actions: bad ? [{ label: 'إغلاق', value: null }] : [{ label: 'ترحيل الكل', cls: 'primary', value: 'post' }, { label: 'حفظ كمسودات', value: 'draft' }, { label: 'إلغاء', value: null }] });
    if (!mode) return;
    const done = docImportRun(type, plan, mode);
    toast('تم استيراد ' + done.length + ' ' + T.t + (mode === 'post' ? ' وترحيلها' : ' كمسودات')); ROUTES.list(type);
  } catch (e) { toast(e.message, 'err'); }
}

/* ---------- اللصق من Excel داخل سطور أي مستند: رقم الصنف | الكمية | السعر | الخصم ---------- */
function pasteLines(W, type, text, at) {
  const rows = String(text || '').replace(/\r/g, '').split('\n').map(r => r.split('\t').map(diS)).filter(r => r.some(Boolean));
  const buy = DOC_TYPES[type].side === 'buy', miss = [];
  let i = at != null && W.lines[at] && !W.lines[at].itemId ? at : null, n = 0;
  for (const r of rows) {
    const it = diItem(r[0]); if (!it) { if (r[0] && !/رقم|code|الصنف/i.test(r[0])) miss.push(r[0]); continue; }
    const l = { itemId: it.id, qty: num(r[1]) || 1, price: r[2] ? num(r[2].replace(/,/g, '')) : buy ? (it.lastCost || it.cost || 0) : type === 'ob' ? (it.cost || 0) : it.price, disc: num(r[3]) || 0 };
    if (type === 'ob') l.cost = l.price;
    if (i != null) { W.lines[i] = { ...W.lines[i], ...l }; i = null; } else W.lines.push(l); n++;
  }
  if (STOCK_OUT.includes(type) && type !== 'adj') W.lines = autoRolls(W.lines, W.branch, W.partner);
  return { n, miss };
}
async function pasteLinesModal(W, type) {
  const txt = await modal('لصق سطور من Excel', `<p class="muted small">انسخ الأعمدة من Excel بالترتيب: <b>رقم الصنف · الكمية · السعر · الخصم%</b> (السعر والخصم اختياريان) ثم الصقها هنا.</p><textarea id="pl-t" rows="10" dir="ltr" style="width:100%;font-family:monospace"></textarea>`,
    { actions: [{ label: 'إضافة السطور', cls: 'primary', onClick: ov => $('#pl-t', ov).value }, { label: 'إلغاء', value: null }] });
  return txt ? pasteLines(W, type, txt) : null;
}
