/* =====================================================================
   إعادة تقسيم الأوصال (الرولات والقطع)
   - يصحّح تقسيم الأمتار بين الرولات ليطابق القطع الفعلية في المستودع
   - شرط أساسي: مجموع القطع الجديدة = مجموع المتبقي في الرولات المختارة
     (أي فرق في الكمية يُعالج بالجرد/التسوية، وليس هنا)
   - التنفيذ: حركة خروج لكل رول قديم وحركة دخول لكل رول جديد بنفس التكلفة
     ← لا يتغير رصيد الصنف ولا قيمته، ولا يُنشأ قيد محاسبي
   - كل رول جديد يحمل مصدره (رقم العملية والرولات الأصلية) للتتبّع
   - لا تصنيف آلي للقطع الصغيرة: تدخل كرولات عادية ويصنّفها المسؤول لاحقاً
   ===================================================================== */
XPERMS.roll_split = ['إعادة تقسيم الأوصال (الرولات والقطع)', ['owner', 'gm', 'branch_manager', 'storekeeper']];

/** الرولات اللي ما يصح تقسيمها الحين وسبب كل واحد */
function rsplitBusy() {
  const busy = {}, put = (id, why) => { if (id && !busy[id]) busy[id] = why; };
  for (const r of S.rolls) {
    if (r.branch === 'transit') put(r.id, 'في الطريق (تحويل)');
    else if (r.damaged) put(r.id, 'مُعلّم تالف');
    else if (resActive(r)) put(r.id, 'محجوز لـ ' + partyName(r.res.partner));
  }
  for (const d of S.docs) {
    if (['draft', 'waiting', 'confirmed', 'sent'].includes(d.status)) for (const l of d.lines || []) put(l.rollId, 'في ' + ((DOC_TYPES[d.type] || {}).t || d.type) + ' ' + (d.no || '') + ' غير مكتمل');
    if (typeof gpTracked === 'function' && gpTracked(d)) for (const l of gpSrcLines(d)) if (l.rollId && gpQty(d.id, l.i, true) + 0.0001 < l.qty) put(l.rollId, 'بانتظار الخروج من الباب — ' + d.no);
  }
  return busy;
}
/** «10, 6, 5» أو «10×2 6» ← [10, 6, 5] أو [10, 10, 6] */
function rsplitParse(txt) {
  const out = [];
  for (const tok of String(txt || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').split(/[\s,،;+\n]+/).filter(Boolean)) {
    const m = tok.match(/^(\d+(?:\.\d+)?)(?:[x×*](\d+))?$/i);
    if (!m) throw new Error('قيمة غير مفهومة: ' + tok);
    const len = r3(num(m[1])), n = m[2] ? parseInt(m[2], 10) : 1;
    if (!(len > 0)) throw new Error('طول القطعة لازم أكبر من صفر');
    if (n < 1 || n > 200) throw new Error('عدد التكرار غير منطقي: ' + tok);
    for (let k = 0; k < n; k++) out.push(len);
  }
  return out;
}
/** تنفيذ إعادة التقسيم — يرجع رقم العملية والرولات الجديدة */
function rsplitApply({ branch, itemId, rollIds, pieces, note }) {
  if (!canX('roll_split')) throw new Error('ما عندك صلاحية إعادة تقسيم الأوصال');
  if (!myBranches().some(b => b.id === branch)) throw new Error('الفرع خارج صلاحيتك');
  const it = item(itemId); if (!isRollItem(it)) throw new Error('اختر صنفاً بالرولات');
  const ids = [...new Set(rollIds || [])]; if (!ids.length) throw new Error('اختر الرولات الحالية');
  const busy = rsplitBusy(), olds = ids.map(id => roll(id));
  for (const r of olds) {
    if (!r || r.itemId !== itemId || r.branch !== branch) throw new Error('رول غير تابع للصنف أو الفرع المختار');
    if (busy[r.id]) throw new Error('الرول ' + r.no + ': ' + busy[r.id]);
  }
  const rems = olds.map(r => rollRemaining(r.id));
  if (rems.some(x => x <= 0.0001)) throw new Error('فيه رول مستنفد ضمن الاختيار');
  pieces = (pieces || []).map(x => r3(num(x))).filter(x => x > 0);
  if (!pieces.length) throw new Error('أدخل القطع الفعلية');
  const tOld = r3(rems.reduce((a, b) => a + b, 0)), tNew = r3(pieces.reduce((a, b) => a + b, 0));
  if (Math.abs(tOld - tNew) > 0.001) throw new Error(`المجموع غير متطابق: الحالي ${fmtQ(tOld)} م والقطع ${fmtQ(tNew)} م (الفرق ${fmtQ(r3(tNew - tOld))} م). فرق الكمية يُعالج بالجرد أو التسوية المخزنية.`);
  const lots = [...new Set(olds.map(r => r.lot || ''))], locs = [...new Set(olds.map(r => r.loc || ''))];
  const opNo = nextNo('RS'), date = today(), cost = r2(it.cost || 0), who = (me() || {}).name || '';
  const srcNos = olds.map(r => r.no);
  olds.forEach((r, k) => addMove({ date, itemId, branch, qty: -rems[k], cost, rollId: r.id, refType: 'rsplit', refId: opNo, refNo: opNo, note: 'إعادة تقسيم ' + opNo }));
  const news = pieces.map(len => {
    const r = newRoll(itemId, branch, len);
    Object.assign(r, { lot: lots.length === 1 ? lots[0] : '', splitOp: opNo, splitFrom: srcNos.slice(), parentId: olds.length === 1 ? olds[0].id : '' });
    if (locs.length === 1 && locs[0]) r.loc = locs[0];
    addMove({ date, itemId, branch, qty: len, cost, rollId: r.id, refType: 'rsplit', refId: opNo, refNo: opNo, note: 'من ' + srcNos.join('، ') });
    return r;
  });
  (S.rollSplits = S.rollSplits || []).push({ id: uid(), no: opNo, date, at: new Date().toISOString(), branch, itemId, from: olds.map((r, k) => ({ id: r.id, no: r.no, len: rems[k] })), to: news.map(r => ({ id: r.id, no: r.no, len: r.origLen })), total: tOld, by: who, note: String(note || '').trim() });
  logAct('إعادة تقسيم أوصال', `${opNo} — ${it.code} ${it.name}: ${srcNos.join('، ')} (${fmtQ(tOld)} م) ← ${news.map(r => r.no + ' ' + fmtQ(r.origLen)).join('، ')}`);
  commit();
  return { no: opNo, news };
}

/* ---------- الشاشة ---------- */
function rsplitModal(pre = {}) {
  if (!canX('roll_split')) return toast('ما عندك صلاحية إعادة تقسيم الأوصال', 'err');
  const bs = myBranches();
  let branch = pre.branch && bs.some(b => b.id === pre.branch) ? pre.branch : (bs[0] || {}).id, itemId = pre.itemId || '';
  const sel = new Set(pre.rollIds || []);
  const itemsIn = b => { const m = {}; for (const r of S.rolls) if (r.branch === b && !m[r.itemId] && rollRemaining(r.id) > 0.0001) m[r.itemId] = item(r.itemId); return Object.values(m).filter(isRollItem).sort(by(i => String(i.code))); };
  const body = () => {
    const its = itemsIn(branch); if (!its.some(i => i.id === itemId)) itemId = (its[0] || {}).id || '';
    const busy = rsplitBusy(), rs = itemId ? rollsOf(itemId, branch).sort(by(r => r.no)) : [];
    for (const id of [...sel]) if (!rs.some(r => r.id === id) || busy[id]) sel.delete(id);
    return `<p class="muted small">اختر الرولات اللي تبي تعيد تقسيمها، واكتب أطوال القطع الفعلية كما هي في المستودع. يتم التنفيذ فقط إذا تطابق المجموع؛ أي فرق في الكمية يُعالج بالجرد.</p>
      <div class="form-grid">${fld('الفرع', `<select id="rs-b">${bs.map(b => opt(b.id, b.name, branch)).join('')}</select>`)}${fld('الصنف', `<select id="rs-i">${its.length ? its.map(i => opt(i.id, i.code + ' — ' + i.name, itemId)).join('') : opt('', '— لا توجد رولات في هذا الفرع —')}</select>`)}</div>
      <h4>الرولات الحالية</h4>${rs.length ? `<div class="tbl-wrap"><table class="tbl rs-tbl"><thead><tr><th><input type="checkbox" id="rs-all" aria-label="الكل"></th><th>الرول</th><th>المتبقي (م)</th><th>التشغيلة</th><th>الموقع</th><th>الحالة</th></tr></thead><tbody>${rs.map(r => `<tr class="${busy[r.id] ? 'muted' : ''}"><td><input type="checkbox" class="rs-r" data-id="${esc(r.id)}" ${sel.has(r.id) ? 'checked' : ''} ${busy[r.id] ? 'disabled' : ''}></td><td dir="ltr">${esc(r.no)}</td><td class="n">${fmtQ(r.rem)}</td><td>${esc(r.lot || '')}</td><td dir="ltr">${esc(r.loc || '')}</td><td>${busy[r.id] ? `<span class="badge warn">${esc(busy[r.id])}</span>` : badge(rollStatus(roll(r.id), r.rem), ROLL_ST_CLS[rollStatus(roll(r.id), r.rem)])}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">لا توجد رولات لهذا الصنف في الفرع</p>'}
      ${fld('القطع الفعلية بالمتر (افصل بفاصلة أو مسافة، وللتكرار: 10×2)', `<input id="rs-p" dir="ltr" inputmode="decimal" autocomplete="off" placeholder="10, 6, 5, 4, 10" value="${esc(pre.pieces || '')}">`)}
      ${fld('ملاحظة', `<input id="rs-n" value="${esc(pre.note || '')}" placeholder="مثال: مراجعة المستودع">`)}
      <div id="rs-sum" class="rs-sum"></div>`;
  };
  const calc = ov => {
    const rems = [...sel].map(id => rollRemaining(id)), tOld = r3(rems.reduce((a, b) => a + b, 0));
    let ps = [], err = '';
    try { ps = rsplitParse($('#rs-p', ov).value); } catch (e) { err = e.message; }
    const tNew = r3(ps.reduce((a, b) => a + b, 0)), diff = r3(tNew - tOld), ok = !err && sel.size && ps.length && Math.abs(diff) <= 0.001;
    $('#rs-sum', ov).innerHTML = kpis([{ t: 'رولات مختارة', v: sel.size }, { t: 'المتبقي الحالي', v: fmtQ(tOld) + ' م' }, { t: 'قطع جديدة', v: ps.length }, { t: 'مجموع القطع', v: fmtQ(tNew) + ' م' }, { t: 'الفرق', v: (diff > 0 ? '+' : '') + fmtQ(diff) + ' م', cls: ok ? 'ok' : (sel.size && ps.length) ? 'bad' : '' }])
      + (err ? `<div class="alert bad">${esc(err)}</div>` : sel.size && ps.length && !ok ? `<div class="alert warn">المجموع غير متطابق — ما يمكن التنفيذ. إذا الفرق حقيقي سجّله بالجرد أو التسوية المخزنية أولاً.</div>` : ok ? `<div class="alert ok">✔ المجموع متطابق — سيتم تصفير ${sel.size} رول وإنشاء ${ps.length} رول جديد بنفس التكلفة، بدون قيد محاسبي.</div>` : '');
    return { ok, ps };
  };
  const bind = ov => {
    const redraw = () => { $('.modal-b', ov).innerHTML = body(); bind(ov); };
    $('#rs-b', ov).onchange = e => { branch = e.target.value; sel.clear(); redraw(); };
    $('#rs-i', ov).onchange = e => { itemId = e.target.value; sel.clear(); redraw(); };
    $$('.rs-r', ov).forEach(c => c.onchange = () => { c.checked ? sel.add(c.dataset.id) : sel.delete(c.dataset.id); calc(ov); });
    const all = $('#rs-all', ov); if (all) all.onchange = () => { $$('.rs-r:not(:disabled)', ov).forEach(c => { c.checked = all.checked; all.checked ? sel.add(c.dataset.id) : sel.delete(c.dataset.id); }); calc(ov); };
    $('#rs-p', ov).oninput = () => calc(ov);
    calc(ov);
  };
  return modal('✂ إعادة تقسيم الأوصال', body(), {
    wide: true, onOpen: ov => bind(ov),
    actions: [
      { label: '✔ اعتماد التقسيم', cls: 'primary', onClick: async ov => {
        const { ok, ps } = calc(ov); if (!ok) { toast('راجع الرولات والقطع: المجموع لازم يتطابق', 'err'); return false; }
        const its = item(itemId), from = [...sel].map(id => (roll(id) || {}).no).join('، ');
        if (!await confirmBox(`تأكيد إعادة تقسيم ${its.code} ${its.name}:\n${from}\n← ${ps.length} رول: ${ps.map(x => fmtQ(x)).join(' + ')} م`)) return false;
        const res = rsplitApply({ branch, itemId, rollIds: [...sel], pieces: ps, note: $('#rs-n', ov).value });
        toast('تم ' + res.no + ' — ' + res.news.length + ' رول جديد');
        if (await confirmBox('طباعة ملصقات الرولات الجديدة الآن؟', 'طباعة')) openLabels('roll', res.news.map(r => ({ item: its, roll: r, qty: 1 })));
        else if (CUR && CUR.name === 'rolls' && ROUTES.rolls) ROUTES.rolls();
        return res;
      } },
      { label: 'إغلاق', value: null }]
  });
}

R('i-rsplit', 'المخزون', 'سجل إعادة تقسيم الأوصال', F => {
  const rows = (S.rollSplits || []).filter(x => inP(x.date, F) && inB(x.branch, F) && (!F.item || x.itemId === F.item)).slice().sort(by(x => x.at, true)).map(x => { const it = item(x.itemId) || {}; return { no: x.no, date: x.date, name: (it.code || '') + ' ' + (it.name || ''), b: branchName(x.branch), from: x.from.map(f => f.no + ' (' + fmtQ(f.len) + ')').join('، '), to: x.to.map(t => t.no + ' (' + fmtQ(t.len) + ')').join('، '), nf: x.from.length, nt: x.to.length, total: x.total, by: x.by, note: x.note || '' }; });
  return { kpis: [{ t: 'عمليات', v: rows.length }, { t: 'أمتار أعيد تقسيمها', v: fmtQ(r3(sum(rows, 'total'))) }], cols: [C('no', 'رقم العملية'), C('date', 'التاريخ'), C('name', 'الصنف'), C('b', 'الفرع'), C('from', 'الرولات السابقة (م)'), C('to', 'الرولات الجديدة (م)'), C('nf', 'عدد قبل', 'num'), C('nt', 'عدد بعد', 'num'), C('total', 'الأمتار', 'num'), C('by', 'بواسطة'), C('note', 'ملاحظة')], rows, total: { total: r3(sum(rows, 'total')) }, note: 'إعادة التقسيم لا تغيّر رصيد الصنف ولا قيمته ولا تنشئ قيداً؛ تصحّح توزيع الأمتار بين الرولات فقط.' };
}, { f: ['item'] });
