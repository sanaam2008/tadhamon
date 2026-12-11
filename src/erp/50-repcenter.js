/* =====================================================================
   مركز التقارير والتحليلات الشامل — إطار موحّد فوق كل التقارير:
   صلاحيات الأقسام · فترات جاهزة · مقارنة بالفترة السابقة/العام الماضي ·
   فرز بالعناوين · روابط تفصيلية · فلاتر موحّدة · إعدادات محفوظة ·
   آخر تحديث للبيانات · الصفحة الرئيسية بالمؤشرات · التقارير المجدولة
   ===================================================================== */

/* ---------- صلاحيات أقسام التقارير ---------- */
const RP_PERMS = {
  rp_sales: ['تقارير المبيعات ونقطة البيع والعملاء المحتملين', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager']],
  rp_price: ['تقارير التسعير والعروض', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager']],
  rp_pur: ['تقارير المشتريات', ['owner', 'gm', 'accountant', 'branch_manager', 'storekeeper']],
  rp_inv: ['تقارير المخزون والجرد وخروج البضاعة', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager', 'storekeeper']],
  rp_fin: ['التقارير المحاسبية والمالية والسيولة', ['owner', 'gm', 'accountant']],
  rp_hr: ['تقارير الموارد البشرية والرواتب', ['owner', 'gm', 'accountant', 'hr']],
  rp_proj: ['تقارير المشاريع والتركيب', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager']],
  rp_comm: ['تقارير العمولات والحوافز', ['owner', 'gm', 'accountant', 'hr', 'branch_manager', 'sales_manager']],
  rp_forms: ['تقارير النماذج', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager', 'storekeeper', 'hr']],
  rp_gm: ['تقارير لوحة المدير العام', ['owner', 'gm', 'accountant']],
  rp_own: ['تقاريري الشخصية (مبيعاتي وعملائي فقط)', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager', 'seller', 'cashier']],
  rp_sched: ['جدولة التقارير الدورية', ['owner', 'gm', 'accountant']]
};
Object.assign(XPERMS, RP_PERMS);
const RP_OWN_CAT = 'تقاريري';
const RP_CATPERM = {
  'المبيعات': 'rp_sales', 'نقطة البيع': 'rp_sales', 'العملاء المحتملون': 'rp_sales', 'التسعير والعروض': 'rp_price',
  'المشتريات': 'rp_pur', 'المخزون': 'rp_inv', 'الجرد والرقابة': 'rp_inv', 'خروج البضاعة': 'rp_inv',
  'المحاسبة': 'rp_fin', 'التحليل المالي والسيولة': 'rp_fin', 'الموارد البشرية': 'rp_hr', 'المشاريع والتركيب': 'rp_proj',
  'العمولات والحوافز': 'rp_comm', 'النماذج': 'rp_forms', 'لوحة المدير العام': 'rp_gm'
};
const rpPermOf = r => r.perm || RP_CATPERM[r.cat] || 'rp_fin';
/** هل يحق للمستخدم الحالي فتح التقرير؟ تقارير «تقاريري» تقتصر على بيانات المستخدم نفسه */
function rpAllowed(r) {
  const u = me(); if (!u) return false;
  if (r.own) return canX('rp_own');
  if (!can('reports')) return false;
  if (r.cost && !canCost()) return false;
  return canX(rpPermOf(r));
}
/** دخول مركز التقارير: وحدة التقارير، أو تقاريري الشخصية فقط */
const rpCanEnter = () => can('reports') || canX('rp_own');

/* ---------- عدّاد استخدام سطور المبيعات/المشتريات (لإظهار الفلاتر الموحّدة المناسبة) ---------- */
const rpLH = k => { const o = window.RP_LH || (window.RP_LH = {}); o[k] = 1; };
/** فلتر موحّد على مستوى المستند والسطر: العميل/المورد/البائع/الصنف/المجموعة */
function rpDocOk(F, d, kind) {
  if (kind === 's') { if (F.customer && d.partner !== F.customer) return false; if (F.seller) { const s = d.seller || ((d.srcId && S.docs.find(x => x.id === d.srcId)) || {}).seller; if (s !== F.seller && d.coSeller !== F.seller) return false; } }
  if (kind === 'b' && F.supplier && d.partner !== F.supplier) return false;
  return true;
}
const rpLineOk = (F, l, it) => (!F.item || l.itemId === F.item) && (!F.dept || it.dept === F.dept);

/* ---------- التواريخ ---------- */
const rpDim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const rp2 = n => String(n).padStart(2, '0');
/** إزاحة تاريخ بعدد أشهر مع حفظ «آخر الشهر» */
function rpShiftM(s, k) {
  let y = +s.slice(0, 4), m = +s.slice(5, 7) - 1 + k; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12 + 1;
  const d = +s.slice(8, 10), last = d === rpDim(+s.slice(0, 4), +s.slice(5, 7));
  return y + '-' + rp2(m) + '-' + rp2(last ? rpDim(y, m) : Math.min(d, rpDim(y, m)));
}
/** فترة المقارنة: السابقة (بنفس عدد الأشهر إن بدأت أول الشهر، وإلا بنفس عدد الأيام) أو نفس الفترة من العام الماضي */
function rpCmpRange(F, mode) {
  if (!F.from || !F.to || F.from > F.to) return null;
  if (mode === 'yoy') return { from: fcYB(F.from), to: fcYB(F.to) };
  if (F.from.slice(8) === '01') {
    const n = (+F.to.slice(0, 4) * 12 + +F.to.slice(5, 7)) - (+F.from.slice(0, 4) * 12 + +F.from.slice(5, 7)) + 1;
    return { from: rpShiftM(F.from, -n), to: rpShiftM(F.to, -n) };
  }
  const days = daysBetween(F.from, F.to), to = addDays(F.from, -1);
  return { from: addDays(to, -days), to };
}
/** الفترات الجاهزة: اليوم/الأسبوع/الشهر/الربع/النصف/السنة + الشهر والسنة الماضيين */
const RP_PRESETS = [['d', 'اليوم'], ['w', 'هذا الأسبوع'], ['m', 'هذا الشهر'], ['pm', 'الشهر الماضي'], ['q', 'هذا الربع'], ['h', 'هذا النصف'], ['y', 'هذه السنة'], ['py', 'السنة الماضية']];
function rpPreset(p, t = today()) {
  if (p === 'pm') { const s = rpShiftM(monthOf(t) + '-01', -1); return { from: s, to: addDays(monthOf(t) + '-01', -1) }; }
  if (p === 'py') { const y = +t.slice(0, 4) - 1; return { from: y + '-01-01', to: y + '-12-31' }; }
  return { from: fcUnitStart(p, t, 'g'), to: t };
}
const rpPresetOf = F => (RP_PRESETS.find(([p]) => { const r = rpPreset(p); return r.from === F.from && r.to === F.to; }) || [''])[0];

/* ---------- آخر تحديث للبيانات ---------- */
function rpLastUpdate() {
  let m = '';
  for (const c of [S.journals, S.moves, S.docs]) for (let i = c.length - 1, n = 0; i >= 0 && n < 400; i--, n++) { const a = c[i].at || c[i].updatedAt || ''; if (a > m) m = a; }
  if (!m) return '—';
  const d = new Date(m); return isNaN(d) ? m.slice(0, 16).replace('T', ' ') : isoDate(d) + ' ' + rp2(d.getHours()) + ':' + rp2(d.getMinutes());
}

/* ---------- المقارنة العامة لأي تقرير بفترة ---------- */
const RP_NUMF = ['money', 'num', 'pct', 'qty'];
const rpIsNum = c => RP_NUMF.includes(c.f);
const rpVal = (c, r) => typeof c.v === 'function' ? c.v(r) : r[c.k];
const rpComparable = (rep, F) => !rep.asOf && !rep.f.includes('month') && !rep.f.includes('year') && !!F.from && !!F.to;
/**
 * يشغّل التقرير على فترة المقارنة ويضيف:
 * 1) ملخص الإجماليات (الحالية/السابقة/الفرق/%) لكل عمود مالي له إجمالي
 * 2) أعمدة السابقة/الفرق/التغير لعمود مختار — فقط حين يكون مفتاح الصف (اسم/صنف/عميل…) فريداً ومشتركاً بين الفترتين
 */
function rpCompare(rep, F, out, mode, ck) {
  if (!mode || !rpComparable(rep, F) || !out || !out.cols) return null;
  const R2 = rpCmpRange(F, mode); if (!R2) return null;
  let o2; try { o2 = rep.run({ ...F, ...R2 }); addSizeCol(o2); } catch (e) { console.warn(e); return null; }
  const label = mode === 'yoy' ? 'نفس الفترة من العام الماضي' : 'الفترة السابقة';
  const res = { mode, label, from: R2.from, to: R2.to, sum: [], rowLevel: false };
  const tot = (o, c) => o.total && o.total[c.k] != null ? num(o.total[c.k]) : r2(sum(o.rows || [], r => num(rpVal(c, r))));
  const mcols = out.cols.filter(c => c.f === 'money' || c.f === 'num');
  for (const c of mcols) {
    if (out.total ? out.total[c.k] == null : c.f !== 'money') continue;
    const a = tot(out, c), b = tot(o2, c), ch = fcChg(a, b);
    res.sum.push({ t: c.t, f: c.f, cur: a, prev: b, d: ch.d, p: ch.p, tag: ch.tag });
  }
  // مستوى الصفوف
  const keyc = out.cols.find(c => !rpIsNum(c) && c.k !== 'psize' && c.f !== 'html');
  const vc = out.cols.find(c => c.k === ck && (c.f === 'money' || c.f === 'num')) || [...mcols].reverse().find(c => c.f === 'money' && (!out.total || out.total[c.k] != null)) || mcols[mcols.length - 1];
  res.col = vc ? vc.t : '';
  if (keyc && vc && out.rows.length && out.rows.length <= 5000) {
    const kv = r => String(rpVal(keyc, r) ?? '').trim();
    const k1 = out.rows.map(kv), k2 = (o2.rows || []).map(kv);
    const uniq = a => new Set(a).size === a.length;
    const isDate = k1.every(k => /^\d{4}-\d\d-\d\d/.test(k));
    const m2 = new Map(); (o2.rows || []).forEach((r, i) => m2.set(k2[i], r));
    const overlap = k1.filter(k => k && m2.has(k)).length;
    if (!isDate && uniq(k1) && uniq(k2) && overlap > 0) {
      res.rowLevel = true;
      out.rows.forEach((r, i) => { const p = m2.get(k1[i]), a = num(rpVal(vc, r)), b = p ? num(rpVal(vc, p)) : 0, ch = fcChg(a, b); r.__pv = b; r.__df = ch.d; r.__pc = ch.p; r.__tg = ch.tag; });
      const seen = new Set(k1);
      for (const [k, p] of m2) if (k && !seen.has(k)) { const b = num(rpVal(vc, p)); out.rows.push({ [keyc.k]: rpVal(keyc, p), __pv: b, __df: r2(-b), __pc: b ? -100 : null, __tg: '—', __gone: 1 }); }
      const ins = out.cols.indexOf(vc) + 1;
      out.cols.splice(ins, 0,
        { k: '__pv', t: 'السابقة: ' + vc.t, f: vc.f },
        { k: '__df', t: 'الفرق', f: vc.f },
        { k: '__pc', t: 'التغير %', f: 'html', cls: 'n', v: r => r.__pc == null ? esc(r.__tg || '—') : `<span class="${r.__pc > 0 ? 'fc-up' : r.__pc < 0 ? 'fc-down' : 'fc-neu'}">${r.__pc > 0 ? '▲' : r.__pc < 0 ? '▼' : ''} ${esc(pct(Math.abs(r.__pc)))}</span>` });
      if (out.total) { out.total.__pv = r2(sum(out.rows, '__pv')); out.total.__df = r2(sum(out.rows, '__df')); }
    }
  }
  return res;
}
function rpCmpHtml(C0) {
  if (!C0) return '';
  const f = (v, t) => t === 'num' ? fmt(v) : money(v);
  const rows = C0.sum.map(s => `<tr><td>${esc(s.t)}</td><td class="n">${f(s.cur, s.f)}</td><td class="n">${f(s.prev, s.f)}</td><td class="n">${f(s.d, s.f)}</td><td class="n"><span class="${s.d > 0 ? 'fc-up' : s.d < 0 ? 'fc-down' : 'fc-neu'}">${s.p == null ? esc(s.tag) : (s.p > 0 ? '▲ ' : s.p < 0 ? '▼ ' : '') + pct(Math.abs(s.p))}</span></td></tr>`).join('');
  return `<div class="rp-cmp"><h4>مقارنة الإجماليات مع ${esc(C0.label)} <small class="muted">(${esc(C0.from)} ← ${esc(C0.to)})</small></h4>
    ${rows ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>البند</th><th class="n">الحالية</th><th class="n">${esc(C0.label)}</th><th class="n">الفرق</th><th class="n">التغير %</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted small">لا توجد أعمدة مالية بإجمالي للمقارنة.</p>'}
    ${C0.rowLevel ? `<p class="muted small">أُضيفت أعمدة «السابقة / الفرق / التغير %» للعمود «${esc(C0.col)}» لكل صف. التغير % = (الحالية − السابقة) ÷ |السابقة| × 100.</p>` : '<p class="muted small">صفوف هذا التقرير مستندات أو تواريخ لا تتكرر بين الفترتين، فالمقارنة على مستوى الإجماليات فقط.</p>'}</div>`;
}

/* ---------- الفرز بالعناوين (قبل الرسم حتى تطابق الطباعة العرض) ---------- */
function rpSort(out, sk, sd) {
  if (!sk || !out || !out.rows) return;
  const c = out.cols.find(x => x.k === sk); if (!c) return;
  const raw = r => c.k === '__pc' ? r.__pc : rpVal(c, r);
  const numeric = rpIsNum(c) || c.k === '__pc' || out.rows.every(r => { const v = raw(r); return v == null || v === '' || typeof v === 'number'; });
  const dir = sd === 'a' ? 1 : -1;
  out.rows = out.rows.map((r, i) => [r, i]).sort((A, B) => {
    const a = raw(A[0]), b = raw(B[0]);
    const x = numeric ? (num(a) || 0) - (num(b) || 0) : String(a ?? '').localeCompare(String(b ?? ''), 'ar', { numeric: true });
    return x * dir || A[1] - B[1];
  }).map(x => x[0]);
}
function rpBindSort(root, out, q) {
  const tbl = $$('.report-paper table.tbl', root).find(t => !t.closest('.rp-cmp')); if (!tbl) return;
  $$('thead th', tbl).forEach((th, i) => {
    const c = out.cols[i]; if (!c) return;
    th.classList.add('rp-sortable'); th.title = 'اضغط للفرز';
    if (q.get('sk') === c.k) th.insertAdjacentHTML('beforeend', q.get('sd') === 'a' ? ' ▲' : ' ▼');
    th.onclick = () => { const p = new URLSearchParams(q); const same = p.get('sk') === c.k; p.set('sk', c.k); p.set('sd', same && p.get('sd') !== 'a' ? 'a' : 'd'); goQuiet('#/reports?' + p); };
  });
}

/* ---------- الروابط التفصيلية (Drill-down) ---------- */
let RP_IDX = null;
function rpIndex() {
  const k = S.docs.length + '|' + S.customers.length + '|' + S.suppliers.length;
  if (RP_IDX && RP_IDX.k === k) return RP_IDX;
  const docs = new Map(), cn = new Map(), sn = new Map();
  for (const d of S.docs) if (d.no && !docs.has(d.no)) docs.set(d.no, d);
  for (const c of S.customers) if (c.name) cn.set(c.name.trim(), cn.has(c.name.trim()) ? null : c.id);
  for (const s of S.suppliers) if (s.name) sn.set(s.name.trim(), sn.has(s.name.trim()) ? null : s.id);
  return (RP_IDX = { k, docs, cn, sn });
}
/** يحدد رابط الخلية من قيمتها الخام: مستند ← المستند، عميل/مورد ← كشف الحساب، حساب ← دفتر الأستاذ، صنف ← كرت الصنف */
function rpLinkOf(c, v, I) {
  if (v == null || v === '' || typeof v === 'number') return '';
  const s = String(v).trim(); if (!s || s.length > 120) return '';
  const t = c.t || '';
  if (/^(no|docNo|ref|refNo|doc|inv|bill)$/.test(c.k) || /المستند|بيان البيع|الرقم|السند|المرتجع|الأمر/.test(t)) { const d = I.docs.get(s); if (d) return '#/doc/' + d.type + '/' + d.id; }
  if (/العميل/.test(t) || /^(c|cust|customer|partner)$/.test(c.k)) { const id = cust(s) ? s : I.cn.get(s); if (id && rpAllowed({ cat: 'المحاسبة' })) return '#/reports?r=acc-cust-stmt&customer=' + id; }
  if (/المورد/.test(t) || /^(s|supp|supplier)$/.test(c.k)) { const id = supp(s) ? s : I.sn.get(s); if (id && rpAllowed({ cat: 'المحاسبة' })) return '#/reports?r=acc-supp-stmt&supplier=' + id; }
  if (/^\d{4,10}$/.test(s) && /الحساب|الرمز|رقم الحساب/.test(t) || c.k === 'acc' || c.k === 'account') { const code = s.split(/[\s-]/)[0]; if (acc(code) && rpAllowed({ cat: 'المحاسبة' })) return '#/reports?r=acc-ledger&account=' + code; }
  if (/الصنف|الكود|رمز الصنف/.test(t) || /^(code|item|itemId|name|label)$/.test(c.k)) {
    const it = c.k === 'itemId' ? item(s) : (itemByCode(s) || itemByCode(s.split(/\s+/)[0]));
    if (it && rpAllowed({ cat: 'المخزون' })) return '#/reports?r=i-card&item=' + it.id;
  }
  return '';
}
function rpDrill(root, out) {
  const tbl = $$('.report-paper table.tbl', root).find(t => !t.closest('.rp-cmp')); if (!tbl) return;
  const I = rpIndex(), trs = $$('tbody tr', tbl).slice(0, 3000);
  const cand = out.cols.map((c, j) => ({ c, j })).filter(({ c }) => !rpIsNum(c) && c.f !== 'html' && !/^__/.test(c.k));
  for (const { c, j } of cand) {
    let hits = 0;
    trs.forEach((tr, i) => {
      const r = out.rows[i]; if (!r || r.__gone) return;
      const href = rpLinkOf(c, rpVal(c, r), I); if (!href) return;
      const td = tr.children[j]; if (!td || td.querySelector('a')) return;
      td.innerHTML = `<a class="rp-dl" href="${href}">${td.innerHTML}</a>`; hits++;
    });
    if (hits) { const th = $$('thead th', tbl)[j]; if (th) th.classList.add('rp-has-dl'); }
  }
}

/* ---------- الفلاتر الموحّدة الإضافية ---------- */
function rpExtraFilters(rep, F) {
  const lh = window.RP_LH || {}, has = k => rep.f.includes(k), x = [];
  if (!lh.s && !lh.b) return '';
  if (lh.s && !has('customer')) x.push(fld('العميل', `<select name="customer">${opt('', 'الكل', F.customer)}${custOptions(F.customer)}</select>`));
  if (lh.b && !has('supplier')) x.push(fld('المورد', `<select name="supplier">${opt('', 'الكل', F.supplier)}${suppOptions(F.supplier)}</select>`));
  if (lh.s && !rep.own) x.push(fld('البائع / الموظف', `<select name="seller">${opt('', 'الكل', F.seller)}${S.users.filter(u => u.active !== false || u.id === F.seller).map(u => opt(u.id, u.name, F.seller)).join('')}</select>`));
  if (!has('item')) x.push(fld('الصنف', `<input id="r-itq" type="search" placeholder="رقم أو اسم الصنف" value="${esc(item(F.item) ? item(F.item).code + ' ' + item(F.item).name : '')}"><input type="hidden" name="item" value="${esc(F.item)}">`));
  if (!has('dept')) x.push(fld('المجموعة', `<select name="dept">${opt('', 'الكل', F.dept)}${DEPTS.map(d => opt(d, d, F.dept)).join('')}</select>`));
  const on = ['customer', 'supplier', 'seller', 'item', 'dept'].some(k => !has(k) && F[k]);
  return `<details class="rp-more" ${on ? 'open' : ''}><summary>فلاتر إضافية (العميل · المورد · البائع · الصنف · المجموعة)${on ? ' <b class="badge warn">مفعّلة</b>' : ''}</summary><div class="form-grid">${x.join('')}</div></details>`;
}
/** أدوات الفترة والمقارنة فوق النموذج */
function rpPeriodBar(rep, F, q) {
  if (rep.asOf || rep.f.includes('month') || rep.f.includes('year')) return '';
  const cur = rpPresetOf(F), cmp = q.get('cmp') || '';
  const money0 = REPORTS.length && rpComparable(rep, F);
  return `<div class="rp-pbar"><span class="muted small">الفترة:</span>${RP_PRESETS.map(([p, t]) => `<button type="button" class="chip ${cur === p ? 'on' : ''}" data-rp="${p}">${t}</button>`).join('')}
    ${money0 ? `<label class="rp-cmpsel"><span class="muted small">المقارنة:</span><select id="r-cmp">${opt('', 'بدون', cmp)}${opt('prev', 'الفترة السابقة', cmp)}${opt('yoy', 'نفس الفترة من العام الماضي', cmp)}</select></label>` : ''}</div>`;
}

/* ---------- الإعدادات المحفوظة (لكل مستخدم) ---------- */
const rpFavs = () => { const u = me(); return (u && Array.isArray(u.repFavs)) ? u.repFavs : []; };
async function rpSaveFav(rep) {
  const u = me(); if (!u) return;
  const name = await promptBox('حفظ إعداد التقرير', 'اسم الإعداد (يظهر في «تقاريري المحفوظة»)', rep.t); if (!name) return;
  const p = new URLSearchParams(CUR.q); p.delete('sk'); p.delete('sd');
  u.repFavs = [...rpFavs().filter(f => f.name !== name), { id: uid(), r: rep.id, q: p.toString(), name: String(name).slice(0, 80), at: today() }].slice(-40);
  logAct('حفظ إعداد تقرير', name + ' · ' + rep.t, rep.id); commit(); toast('حُفظ الإعداد ✓');
}
function rpDelFav(id) { const u = me(); if (!u) return; u.repFavs = rpFavs().filter(f => f.id !== id); commit(); }

/* ---------- التقارير المجدولة (تنبيه داخل النظام) ---------- */
const RP_FREQ = { d: 'يومي', w: 'أسبوعي', m: 'شهري' };
const rpScheds = () => Array.isArray(S.settings.repSched) ? S.settings.repSched : [];
const rpSchedKey = (f, t = today()) => f === 'd' ? t : f === 'w' ? fcUnitStart('w', t, 'g') : monthOf(t);
/** فترة التقرير المجدول: اليومي = أمس، الأسبوعي = الأسبوع الماضي، الشهري = الشهر الماضي (فترة مكتملة) */
function rpSchedRange(f, t = today()) {
  if (f === 'd') { const y = addDays(t, -1); return { from: y, to: y }; }
  if (f === 'w') { const s = fcUnitStart('w', t, 'g'); return { from: addDays(s, -7), to: addDays(s, -1) }; }
  return rpPreset('pm', t);
}
const rpSchedFor = (s, u = me()) => !!u && (s.users || []).includes(u.id) || (s.roles || []).includes(u && u.role);
function rpSchedLink(s) {
  const p = new URLSearchParams(s.q || ''); p.set('r', s.r);
  if (s.auto !== false) { const R0 = rpSchedRange(s.freq); p.set('from', R0.from); p.set('to', R0.to); }
  return '#/reports?' + p;
}
/** الجداول المستحقة للمستخدم الحالي ولم يطّلع عليها في دورتها الحالية */
function rpSchedDue() {
  const u = me(); if (!u) return [];
  const seen = u.repSeen || {};
  return rpScheds().filter(s => s.active !== false && rpSchedFor(s, u) && seen[s.id] !== rpSchedKey(s.freq)).filter(s => { const r = REPORTS.find(x => x.id === s.r); return r && rpAllowed(r); });
}
function rpSchedSeen(id) { const u = me(); if (!u) return; const s = rpScheds().find(x => x.id === id); if (!s) return; u.repSeen = { ...(u.repSeen || {}), [id]: rpSchedKey(s.freq) }; commit(); }
async function rpSchedAdd(rep) {
  if (!canX('rp_sched')) return toast('تحتاج صلاحية «جدولة التقارير الدورية»');
  const roles = Object.keys(ROLES || {}).filter(r => r !== 'owner');
  const html = `<form class="form-grid" id="rs-f">${fld('اسم الجدولة', `<input name="name" value="${esc(rep.t)}" required>`)}${fld('التكرار', `<select name="freq">${Object.entries(RP_FREQ).map(([k, t]) => opt(k, t, 'm')).join('')}</select>`)}
    ${fld('الفترة', `<select name="auto">${opt('1', 'تلقائية: الفترة المكتملة السابقة (أمس/الأسبوع/الشهر الماضي)', '1')}${opt('0', 'نفس فلاتر العرض الحالي كما هي', '1')}</select>`)}
    <div class="fld wide"><span>يُرسل التنبيه إلى الأدوار</span><div class="chk-grid">${['owner', ...roles].map(r => `<label class="chk"><input type="checkbox" name="role_${r}" ${['owner', 'gm'].includes(r) ? 'checked' : ''}> ${esc((ROLES && ROLES[r]) || r)}</label>`).join('')}</div></div></form>
    <p class="muted small">يظهر تنبيه داخل النظام (الرئيسية ومركز التقارير) لكل مستخدم من الأدوار المختارة عند حلول الدورة، ولا يرى التقرير إلا من يملك صلاحية قسمه. لا يوجد إرسال بريد إلكتروني.</p>`;
  if (typeof modal !== 'function') return;
  modal('جدولة «' + rep.t + '»', html, { actions: [{ label: 'حفظ الجدولة', cls: 'primary', onClick: () => {
    const f = readForm($('#rs-f')); const rs = Object.keys(f).filter(k => k.startsWith('role_') && f[k]).map(k => k.slice(5));
    if (!rs.length) { toast('اختر دوراً واحداً على الأقل'); return false; }
    const p = new URLSearchParams(CUR.q); ['r', 'sk', 'sd'].forEach(k => p.delete(k)); if (f.auto === '1') { p.delete('from'); p.delete('to'); }
    S.settings.repSched = [...rpScheds(), { id: uid(), r: rep.id, q: p.toString(), name: String(f.name || rep.t).slice(0, 80), freq: RP_FREQ[f.freq] ? f.freq : 'm', auto: f.auto === '1', roles: rs, users: [], by: me().id, at: today(), active: true }];
    logAct('جدولة تقرير', f.name + ' · ' + RP_FREQ[f.freq], rep.id); commit(); toast('تمت الجدولة ✓');
  } }, { label: 'إلغاء' }] });
}
function rpSchedDel(id) { if (!canX('rp_sched')) return; S.settings.repSched = rpScheds().filter(s => s.id !== id); logAct('حذف جدولة تقرير', id, id); commit(); }
function rpSchedToggle(id) { if (!canX('rp_sched')) return; S.settings.repSched = rpScheds().map(s => s.id === id ? { ...s, active: s.active === false } : s); commit(); }
/** بطاقة التقارير المستحقة (تُحقن أعلى الرئيسية ومركز التقارير) */
function rpSchedBanner(target) {
  const due = rpSchedDue(); if (!due.length) return '';
  const h = `<div class="card rp-due"><h3>📬 تقارير مجدولة مستحقة (${due.length})</h3><div class="rp-due-l">${due.map(s => `<div class="rp-due-i"><a href="${esc(rpSchedLink(s))}" data-seen="${s.id}">📄 ${esc(s.name)}</a><span class="badge info">${esc(RP_FREQ[s.freq] || '')}</span><button class="btn sm" data-seen="${s.id}" data-only="1">تم الاطلاع</button></div>`).join('')}</div></div>`;
  if (target) { target.insertAdjacentHTML('afterbegin', h); $$('[data-seen]', target).forEach(a => a.addEventListener('click', e => { rpSchedSeen(a.dataset.seen); if (a.dataset.only) { e.preventDefault(); a.closest('.rp-due-i').remove(); if (!$('.rp-due-i', target)) { const c = $('.rp-due', target); if (c) c.remove(); } } })); }
  return h;
}
(() => {
  const h0 = ROUTES.home; if (!h0) return;
  route('home', (...a) => { h0(...a); try { const v = view(); if (v && rpSchedDue().length && !$('.rp-due', v)) rpSchedBanner(v); } catch (e) { console.warn(e); } });
})();

/* ---------- الصفحة الرئيسية لمركز التقارير ---------- */
const RP_SIDE_SP = [['fav', '⭐', 'تقاريري المحفوظة'], ['sched', '📬', 'التقارير المجدولة']];
/** المؤشرات الـ14 مع المقارنة بالفترة السابقة — كل مؤشر بصلاحيته */
function rpKpis(F) {
  const A = fcRun(F), PR = rpCmpRange(F, 'prev'), B = fcRun({ ...F, ...PR });
  const fin = canX('rp_fin'), sal = canX('rp_sales') || fin, pur = canX('rp_pur') || fin, cost = canCost();
  const bal = (code, to, sign = 1) => r2(sign * accBalance(code, { to, branch: F.b || undefined }));
  const cashAccs = S.accounts.filter(a => !a.group && isCashAcc(a.code)).map(a => a.code);
  const cashBal = to => r2(sum(cashAccs, c => accBalance(c, { to, branch: F.b || undefined })));
  const growth = (a, b) => { const c = fcChg(a, b); return c.p == null ? c.tag : (c.p > 0 ? '+' : '') + fmt(c.p, 1) + '%'; };
  const K = [];
  const add = (ok, t, a, b, o = {}) => { if (!ok) return; const ch = fcChg(a, b); K.push({ t, a, b, ch, f: o.f || 'money', good: o.good ?? 1, href: o.href || '', note: o.note || '' }); };
  add(sal, 'إجمالي المبيعات', A.SL.gross, B.SL.gross, { href: '#/reports?r=s-daily' });
  add(sal, 'صافي المبيعات', A.SL.net, B.SL.net, { href: '#/fincmp?t=sales', note: 'بعد الخصومات والمرتجعات، بدون ضريبة' });
  add(pur, 'صافي المشتريات', A.PU.net, B.PU.net, { good: 0, href: '#/reports?r=p-bysupp' });
  add(fin, 'المصروفات', A.EX.total, B.EX.total, { good: 0, href: '#/fincmp?t=exp' });
  add(cost, 'مجمل الربح', A.P.gp, B.P.gp, { href: '#/profit' });
  add(cost, 'صافي الربح', A.P.np, B.P.np, { href: '#/profit' });
  add(cost, 'قيمة المخزون (بالتكلفة)', invBalance({ to: F.to, branch: F.b || undefined }), invBalance({ to: PR.to, branch: F.b || undefined }), { href: '#/reports?r=i-deptvalue', note: 'في نهاية الفترة' });
  add(fin, 'أرصدة العملاء', bal(L('ar'), F.to), bal(L('ar'), PR.to), { good: 0, href: '#/reports?r=acc-custbal', note: 'مستحق على العملاء' });
  add(fin, 'أرصدة الموردين', bal(L('ap'), F.to, -1), bal(L('ap'), PR.to, -1), { good: 0, href: '#/reports?r=p-suppbal', note: 'مستحق للموردين' });
  add(fin, 'النقدية والبنوك', cashBal(F.to), cashBal(PR.to), { href: '#/cash' });
  add(sal, 'عدد بيانات البيع', A.SL.n, B.SL.n, { f: 'num' });
  add(sal, 'متوسط بيان البيع', A.SL.avg, B.SL.avg);
  if (sal) K.push({ t: 'نمو المبيعات', raw: growth(A.SL.net, B.SL.net), ch: fcChg(A.SL.net, B.SL.net), good: 1, note: 'صافي المبيعات مقابل الفترة السابقة' });
  if (cost) K.push({ t: 'هامش مجمل الربح', raw: pct(A.P.gpm), ch: fcChg(A.P.gpm, B.P.gpm), good: 1, note: 'هامش صافي الربح ' + pct(A.P.npm || 0) + ' · السابقة ' + pct(B.P.gpm) });
  return { K, A, B, PR };
}
function rpKpiCard(k) {
  const v = k.raw != null ? k.raw : k.f === 'num' ? fmt(k.a, 0) : money(k.a);
  const cls = k.ch && k.ch.d ? ((k.ch.d > 0) === !!k.good ? 'fc-up' : 'fc-down') : 'fc-neu';
  const chg = k.raw != null ? '' : k.ch.p == null ? esc(k.ch.tag) : (k.ch.d > 0 ? '▲ ' : k.ch.d < 0 ? '▼ ' : '') + pct(Math.abs(k.ch.p));
  const inner = `<span>${esc(k.t)}</span><b>${esc(v)}</b><small>${k.raw != null ? esc(k.note) : `<i class="${cls}">${chg}</i> · السابقة ${esc(k.f === 'num' ? fmt(k.b, 0) : short(k.b))}`}</small>`;
  return k.href ? `<a class="kpi rp-k" href="${k.href}">${inner}</a>` : `<div class="kpi rp-k">${inner}</div>`;
}
function rpHome(reps) {
  setTitle('مركز التقارير والتحليلات');
  const q = CUR.q, cat = q.get('c') || '', s0 = q.get('s') || '';
  const cats = RCATS.filter(c => reps.some(r => r.cat === c));
  const dash = can('reports') && (canX('rp_sales') || canX('rp_fin'));
  const kp = RP_PRESETS.some(([p]) => p === q.get('kp')) ? q.get('kp') : 'm', kb = q.get('kb') || '';
  const KF = { ...rpPreset(kp), b: kb };
  const favs = rpFavs().filter(f => reps.some(r => r.id === f.r));
  const scheds = rpScheds().filter(s => canX('rp_sched') || rpSchedFor(s));
  const side = `<aside class="rp-side card"><a class="rp-si ${!cat ? 'on' : ''}" href="#/reports"><i>🏠</i><span>الرئيسية وكل التقارير</span><b>${reps.length}</b></a>
    <a class="rp-si ${cat === 'fav' ? 'on' : ''}" href="#/reports?c=fav"><i>⭐</i><span>تقاريري المحفوظة</span><b>${favs.length}</b></a><a class="rp-si" href="#/favs"><i>🌟</i><span>مركز التقارير المفضلة</span></a>
    ${scheds.length || canX('rp_sched') ? `<a class="rp-si ${cat === 'sched' ? 'on' : ''}" href="#/reports?c=sched"><i>📬</i><span>التقارير المجدولة</span><b>${scheds.length}</b></a>` : ''}
    <hr>${cats.map(c => `<a class="rp-si ${cat === c ? 'on' : ''}" href="#/reports?c=${encodeURIComponent(c)}"><i>${RICON[c] || '📄'}</i><span>${esc(c)}</span><b>${reps.filter(r => r.cat === c).length}</b></a>`).join('')}
    <hr><a class="rp-si" href="#/profit"><i>💹</i><span>الربح الفعلي الشامل</span></a><a class="rp-si" href="#/fincmp"><i>📊</i><span>المقارنات المالية</span></a></aside>`;
  let main = '';
  if (cat === 'fav') {
    main = `<div class="card"><h3>⭐ تقاريري المحفوظة</h3>${favs.length ? `<div class="rp-favs">${favs.map(f => { const r = reps.find(x => x.id === f.r); return `<div class="rp-fav"><a href="#/reports?${esc(f.q)}">${esc(f.name)}</a><small class="muted">${esc(r.code)} · ${esc(r.t)}</small><button class="btn sm danger" data-del="${f.id}" title="حذف">✕</button></div>`; }).join('')}</div>` : '<p class="muted">لا توجد إعدادات محفوظة. افتح أي تقرير، اضبط الفلاتر، ثم اضغط «⭐ حفظ الإعداد».</p>'}</div>`;
  } else if (cat === 'sched') {
    main = `<div class="card"><h3>📬 التقارير المجدولة</h3><p class="muted small">تنبيه داخل النظام عند حلول كل دورة (يومي/أسبوعي/شهري) لمن تشملهم الجدولة. لإضافة جدولة: افتح التقرير ثم «📬 جدولة».</p>
      ${table([{ k: 'name', t: 'الجدولة' }, { k: 'r', t: 'التقرير', v: s => (REPORTS.find(r => r.id === s.r) || {}).t || s.r }, { k: 'freq', t: 'التكرار', v: s => RP_FREQ[s.freq] }, { k: 'roles', t: 'الأدوار', v: s => (s.roles || []).map(r => (ROLES && ROLES[r]) || r).join('، ') }, { k: 'p', t: 'الفترة', v: s => s.auto === false ? 'فلاتر ثابتة' : 'الفترة المكتملة السابقة' }, { k: 'st', t: 'الحالة', v: s => s.active === false ? 'موقوفة' : 'فعّالة' }, { k: 'a', t: '', f: 'html', v: s => `<a class="btn sm" href="${esc(rpSchedLink(s))}">فتح</a>${canX('rp_sched') ? ` <button class="btn sm" data-tg="${s.id}">${s.active === false ? 'تفعيل' : 'إيقاف'}</button> <button class="btn sm danger" data-sd="${s.id}">حذف</button>` : ''}` }], scheds, { empty: 'لا توجد جداول' })}</div>`;
  } else {
    let dh = '';
    if (dash && !cat) {
      try {
        const D = rpKpis(KF);
        const g = 'm', bk = fcBuckets({ cal: 'g', p: 'm', from: KF.from, to: KF.to }, g, 'last');
        const ser = fcSeries({ from: KF.from, to: KF.to, b: kb }, bk, false, g);
        const lbl = bk.map(b => b.lbl), sr = [{ name: 'صافي المبيعات', c: FC_C.a, vals: ser.map(r => r.SL.net) }];
        if (canX('rp_pur') || canX('rp_fin')) sr.push({ name: 'صافي المشتريات', c: FC_C.b, vals: ser.map(r => r.PU.net) });
        if (canX('rp_fin')) sr.push({ name: 'المصروفات', c: FC_C.d, vals: ser.map(r => r.EX.total) });
        const sr2 = canCost() ? [{ name: 'صافي الربح', c: FC_C.c, vals: ser.map(r => r.P.np) }, { name: 'مجمل الربح', c: FC_C.a, vals: ser.map(r => r.P.gp) }] : null;
        const byDept = {}; for (const l of saleLines({ from: KF.from, to: KF.to, b: kb })) byDept[l.dept || '—'] = (byDept[l.dept || '—'] || 0) + l.net;
        const dRows = Object.entries(byDept).map(([k, v], i) => ({ id: k, k, v: r2(v) })).sort(by(r => r.v, true)).slice(0, 8);
        dh = `<div class="card"><div class="rp-dh"><h3>📈 مؤشرات الأداء <small class="muted">${esc(KF.from)} ← ${esc(KF.to)} · مقارنة بـ ${esc(D.PR.from)} ← ${esc(D.PR.to)}</small></h3>
          <div class="rp-pbar">${RP_PRESETS.map(([p, t]) => `<a class="chip ${kp === p ? 'on' : ''}" href="#/reports?kp=${p}${kb ? '&kb=' + kb : ''}">${t}</a>`).join('')}<select id="rp-kb">${branchOptions(kb, true)}</select></div></div>
          <div class="kpis rp-kpis">${D.K.map(rpKpiCard).join('')}</div>
          <p class="muted small">آخر تحديث للبيانات: ${esc(rpLastUpdate())} · الأرقام من القيود المرحّلة والمستندات غير الملغاة؛ المبيعات والمشتريات بدون ضريبة؛ الضريبة القابلة للاسترداد لا تدخل في المصروفات ولا تكلفة المخزون.</p></div>
          <div class="grid2"><div class="card"><h3>آخر 12 شهراً</h3>${fcColsN(lbl, sr, { label: 'آخر 12 شهراً' })}</div>
          ${sr2 ? `<div class="card"><h3>الربحية الشهرية</h3>${fcColsN(lbl, sr2, { label: 'الربحية' })}</div>` : `<div class="card"><h3>صافي المبيعات حسب المجموعة</h3>${azBars(dRows)}</div>`}</div>
          ${sr2 ? `<div class="card"><h3>صافي المبيعات حسب المجموعة (الفترة)</h3>${azBars(dRows)}</div>` : ''}`;
      } catch (e) { console.warn(e); dh = ''; }
    }
    const shown = cat ? reps.filter(r => r.cat === cat) : reps;
    main = dh + `<div class="card"><div class="toolbar"><input type="search" id="rc-s" placeholder="ابحث في ${shown.length} تقرير…" value="${esc(s0)}"><span class="muted small">${cat ? esc(cat) : cats.length + ' أقسام'} · ${shown.length} تقرير</span></div></div><div id="rc-l"></div>`;
  }
  view().innerHTML = `<div class="rp-home">${side}<div class="rp-main">${main}</div></div>`;
  rpSchedBanner($('.rp-main'));
  if ($('#rp-kb')) $('#rp-kb').onchange = e => go('#/reports?kp=' + kp + (e.target.value ? '&kb=' + e.target.value : ''));
  $$('[data-del]').forEach(b => b.onclick = () => { rpDelFav(b.dataset.del); router(); });
  $$('[data-tg]').forEach(b => b.onclick = () => { rpSchedToggle(b.dataset.tg); router(); });
  $$('[data-sd]').forEach(b => b.onclick = async () => { if (typeof confirmBox === 'function' && !(await confirmBox('حذف الجدولة؟'))) return; rpSchedDel(b.dataset.sd); router(); });
  if ($('#rc-s')) {
    const shown = cat ? reps.filter(r => r.cat === cat) : reps;
    const draw = () => {
      const s = $('#rc-s').value.trim();
      $('#rc-l').innerHTML = RCATS.map(c => { const xs = shown.filter(r => r.cat === c && (!s || smartMatch(r.t + ' ' + r.code + ' ' + r.cat, s))); return xs.length ? `<div class="card rcat"><h3><i>${RICON[c] || ''}</i>${esc(c)} <small class="muted">(${xs.length})</small></h3><div class="rlist">${xs.map(r => `<a href="#/reports?r=${r.id}">${typeof favStarBtn === 'function' ? favStarBtn(r.id) : ''}<code>${esc(r.code)}</code><span>${esc(r.t)}</span>${r.cost ? '<em title="يحتوي تكلفة أو ربح">●</em>' : ''}</a>`).join('')}</div></div>` : ''; }).join('') || '<div class="card empty">لا توجد نتائج</div>';
    };
    const draw2 = () => { draw(); if (typeof favBindStars === 'function') favBindStars($('#rc-l')); };
    $('#rc-s').oninput = debounce(draw2, 120); draw2();
  }
}
