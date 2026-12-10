/* =====================================================================
   تقرير الربح الفعلي الشامل — Actual Profitability & Financial Analysis
   مصادر الأرقام (بدون أي بيانات افتراضية):
   • دفتر الأستاذ S.journals ← قائمة الدخل للمنشأة (المبيعات، التكلفة، المصروفات، الإيرادات الأخرى)
   • بيانات البيع والمرتجعات المرحّلة S.docs ← الإجمالي قبل الخصم، الخصومات، ربحية الصنف/بيان البيع/الموظف/النشاط
   • تكلفة السطر = التكلفة المسجلة على السطر وقت الترحيل (l.cost) وهي نفسها اللي انقيدت في الأستاذ
   • حركات المخزون S.moves والرولات S.rolls ← تحليل المخزون · الموازنات S.budgets ← المصروف المعتمد
   • استحقاقات العمولة من وحدة العمولات (invEntitlements) ← أوزان توزيع مصروف العمولات على بيانات البيع
   لا ينشئ جداول جديدة: الإعدادات في S.settings.pf والنسخ الشهرية في S.settings.pfSnaps
   ===================================================================== */

/** فئات المصروفات: g = op تشغيلي | direct ضمن تكلفة المبيعات | other أخرى | zakat | auto (6=تشغيلي، غيره=أخرى) · fix = تكلفة ثابتة */
const PF_CATS = [
  { k: 'salaries', t: 'رواتب وأجور', pre: ['6111'], g: 'op', fix: 1 },
  { k: 'rent', t: 'إيجارات', pre: ['62110001', '1281'], g: 'op', fix: 1 },
  { k: 'utilities', t: 'كهرباء ومياه', pre: ['62110002'], g: 'op', fix: 1 },
  { k: 'marketing', t: 'تسويق وإعلانات', pre: ['64110001', '64110003'], g: 'op', fix: 0 },
  { k: 'telecom', t: 'اتصالات وإنترنت', pre: ['6611'], g: 'op', fix: 1 },
  { k: 'transport', t: 'نقل وتوصيل', pre: ['6311'], g: 'op', fix: 0 },
  { k: 'install', t: 'تركيب', pre: ['52'], g: 'direct', fix: 0 },
  { k: 'maint', t: 'صيانة', pre: ['62110003'], g: 'op', fix: 1 },
  { k: 'gov', t: 'رسوم حكومية', pre: ['65110002'], g: 'op', fix: 1 },
  { k: 'admin', t: 'مصروفات إدارية', pre: ['65110001', '62110004', '65110004', '65110009', '7211'], g: 'op', fix: 1 },
  { k: 'comm', t: 'عمولات', pre: ['64110002', '64110009'], g: 'op', fix: 0 },
  { k: 'finance', t: 'مصروفات مالية', pre: ['65110003', '73110001'], g: 'other', fix: 1 },
  { k: 'zakat', t: 'الزكاة وضريبة الدخل', pre: [], g: 'zakat', fix: 0 },
  { k: 'other', t: 'مصروفات أخرى', pre: ['71', '73110009'], g: 'auto', fix: 0 }
];
const PF_CAT = Object.fromEntries(PF_CATS.map(c => [c.k, c]));
const PF_METHODS = { sales: 'حسب قيمة المبيعات', qty: 'حسب الكميات المباعة', count: 'حسب عدد بيانات البيع', hours: 'حسب ساعات العمل (التركيب)', install: 'حسب مساحة/كمية التركيب', cost: 'حسب التكلفة المباشرة', manual: 'يدوي بنسب يحددها المدير' };
/** الأنشطة الافتراضية (قابلة للتعديل والإضافة من الشاشة بدون برمجة) */
const PF_ACTS0 = [
  { id: 'mok', name: 'الموكيت', depts: ['موكيت سادة', 'بلاطات الموكيت'] },
  { id: 'sjd', name: 'السجاد', depts: ['موكيت سجاد', 'سجاد المساجد'] },
  { id: 'zl', name: 'الزل وقطع السجاد', depts: ['قطع سجاد', 'مصليات'] },
  { id: 'vin', name: 'الفينيل', depts: ['فينيل (مشمع)'] },
  { id: 'inj', name: 'الإنجيلة الصناعية', depts: ['الإنجيلة الصناعية'] },
  { id: 'frn', name: 'المفروشات ومستلزماتها', depts: ['لباد وبراويز'] },
  { id: 'prj', name: 'المشاريع والتركيبات', depts: ['المشاريع', 'خدمات التركيب'], proj: 1 },
  { id: 'msj', name: 'تجهيز المساجد', sector: 1, kinds: ['مسجد'], kw: 'مسجد' },
  { id: 'htl', name: 'تجهيز الفنادق', sector: 1, kinds: ['فندق'], kw: 'فندق' },
  { id: 'ofc', name: 'تجهيز المكاتب', sector: 1, kinds: ['مكاتب'], kw: 'مكتب' }
];
const PF_PERMS = {
  pf_view: ['عرض تقرير الأرباح', ['owner', 'gm', 'accountant']],
  pf_cost: ['عرض تكاليف الأصناف في تقرير الأرباح', ['owner', 'gm', 'accountant']],
  pf_emp: ['عرض أرباح الموظفين', ['owner', 'gm', 'accountant']],
  pf_exp: ['عرض المصروفات في تقرير الأرباح', ['owner', 'gm', 'accountant']],
  pf_net: ['عرض صافي الربح', ['owner', 'gm', 'accountant']],
  pf_export: ['تصدير تقرير الأرباح', ['owner', 'gm', 'accountant']],
  pf_approve: ['اعتماد تقرير الأرباح', ['owner', 'gm']],
  pf_alloc: ['تعديل طرق توزيع المصروفات', ['owner', 'gm']]
};
Object.assign(XPERMS, PF_PERMS);

