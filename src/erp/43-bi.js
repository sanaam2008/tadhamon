/* =====================================================================
   ذكاء الأعمال (BI) متعدد الصفحات على طريقة Power BI:
   المبيعات (#/analytics) · المخزون · المالية · العملاء · العروض
   رسوم SVG: دائري مجوّف، شلال، خريطة شجرية، مؤشر (Gauge)، أعمدة مزدوجة
   الضغط على شريحة/عمود يفلتر الصفحة، وكل لوحة تُصدَّر PDF/Word/Excel/واتساب
   ===================================================================== */
const BI_PAGES = [['sales', '📈 المبيعات', '#/analytics'], ['inv', '🧶 المخزون', '#/bi?pg=inv'], ['fin', '💰 المالية', '#/bi?pg=fin'], ['cust', '👥 العملاء', '#/bi?pg=cust'], ['promo', '🎁 العروض', '#/bi?pg=promo']];
const biNav = pg => `<div class="bi-nav">${BI_PAGES.map(([k, t, h]) => `<a class="bi-tab ${k === pg ? 'on' : ''}" href="${h}">${t}</a>`).join('')}<span class="bi-sp"></span><button type="button" class="btn sm" id="bi-exp" title="PDF · Word · Excel · واتساب">📤 تصدير اللوحة</button></div>`;
const BI_SEQ = ['#cfe3f7', '#93c2ee', '#5a9fe0', '#257de0', '#1756a3'];

