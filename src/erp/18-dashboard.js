/* ============ لوحة التحكم المطوّرة (الرئيسية) ============
   فلاتر الفترة والفرع، مؤشرات مع مقارنة بالفترة السابقة، رسوم SVG خفيفة،
   وكل بطاقة تفتح التقرير التفصيلي. المحتوى حسب الصلاحية (التكلفة/الأرباح للمخوّلين فقط). */
const DASH_P = { today: 'اليوم', d7: '٧ أيام', d30: '٣٠ يوم', month: 'هذا الشهر', q: '٣ أشهر', year: 'هذه السنة' };
function dashRange(p) {
  const t = today();
  const from = p === 'today' ? t : p === 'd7' ? addDays(t, -6) : p === 'd30' ? addDays(t, -29) : p === 'month' ? monthOf(t) + '-01' : p === 'q' ? addDays(t, -89) : yearOf(t) + '-01-01';
  const n = daysBetween(from, t) + 1;
  return { from, to: t, n, pFrom: addDays(from, -n), pTo: addDays(from, -1) };
}
const svgEsc = v => esc(String(v));
/** خط زمني: السلسلة الحالية + السابقة (متقطعة) */
function dashLine(cur, prev, labels) {
  const W = 1000, H = 220, n = cur.length, mx = Math.max(1, ...cur, ...prev) * 1.1;
  const x = i => (n < 2 ? 0 : i * W / (n - 1)), y = v => H * (1 - v / mx);
  const path = a => a.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
  const top = mx / 1.1, lv = top <= 1 && !cur.concat(prev).some(v => v > 0) ? [0] : [0, .5, 1].map(k => top * k).filter((v, i, a) => i === 0 || short(v) !== short(a[i - 1]));
  const grid = lv.map(v => `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="gl"/>`).join('');
  const yl = lv.map(v => `<span style="top:${(y(v) / H * 100).toFixed(2)}%">${esc(short(v))}</span>`).join('');
  const step = Math.ceil(n / 7), xl = labels.map((l, i) => i % step === 0 || i === n - 1 ? `<span style="left:${(x(i) / W * 100).toFixed(2)}%">${esc(l)}</span>` : '').join('');
  const hits = cur.map((v, i) => `<rect x="${(x(i) - W / n / 2).toFixed(1)}" y="0" width="${(W / n).toFixed(1)}" height="${H}" class="hit"><title>${svgEsc(labels[i])}: ${svgEsc(money(v))}${prev[i] != null ? ' — السابقة: ' + svgEsc(money(prev[i])) : ''}</title></rect>`).join('');
  return `<div class="dchart"><div class="dplot"><svg class="dline" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="منحنى المبيعات">${grid}<path d="${path(prev)}" class="prev"/><path d="${path(cur)} L${x(n - 1)} ${H} L0 ${H}Z" class="area"/><path d="${path(cur)}" class="cur"/>${hits}</svg>${n ? `<i class="dend" style="left:${(x(n - 1) / W * 100).toFixed(2)}%;top:${(y(cur[n - 1]) / H * 100).toFixed(2)}%"></i>` : ''}<div class="yl">${yl}</div></div><div class="xl">${xl}</div></div>`;
}
/** أعمدة أفقية مرتبة (اسم — شريط — قيمة) */
function dashBars(rows, o = {}) {
  if (!rows.length) return '<p class="muted small">لا توجد بيانات للفترة.</p>';
  const mx = Math.max(...rows.map(r => Math.abs(r.v)), 1);
  return `<div class="hbars">${rows.map(r => `<${o.link ? 'a href="' + esc(o.link(r)) + '"' : 'div'} class="hb" title="${esc(r.k)}: ${esc(o.fmt ? o.fmt(r.v) : money(r.v))}"><span class="hb-k">${esc(r.k)}</span><span class="hb-t"><i style="width:${Math.max(1.5, Math.abs(r.v) / mx * 100).toFixed(1)}%" class="${r.v < 0 ? 'neg' : r.cls || ''}"></i></span><b>${esc(o.fmt ? o.fmt(r.v) : short(r.v))}</b></${o.link ? 'a' : 'div'}>`).join('')}</div>`;
}
/** أعمدة رأسية شهرية */
function dashCols(rows) {
  const mx = Math.max(1, ...rows.map(r => Math.abs(r.v)));
  return `<div class="vcols">${rows.map(r => `<div class="vc" title="${esc(r.k)}: ${esc(money(r.v))}"><span class="vc-v">${esc(short(r.v))}</span><span class="vc-b"><i style="height:${Math.max(2, Math.abs(r.v) / mx * 100).toFixed(1)}%" class="${r.v < 0 ? 'neg' : ''}"></i></span><small>${esc(r.k)}</small></div>`).join('')}</div>`;
}
function short(v) { const a = Math.abs(v); return (v < 0 ? '-' : '') + (a >= 1e6 ? fmt(a / 1e6, 1) + ' مليون' : a >= 1e4 ? fmt(a / 1e3, 0) + ' ألف' : fmt(a, 0)); }
function delta(c, p) { if (!p) return c ? '<small class="dl up">جديد</small>' : ''; const d = (c - p) / Math.abs(p) * 100; return `<small class="dl ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${fmt(Math.abs(d), 1)}% عن السابقة</small>`; }
function dkpi(t, v, o = {}) { return `<${o.href ? `a href="${esc(o.href)}"` : 'div'} class="kpi ${o.cls || ''}"><span>${esc(t)}</span><b>${esc(v)}</b>${o.d || ''}${o.s ? `<small>${esc(o.s)}</small>` : ''}</${o.href ? 'a' : 'div'}>`; }