function pfCfg() {
  const c = S.settings.pf = S.settings.pf || {};
  c.map = c.map || {}; c.fixed = c.fixed || {}; c.alloc = c.alloc || {}; c.manual = c.manual || {};
  if (!Array.isArray(c.acts)) c.acts = JSON.parse(JSON.stringify(PF_ACTS0));
  return c;
}
const pfNum = (k, d) => { const v = (S.settings.pf || {})[k]; return v === '' || v == null || isNaN(+v) ? d : +v; };
const pfIsFixed = k => { const f = (pfCfg().fixed || {})[k]; return f == null ? !!(PF_CAT[k] || {}).fix : !!f; };

/* ---------- تصنيف الحسابات ---------- */
/** فئة حساب مصروف (5/6/7) — التخصيص اليدوي أولاً ثم أطول بادئة مطابقة */
function pfCatOf(code) {
  const ov = pfCfg().map[code]; if (ov && PF_CAT[ov]) return ov;
  let best = null, bl = 0;
  for (const c of PF_CATS) for (const p of c.pre) if (code.startsWith(p) && p.length > bl) { best = c.k; bl = p.length; }
  return best || 'other';
}
const pfGrp = (code, k) => { const g = (PF_CAT[k] || PF_CAT.other).g; return g === 'auto' ? (code[0] === '6' ? 'op' : 'other') : g; };
/** نوع بند الحساب في قائمة الدخل */
function pfKind(code) {
  const a = acc(code); if (!a || a.type === 'O') return null;
  if (/^4[12]/.test(code)) return 'sales';
  if (code === L('salesRet')) return 'ret';
  if (code.startsWith('44')) return 'discAcc';
  if (/^(43|8)/.test(code)) return 'otherRev';
  if (code.startsWith('5') && !code.startsWith('52') && pfCatOf(code) !== 'install') return 'cogs';
  if (/^[567]/.test(code) && a.type === 'X') return 'exp';
  return null;
}

/* ---------- الأستاذ العام للفترة ---------- */
function pfGL(from, to, branch) {
  const m = {};
  for (const t of trialBalance({ from, to, branch, noClose: true })) { const v = r2(t.dr - t.cr); if (v) m[t.acc] = v; }
  return m;
}
/** قائمة الدخل من الأستاذ: G = {حساب: مدين−دائن}، disc = خصومات المستندات (المبيعات مقيدة بعد الخصم) */
function pfPL(G, docDisc = 0) {
  const P = { sales: 0, ret: 0, discAcc: 0, otherRev: 0, cogs: 0, direct: 0, opex: 0, otherExp: 0, zakatGL: 0, cats: {}, accs: [] };
  PF_CATS.forEach(c => P.cats[c.k] = 0);
  for (const [code, v] of Object.entries(G)) {
    const k = pfKind(code); if (!k) continue;
    if (k === 'sales') P.sales = r2(P.sales - v);
    else if (k === 'ret') P.ret = r2(P.ret + v);
    else if (k === 'discAcc') P.discAcc = r2(P.discAcc + v);
    else if (k === 'otherRev') P.otherRev = r2(P.otherRev - v);
    else if (k === 'cogs') P.cogs = r2(P.cogs + v);
    else {
      const c = pfCatOf(code), g = pfGrp(code, c);
      P.cats[c] = r2(P.cats[c] + v); P.accs.push({ acc: code, cat: c, g, v });
      if (g === 'direct') P.direct = r2(P.direct + v); else if (g === 'op') P.opex = r2(P.opex + v); else if (g === 'zakat') P.zakatGL = r2(P.zakatGL + v); else P.otherExp = r2(P.otherExp + v);
    }
  }
  return pfFinish({ ...P, docDisc: r2(docDisc) });
}
/** المعادلات المعتمدة (نفسها للمنشأة وللنطاق المفلتر) */
function pfFinish(P) {
  P.gross = r2(P.sales + P.docDisc);                       // إجمالي المبيعات قبل الخصم (بدون ضريبة)
  P.disc = r2(P.docDisc + P.discAcc);                       // الخصومات
  P.net = r2(P.gross - P.disc - P.ret);                     // صافي المبيعات = الإجمالي − الخصومات − المردودات
  P.cos = r2(P.cogs + P.direct);                            // تكلفة المبيعات (بضاعة + تركيب مباشر)
  P.gp = r2(P.net - P.cos);                                 // مجمل الربح
  P.gpm = P.net ? r2(P.gp / P.net * 100) : 0;
  P.op = r2(P.gp - P.opex);                                 // الربح التشغيلي
  P.pbt = r2(P.op + P.otherRev - P.otherExp);               // الربح قبل الزكاة والضريبة
  const zp = pfNum('zakatPct', 0);
  P.zakatEst = !P.zakatGL && zp > 0 && P.pbt > 0 ? r2(P.pbt * zp / 100) : 0;
  P.zakat = r2(P.zakatGL + P.zakatEst);
  P.np = r2(P.pbt - P.zakat);                               // صافي الربح النهائي
  P.npm = P.net ? r2(P.np / P.net * 100) : 0;
  P.opm = P.net ? r2(P.op / P.net * 100) : 0;
  return P;
}

