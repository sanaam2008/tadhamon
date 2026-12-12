/* =====================================================================
   الجرد: جلسة بتجميد الرصيد ← إدخال بالمسح أو يدوياً أو Excel أو CSV
   ← الفروقات (مع حد السماح) ← اعتماد ← تسوية مرحّلة بقيدها
   ===================================================================== */
const COUNT_ST = { open: 'مفتوح للعد', posted: 'مرحّل', cancelled: 'ملغي' };
const ckey = (rollId, itemId) => rollId ? 'r:' + rollId : 'i:' + itemId;
function countSnapshot(branch, dept, o = {}) {
  const snap = [], due = o.abc ? new Set(abcDue(branch).map(x => x.it.id)) : null, zone = String(o.zone || '').toUpperCase();
  for (const it of S.items.filter(i => isStock(i) && (!dept || i.dept === dept) && (!due || due.has(i.id)))) {
    if (isRollItem(it)) for (const r of rollsOf(it.id, branch).filter(r => !zone || (r.loc || '').startsWith(zone))) snap.push({ key: ckey(r.id), itemId: it.id, rollId: r.id, rollNo: r.no, loc: r.loc || '', book: r.rem, cost: it.cost });
    else if (!zone) { const q = stockQty(it.id, branch); snap.push({ key: ckey('', it.id), itemId: it.id, rollId: '', rollNo: '', loc: '', book: q, cost: it.cost }); }
  }
  return snap;
}
const countOf = id => S.counts.find(c => c.id === id);
function countRows(c) {
  const rows = c.snap.map(s0 => { const it = item(s0.itemId) || {}, s = s0.cost == null ? { ...s0, cost: num(it.cost) } : s0; const cnt = c.counted[s.key]; const diff = cnt == null ? null : r3(cnt - s.book); return { ...s, code: it.code, name: it.name, unit: it.unit, counted: cnt, first: (c.first || {})[s.key], rc: (c.recount || []).includes(s.key), diff, value: diff == null ? null : r2(diff * s.cost), pct: diff == null || !s.book ? (diff ? 100 : 0) : r2(diff / s.book * 100) }; });
  for (const x0 of c.extra || []) { const x = x0.cost == null ? { ...x0, cost: num((item(x0.itemId) || {}).cost) } : x0; rows.push({ ...x, book: 0, diff: x.counted, value: r2(x.counted * x.cost), pct: 100, extra: true }); }
  return rows;
}
const overLimit = r => r.diff != null && (Math.abs(r.value) > num(S.settings.countAmt || 500) || Math.abs(r.pct) > num(S.settings.countPct || 2));