route('home', () => {
  setTitle('لوحة التحكم');
  const P = localStorage.getItem('dash-p') || 'month', bs = myBranches();
  let B = CUR.q.get('b') || ''; if (B && !bs.some(b => b.id === B)) B = '';
  const per = CUR.q.get('p') || P, R0 = dashRange(per), cost = canCost(), u = me() || {};
  const inBr = d => (B ? d.branch === B : bs.some(b => b.id === d.branch));
  const salesDocs = (f, t) => docsOf('inv', d => live(d) && d.date >= f && d.date <= t && inBr(d));
  const netSales = (f, t) => r2(sum(salesDocs(f, t), d => docTotals(d).total) - sum(docsOf('sret', d => live(d) && d.date >= f && d.date <= t && inBr(d)), d => docTotals(d).total));
  const cur = netSales(R0.from, R0.to), prv = netSales(R0.pFrom, R0.pTo);
  const invs = salesDocs(R0.from, R0.to), pinvs = salesDocs(R0.pFrom, R0.pTo);
  const coll = r2(sum(docsOf('rv', d => live(d) && d.date >= R0.from && d.date <= R0.to && inBr(d)), 'amount'));
  const pcoll = r2(sum(docsOf('rv', d => live(d) && d.date >= R0.pFrom && d.date <= R0.pTo && inBr(d)), 'amount'));
  const ar = r2(sum(docsOf('inv', d => live(d) && inBr(d)), d => Math.max(0, invDue(d))));
  const pend = pendingForMe(), t = today();
  const bk = S.settings.lastBackup, bkDays = bk ? daysBetween(bk.slice(0, 10), t) : null;
  let h = '';
  if (!bk || bkDays >= 1) h += `<div class="alert warn">⚠️ ${bk ? 'آخر نسخة احتياطية قبل ' + bkDays + ' يوم' : 'ما فيه نسخة احتياطية للحين'} — <a href="#/settings?tab=backup">خذ نسخة الآن</a></div>`;
  if (can('inventory') && !S.demo) { const np = S.items.filter(i => i.active !== false && i.unit !== 'خدمة' && !(num(i.price) > 0)).length; if (np) h += `<div class="alert info">🏷 ${np} صنف بدون سعر بيع — <a href="#/missing?k=p">أدخل الأسعار والكميات من «أصناف ناقصة»</a></div>`; }
  if (typeof gpHomeAlert === 'function') h += gpHomeAlert(B);
  if (S.demo) h += `<div class="alert info">أنت على البيانات التجريبية. لما تجهز: الإعدادات ← "بدء الاستخدام الفعلي" يمسحها.</div>`;
  const hr = +new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Riyadh' }) || 12;
  h += `<div class="dash-head"><div><h2>${hr < 12 ? 'صباح الخير' : 'مساء الخير'}، ${esc((u.name || '').split(' ')[0])}</h2><small class="muted">${esc(t)} · ${esc(B ? branchName(B) : bs.length > 1 ? 'كل الفروع' : (bs[0] || {}).name || '')} · ${esc(DASH_P[per] || '')}</small></div>
    <div class="sys-strip">${SYSTEMS.filter(x => can(x.mod)).map(x => `<a href="#/sys/${x.id}" style="--sc:${x.c}" title="${esc(x.desc)}"><i>${x.ic}</i><span>${esc(x.t)}</span></a>`).join('')}</div>
    <div class="dash-q">${[['#/pos', '🛒', 'نقطة البيع', 'sales'], ['#/list/inv', '🧾', 'بيانات البيع', 'sales'], ['#/products', '🔢', 'أرقام الأصناف', 'inventory'], ['#/analytics', '📊', 'التحليلات', 'reports'], ['#/reports', '📑', 'التقارير', 'reports']].filter(x => can(x[3])).map(([hh, ic, tt]) => `<a class="dq" href="${hh}"><i>${ic}</i>${tt}</a>`).join('')}</div></div>`;
  h += `<div class="dash-f"><div class="chips">${Object.entries(DASH_P).map(([k, v]) => `<button class="chip ${k === per ? 'on' : ''}" data-p="${k}">${v}</button>`).join('')}</div>
    <select id="d-b">${bs.length > 1 ? opt('', 'كل الفروع', B) : ''}${bs.map(b => opt(b.id, b.name, B)).join('')}</select>
    <span class="muted small"><span class="nw">${esc(R0.from)} ← ${esc(R0.to)}</span> · المقارنة مع <span class="nw">${esc(R0.pFrom)} ← ${esc(R0.pTo)}</span></span></div>`;
  // المؤشرات
  const ks = [dkpi('صافي المبيعات', money(cur), { d: delta(cur, prv), href: '#/reports?r=d-sales-daily', cls: 'hero' }),
    dkpi('عدد بيانات البيع', invs.length, { d: delta(invs.length, pinvs.length) }),
    dkpi('متوسط بيان البيع', money(invs.length ? cur / invs.length : 0), { d: delta(invs.length ? cur / invs.length : 0, pinvs.length ? prv / pinvs.length : 0) }),
    dkpi('التحصيلات', money(coll), { d: delta(coll, pcoll) }),
    dkpi('ذمم العملاء القائمة', money(ar), { href: '#/reports?r=acc-aging-c', cls: ar > 0 ? 'warn' : '' }),
    dkpi('موافقات معلقة عليك', pend.length, { cls: pend.length ? 'warn' : '', href: '#/forms' })];
  if (cost) {
    const is = incomeStatement({ from: R0.from, to: R0.to, branch: B || undefined }), ip = incomeStatement({ from: R0.pFrom, to: R0.pTo, branch: B || undefined });
    const stockV = r2(sum(bs.filter(b => !B || b.id === B), b => { const sm = stockMap(b.id); return sum(S.items, i => (sm[i.id] || 0) * num(i.cost)); }));
    ks.push(dkpi('مجمل الربح', money(is.gross), { d: delta(is.gross, ip.gross), s: 'الهامش ' + pct(is.margin) }), dkpi('صافي الربح', money(is.net), { d: delta(is.net, ip.net), cls: is.net >= 0 ? 'ok' : 'bad' }), dkpi('قيمة المخزون (تكلفة)', money(stockV), { href: '#/reports' }));
  }
  const ks1 = ks.slice(0, 6), ks2 = ks.slice(6);
  h += `<section class="dsec"><h4>المبيعات والتحصيل</h4><div class="kpis dash-k">${ks1.join('')}</div></section>${ks2.length ? `<section class="dsec"><h4>الربحية والمخزون</h4><div class="kpis dash-k k3">${ks2.join('')}</div></section>` : ''}`;
  const P6 = dashProfile(u.role);
  try { h += roleCard(u, B, R0); } catch (e) { console.warn(e); }
  // منحنى المبيعات اليومي
  if (P6.sales) {
  const days = Math.max(14, Math.min(R0.n, 92)), d0 = addDays(t, -(days - 1));
  const daily = (f) => { const m = {}; for (const d of docsOf('inv', d => live(d) && d.date >= f && d.date <= addDays(f, days - 1) && inBr(d))) m[d.date] = (m[d.date] || 0) + docTotals(d).total; for (const d of docsOf('sret', d => live(d) && d.date >= f && d.date <= addDays(f, days - 1) && inBr(d))) m[d.date] = (m[d.date] || 0) - docTotals(d).total; return Array.from({ length: days }, (_, i) => r2(m[addDays(f, i)] || 0)); };
  const sc = daily(d0), sp = daily(addDays(d0, -days));
  var lineCard = `<div class="card"><div class="ch-h"><h3>المبيعات اليومية — آخر ${days} يوم</h3><span class="lg"><i class="cur"></i>الفترة الحالية <i class="prev"></i>الفترة السابقة</span></div>${dashLine(sc, sp, Array.from({ length: days }, (_, i) => addDays(d0, i).slice(5)))}</div>`;
  }
  // الفروع والأقسام
  if (P6.branches) {
  const byBr = bs.map(b => ({ k: b.name, id: b.id, v: r2(sum(docsOf('inv', d => live(d) && d.branch === b.id && d.date >= R0.from && d.date <= R0.to), d => docTotals(d).total)) })).filter(r => r.v).sort(by(r => r.v, true));
  const dm = {}; for (const d of invs) for (const l of d.lines || []) { const it = item(l.itemId); const k = (it && it.dept) || 'أخرى'; dm[k] = (dm[k] || 0) + lineTotal(l); }
  const byDept = Object.entries(dm).map(([k, v]) => ({ k, v: r2(v) })).sort(by(r => r.v, true)).slice(0, 8);
  const pm = {}; for (const d of invs) for (const l of d.lines || []) { const g = typeof prodOf === 'function' ? prodOf(item(l.itemId)) : ''; if (g) pm[g] = (pm[g] || 0) + lineTotal(l); }
  const byProd = Object.entries(pm).map(([g, v]) => ({ k: g + ' ' + (prodName(g) || ''), g, v: r2(v) })).sort(by(r => r.v, true)).slice(0, 8);
  h += `<div class="dgrid g21">${typeof lineCard !== 'undefined' ? lineCard : ''}<div class="card"><h3>المبيعات حسب الفرع</h3>${dashBars(byBr, { link: r => '#/home?p=' + per + '&b=' + r.id })}</div></div>
    <div class="grid2"><div class="card"><h3>المبيعات حسب المجموعة <small class="muted">قبل الضريبة</small></h3>${dashBars(byDept, { link: r => '#/analytics?dept=' + encodeURIComponent(r.k) })}</div><div class="card"><h3>الأكثر مبيعاً حسب رقم الصنف <a class="small" href="#/reports?r=s-prod">الكل</a></h3>${dashBars(byProd, { link: r => '#/product?g=' + r.g })}</div></div>`;
  } else if (typeof lineCard !== 'undefined') h += lineCard;
  // الأرباح الشهرية + أعمار الذمم
  if (P6.finance) {
  const row2 = [];
  if (cost) {
    const ms = Array.from({ length: 12 }, (_, i) => { const d = new Date(t.slice(0, 7) + '-01'); d.setMonth(d.getMonth() - (11 - i)); return d.toISOString().slice(0, 7); });
    const gp = ms.map(m => ({ k: MONTHS[+m.slice(5) - 1].slice(0, 3), v: incomeStatement({ from: m + '-01', to: m + '-31', branch: B || undefined }).gross }));
    row2.push(`<div class="card"><h3>مجمل الربح — آخر ١٢ شهر</h3>${dashCols(gp)}</div>`);
  }
  const ag = agingRows('c', { b: B }), agT = ['cur', 'b30', 'b60', 'b90', 'b90p'].map((k, i) => ({ k: ['غير مستحق', '١-٣٠', '٣١-٦٠', '٦١-٩٠', '+٩٠'][i], v: r2(sum(ag, k)), cls: ['', '', 'mid', 'hot', 'hot'][i] }));
  row2.push(`<div class="card"><h3>أعمار ذمم العملاء <small class="muted">بالأيام</small></h3>${dashBars(agT, { link: () => '#/reports?r=acc-aging-c', fmt: money })}${ag.length ? `<p class="small muted">أعلى مدين: ${esc(ag[0].name || '')} — ${money(ag[0].t)}</p>` : ''}</div>`);
  h += `<div class="grid2">${row2.join('')}</div>`;
  }
  // المخزون والملصقات والجرد
  if (P6.stock) {
  const low = S.items.filter(i => isStock(i) && num(i.minQty) > 0).map(i => ({ i, q: stockQty(i.id, B || undefined) })).filter(x => x.q < num(x.i.minQty)).slice(0, 8);
  const needCard = S.items.filter(i => i.priceChangedAt && (!i.labelPrintedAt || i.labelPrintedAt < i.priceChangedAt)).length;
  const openCounts = (S.counts || []).filter(c => !['posted', 'cancelled'].includes(c.status) && (!B || c.branch === B)).length;
  const noBc = S.items.filter(i => isStock(i) && !i.barcode).length;
  h += `<div class="grid2"><div class="card"><h3>أصناف تحت الحد الأدنى</h3>${table([{ k: 'c', t: 'الصنف', v: x => x.i.code + ' ' + x.i.name }, { k: 'q', t: 'الرصيد', f: 'num' }, { k: 'm', t: 'الحد', f: 'num', v: x => x.i.minQty }], low, { empty: 'كل الأصناف فوق الحد الأدنى 👍' })}</div>
    <div class="card"><h3>الباركود والجرد</h3><div class="kpis mini">${dkpi('بطاقات سعر تحتاج طباعة', needCard, { cls: needCard ? 'warn' : 'ok', href: '#/labels?t=price&chg=1' })}${dkpi('جلسات جرد مفتوحة', openCounts, { cls: openCounts ? 'warn' : '', href: '#/count' })}${dkpi('أصناف بباركود داخلي تلقائي', noBc, { s: 'EAN-13 يبدأ بـ20' })}</div>
    <div class="toolbar"><a class="btn sm" href="#/labels">🏷 الملصقات وبطاقات السعر</a><a class="btn sm" href="#/count">📋 الجرد</a><a class="btn sm" href="#/pos">🛒 نقطة البيع</a></div></div></div>`;
  }
  // العملاء المحتملون + التركيبات
  if (P6.leads) {
  const ld = S.leads.filter(l => !B || !l.branch || l.branch === B);
  const funnel = (typeof LEAD_STAGES !== 'undefined' ? LEAD_STAGES : []).map(s => ({ k: s, v: ld.filter(l => l.stage === s).length, cls: s === 'خاسر' ? 'hot' : s === 'مكسوب' ? 'ok' : '' }));
  const inst = S.installs.filter(i => i.date >= t && ['مجدول', 'جاري'].includes(i.status) && (!B || !i.branch || i.branch === B)).sort(by(i => i.date)).slice(0, 6);
  h += `<div class="grid2"><div class="card"><h3>مسار العملاء المحتملين</h3>${dashBars(funnel, { fmt: v => String(v), link: () => '#/leads' })}</div><div class="card"><h3>التركيبات القادمة</h3>${table([{ k: 'date', t: 'التاريخ' }, { k: 'period', t: 'الفترة' }, { k: 'customer', t: 'العميل', v: i => (cust(i.customerId) || {}).name || i.customerName }, { k: 'status', t: 'الحالة' }], inst, { empty: 'لا توجد تركيبات مجدولة' })}</div></div>`;
  }
  // الموافقات والتنبيهات
  let alerts = [];
  if (['owner', 'gm', 'accountant', 'branch_manager'].includes(u.role)) { try { alerts = REPORTS.find(r => r.id === 'd-alerts').run({}).rows.filter(r => r.type !== 'النسخة الاحتياطية').slice(0, 8); } catch (e) { console.warn(e); } }
  h += `<div class="grid2"><div class="card"><h3>الموافقات المطلوبة منك</h3>${table([{ k: 'no', t: 'الرقم' }, { k: 'title', t: 'النموذج' }, { k: 'b', t: 'الفرع', v: r => branchName(r.branch) }, { k: 'by', t: 'المنشئ', v: r => userName(r.createdBy) }], pend.slice(0, 8), { onRow: 1, empty: 'لا يوجد شيء معلق 👍' })}</div>
    ${alerts.length || ['owner', 'gm'].includes(u.role) ? `<div class="card"><h3>تنبيهات الإدارة <a class="small" href="#/reports?r=d-alerts">الكل</a></h3>${table([{ k: 'lvl', t: 'الأولوية', f: 'html', v: r => badge(r.lvl, r.lvl === 'عاجل' ? 'bad' : r.lvl === 'مهم' ? 'warn' : 'info') }, { k: 'type', t: 'التنبيه' }, { k: 'what', t: 'المرجع' }, { k: 'detail', t: 'التفاصيل' }], alerts, { empty: 'لا توجد تنبيهات 👍' })}</div>` : ''}</div>`;
  view().innerHTML = h;
  $$('.dash-f .chip').forEach(b => b.onclick = () => { try { localStorage.setItem('dash-p', b.dataset.p); } catch (e) { } go('#/home?p=' + b.dataset.p + (B ? '&b=' + B : '')); });
  $('#d-b').onchange = e => go('#/home?p=' + per + (e.target.value ? '&b=' + e.target.value : ''));
  const pc = $$('.card', view()).find(c => c.querySelector('h3') && c.querySelector('h3').textContent.startsWith('الموافقات'));
  if (pc) bindRows(pc, pend.slice(0, 8), r => go('#/request/' + r.id));
});