/* ---------- سطور المبيعات والمرتجعات (بدون ضريبة) ---------- */
function pfInvType(d) {
  if (d.projectId) return 'proj';
  if (d.shiftId) return 'pos';
  const t = docTotals(d).total, paid = sum(invPays(d), 'a');
  return paid + 0.004 >= t ? 'cash' : 'credit';
}
const PF_ITYPES = { cash: 'نقدي', credit: 'آجل', pos: 'نقطة بيع', proj: 'مشروع' };
function pfInvStatus(d) {
  const t = docTotals(d).total, due = invDue(d);
  if (d.status === 'cancelled') return 'cancelled';
  if (due <= 0.004) return 'paid';
  return due + 0.004 >= t - invReturned(d) ? 'unpaid' : 'partial';
}
const PF_STATUS = { paid: 'مسددة', partial: 'مسددة جزئياً', unpaid: 'غير مسددة', returned: 'عليها مرتجع' };
/** سطور الفترة: كل سطر بقيمه الصافية بدون ضريبة، مجموع net لكل مستند = صافي المستند بالضبط */
function pfLines(from, to, branch) {
  const out = [], v1 = 1 + vatRate();
  const sellersOf = d => { try { return invSellers(d).map(x => ({ id: x.emp.id, share: x.share })); } catch (e) { return []; } };
  const projKind = id => ((S.projects || []).find(p => p.id === id) || {}).kind || '';
  for (const d of S.docs) {
    if ((d.type !== 'inv' && d.type !== 'sret') || !live(d) || d.date < from || d.date > to || (branch && d.branch !== branch)) continue;
    const src = d.type === 'sret' ? doc(d.srcId) : d; const base = src || d;
    const t = docTotals(d), f = t.total ? t.net / t.total : 1 / v1, ls = d.lines || [];
    const meta = { k: d.type === 'inv' ? 'inv' : 'ret', d, inv: base, date: d.date, no: d.no, br: d.branch, cust: d.partner || base.partner, seller: base.seller || '', emps: sellersOf(base), proj: base.projectId || d.projectId || '', itype: pfInvType(base), pays: base.type === 'inv' ? invPays(base).map(p => p.m) : [] };
    meta.pkind = projKind(meta.proj);
    let acc2 = 0; const rows = [];
    ls.forEach((l, i) => {
      const it = item(l.itemId) || {}, lt = lineTotal(l), share = t.sub ? num(d.discount) * lt / t.sub : 0;
      const stock = isStock(it), q = num(l.qty);
      const unitCost = num(l.cost ?? (stock ? it.cost : 0));
      let net = r2((lt - share) * f); if (i === ls.length - 1) net = r2(t.net - acc2); acc2 = r2(acc2 + net);
      const wh = l.src && d.type === 'inv' ? ((doc(l.src.id) || {}).branch || d.branch) : d.branch;
      const r = { ...meta, wh, line: i, itemId: l.itemId, code: it.code || '', name: it.name || '', dept: it.dept || '', grp: (typeof prodOf === 'function' ? prodOf(it) : '') || '', unit: it.unit || '', svc: it.unit === 'خدمة', stock };
      if (d.type === 'inv') Object.assign(r, { qty: q, gross: r2(lineGross(l) * f), disc: r2((lineDisc(l) + share) * f), ret: 0, net, cost: stock ? r2(q * unitCost) : 0, uc: unitCost, zeroCost: stock && q > 0 && unitCost <= 0 });
      else { const sc = num(l.cost ?? ((src && src.lines[(l.src || {}).i]) || {}).cost ?? it.cost); Object.assign(r, { qty: -q, gross: 0, disc: 0, ret: net, net: -net, cost: stock && d.restock !== false ? -r2(q * sc) : 0, uc: sc, zeroCost: false }); }
      r.below = d.type === 'inv' && stock && q > 0 && unitCost > 0 && net / q < unitCost - 0.005;
      rows.push(r);
    });
    out.push(...rows);
  }
  return out;
}