route('count', id => {
  guard('inventory');
  if (id) return countPage(countOf(id));
  setTitle('الجرد');
  const rows = S.counts.slice().reverse();
  view().innerHTML = `<div class="toolbar"><button class="btn primary" id="cn-new">+ جرد جديد</button><span class="muted small">طرق الإدخال: المسح بالقارئ أو الكاميرا · يدوي · Excel · CSV من أجهزة الجرد</span></div>
    <div class="card">${table([{ k: 'no', t: 'الرقم' }, { k: 'b', t: 'الفرع', v: c => branchName(c.branch) }, { k: 'dept', t: 'النطاق', v: c => c.dept || 'كل الأصناف' }, { k: 'at', t: 'التجميد', v: c => c.createdAt.slice(0, 16).replace('T', ' ') }, { k: 'p', t: 'المعدود', v: c => Object.keys(c.counted).length + ' / ' + c.snap.length }, { k: 's', t: 'الحالة', f: 'html', v: c => badge(COUNT_ST[c.status], c.status === 'posted' ? 'ok' : c.status === 'open' ? 'warn' : 'muted') }], rows, { onRow: 1, empty: 'لا توجد جلسات جرد' })}</div>`;
  bindRows(view(), rows, c => go('#/count/' + c.id));
  $('#cn-new').onclick = async () => {
    const r = await modal('جرد جديد', `${fld('الفرع', `<select id="cn-b">${branchOptions(defaultBranch())}</select>`)}${fld('النطاق', `<select id="cn-d">${opt('', 'كل الأصناف')}${DEPTS.map(d => opt(d, d)).join('')}</select>`)}${fld('جرد دوري ABC: الأصناف المستحقة فقط', '<input type="checkbox" id="cn-abc">', 'chk')}${fld('المنطقة/الرف (للمستودع الرئيسي)', '<input id="cn-z" dir="ltr" placeholder="مثال A أو A-03">')}${fld('عدّ أعمى (لا تظهر الكمية الدفترية للعدّاد)', '<input type="checkbox" id="cn-bl" checked>', 'chk')}<p class="muted small">يُجمَّد الرصيد الدفتري الآن. الفرق يُحسب على هذا التجميد، فالبيع أثناء الجرد لا يفسد النتيجة.</p>`, {
      actions: [{ label: 'تجميد وبدء الجرد', cls: 'primary', onClick: ov => ({ b: $('#cn-b', ov).value, d: $('#cn-d', ov).value, bl: $('#cn-bl', ov).checked, abc: $('#cn-abc', ov).checked, z: $('#cn-z', ov).value.trim().toUpperCase() }) }, { label: 'إلغاء', value: null }]
    });
    if (!r) return;
    const c = { id: uid(), no: nextNo('CNT', 4), branch: r.b, dept: r.d + (r.abc ? ' · دوري ABC' : '') + (r.z ? ' · ' + r.z : ''), blind: r.bl, abc: r.abc, zone: r.z, status: 'open', createdAt: new Date().toISOString(), by: me().name, snap: countSnapshot(r.b, r.d, { abc: r.abc, zone: r.z }), counted: {}, entries: [], extra: [] };
    if (!c.snap.length) return toast('ما فيه أصناف في هذا النطاق' + (r.abc ? ' (لا يوجد مستحق للجرد الدوري)' : ''), 'warn');
    S.counts.push(c); logAct('تجميد جرد', c.no + ' — ' + branchName(c.branch)); commit(); go('#/count/' + c.id);
  };
});
function countPage(c) {
  if (!c) return go('#/count');
  setTitle('جرد ' + c.no);
  const open = c.status === 'open', priv = isManager(me()) || ['accountant', 'storekeeper'].includes(me().role);
  const showBook = !c.blind || !open || priv && CUR.q.get('book');
  const rows = countRows(c), done = rows.filter(r => r.counted != null).length;
  const flagged = rows.filter(overLimit);
  const tv = r2(sum(rows.filter(r => r.diff != null), 'value'));
  const flt = CUR.q.get('f') || '';
  const shown = rows.filter(r => !flt || (flt === 'todo' ? r.counted == null : flt === 'diff' ? r.diff : flt === 'flag' ? overLimit(r) : true));
  view().innerHTML = `<div class="toolbar"><a class="btn" href="#/count">→ الجرد</a>${badge(COUNT_ST[c.status], open ? 'warn' : 'ok')}<b>${esc(branchName(c.branch))}</b><span class="muted small">${esc(c.dept || 'كل الأصناف')} · تجميد ${esc(c.createdAt.slice(0, 16).replace('T', ' '))}</span></div>
    ${kpis([{ t: 'المعدود', v: done + ' / ' + rows.length }, { t: 'بفرق', v: rows.filter(r => r.diff).length }, { t: 'فوق حد السماح', v: flagged.length, cls: flagged.length ? 'warn' : '' }, ...(canCost() ? [{ t: 'صافي قيمة الفروقات', v: money(tv), cls: tv < 0 ? 'bad' : '' }] : [])])}
    ${open ? `<div class="card"><h3>إدخال العد</h3>
      <div class="row">${fld('امسح (رول، صنف، أو موقع LOC-)', '<input id="cs-in" dir="ltr" autocomplete="off" placeholder="وجّه القارئ هنا">')}<button class="btn" id="cs-cam">📷 كاميرا</button>${fld('الموقع الحالي', `<input id="cs-loc" dir="ltr" value="${esc(c.curLoc || '')}" placeholder="A-01-1">`)}</div>
      <div class="toolbar"><button class="btn" id="cs-sheet">⬇ ورقة العد (Excel)</button><label class="btn">⬆ رفع ورقة العد (Excel)<input type="file" id="cs-xl" accept=".xlsx,.xls" hidden></label><label class="btn">⬆ ملف CSV من جهاز الجرد<input type="file" id="cs-csv" accept=".csv,.txt" hidden></label><button class="btn" id="cs-print">🖨 قائمة العد (طباعة)</button>${c.blind && priv ? `<a class="btn sm" href="#/count/${c.id}?book=${showBook ? '' : 1}">${showBook ? 'إخفاء' : 'إظهار'} الدفتري</a>` : ''}</div>
      <p class="muted small">مسح رول = موجود بطوله الدفتري (عدّل الطول إذا قسته). مسح صنف بالقطعة = +1. مسح ملصق موقع يحدد الموقع للرولات التالية.</p></div>` : ''}
    <div class="card"><div class="toolbar">${[['', 'الكل'], ['todo', 'لم يُعد'], ['diff', 'بفرق'], ['flag', 'فوق الحد']].map(([k, t]) => `<a class="btn sm ${flt === k ? 'primary' : ''}" href="#/count/${c.id}?f=${k}${showBook && c.blind ? '&book=1' : ''}">${t}</a>`).join('')}</div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>الصنف</th><th>الرول</th><th>الموقع</th>${showBook ? '<th>الدفتري</th>' : ''}<th>المعدود</th>${showBook ? '<th>الفرق</th>' : ''}${showBook && canCost() ? '<th>القيمة</th>' : ''}<th></th></tr></thead><tbody>
      ${shown.map(r => `<tr class="${overLimit(r) && showBook ? 'flagrow' : ''}"><td>${esc(r.code + ' ' + r.name)}${r.extra ? ' ' + badge('غير متوقع', 'bad') : ''}</td><td class="nw" dir="ltr">${esc(r.rollNo || '—')}</td><td class="nw" dir="ltr">${esc(r.loc || '')}</td>${showBook ? `<td class="n">${fmtQ(r.book)}</td>` : ''}
        <td>${open && !r.extra ? `<input class="cs-q" data-k="${r.key}" type="number" step="0.01" value="${r.counted ?? ''}" style="width:96px">` : `<span class="n">${r.counted == null ? '—' : fmtQ(r.counted)}</span>`}</td>${showBook ? `<td class="n ${r.diff < 0 ? 'bad' : ''}">${r.diff == null ? '' : fmtQ(r.diff)}</td>` : ''}${showBook && canCost() ? `<td class="n">${r.value == null ? '' : fmt(r.value)}</td>` : ''}<td>${r.rc ? badge(r.counted == null ? 'إعادة عد مطلوبة' : 'أُعيد العد', r.counted == null ? 'warn' : 'ok') + (showBook && r.first != null ? ' <small class="muted">العد الأول ' + fmtQ(r.first) + '</small>' : '') : overLimit(r) && showBook ? badge('أعد العد', 'warn') : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">لا شيء</td></tr>'}</tbody></table></div></div>
    ${open && priv ? `<div class="toolbar sticky-actions">${fld('غير المعدود', `<select id="cs-un">${opt('skip', 'يُستبعد من التسوية')}${opt('zero', 'يُعتبر صفراً (مفقود)')}</select>`)}<button class="btn" id="cs-rc">🔁 إعادة عد للفروقات فوق الحد</button><button class="btn primary" id="cs-post">اعتماد الجرد وترحيل الفروقات</button><button class="btn danger" id="cs-cancel">إلغاء الجلسة</button></div>` : ''}
    ${c.adjNo ? `<div class="alert info">رُحّلت الفروقات بالتسوية <a href="#/doc/adj/${c.adjId}">${esc(c.adjNo)}</a> — اعتمدها ${esc(c.postedBy || '')}</div>` : ''}`;
  if (!open) return;
  const save = (key, q, method) => { if (q === '' || q == null) delete c.counted[key]; else c.counted[key] = r3(num(q)); c.entries.push({ at: new Date().toISOString(), by: me().name, method, key, qty: q }); commit(); };
  $$('.cs-q').forEach(el => el.onchange = () => { save(el.dataset.k, el.value, 'يدوي'); countPage(c); });
  const onScan = raw => {
    const p = parseScan(raw); if (!p) return toast('غير معروف: ' + raw, 'err');
    if (p.kind === 'loc') { c.curLoc = p.loc; $('#cs-loc').value = p.loc; commit(); return toast('الموقع: ' + p.loc); }
    const loc = $('#cs-loc').value.trim().toUpperCase(); c.curLoc = loc;
    if (p.kind === 'roll') {
      const s = c.snap.find(x => x.rollId === p.roll.id);
      if (loc) p.roll.loc = loc;
      if (!s) { if (!(c.extra || []).some(x => x.rollId === p.roll.id)) { const it = p.item; (c.extra = c.extra || []).push({ key: ckey(p.roll.id), itemId: it.id, rollId: p.roll.id, rollNo: p.roll.no, loc, counted: rollRemaining(p.roll.id), cost: it.cost, code: it.code, name: it.name }); } commit(); toast('رول غير مسجل في هذا الفرع: ' + p.roll.no + ' (' + branchName(p.roll.branch) + ')', 'warn'); return countPage(c); }
      if (c.counted[s.key] == null) save(s.key, s.book, 'مسح'); toast('✓ ' + p.roll.no); return countPage(c);
    }
    if (p.kind === 'piece') { const s = c.snap.find(x => x.itemId === p.item.id && x.rollId && Math.abs(x.book - p.qty) < 0.001 && c.counted[x.key] == null); if (s) { save(s.key, s.book, 'مسح'); return countPage(c); } return toast('لا توجد قطعة مطابقة لم تُعد', 'warn'); }
    const s = c.snap.find(x => x.itemId === p.item.id && !x.rollId);
    if (!s) return toast(isRollItem(p.item) ? 'صنف بالرولات: امسح ملصق الرول نفسه' : 'الصنف خارج نطاق هذا الجرد', 'warn');
    save(s.key, num(c.counted[s.key] || 0) + 1, 'مسح'); countPage(c);
  };
  const inp = $('#cs-in'); inp.onkeydown = e => { if (e.key === 'Enter') { const v = inp.value; inp.value = ''; onScan(v); } };
  if (matchMedia('(min-width:900px)').matches) inp.focus();
  $('#cs-loc').onchange = e => { c.curLoc = e.target.value.trim().toUpperCase(); commit(); };
  $('#cs-cam').onclick = async () => { const v = await scanCamera('مسح الجرد'); if (v) onScan(v); };
  $('#cs-print').onclick = () => showOutput('قائمة العد ' + c.no, paper('قائمة العد ' + c.no, metaGrid([['الفرع', branchName(c.branch)], ['النطاق', c.dept || 'كل الأصناف'], ['التجميد', c.createdAt.slice(0, 16).replace('T', ' ')], ['النوع', c.blind ? 'عدّ أعمى' : 'بالكمية الدفترية']]) + table([{ k: 'code', t: 'رقم الصنف' }, { k: 'name', t: 'الصنف' }, { k: 'rollNo', t: 'الرول' }, { k: 'loc', t: 'الموقع' }, ...(c.blind ? [] : [{ k: 'book', t: 'الدفتري', f: 'num' }]), { k: 'x', t: 'المعدود', v: () => '' }, { k: 'y', t: 'ملاحظة', v: () => '' }], countRows(c).filter(r => !r.extra)), { kind: 'محضر جرد', sigs: [{ role: 'العدّاد' }, { role: 'أمين المستودع' }, { role: 'مدير الفرع' }] }), { fileName: 'قائمة-العد-' + c.no });
  $('#cs-sheet').onclick = () => {
    const aoa = [['المفتاح (لا تعدّله)', 'رقم الصنف', 'الصنف', 'الرول', 'الموقع', ...(c.blind ? [] : ['الدفتري']), 'المعدود']].concat(countRows(c).filter(r => !r.extra).map(r => [r.key, r.code, r.name, r.rollNo, r.loc, ...(c.blind ? [] : [r.book]), r.counted ?? '']));
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 22 }, { wch: 10 }, { wch: 34 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 10 }];
    const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, 'العد'); XLSX.writeFile(wb, 'ورقة-العد-' + c.no + '.xlsx');
  };
  $('#cs-xl').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const wb = await xlsxRead(await f.arrayBuffer(), { type: 'array' }); const rs = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      let n = 0, bad = 0;
      for (const r of rs) { const k = String(r['المفتاح (لا تعدّله)'] || '').trim(), q = r['المعدود']; if (!k || q === '' || q == null) continue; if (!c.snap.some(s => s.key === k)) { bad++; continue; } save(k, q, 'Excel'); n++; }
      toast(`تم إدخال ${n} سطر من Excel${bad ? ' — ' + bad + ' سطر بمفتاح غير معروف' : ''}`, bad ? 'warn' : 'ok'); countPage(c);
    } catch (err) { toast('ملف غير صالح: ' + err.message, 'err'); }
  };
  $('#cs-csv').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const lines = (await f.text()).split(/\r?\n/).map(l => l.split(/[,;\t]/).map(x => x.trim())).filter(l => l[0]);
    let n = 0, un = [];
    for (const [code, qs] of lines) {
      if (/barcode|كود|الكود/i.test(code)) continue;
      const p = parseScan(code); if (!p || p.kind === 'loc') { un.push(code); continue; }
      if (p.kind === 'roll') { const s = c.snap.find(x => x.rollId === p.roll.id); if (!s) { un.push(code); continue; } save(s.key, qs === '' || qs == null ? s.book : qs, 'CSV'); n++; }
      else { const s = c.snap.find(x => x.itemId === p.item.id && !x.rollId); if (!s) { un.push(code); continue; } save(s.key, num(c.counted[s.key] || 0) + (qs === '' || qs == null ? 1 : num(qs)), 'CSV'); n++; }
    }
    toast(`CSV: ${n} سطر${un.length ? ' — غير معروف: ' + un.slice(0, 5).join('، ') : ''}`, un.length ? 'warn' : 'ok'); countPage(c);
  };
  const pb = $('#cs-post'); if (pb) pb.onclick = async () => {
    try {
      const pendRc = countRows(c).filter(r => r.rc && r.counted == null);
      if (pendRc.length) throw new Error('باقي ' + pendRc.length + ' سطر ينتظر إعادة العد: ' + pendRc.slice(0, 5).map(r => r.rollNo || r.code).join('، '));
      const zero = $('#cs-un').value === 'zero';
      const rs = countRows(c).map(r => r.counted == null && zero ? { ...r, counted: 0, diff: -r.book, value: r2(-r.book * r.cost) } : r).filter(r => r.diff && !r.extra);
      if ((c.extra || []).length) toast('الرولات غير المتوقعة لا تُسوّى هنا — حوّلها بسند تحويل من فرعها', 'warn');
      if (!rs.length) { if (!(await confirmBox('لا توجد فروقات. إغلاق الجرد بدون تسوية؟'))) return; c.status = 'posted'; c.postedBy = me().name; commit(); return countPage(c); }
      const fl = rs.filter(overLimit);
      if (!(await confirmBox(`ترحيل ${rs.length} فرق بقيمة ${money(sum(rs, 'value'))}؟` + (fl.length ? `\n${fl.length} فرق فوق حد السماح يحتاج اعتماد المدير العام.` : '')))) return;
      let ap = me();
      if (fl.length && !['owner', 'gm'].includes(ap.role)) { ap = await managerPin('اعتماد فروقات جرد فوق حد السماح', u => ['owner', 'gm'].includes(u.role)); if (!ap) return; }
      const d = { id: uid(), type: 'adj', date: today(), branch: c.branch, reason: 'فرق جرد', status: 'draft', notes: 'من جلسة الجرد ' + c.no + ' — اعتمد ' + ap.name, lines: rs.map(r => ({ itemId: r.itemId, rollId: r.rollId, qty: r.diff })) };
      S.docs.push(d);
      try { postDoc(d); } catch (e) { S.docs = S.docs.filter(x => x !== d); throw e; }
      c.status = 'posted'; c.adjId = d.id; c.adjNo = d.no; c.postedBy = ap.name; c.postedAt = new Date().toISOString();
      logAct('ترحيل جرد', c.no + ' ← ' + d.no); commit(); toast('تم ترحيل التسوية ' + d.no); countPage(c);
    } catch (e) { toast(e.message, 'err'); }
  };
  const rcb = $('#cs-rc'); if (rcb) rcb.onclick = () => { const n = requestRecount(c); toast(n ? 'طُلبت إعادة عد ' + n + ' سطر — العد الأول محفوظ' : 'لا توجد فروقات فوق الحد تحتاج إعادة عد', n ? 'warn' : 'ok'); countPage(c); };
  const cb = $('#cs-cancel'); if (cb) cb.onclick = async () => { if (await confirmBox('إلغاء جلسة الجرد؟ (لا يغيّر المخزون)')) { c.status = 'cancelled'; commit(); go('#/count'); } };
}
route('stocktake', () => go('#/count'));
/** إعادة العد: الفروقات فوق حد السماح تُفرّغ ويُحفظ عدها الأول، ولا يُعتمد الجرد قبل إعادة عدّها */
function requestRecount(c) {
  let n = 0; c.first = c.first || {}; c.recount = c.recount || [];
  for (const r of countRows(c)) if (!r.extra && !r.rc && overLimit(r)) { c.first[r.key] = r.counted; delete c.counted[r.key]; c.recount.push(r.key); n++; }
  if (n) { c.entries.push({ at: new Date().toISOString(), by: me().name, method: 'طلب إعادة عد', key: '', qty: n }); logAct('طلب إعادة عد', c.no + ' — ' + n + ' سطر'); commit(); }
  return n;
}