/** دائري مجوّف: rows [{id,k,v,c}] — الشريحة قابلة للضغط (data-f/data-v) */
function azDonut(rows, o = {}) {
  rows = rows.filter(r => r.v > 0); if (!rows.length) return '<p class="muted small az-empty">لا توجد بيانات.</p>';
  const tot = sum(rows, 'v'), R = 90, r0 = 56, cx = 100, cy = 100; let a = -Math.PI / 2;
  const pt = (ang, rad) => (cx + rad * Math.cos(ang)).toFixed(2) + ' ' + (cy + rad * Math.sin(ang)).toFixed(2);
  const segs = rows.map((r, i) => {
    const sw = Math.min(r.v / tot * Math.PI * 2, Math.PI * 2 - 1e-4), a2 = a + sw, big = sw > Math.PI ? 1 : 0, c = r.c || AZ_PAL[i % AZ_PAL.length];
    const d = `M${pt(a, R)} A${R} ${R} 0 ${big} 1 ${pt(a2, R)} L${pt(a2, r0)} A${r0} ${r0} 0 ${big} 0 ${pt(a, r0)}Z`; a = a2;
    return `<path d="${d}" fill="${c}" class="dn-s ${o.sel && o.sel !== r.id ? 'dim' : ''}" data-f="${esc(o.key || '')}" data-v="${esc(r.id)}" data-tip="${esc(r.k)}|${esc(o.fmt ? o.fmt(r.v) : money(r.v))}|${(r.v / tot * 100).toFixed(1)}%"/>`;
  }).join('');
  return `<div class="dn"><svg viewBox="0 0 200 200" role="img" aria-label="${esc(o.label || '')}">${segs}<text x="100" y="96" class="dn-t">${esc(o.fmt ? o.fmt(tot) : short(tot))}</text><text x="100" y="116" class="dn-s2">${esc(o.center || 'الإجمالي')}</text></svg>
    <div class="dn-lg">${rows.map((r, i) => `<button type="button" class="dn-li ${o.sel && o.sel !== r.id ? 'dim' : ''}" data-f="${esc(o.key || '')}" data-v="${esc(r.id)}"><i style="background:${r.c || AZ_PAL[i % AZ_PAL.length]}"></i><span>${esc(r.k)}</span><b>${(r.v / tot * 100).toFixed(0)}%</b></button>`).join('')}</div></div>`;
}
/** شلال: steps [{k,v,total?}] */
function azWaterfall(steps) {
  const W = 1000, H = 260, n = steps.length, bw = W / n * 0.62; let run = 0; const bars = [];
  for (const s of steps) { if (s.total) { bars.push({ ...s, y0: 0, y1: s.v }); run = s.v; } else { bars.push({ ...s, y0: run, y1: run + s.v }); run += s.v; } }
  const mx = Math.max(1, ...bars.map(b => Math.max(b.y0, b.y1))), mn = Math.min(0, ...bars.map(b => Math.min(b.y0, b.y1))), y = v => H - 22 - (v - mn) / (mx - mn) * (H - 44);
  return `<div class="wf"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="شلال الأرباح">${bars.map((b, i) => { const x = i * W / n + (W / n - bw) / 2, t = Math.min(y(b.y0), y(b.y1)), h = Math.max(2, Math.abs(y(b.y0) - y(b.y1))), c = b.total ? (b.v >= 0 ? '#257de0' : '#ec4647') : b.v >= 0 ? '#00b894' : '#f47230';
    return `<rect x="${x.toFixed(1)}" y="${t.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${c}" data-tip="${esc(b.k)}|${esc(money(b.v))}"/>${i < n - 1 ? `<line x1="${(x + bw).toFixed(1)}" x2="${((i + 1) * W / n + (W / n - bw) / 2).toFixed(1)}" y1="${y(b.total ? b.v : b.y1).toFixed(1)}" y2="${y(b.total ? b.v : b.y1).toFixed(1)}" class="wf-l"/>` : ''}`; }).join('')}<line x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" class="wf-0"/></svg>
    <div class="wf-x">${bars.map(b => `<span><b>${esc(short(b.v))}</b>${esc(b.k)}</span>`).join('')}</div></div>`;
}
/** خريطة شجرية (تقسيم متناوب) */
function azTreemap(rows, o = {}) {
  rows = rows.filter(r => r.v > 0).slice(0, o.max || 24); if (!rows.length) return '<p class="muted small az-empty">لا توجد بيانات.</p>';
  const out = [];
  const lay = (xs, x, y, w, h, vert) => {
    if (!xs.length) return; if (xs.length === 1) { out.push({ r: xs[0], x, y, w, h }); return; }
    const tot = sum(xs, 'v'); let acc = 0, k = 0; while (k < xs.length - 1 && acc + xs[k].v <= tot / 2) acc += xs[k++].v; if (k === 0) { acc = xs[0].v; k = 1; }
    const f = acc / tot;
    if (vert) { lay(xs.slice(0, k), x, y, w, h * f, !vert); lay(xs.slice(k), x, y + h * f, w, h * (1 - f), !vert); }
    else { lay(xs.slice(0, k), x, y, w * f, h, !vert); lay(xs.slice(k), x + w * f, y, w * (1 - f), h, !vert); }
  };
  lay(rows, 0, 0, 100, 100, false);
  return `<div class="tm">${out.map(({ r, x, y, w, h }, i) => `<button type="button" class="tm-c ${o.sel && o.sel !== r.id ? 'dim' : ''}" data-f="${esc(o.key || '')}" data-v="${esc(r.id)}" style="right:${x}%;top:${y}%;width:${w}%;height:${h}%;background:${r.c || AZ_PAL[i % AZ_PAL.length]}" data-tip="${esc(r.k)}|${esc(money(r.v))}${r.sub ? '|' + esc(r.sub) : ''}">${w * h > 60 ? `<span>${esc(r.k)}</span><b>${esc(short(r.v))}</b>` : ''}</button>`).join('')}</div>`;
}
/** مؤشر نصف دائري: القيمة مقابل الهدف */
function azGauge(v, target, o = {}) {
  const mx = Math.max(target * 1.5, v, 1), f = Math.max(0, Math.min(1, v / mx)), ft = Math.min(1, target / mx);
  const P = (t, r = 80) => { const a = Math.PI * (1 - t); return (100 + r * Math.cos(a)).toFixed(2) + ' ' + (100 - r * Math.sin(a)).toFixed(2); };
  const c = v >= target ? '#00b894' : v >= target * 0.8 ? '#f2a600' : '#ec4647';
  return `<div class="gg"><svg viewBox="0 0 200 120" role="img" aria-label="${esc(o.label || '')}"><path d="M${P(0)} A80 80 0 0 1 ${P(1)}" class="gg-bg"/><path d="M${P(0)} A80 80 0 0 1 ${P(f)}" stroke="${c}" class="gg-v"/><line x1="${P(ft, 66).split(' ')[0]}" y1="${P(ft, 66).split(' ')[1]}" x2="${P(ft, 94).split(' ')[0]}" y2="${P(ft, 94).split(' ')[1]}" class="gg-t"/><text x="100" y="96" class="gg-n">${esc(o.fmt ? o.fmt(r2(v)) : short(v))}</text><text x="100" y="114" class="gg-s">الهدف ${esc(o.fmt ? o.fmt(target) : short(target))}</text></svg></div>`;
}
/** أعمدة مزدوجة لسلسلتين (مثل الإيراد مقابل المصروف) */
function azCols(labels, A, Bs, names) {
  const W = 1000, H = 230, n = labels.length, mx = Math.max(1, ...A, ...Bs) * 1.1, gw = W / n, bw = gw * 0.34, y = v => H * (1 - v / mx);
  return `<div class="dchart"><div class="ch-h"><span></span><span class="lg"><i style="background:#257de0"></i>${esc(names[0])} <i style="background:#f47230"></i>${esc(names[1])}</span></div><svg class="cols" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(names.join(' / '))}">${labels.map((l, i) => `<rect x="${(i * gw + gw * 0.14).toFixed(1)}" y="${y(A[i]).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - y(A[i])).toFixed(1)}" rx="3" fill="#257de0" data-tip="${esc(l)}|${esc(names[0])}: ${esc(money(A[i]))}"/><rect x="${(i * gw + gw * 0.14 + bw + 2).toFixed(1)}" y="${y(Bs[i]).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - y(Bs[i])).toFixed(1)}" rx="3" fill="#f47230" data-tip="${esc(l)}|${esc(names[1])}: ${esc(money(Bs[i]))}"/>`).join('')}</svg><div class="cols-x">${labels.map(l => `<span>${esc(l)}</span>`).join('')}</div></div>`;
}
const biCard = (id, title, body, o = {}) => `<div class="card az-c ${o.cls || ''}" id="az-${id}"><div class="az-ch"><h3>${title}</h3><div class="az-tools">${o.hint ? `<small class="muted">${o.hint}</small>` : ''}${o.tbl ? `<button type="button" class="btn sm az-tv" title="عرض كجدول">▦ جدول</button>` : ''}</div></div><div class="az-body">${body}</div>${o.tbl ? `<div class="az-tbl" hidden>${o.tbl}</div>` : ''}</div>`;
const biTbl = (rows, kt, vt = 'القيمة', extra = []) => { const T = sum(rows, 'v') || 1; return table([{ k: 'k', t: kt }, { k: 'v', t: vt, f: 'money' }, ...extra, { k: 's', t: 'النسبة', f: 'pct', v: r => r.v / T * 100 }], rows); };