/* ---------- محرك توزيع المصروفات ---------- */
/** يوزع مبلغ pool على السطور حسب أوزان w (نفس الطول) — المجموع = pool بالضبط (الفرق التقريبي على أكبر وزن) */
function pfSpread(pool, w) {
  const T = sum(w, x => x), out = w.map(() => 0); if (!pool || !T) return { out, ok: !pool };
  let acc2 = 0, mi = 0;
  w.forEach((x, i) => { out[i] = r2(pool * x / T); acc2 = r2(acc2 + out[i]); if (Math.abs(x) > Math.abs(w[mi])) mi = i; });
  out[mi] = r2(out[mi] + r2(pool - acc2));
  return { out, ok: true };
}
/** محركات التوزيع لكل سطر (سطور بيانات البيع فقط تحمل مصروفات؛ المرتجع ينقص من الإيراد فقط) */
function pfDrivers(U, method) {
  const byInv = {}; U.forEach((l, i) => { if (l.k === 'inv') (byInv[l.d.id] = byInv[l.d.id] || []).push(i); });
  const netShare = (ids, amt, w) => { const T = sum(ids, i => Math.max(0, U[i].net)); ids.forEach(i => w[i] += T ? amt * Math.max(0, U[i].net) / T : amt / ids.length); };
  const w = U.map(() => 0), hpv = pfNum('hoursPerVisit', 4);
  const inst = {}; for (const x of S.installs || []) if (x.refId && x.status !== 'ملغي') { const o = inst[x.refId] = inst[x.refId] || { m: 0, h: 0 }; o.m += num(x.meters); o.h += (x.techs || []).length * (num(x.hours) || hpv); }
  if (method === 'qty') U.forEach((l, i) => { if (l.k === 'inv' && !l.svc) w[i] = Math.max(0, l.qty); });
  else if (method === 'count') Object.values(byInv).forEach(ids => netShare(ids, 1, w));
  else if (method === 'cost') U.forEach((l, i) => { if (l.k === 'inv') w[i] = Math.max(0, l.cost); });
  else if (method === 'hours' || method === 'install') Object.entries(byInv).forEach(([id, ids]) => { const o = inst[id]; if (o) netShare(ids, method === 'hours' ? o.h : o.m, w); });
  else U.forEach((l, i) => { if (l.k === 'inv') w[i] = Math.max(0, l.net); });
  return w;
}
/** نشاط المنتج للسطر (الأنشطة غير القطاعية) */
function pfActOf(l, acts) {
  for (const a of acts) if (!a.sector && ((a.depts || []).includes(l.dept) || (a.groups || []).some(g => g && (l.grp || l.code).startsWith(g)))) return a.id;
  for (const a of acts) if (!a.sector && a.proj && l.proj) return a.id;
  return '';
}
function pfSectorOf(l, acts) {
  const cn = ((cust(l.cust) || {}).name || '') + ' ' + (((S.projects || []).find(p => p.id === l.proj) || {}).name || '');
  for (const a of acts) if (a.sector && (((a.kinds || []).includes(l.pkind)) || (a.kw && a.kw.split(/[,،]/).some(k => k.trim() && cn.includes(k.trim()))))) return a.id;
  return '';
}
/** التوزيع الكامل: يرجّع لكل سطر aDir (تركيب مباشر) aComm (عمولة) aInd (غير مباشر) — بدون ازدواج */
function pfAllocate(U, P, to) {
  const cfg = pfCfg(), acts = cfg.acts, notes = [];
  U.forEach(l => { l.act = pfActOf(l, acts); l.sector = pfSectorOf(l, acts); l.aDir = 0; l.aComm = 0; l.aInd = 0; });
  const run = (pool, method, key, label) => {
    if (!pool) return;
    if (method === 'manual') {
      const man = cfg.manual || {}, tot = sum(Object.values(man), x => num(x));
      if (tot > 0) {
        const ids = Object.keys(man).filter(k => num(man[k]) > 0); let left = pool;
        ids.forEach((aid, n) => {
          const part = n === ids.length - 1 ? r2(left) : r2(pool * num(man[aid]) / tot); left = r2(left - part);
          const idx = U.map((l, i) => l.act === aid && l.k === 'inv' ? i : -1).filter(i => i >= 0);
          const w = U.map((l, i) => idx.includes(i) ? Math.max(0, l.net) : 0); const s = pfSpread(part, w);
          if (!s.ok) { const s2 = pfSpread(part, pfDrivers(U, 'sales')); s2.out.forEach((v, i) => U[i][key] = r2(U[i][key] + v)); notes.push(label + ': نشاط «' + ((acts.find(a => a.id === aid) || {}).name || aid) + '» بدون مبيعات — وُزّعت حصته حسب المبيعات'); }
          else s.out.forEach((v, i) => U[i][key] = r2(U[i][key] + v));
        });
        return;
      }
      notes.push(label + ': لم تُحدد نسب يدوية — وُزّع حسب المبيعات'); method = 'sales';
    }
    let s = pfSpread(pool, pfDrivers(U, method));
    if (!s.ok) { notes.push(label + ': لا توجد بيانات لـ«' + PF_METHODS[method] + '» في الفترة — وُزّع حسب قيمة المبيعات'); s = pfSpread(pool, pfDrivers(U, 'sales')); }
    if (!s.ok) notes.push(label + ': لا توجد مبيعات في الفترة لتحميل ' + money(pool) + ' عليها');
    s.out.forEach((v, i) => U[i][key] = r2(U[i][key] + v));
  };
  // ١) العمولات: مصروف الأستاذ للفترة موزع بأوزان الاستحقاق الفعلي لكل بيان بيع
  const commPool = r2(P.cats.comm || 0); let ent = {};
  try { if (typeof invEntitlements === 'function' && S.commPlans && S.commPlans.length) { const booked = (S.commLines || []).filter(l => l.status === 'approved'); for (const e of invEntitlements(to, commCtx(), booked).values()) ent[e.invId] = r2((ent[e.invId] || 0) + e.amount); } } catch (e) { console.warn(e); ent = {}; }
  if (commPool) {
    const byInv = {}; U.forEach((l, i) => { if (l.k === 'inv') (byInv[l.d.id] = byInv[l.d.id] || []).push(i); });
    const w = U.map(() => 0); let any = 0;
    for (const [id, ids] of Object.entries(byInv)) { const e = num(ent[id]); if (e <= 0) continue; any += e; const T = sum(ids, i => Math.max(0, U[i].net)); ids.forEach(i => w[i] = T ? e * Math.max(0, U[i].net) / T : e / ids.length); }
    if (any > 0) { const s = pfSpread(commPool, w); s.out.forEach((v, i) => U[i].aComm = v); }
    else run(commPool, 'sales', 'aComm', 'العمولات');
  }
  // ٢) التكاليف المباشرة (التركيب الخارجي) ٣) المصروفات التشغيلية غير المباشرة (بدون العمولات)
  run(r2(P.direct), cfg.alloc.direct || 'install', 'aDir', 'التكاليف المباشرة');
  run(r2(P.opex - commPool), cfg.alloc.ind || 'sales', 'aInd', 'المصروفات غير المباشرة');
  return { notes, ent, commPool };
}

/* ---------- الفلاتر ---------- */
const PF_FKEYS = ['wh', 'emp', 'seller', 'cust', 'item', 'grp', 'dept', 'proj', 'pay', 'itype', 'st', 'act'];
function pfMatch(l, F) {
  if (F.wh && l.wh !== F.wh) return false;
  if (F.emp && !l.emps.some(e => e.id === F.emp)) return false;
  if (F.seller && l.seller !== F.seller) return false;
  if (F.cust && l.cust !== F.cust) return false;
  if (F.item && l.itemId !== F.item) return false;
  if (F.grp && !(l.grp || l.code).startsWith(F.grp)) return false;
  if (F.dept && l.dept !== F.dept) return false;
  if (F.proj && l.proj !== F.proj) return false;
  if (F.pay && !(F.pay === 'credit' ? l.itype === 'credit' : l.pays.includes(F.pay))) return false;
  if (F.itype && l.itype !== F.itype) return false;
  if (F.act && l.act !== F.act && l.sector !== F.act) return false;
  if (F.st) { const s = F.st === 'returned' ? (invReturned(l.inv) > 0 ? 'returned' : '') : pfInvStatus(l.inv); if (s !== F.st) return false; }
  return true;
}
const pfFiltered = F => PF_FKEYS.some(k => F[k]);

/* ---------- التشغيل الكامل لفترة ---------- */
const PF_CACHE = new Map();
function pfRun(F) {
  const key = JSON.stringify(F) + '|' + S.journals.length + '|' + S.docs.length + '|' + JSON.stringify(S.settings.pf || {});
  if (PF_CACHE.has(key)) return PF_CACHE.get(key);
  const G = pfGL(F.from, F.to, F.b), U = pfLines(F.from, F.to, F.b);
  const docDisc = r2(sum(U, 'disc'));
  const PL = pfPL(G, docDisc);
  const A = pfAllocate(U, PL, F.to);
  const lines = U.filter(l => pfMatch(l, F));
  let P = PL, src = 'gl';
  if (pfFiltered(F)) {
    // النطاق المفلتر: الإيراد والتكلفة من المستندات، والمصروفات بنصيب النطاق من التوزيع
    src = 'docs';
    const s = k => r2(sum(lines, k)), uNet = r2(sum(U, 'net')) || 0, sh = uNet ? s('net') / uNet : 0;
    const ind = s('aInd'), indPool = r2(PL.opex - A.commPool), fInd = indPool ? ind / indPool : 0;
    const cats = {}; PF_CATS.forEach(c => cats[c.k] = 0);
    for (const a of PL.accs) { if (a.g === 'op' && a.cat !== 'comm') cats[a.cat] = r2(cats[a.cat] + a.v * fInd); }
    cats.comm = s('aComm'); cats.install = s('aDir');
    for (const a of PL.accs) if (a.g === 'other' || a.g === 'zakat') cats[a.cat] = r2(cats[a.cat] + a.v * sh);
    P = pfFinish({ sales: r2(s('net') + s('ret')), ret: s('ret'), discAcc: 0, docDisc: s('disc'), otherRev: r2(PL.otherRev * sh), cogs: s('cost'), direct: s('aDir'), opex: r2(ind + cats.comm), otherExp: r2(PL.otherExp * sh), zakatGL: r2(PL.zakatGL * sh), cats, accs: [] });
  }
  const out = { F, G, U, lines, P, PL, src, notes: A.notes, ent: A.ent, commPool: A.commPool };
  if (PF_CACHE.size > 30) PF_CACHE.clear();
  PF_CACHE.set(key, out);
  return out;
}
/** الفترة السابقة المقابلة: نفس الطول قبلها، أو نفس الفترة من السنة الماضية */
function pfPrevRange(from, to, mode) {
  if (mode === 'yoy') { const sh = d => (+d.slice(0, 4) - 1) + d.slice(4); return { from: sh(from), to: sh(to) }; }
  const n = daysBetween(from, to); const pto = addDays(from, -1); return { from: addDays(pto, -n), to: pto };
}

/* ---------- التجميعات ---------- */
function pfAgg(lines, keyFn, init) {
  const m = new Map();
  for (const l of lines) {
    const k = keyFn(l); if (k == null) continue;
    let o = m.get(k); if (!o) { o = { key: k, qty: 0, gross: 0, disc: 0, ret: 0, net: 0, cost: 0, aDir: 0, aComm: 0, aInd: 0, invs: new Set(), below: 0, zero: 0, ...(init ? init(l) : {}) }; m.set(k, o); }
    for (const f of ['qty', 'gross', 'disc', 'ret', 'net', 'cost', 'aDir', 'aComm', 'aInd']) o[f] += l[f] || 0;
    if (l.k === 'inv') o.invs.add(l.d.id); if (l.below) o.below++; if (l.zeroCost) o.zero++;
  }
  return [...m.values()].map(o => {
    for (const f of ['gross', 'disc', 'ret', 'net', 'cost', 'aDir', 'aComm', 'aInd']) o[f] = r2(o[f]);
    o.qty = r3(o.qty); o.n = o.invs.size; o.gp = r2(o.net - o.cost); o.gpm = o.net ? r2(o.gp / o.net * 100) : 0;
    o.afterDir = r2(o.gp - o.aDir - o.aComm); o.np = r2(o.afterDir - o.aInd); o.npm = o.net ? r2(o.np / o.net * 100) : 0;
    return o;
  });
}
/** تصنيف ربحية الصنف */
function pfClass(o) {
  const hi = pfNum('hi', 30), lo = pfNum('lo', 15);
  if (o.below > 0 || (o.qty > 0 && o.cost > 0 && o.net < o.cost - 0.01)) return 'below';
  if (o.np < 0) return 'loss';
  if (o.gpm >= hi) return 'high';
  if (o.gpm >= lo) return 'mid';
  return 'low';
}
const PF_CLS = { high: ['عالية الربحية', 'ok'], mid: ['متوسطة الربحية', ''], low: ['منخفضة الربحية', 'warn'], loss: ['خاسرة', 'bad'], below: ['تباع بأقل من تكلفتها', 'bad'] };