/** التلميح + تبديل الجدول + الفلترة بالضغط + التصدير — لأي صفحة BI */
function biBind(root, title, onPick) {
  const tip = $('#az-tip') || (() => { const t = document.createElement('div'); t.id = 'az-tip'; t.className = 'az-tip'; t.hidden = true; root.appendChild(t); return t; })();
  root.addEventListener('mousemove', e => {
    const el = e.target.closest('[data-tip]'); if (!el) { tip.hidden = true; return; }
    const [a, b, c] = el.dataset.tip.split('|'); tip.innerHTML = `<b>${esc(a)}</b><span>${esc(b || '')}</span>${c ? `<small>${esc(c)}</small>` : ''}`; tip.hidden = false;
    const w = tip.offsetWidth, x = Math.min(window.innerWidth - w - 8, Math.max(8, e.clientX - w / 2)); tip.style.left = x + 'px'; tip.style.top = (e.clientY - tip.offsetHeight - 12) + 'px';
  });
  root.addEventListener('mouseleave', () => { tip.hidden = true; });
  $$('.az-tv', root).forEach(b => b.onclick = () => { const c = b.closest('.az-c'), t = $('.az-tbl', c), on = t.hidden; t.hidden = !on; $('.az-body', c).hidden = on; b.classList.toggle('primary', on); });
  if (onPick) $$('.dn-s,.dn-li,.tm-c,.azb-r', root).forEach(b => b.addEventListener('click', () => { const k = b.dataset.f || b.getAttribute('data-f'); if (k) onPick(k, b.dataset.v || b.getAttribute('data-v')); }));
  const ex = $('#bi-exp'); if (ex) ex.onclick = () => biExport(root, title);
}
/** يجمع بطاقات اللوحة (الرسم + جدوله) في ورقة واحدة → عارض المخرجات (PDF/Word/Excel/واتساب) */
function biExport(root, title) {
  const k = $('.az-k', root), cards = $$('.az-c', root);
  const body = (k ? `<div class="bi-pk">${$$('.kpi', k).map(x => `<div><span>${esc(($('span', x) || {}).textContent || '')}</span><b>${esc(($('b', x) || x).textContent.trim())}</b></div>`).join('')}</div>` : '')
    + cards.map(c => { const h = $('h3', c), b = $('.az-body', c), t = $('.az-tbl', c); return `<section class="bi-ps"><h4>${esc(h ? h.textContent : '')}</h4><div class="bi-pc">${b ? b.innerHTML : ''}</div>${t ? t.innerHTML : ''}</section>`; }).join('');
  const f = $$('.az-chip', root).map(c => c.textContent.replace('✕', '').trim()).join(' · ');
  showOutput(title, paper(title, body, { kind: 'تقرير تحليلي', sub: f || today() }), { fileName: title + ' ' + today(), waText: title + ' — ' + S.settings.company });
}