/* ---------- المصروفات حسب الفئة: فعلي، معتمد، مقارنة ---------- */
function pfBudget(accs, from, to, branch) {
  let t = 0;
  for (const b of S.budgets || []) {
    if (!accs.includes(b.acc) || (branch && b.branch && b.branch !== branch)) continue;
    (b.months || []).forEach((v, i) => {
      const ym = b.year + '-' + String(i + 1).padStart(2, '0'), d1 = ym + '-01', dEnd = addDays(addMonths(d1, 1), -1);
      const ov = Math.max(0, daysBetween(d1 > from ? d1 : from, dEnd < to ? dEnd : to) + 1); if (ov > 0) t += num(v) * ov / (daysBetween(d1, dEnd) + 1);
    });
  }
  return r2(t);
}
function pfExpenses(R, F) {
  const P = R.PL, cur = {}, accsBy = {};
  for (const a of P.accs) { cur[a.cat] = r2((cur[a.cat] || 0) + a.v); (accsBy[a.cat] = accsBy[a.cat] || []).push(a); }
  const mTo = F.to, mFrom = monthOf(mTo) + '-01', pmFrom = addMonths(mFrom, -1), pmTo = addDays(mFrom, -1);
  const plM = pfPL(pfGL(mFrom, mTo, F.b)), plPM = pfPL(pfGL(pmFrom, pmTo, F.b));
  const ly = pfPrevRange(F.from, F.to, 'yoy'), plLY = pfPL(pfGL(ly.from, ly.to, F.b));
  const allCodes = postable().filter(a => a.type === 'X' && /^[567]/.test(a.code) && pfKind(a.code) === 'exp');
  return PF_CATS.map(c => {
    const codes = allCodes.filter(a => pfCatOf(a.code) === c.k).map(a => a.code);
    const v = r2(cur[c.k] || 0), bud = pfBudget(codes, F.from, F.to, F.b);
    return { k: c.k, t: c.t, g: c.g, fix: pfIsFixed(c.k), v, bud, diff: r2(bud - v), sp: P.net ? r2(v / P.net * 100) : 0, m: r2(plM.cats[c.k] || 0), pm: r2(plPM.cats[c.k] || 0), ly: r2(plLY.cats[c.k] || 0), accs: (accsBy[c.k] || []).sort(by(a => -a.v)), codes };
  }).filter(r => r.v || r.bud || r.m || r.pm || r.ly || r.k !== 'zakat');
}

/* ---------- المخزون وأثره على الأرباح ---------- */
function pfStock(F, R) {
  const to = F.to, br = F.wh || F.b;
  const q = {}, val = {}, lastOut = {}, outQ = {};
  for (const m of S.moves) {
    if (m.date > to || (br && m.branch !== br)) continue;
    q[m.itemId] = (q[m.itemId] || 0) + m.qty; val[m.itemId] = (val[m.itemId] || 0) + m.qty * num(m.cost) + num(m.val);
    if (m.qty < 0 && SALE_OUT.includes(m.refType)) { if (!lastOut[m.itemId] || m.date > lastOut[m.itemId]) lastOut[m.itemId] = m.date; if (m.date >= addDays(to, -89)) outQ[m.itemId] = (outQ[m.itemId] || 0) - m.qty; }
  }
  const rows = [], dmg = {};
  for (const r of S.rolls || []) if (r.damaged && (!br || r.branch === br)) { const rem = rollRemaining(r.id); if (rem > 0) dmg[r.itemId] = (dmg[r.itemId] || 0) + rem; }
  let vCost = 0, vPrice = 0, vPriceCost = 0, noPrice = 0, noCost = 0;
  for (const it of S.items) {
    const qq = r3(q[it.id] || 0); if (!isStock(it) || qq <= 0.0001) continue;
    const vc = r2(val[it.id] || 0), price = num(it.price), pex = price ? r2(qq * price / (1 + vatRate())) : 0;
    vCost += vc; if (price) { vPrice += pex; vPriceCost += vc; } else noPrice++; if (!num(it.cost)) noCost++;
    const idle = lastOut[it.id] ? daysBetween(lastOut[it.id], to) : 9999, turn = outQ[it.id] || 0;
    const mv = idle > 180 ? 'stale' : idle > 90 || turn < qq * 0.1 ? 'slow' : turn >= qq * 0.5 ? 'fast' : 'normal';
    rows.push({ id: it.id, grp: (typeof prodOf === 'function' ? prodOf(it) : '') || '', code: it.code, name: it.name, dept: it.dept, unit: it.unit, qty: qq, vc, pex, exp: price ? r2(pex - vc) : null, idle: idle === 9999 ? null : idle, sold90: r3(turn), mv, dmg: r3(dmg[it.id] || 0), dmgV: r2((dmg[it.id] || 0) * num(it.cost)) });
  }
  const adjs = docsOf('adj', d => live(d) && d.date >= F.from && d.date <= to && (!br || d.branch === br));
  const adjV = d => r2(sum(d.lines, l => num(l.qty) * num(l.cost ?? (item(l.itemId) || {}).cost)));
  const G = R.G, gv = p => r2(sum(Object.entries(G).filter(([k]) => k.startsWith(p)), ([, v]) => v));
  return {
    rows, vCost: r2(vCost), vPrice: r2(vPrice), vPriceCost: r2(vPriceCost), noPrice, noCost,
    short: r2(gv(L('invShort'))), gain: r2(-gv(L('invGain'))), damageExp: r2(gv(L('invDamage'))), lost: r2(gv(L('invLost'))),
    adjIn: r2(sum(adjs, d => Math.max(0, adjV(d)))), adjOut: r2(sum(adjs, d => Math.min(0, adjV(d)))), adjN: adjs.length,
    counts: (S.counts || []).filter(c => (c.date || '') >= F.from && (c.date || '') <= to && (!br || c.branch === br))
  };
}

/* ---------- التحليل الزمني ---------- */
const PF_GRAN = { d: 'يومي', w: 'أسبوعي', m: 'شهري', q: 'ربع سنوي', h: 'نصف سنوي', y: 'سنوي' };
function pfBucket(date, g) {
  const y = date.slice(0, 4), m = +date.slice(5, 7);
  if (g === 'd') return date;
  if (g === 'w') { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() - d.getDay()); return d.toISOString().slice(0, 10); }
  if (g === 'm') return date.slice(0, 7);
  if (g === 'q') return y + '-Q' + Math.ceil(m / 3);
  if (g === 'h') return y + '-H' + (m <= 6 ? 1 : 2);
  return y;
}
function pfSeries(F, g) {
  const keys = []; let d = F.from, guard2 = 0;
  while (d <= F.to && guard2++ < 4000) { const k = pfBucket(d, g); if (keys[keys.length - 1] !== k) keys.push(k); d = addDays(d, 1); }
  const ranges = {}; d = F.from; while (d <= F.to) { const k = pfBucket(d, g); const r = ranges[k] = ranges[k] || { from: d, to: d }; r.to = d; d = addDays(d, 1); if (Object.keys(ranges).length > 400) break; }
  return keys.slice(0, 400).map(k => { const r = ranges[k]; const R = pfRun({ ...F, from: r.from, to: r.to }); return { k, from: r.from, to: r.to, net: R.P.net, gp: R.P.gp, np: R.P.np, exp: r2(R.P.opex + R.P.otherExp), gpm: R.P.gpm, npm: R.P.npm }; });
}

/* ---------- نقطة التعادل ---------- */
function pfBreakEven(P) {
  let fixed = 0, variable = r2(P.cogs + P.direct);
  for (const c of PF_CATS) { if (c.g === 'direct' || c.k === 'zakat') continue; const v = num(P.cats[c.k]); if (pfIsFixed(c.k)) fixed += v; else variable += v; }
  fixed = r2(fixed); variable = r2(variable);
  const cm = r2(P.net - variable), cmr = P.net ? cm / P.net : 0, be = cmr > 0 ? r2(fixed / cmr) : null;
  return { fixed, variable, cm, cmr: r2(cmr * 100), be, actual: P.net, gap: be == null ? null : r2(P.net - be), safety: be && P.net ? r2((P.net - be) / P.net * 100) : null };
}