route('bi', () => {
  guard('reports');
  const q = CUR.q, pg = q.get('pg') || 'inv', cost = canCost();
  const per = q.get('p') || 'month', R0 = azRange(per, q), D = q.get('dept') || '', K = q.get('k') || '';
  const link = o => { const p = new URLSearchParams(CUR.q); for (const [k, v] of Object.entries(o)) v ? p.set(k, v) : p.delete(k); return '#/bi?' + p; };
  const set = o => go(link(o));
  const chip = (k, t) => `<span class="az-chip">${esc(t)} <a href="${link({ [k]: '' })}" title="إزالة">✕</a></span>`;
  const perBar = `<div class="chips">${Object.entries(AZ_P).map(([k, v]) => `<a class="chip ${k === per && !q.get('from') ? 'on' : ''}" href="${link({ p: k, from: '', to: '' })}">${v}</a>`).join('')}</div>`;
  const T = BI_PAGES.find(x => x[0] === pg) || BI_PAGES[1]; setTitle('ذكاء الأعمال — ' + T[1].replace(/^\S+\s/, ''));
  let html = '', kp = [], title = 'لوحة ' + T[1].replace(/^\S+\s/, '');
  const bs = myBranches(), sms = bs.map(b => stockMap(b.id));
  const qtyOf = id => r3(sum(sms, m => m[id] || 0));

  if (pg === 'inv') {
    const its = S.items.filter(i => isStock(i) && i.active !== false);
    const val = i => qtyOf(i.id) * (cost ? num(i.cost) : num(i.price));
    const lastIn = {}; for (const m of S.moves) if (m.qty > 0 && (!lastIn[m.itemId] || m.date > lastIn[m.itemId])) lastIn[m.itemId] = m.date;
    const lastOut = {}; for (const m of S.moves) if (m.qty < 0 && m.refType !== 'rsplit' && (!lastOut[m.itemId] || m.date > lastOut[m.itemId])) lastOut[m.itemId] = m.date;
    const rows = its.map(i => { const q0 = qtyOf(i.id); return { i, q: q0, v: r2(Math.max(0, q0) * (cost ? num(i.cost) : num(i.price))), age: lastIn[i.id] ? daysBetween(today(), lastIn[i.id]) : 9999, idle: lastOut[i.id] ? daysBetween(today(), lastOut[i.id]) : 9999 }; });
    const fr = rows.filter(r => !D || r.i.dept === D), withQ = fr.filter(r => r.q > 0.0001), TV = r2(sum(withQ, 'v'));
    const byDept = DEPTS.map(d => ({ id: d, k: d, v: r2(sum(rows.filter(r => r.i.dept === d && r.q > 0), 'v')), c: azDeptColor(d) })).filter(r => r.v > 0).sort(by(r => r.v, true));
    const pm = {}; for (const r of withQ) { const g = prodOf(r.i) || r.i.code; (pm[g] = pm[g] || { id: g, k: g + ' ' + (prodName(g) || r.i.name), v: 0, c: azDeptColor(r.i.dept) }).v += r.v; }
    const byProd = Object.values(pm).map(r => ({ ...r, v: r2(r.v) })).sort(by(r => r.v, true));
    const B5 = [['0-30', 0, 30], ['31-90', 31, 90], ['91-180', 91, 180], ['181-365', 181, 365], ['+365', 366, 1e9]];
    const aging = B5.map(([k, a, b], i) => ({ id: k, k: k + ' يوم', v: r2(sum(withQ.filter(r => r.age >= a && r.age <= b), 'v')), c: BI_SEQ[i] }));
    const stale = withQ.filter(r => r.idle > 180), out0 = fr.filter(r => r.q <= 0.0001).length, below = fr.filter(r => num(r.i.minQty) > 0 && r.q < num(r.i.minQty)).length;
    const cogs90 = sum(S.moves.filter(m => m.qty < 0 && SALE_OUT.includes(m.refType) && m.date >= addDays(today(), -89) && (!D || (item(m.itemId) || {}).dept === D)), m => -m.qty * num((item(m.itemId) || {}).cost)), cover = cogs90 > 0 ? Math.round(sum(withQ, r => r.q * num(r.i.cost)) / (cogs90 / 90)) : 0;
    kp = [dkpi(cost ? 'قيمة المخزون (بالتكلفة)' : 'قيمة المخزون (بسعر البيع)', money(TV), { cls: 'hero' }), dkpi('أصناف بالرصيد', withQ.length), dkpi('نافدة', out0, { cls: out0 ? 'warn' : 'ok', href: '#/reports?r=i-oos-demand' }), dkpi('تحت الحد الأدنى', below, { cls: below ? 'warn' : 'ok', href: '#/reorder' }), dkpi('راكد +180 يوم', money(sum(stale, 'v')), { s: stale.length + ' صنف', cls: stale.length ? 'warn' : '', href: '#/reports?r=i-stale' }), ...(cost ? [dkpi('أيام التغطية', cover ? cover + ' يوم' : '—', { s: 'حسب تكلفة مبيعات 90 يوم' })] : [])];
    const top = withQ.slice().sort(by(r => r.v, true)).slice(0, 10).map(r => ({ id: r.i.id, k: r.i.code + ' ' + r.i.name, v: r.v, c: azDeptColor(r.i.dept) }));
    html = `<div class="dgrid g21">${biCard('tm', 'خريطة المخزون حسب رقم الصنف', azTreemap(byProd, { max: 30 }), { tbl: biTbl(byProd.slice(0, 50), 'رقم الصنف'), hint: 'المساحة = القيمة، اللون = المجموعة' })}
      ${biCard('dept', 'القيمة حسب المجموعة', azDonut(byDept, { key: 'dept', sel: D, center: 'قيمة المخزون' }), { tbl: biTbl(byDept, 'المجموعة') })}</div>
      <div class="dgrid g3">${biCard('age', 'عمر المخزون (منذ آخر وارد)', azBars(aging, { dot: true }), { tbl: biTbl(aging, 'العمر') })}
      ${biCard('top', 'أعلى 10 أصناف قيمة', azBars(top, {}), { tbl: biTbl(top, 'الصنف') })}
      ${biCard('abc', 'تصنيف ABC (مبيعات 12 شهر)', (() => { const o = REPORTS.find(r => r.id === 'i-abcxyz').run({ to: today(), dept: D }); const m = { A: 0, B: 0, C: 0 }; o.rows.forEach(r => m[r.cls[0]] += r.v); return azDonut([['A', '#257de0'], ['B', '#f2a600'], ['C', '#8a948c']].map(([k, c]) => ({ id: k, k: 'فئة ' + k + ' (' + o.rows.filter(r => r.cls[0] === k).length + ')', v: r2(m[k]), c })), { center: 'مبيعات' }) + '<p class="small"><a href="#/reports?r=i-abcxyz">تحليل ABC-XYZ الكامل ←</a></p>'; })())}</div>`;
  } else if (pg === 'fin') {
    if (!cost) html = '<div class="card"><p class="muted">اللوحة المالية للمخوّلين برؤية التكلفة والأرباح فقط.</p></div>';
    else {
      const IS = incomeStatement({ from: R0.from, to: R0.to }), cash = accBalance(L('cashGroup'), { prefix: true }), bank = accBalance(L('bank'), { prefix: true }), ar = accBalance(L('ar')), ap = -accBalance(L('ap'));
      const tm = num(S.settings.targetMargin) || 35;
      kp = [dkpi('صافي المبيعات', money(IS.netSales), { cls: 'hero' }), dkpi('مجمل الربح', money(IS.gross), { s: 'الهامش ' + pct(IS.margin) }), dkpi('المصروفات', money(IS.totalExp)), dkpi('صافي الربح', money(IS.net), { cls: IS.net >= 0 ? 'ok' : 'bad' }), dkpi('النقدية والبنك', money(cash + bank), { href: '#/reports?r=acc-tb' }), dkpi('ذمم العملاء', money(ar), { href: '#/reports?r=acc-aging-c' }), dkpi('ذمم الموردين', money(ap), { href: '#/reports?r=acc-aging-s' })];
      const wf = [{ k: 'المبيعات', v: r2(IS.sales + IS.services), total: true }, { k: 'المرتجعات', v: -IS.returns }, { k: 'تكلفة المبيعات', v: -IS.cogs }, { k: 'المصروفات', v: -IS.totalExp }, { k: 'أخرى', v: IS.other }, { k: 'صافي الربح', v: IS.net, total: true }];
      const ms = []; { const d = new Date(monthOf(today()) + '-01'); d.setMonth(d.getMonth() - 11); for (let i = 0; i < 12; i++) { const m = d.toISOString().slice(0, 7); ms.push(m); d.setMonth(d.getMonth() + 1); } }
      const mIS = ms.map(m => incomeStatement({ from: m + '-01', to: m + '-31' }));
      const exps = IS.expenses.map(e => ({ id: e.acc, k: e.name, v: e.amount })).sort(by(r => r.v, true)); const ex8 = exps.slice(0, 7); if (exps.length > 7) ex8.push({ id: 'other', k: 'أخرى', v: r2(sum(exps.slice(7), 'v')), c: '#8a948c' });
      const AB = [['0-30', 0, 30], ['31-60', 31, 60], ['61-90', 61, 90], ['+90', 91, 1e9]], ag = AB.map(([k]) => ({ id: k, k: k + ' يوم', v: 0 }));
      for (const d of docsOf('inv', d => live(d) && d.method !== 'cash')) { const due = invDue(d); if (due <= 0.004) continue; const days = daysBetween(today(), d.dueDate || d.date); const i = AB.findIndex(([, a, b]) => days >= a && days <= b); ag[Math.max(0, i)].v = r2(ag[Math.max(0, i)].v + due); }
      ag.forEach((r, i) => r.c = ['#00b894', '#f2a600', '#f47230', '#ec4647'][i]);
      html = `<div class="dgrid g21">${biCard('wf', 'شلال الأرباح للفترة', azWaterfall(wf), { tbl: table([{ k: 'k', t: 'البند' }, { k: 'v', t: 'المبلغ', f: 'money' }], wf) })}
        ${biCard('gg', 'هامش الربح مقابل الهدف', azGauge(IS.margin, tm, { fmt: v => (Math.round(v * 10) / 10) + '%', label: 'هامش الربح' }) + `<p class="small muted c">الهدف ${tm}% — من «الهامش المستهدف» في الإعدادات</p>`)}</div>
        <div class="dgrid g21">${biCard('m12', 'الإيراد مقابل المصروفات — 12 شهر', azCols(ms.map(m => MONTHS[+m.slice(5) - 1].slice(0, 3)), mIS.map(x => x.netSales), mIS.map(x => r2(x.cogs + x.totalExp)), ['صافي المبيعات', 'التكلفة + المصروفات']), { tbl: table([{ k: 'm', t: 'الشهر' }, { k: 's', t: 'صافي المبيعات', f: 'money' }, { k: 'c', t: 'تكلفة المبيعات', f: 'money' }, { k: 'e', t: 'المصروفات', f: 'money' }, { k: 'n', t: 'صافي الربح', f: 'money' }], ms.map((m, i) => ({ m, s: mIS[i].netSales, c: mIS[i].cogs, e: mIS[i].totalExp, n: mIS[i].net }))) })}
        ${biCard('exp', 'توزيع المصروفات', azDonut(ex8, { center: 'المصروفات' }), { tbl: biTbl(exps, 'الحساب') })}</div>
        <div class="dgrid g21">${biCard('ar', 'أعمار ذمم العملاء', azBars(ag, { dot: true }), { tbl: biTbl(ag, 'العمر') })}
        ${biCard('liq', 'السيولة', azDonut([{ id: 'c', k: 'الصناديق', v: r2(Math.max(0, cash)), c: '#00b894' }, { id: 'b', k: 'البنوك', v: r2(Math.max(0, bank)), c: '#257de0' }, { id: 'ar', k: 'ذمم العملاء', v: r2(Math.max(0, ar)), c: '#f2a600' }], { center: 'أصول سائلة' }))}</div>`;
    }
  } else if (pg === 'cust') {
    const cash = (cashCustomer() || {}).id, ls = saleLines({ from: R0.from, to: R0.to, b: '' }).filter(l => bs.some(b => b.id === l.branch));
    const invs = new Map(); ls.forEach(l => invs.set(l.no, l.doc));
    const bc = {}; for (const d of invs.values()) { const k = d.partner === cash ? '' : d.partner; if (!k) continue; const o = bc[k] || (bc[k] = { id: k, k: (cust(k) || {}).name || '—', v: 0, n: 0 }); o.v = r2(o.v + docTotals(d).total); o.n++; }
    const cs = Object.values(bc).sort(by(r => r.v, true));
    const firstOf = {}; for (const d of S.docs) if (d.type === 'inv' && live(d) && (!firstOf[d.partner] || d.date < firstOf[d.partner])) firstOf[d.partner] = d.date;
    const nw = cs.filter(c => firstOf[c.id] >= R0.from).length, rep = cs.filter(c => c.n > 1 || firstOf[c.id] < R0.from).length;
    const cashT = r2(sum([...invs.values()].filter(d => d.partner === cash), d => docTotals(d).total)), allT = r2(sum([...invs.values()], d => docTotals(d).total));
    kp = [dkpi('عملاء اشتروا', cs.length, { cls: 'hero' }), dkpi('عملاء جدد', nw), dkpi('عملاء عائدون', rep, { s: cs.length ? pct(rep / cs.length * 100) : '' }), dkpi('متوسط قيمة العميل', money(cs.length ? sum(cs, 'v') / cs.length : 0)), dkpi('مبيعات العميل النقدي', money(cashT), { s: allT ? pct(cashT / allT * 100) + ' من المبيعات' : '' })];
    const pm = {}; for (const d of invs.values()) { const k = payLabel(d) || PAY[d.method] || d.method; pm[k] = r2((pm[k] || 0) + docTotals(d).total); }
    const pays = Object.entries(pm).map(([k, v], i) => ({ id: k, k, v, c: AZ_PAL[i % AZ_PAL.length] }));
    // RFM على 12 شهر
    const y0 = addDays(today(), -364), rf = {}; for (const d of S.docs) { if (d.type !== 'inv' || !live(d) || d.date < y0 || d.partner === cash) continue; const o = rf[d.partner] || (rf[d.partner] = { last: '', f: 0, m: 0 }); if (d.date > o.last) o.last = d.date; o.f++; o.m += docTotals(d).total; }
    const rl = Object.entries(rf), q3 = (a, v) => { const s = a.slice().sort((x, y) => x - y); return v <= s[Math.floor(s.length / 3)] ? 1 : v <= s[Math.floor(s.length * 2 / 3)] ? 2 : 3; };
    const recs = rl.map(([, o]) => -daysBetween(today(), o.last)), fs = rl.map(([, o]) => o.f), mm = rl.map(([, o]) => o.m);
    const SEG = { 'أبطال': '#00b894', 'مخلصون': '#257de0', 'واعدون': '#6a4ce2', 'معرّضون للفقد': '#f47230', 'خاملون': '#8a948c' }, sg = {};
    rl.forEach(([id, o], i) => { const R = q3(recs, recs[i]), F = q3(fs, o.f), M = q3(mm, o.m); const s = R === 3 && F + M >= 5 ? 'أبطال' : F + M >= 5 ? (R >= 2 ? 'مخلصون' : 'معرّضون للفقد') : R === 3 ? 'واعدون' : R === 1 ? 'خاملون' : 'معرّضون للفقد'; (sg[s] = sg[s] || { id: s, k: s, v: 0, n: 0, c: SEG[s] }).v += o.m; sg[s].n++; });
    const segs = Object.keys(SEG).filter(k => sg[k]).map(k => ({ ...sg[k], v: r2(sg[k].v), k: k + ' (' + sg[k].n + ')' }));
    const city = {}; for (const c of cs) { const k = (cust(c.id) || {}).city || 'غير محدد'; city[k] = r2((city[k] || 0) + c.v); }
    const cities = Object.entries(city).map(([k, v]) => ({ id: k, k, v })).sort(by(r => r.v, true)).slice(0, 8);
    html = `<div class="dgrid g21">${biCard('top', 'أعلى 10 عملاء', azBars(cs.slice(0, 10).map(c => ({ ...c, sub: c.n + ' بيان بيع' })), {}), { tbl: biTbl(cs, 'العميل', 'المشتريات', [{ k: 'n', t: 'بيانات البيع', f: 'num' }]) })}
      ${biCard('rfm', 'شرائح العملاء RFM <small class="muted">12 شهر</small>', azDonut(segs, { center: 'قيمة الشرائح' }), { tbl: table([{ k: 'k', t: 'الشريحة' }, { k: 'v', t: 'المشتريات', f: 'money' }], segs), hint: 'الحداثة × التكرار × القيمة' })}</div>
      <div class="dgrid g21">${biCard('city', 'المبيعات حسب المدينة', azBars(cities, {}), { tbl: biTbl(cities, 'المدينة') })}
      ${biCard('pay', 'طرق الدفع', azDonut(pays, { center: 'المبيعات' }), { tbl: biTbl(pays, 'الطريقة') })}</div>`;
  } else if (pg === 'promo') {
    const invs = docsOf('inv', d => live(d) && d.date >= R0.from && d.date <= R0.to && bs.some(b => b.id === d.branch));
    const bp = {}, typ = {}; let manual = 0, promoT = 0, withP = 0;
    for (const d of invs) {
      let has = false;
      for (const l of d.lines) {
        const g = lineGross(l), pd = num(l.promoDisc), md = Math.max(0, num(l.disc) - pd);
        manual = r2(manual + g * md / 100);
        const cpa = l.cpa || {}, cpaT = sum(Object.values(cpa), v => num(v)), base = r2(g * pd / 100 - cpaT);
        const add = (id, v) => { if (v <= 0.004) return; has = true; promoT = r2(promoT + v); const p = S.promos.find(x => x.id === id), nm = id === 'loyalty' ? 'نقاط الولاء' : p ? p.name : 'عرض محذوف'; (bp[id] = bp[id] || { id, k: nm, v: 0 }).v = r2(bp[id].v + v); const t = id === 'loyalty' ? 'نقاط الولاء' : p ? (PROMO_T[p.type] || p.type) : '—'; typ[t] = r2((typ[t] || 0) + v); };
        if (l.promoId) add(l.promoId, base); for (const [id, v] of Object.entries(cpa)) add(id, num(v));
      }
      if (has) withP++;
    }
    const rows = Object.values(bp).sort((a, b) => b.v - a.v), types = Object.entries(typ).map(([k, v], i) => ({ id: k, k, v, c: AZ_PAL[i % AZ_PAL.length] }));
    const act = (S.promos || []).filter(p => promoState(p) === 'on').length, cps = (S.promos || []).filter(p => p.type === 'coupon'), L0 = loyaltyCfg();
    const pts = L0.on ? sum(S.customers.filter(c => !c.cash), c => custPoints(c.id)) : 0;
    kp = [dkpi('توفير العملاء من العروض', money(promoT), { cls: 'hero' }), dkpi('بيانات بيع فيها عرض', invs.length ? pct(withP / invs.length * 100) : '0%', { s: withP + ' من ' + invs.length }), dkpi('خصومات يدوية', money(manual)), dkpi('عروض فعّالة الآن', act, { href: '#/pricing?t=promos' }), dkpi('كوبونات', cps.length, { s: cps.filter(p => promoUsage(p).uses > 0).length + ' مستخدم' }), ...(L0.on ? [dkpi('نقاط ولاء قائمة', fmtQ(pts), { s: 'تعادل ' + money(pts * num(L0.pointValue)) })] : [])];
    html = `<div class="dgrid g21">${biCard('by', 'التوفير حسب العرض', azBars(rows.slice(0, 12), {}), { tbl: biTbl(rows, 'العرض', 'التوفير') })}
      ${biCard('typ', 'حسب نوع العرض', azDonut(types, { center: 'التوفير' }), { tbl: biTbl(types, 'النوع', 'التوفير') })}</div>
      <div class="dgrid g21">${biCard('mx', 'العروض مقابل الخصم اليدوي', azDonut([{ id: 'p', k: 'خصم العروض', v: promoT, c: '#00b894' }, { id: 'm', k: 'خصم يدوي', v: manual, c: '#f47230' }], { center: 'إجمالي الخصم' }))}
      ${biCard('lnk', 'تقارير العروض', `<div class="bi-links"><a class="btn" href="#/reports?r=q-promo-effect">أثر العروض على المبيعات</a><a class="btn" href="#/reports?r=q-disc-seller">الخصومات حسب البائع</a><a class="btn" href="#/reports?r=k-disc-over">خصومات فوق الصلاحية</a><a class="btn" href="#/pricing?t=promos">إدارة العروض</a></div>`)}</div>`;
  }
  const filt = [D && chip('dept', D)].filter(Boolean);
  view().innerHTML = `<div class="az">${biNav(pg)}<div class="az-sl card">${['fin', 'cust', 'promo'].includes(pg) ? perBar : ''}<div class="az-f">${['fin', 'cust', 'promo'].includes(pg) ? `<label>من <input type="date" id="az-from" value="${esc(R0.from)}"></label><label>إلى <input type="date" id="az-to" value="${esc(R0.to)}"></label>` : ''}${pg === 'inv' ? `<select id="az-d">${opt('', 'كل المجموعات', D)}${DEPTS.map(d => opt(d, d, D)).join('')}</select>` : ''}</div>
    ${filt.length ? `<div class="az-act"><span class="muted small">الفلاتر:</span>${filt.join('')}</div>` : '<div class="az-act muted small">اضغط على أي شريحة أو مربع لفلترة اللوحة، و«▦ جدول» لعرض الأرقام.</div>'}</div>
    ${kp.length ? `<div class="kpis dash-k az-k">${kp.join('')}</div>` : ''}${html}</div>`;
  const fr = $('#az-from'), to = $('#az-to'); if (fr) fr.onchange = to.onchange = () => set({ from: fr.value, to: to.value });
  const dd = $('#az-d'); if (dd) dd.onchange = e => set({ dept: e.target.value });
  biBind($('.az', view()), title + ' — ' + (pg === 'inv' ? today() : R0.from + ' ← ' + R0.to), (k, v) => { if (k === 'dept') set({ dept: D === v ? '' : v }); });
});