/* ---------- المراجعة والمطابقة المحاسبية ---------- */
function pfRecon(F, R) {
  const G = R.G, U = R.U, mat = pfNum('mat', 1), out = [];
  const gsum = f => r2(sum(Object.entries(G).filter(([k]) => f(k)), ([, v]) => v));
  const add = (k, t, a, b, note, href) => { const diff = r2(a - b); out.push({ k, t, a: r2(a), b: r2(b), diff, st: Math.abs(diff) <= mat ? 'ok' : 'bad', note, href }); };
  const invL = U.filter(l => l.k === 'inv'), retL = U.filter(l => l.k === 'ret');
  add('sales', 'المبيعات (بيانات البيع) ↔ حسابات الإيرادات 41/42', sum(invL, 'net'), -gsum(k => /^4[12]/.test(k)), 'الفرق يعني قيد يدوي على حساب إيراد أو بيان بيع بدون قيد', '#/reports?r=acc-tb');
  const dns = docsOf('dn', d => live(d) && d.date >= F.from && d.date <= F.to && (!F.b || d.branch === F.b));
  const docCogs = r2(sum(invL.filter(l => !(l.d.lines[l.line] || {}).src), 'cost') + sum(dns, d => cogsOf(d)) + sum(retL, 'cost'));
  let pdGL = 0; for (const j of S.journals) { if (j.date < F.from || j.date > F.to || !['bill', 'pret'].includes(j.refType)) continue; for (const l of j.lines) if (l.acc === L('priceDiff') && (!F.b || (l.branch || j.branch) === F.b)) pdGL += l.dr - l.cr; }
  add('cogs', 'تكلفة المبيعات (المستندات + فروقات أسعار الشراء) ↔ حسابات التكلفة 51/53', r2(docCogs + pdGL), gsum(k => pfKind(k) === 'cogs'), 'سندات التسليم تُقيد تكلفتها بتاريخ التسليم؛ الفرق غير ذلك = قيد يدوي أو إعادة تقييم', '#/reports?r=acc-tb');
  add('ret', 'المرتجعات (المستندات) ↔ حساب مردودات المبيعات', sum(retL, 'ret'), gsum(k => k === L('salesRet')), '', '#/list/sret');
  const docVat = r2(sum(docsOf('inv', d => live(d) && d.date >= F.from && d.date <= F.to && (!F.b || d.branch === F.b)), d => docTotals(d).vat) - sum(docsOf('sret', d => live(d) && d.date >= F.from && d.date <= F.to && (!F.b || d.branch === F.b)), d => docTotals(d).vat));
  let glVatOut = 0; for (const j of S.journals) { if (j.date < F.from || j.date > F.to || !['inv', 'sret'].includes(j.refType)) continue; for (const l of j.lines) if (l.acc === L('vatOut') && (!F.b || (l.branch || j.branch) === F.b)) glVatOut += l.cr - l.dr; }
  add('vat', 'ضريبة المخرجات (بيانات البيع − المرتجعات) ↔ حساب ضريبة المخرجات', docVat, r2(glVatOut), 'الإيرادات في التقرير صافية من الضريبة', '#/reports?r=acc-ledger&account=' + L('vatOut'));
  // المصروفات: كل مصروف في الأستاذ لازم يكون له مستند مصدر ومصنّف
  let expDoc = 0, expAll = 0, orphan = 0;
  for (const j of S.journals) { if (j.date < F.from || j.date > F.to || j.refType === 'yclose') continue; for (const l of j.lines) { if (F.b && (l.branch || j.branch) !== F.b) continue; if (pfKind(l.acc) !== 'exp') continue; const v = l.dr - l.cr; expAll += v; if (j.refId || j.manual || j.refType) expDoc += v; else orphan++; } }
  add('exp', 'المصروفات في التقرير ↔ دفتر الأستاذ (حسابات 52/6/7)', r2(R.PL.direct + R.PL.opex + R.PL.otherExp + R.PL.zakatGL), r2(expAll), orphan ? orphan + ' سطر مصروف بدون مستند مصدر' : 'كل سطر مصروف مربوط بمستند', '#/journals');
  // المخزون: قيمة الحركات ↔ حساب مراقبة المخزون حتى نهاية الفترة
  let mv = 0; for (const m of S.moves) if (m.date <= F.to && (!F.b || m.branch === F.b)) mv += m.qty * num(m.cost) + num(m.val);
  const glInv = r2(sum(invAccs(), a => accBalance(a, { to: F.to, branch: F.b })));
  add('inv', 'قيمة المخزون (الحركات) ↔ حسابات مراقبة المخزون 114', r2(mv), glInv, 'بضاعة في الطريق بين الفروع: ' + money(accBalance(L('transit'), { to: F.to, branch: F.b })), '#/reports?r=acc-tb');
  // الربح: صافي الربح في التقرير ↔ صافي نتيجة الأستاذ
  const glNet = r2(-sum(Object.entries(G).filter(([k]) => { const a = acc(k); return a && (a.type === 'R' || a.type === 'X'); }), ([, v]) => v));
  add('np', 'صافي الربح قبل الزكاة التقديرية ↔ نتيجة دفتر الأستاذ', r2(R.PL.np + R.PL.zakatEst), glNet, 'يطابق قائمة الدخل في المحاسبة', '#/reports?r=acc-is');
  const tb = checkBalanced(); out.push({ k: 'tb', t: 'توازن ميزان المراجعة والميزانية', a: tb.d, b: tb.c, diff: r2(tb.d - tb.c), st: tb.tbOk && tb.bsOk ? 'ok' : 'bad', note: tb.bsOk ? 'متوازن' : 'الميزانية غير متوازنة', href: '#/reports?r=acc-tb' });
  // بيانات ناقصة
  const issues = [];
  const zc = invL.filter(l => l.zeroCost); if (zc.length) issues.push({ st: 'bad', t: zc.length + ' سطر مبيعات بدون تكلفة (التكلفة صفر) — مجمل الربح مبالغ فيه', list: [...new Set(zc.map(l => l.code + ' ' + l.name))].slice(0, 30), href: '#/missing' });
  const bel = invL.filter(l => l.below); if (bel.length) issues.push({ st: 'warn', t: bel.length + ' سطر بيع بأقل من التكلفة', list: bel.slice(0, 30).map(l => l.no + ' · ' + l.code + ' ' + l.name) });
  const noSel = [...new Set(invL.filter(l => !l.emps.length).map(l => l.no))]; if (noSel.length) issues.push({ st: 'warn', t: noSel.length + ' بيان بيع بدون بائع مربوط بموظف — لا تظهر في ربحية الموظفين', list: noSel.slice(0, 30) });
  const noJe = S.docs.filter(d => ['inv', 'sret', 'bill', 'pv', 'rv', 'grn'].includes(d.type) && d.status === 'posted' && d.date >= F.from && d.date <= F.to && !(d.jeIds || []).length); if (noJe.length) issues.push({ st: 'bad', t: noJe.length + ' مستند مرحّل بدون قيد محاسبي', list: noJe.slice(0, 30).map(d => d.no) });
  const openDn = dns.filter(d => d.lines.some((l, i) => consumed(d.id, i, ['inv']) + 0.0001 < num(l.qty))); if (openDn.length) issues.push({ st: 'warn', t: openDn.length + ' سند تسليم لم يُفوتر بالكامل — تكلفته في الأستاذ بدون إيراد', list: openDn.slice(0, 30).map(d => d.no) });
  const stockNoCost = S.items.filter(it => isStock(it) && it.active !== false && !num(it.cost) && stockQty(it.id) > 0); if (stockNoCost.length) issues.push({ st: 'warn', t: stockNoCost.length + ' صنف بالمخزون بدون تكلفة — قيمة المخزون ناقصة', list: stockNoCost.slice(0, 30).map(i => i.code + ' ' + i.name), href: '#/missing' });
  const unmapped = R.PL.accs.filter(a => a.cat === 'other' && a.g === 'op'); if (unmapped.length) issues.push({ st: 'warn', t: unmapped.length + ' حساب مصروف غير مصنّف — ظهر تحت «مصروفات أخرى»', list: unmapped.map(a => a.acc + ' ' + accName(a.acc)) });
  if (R.PL.zakatEst) issues.push({ st: 'warn', t: 'الزكاة محسوبة تقديرياً بنسبة ' + pfNum('zakatPct', 0) + '% من الربح قبل الزكاة — لا يوجد قيد زكاة في الأستاذ', list: [] });
  const material = out.some(x => x.st === 'bad') || issues.some(i => i.st === 'bad');
  return { checks: out, issues, final: !material };
}
