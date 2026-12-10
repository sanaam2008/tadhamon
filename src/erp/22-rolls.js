/* ===================== المرحلة 3: الرولات — التشغيلة (الصبغة)، الحجز، المواقع، الحالة ===================== */

/** حجز ساري: له عميل وتاريخ انتهاء لم يمض */
const resActive = r => !!(r && r.res && (!r.res.until || r.res.until >= today()));
/** الرول متاح للصرف لهذا العميل؟ (غير تالف، وغير محجوز لغيره) */
const rollFree = (r, partner) => !r.damaged && (!resActive(r) || (!!partner && r.res.partner === partner));
function rollStatus(r, rem) {
  rem = rem ?? rollRemaining(r.id);
  if (rem <= 0.0001) return 'مستنفد';
  if (r.damaged) return 'تالف';
  if (resActive(r)) return 'محجوز';
  if (!r.piece && rem < num(S.settings.minCut)) return 'بواقي';
  return Math.abs(rem - num(r.origLen)) < 0.001 ? 'كامل' : 'مفتوح';
}
const ROLL_ST_CLS = { 'كامل': 'ok', 'مفتوح': '', 'بواقي': 'warn', 'محجوز': 'muted', 'تالف': 'bad', 'مستنفد': 'muted' };
const lotOf = id => (roll(id) || {}).lot || '';
/** التشغيلة المفضّلة لصنف في مستند: تشغيلة أول سطر سابق من نفس الصنف له رول */
function docLot(lines, itemId, skip) {
  for (let j = 0; j < lines.length; j++) if (j !== skip && lines[j].itemId === itemId && lines[j].rollId && lotOf(lines[j].rollId)) return lotOf(lines[j].rollId);
  return '';
}
/** تشغيلات مختلفة لنفس الصنف في المستند */
function lotMix(lines) {
  const m = {};
  for (const l of lines) { const lt = l.rollId && lotOf(l.rollId); if (lt) (m[l.itemId] = m[l.itemId] || new Set()).add(lt); }
  return Object.entries(m).filter(([, s]) => s.size > 1).map(([id, s]) => ({ item: item(id), lots: [...s] }));
}

/* ---------- المواقع داخل المستودع (منطقة-صف-رف) ---------- */
const binBranches = () => S.settings.binBranches || S.branches.filter(b => b.code === 'WH').map(b => b.id);
const hasBins = b => binBranches().includes(b);
const BIN_RE = /^[A-Z][A-Z0-9]?-\d{1,3}(-\d{1,3})?$/;
function setRollLoc(r, loc) {
  loc = String(loc || '').trim().toUpperCase().replace(/^LOC-/, '');
  if (loc && !hasBins(r.branch)) throw new Error('المواقع الداخلية مفعّلة للمستودع الرئيسي فقط (الإعدادات ← الفروع)');
  if (loc && !BIN_RE.test(loc)) throw new Error('صيغة الموقع: منطقة-صف-رف مثل A-03-2');
  if ((r.loc || '') !== loc) { r.locLog = (r.locLog || []).concat({ at: new Date().toISOString(), from: r.loc || '', to: loc, by: (me() || {}).name }); r.loc = loc; }
}

/* ---------- الحجز ---------- */
function reserveRoll(r, { partner, until, soId, soNo, note }) {
  if (!partner) throw new Error('اختر العميل');
  if (r.damaged) throw new Error('الرول تالف');
  if (resActive(r) && r.res.partner !== partner) throw new Error('الرول محجوز لـ ' + partyName(r.res.partner) + ' حتى ' + r.res.until);
  r.res = { partner, until: until || addDays(today(), 7), soId: soId || '', soNo: soNo || '', note: note || '', by: (me() || {}).name, at: today() };
  logAct('حجز رول', r.no + ' ← ' + partyName(partner) + ' حتى ' + r.res.until);
}
function releaseRoll(r, why) { if (!r.res) return; logAct('فك حجز رول', r.no + (why ? ' — ' + why : '')); r.res = null; }
const partyName = id => ((typeof cust === 'function' && cust(id)) || {}).name || id || '';
/** حجز رولات أمر بيع: لكل سطر رولات بنفس التشغيلة قدر الإمكان */
function reserveForSO(d) {
  let n = 0; const miss = [], used = {};
  d.lines.forEach((l, i) => {
    const it = item(l.itemId); if (!isRollItem(it)) return;
    let need = r3(num(l.qty) - consumed(d.id, i, ['dn']) - sum(S.rolls.filter(r => r.res && r.res.soId === d.id && r.itemId === it.id), r => rollRemaining(r.id)));
    while (need > 0.0001) {
      const s = suggestRoll(it.id, d.branch, need, used, { lot: S.rolls.filter(r => r.res && r.res.soId === d.id && r.itemId === it.id).map(r => r.lot).find(Boolean) || '', partner: '' });
      const r = s ? roll(s.roll.id) : rollsOf(it.id, d.branch).filter(x => rollFree(x, '') && !used[x.id]).sort(by(x => x.rem, true)).map(x => roll(x.id))[0];
      if (!r) { miss.push(it.name + ' (' + fmtQ(need) + ')'); break; }
      reserveRoll(r, { partner: d.partner, until: d.expected || addDays(today(), 14), soId: d.id, soNo: d.no });
      used[r.id] = 1e9; n++; need = r3(need - rollRemaining(r.id));
    }
  });
  return { n, miss };
}
/** بعد ترحيل مستند صرف: فك حجز الرولات المصروفة لنفس العميل */
function afterPostRolls(d) {
  if (!['inv', 'dn'].includes(d.type)) return;
  for (const l of d.lines) { const r = l.rollId && roll(l.rollId); if (r && r.res && r.res.partner === d.partner) releaseRoll(r, 'صُرف في ' + d.no); }
}

/* ---------- شاشة التخزين في المواقع (امسح الموقع ثم الرولات) ---------- */
function putawayModal(branch) {
  let loc = '', n = 0;
  return modal('📍 تخزين الرولات في المواقع', `<p class="muted small">امسح ملصق الموقع (أو اكتب A-03-2) ثم امسح الرولات اللي تحطها فيه. ${esc(branchName(branch))}</p>
    ${fld('امسح', '<input id="pa-in" dir="ltr" autocomplete="off" placeholder="الموقع أو الرول">')}<p>الموقع الحالي: <b id="pa-loc" dir="ltr">—</b> · مخزّن: <b id="pa-n">0</b></p><div id="pa-log" class="small"></div>`, {
    actions: [{ label: '📷 كاميرا', onClick: async ov => { const v = await scanCamera('امسح'); if (v) take(ov, v); return false; } }, { label: 'تم', cls: 'primary', value: true }],
    onOpen: ov => { const i = $('#pa-in', ov); i.focus(); i.onkeydown = e => { if (e.key === 'Enter') { take(ov, i.value); i.value = ''; } }; }
  });
  function take(ov, raw) {
    const v = String(raw || '').trim().toUpperCase(); if (!v) return;
    const p = parseScan(v);
    const log = (t, c) => { $('#pa-log', ov).insertAdjacentHTML('afterbegin', `<div class="${c || ''}">${esc(t)}</div>`); };
    if ((p && p.kind === 'loc') || BIN_RE.test(v.replace(/^LOC-/, ''))) { loc = p && p.kind === 'loc' ? p.loc : v.replace(/^LOC-/, ''); $('#pa-loc', ov).textContent = loc; return log('الموقع ← ' + loc); }
    if (!p || p.kind !== 'roll') return log('غير معروف: ' + v, 'bad');
    if (!loc) return log('امسح الموقع أولاً', 'bad');
    if (p.roll.branch !== branch) return log(p.roll.no + ': في فرع آخر (' + branchName(p.roll.branch) + ')', 'bad');
    try { setRollLoc(p.roll, loc); n++; $('#pa-n', ov).textContent = n; commit(); log('✓ ' + p.roll.no + ' ← ' + loc); } catch (e) { log(e.message, 'bad'); }
  }
}

/* ---------- تقارير الرولات ---------- */
const rollRowsF = F => S.rolls.filter(r => inB(r.branch, F) && (!F.item || r.itemId === F.item)).map(r => { const it = item(r.itemId) || {}, rem = rollRemaining(r.id); return { r, it, rem, st: rollStatus(r, rem) }; });
R('i-rolls-detail', 'المخزون', 'أرصدة الرولات التفصيلية (التشغيلة والموقع والحالة)', F => {
  const min = num(F.n), rows = rollRowsF(F).filter(x => x.rem > 0.0001 && (!min || x.rem >= min) && (!F.opt || x.st === F.opt)).sort(by(x => x.it.code + x.r.no)).map(x => ({ no: x.r.no, name: x.it.code + ' ' + x.it.name, b: branchName(x.r.branch), orig: x.r.origLen, rem: x.rem, used: x.r.origLen ? r2((1 - x.rem / x.r.origLen) * 100) : 0, lot: x.r.lot || '', loc: x.r.loc || '', st: x.st, res: resActive(x.r) ? partyName(x.r.res.partner) + ' ← ' + x.r.res.until : '', age: daysBetween(x.r.at, today()) }));
  const st = {}; for (const r of rows) st[r.st] = (st[r.st] || 0) + 1;
  return { kpis: [{ t: 'الرولات', v: rows.length }, { t: 'الأمتار', v: fmtQ(sum(rows, 'rem')) }, ...Object.entries(st).map(([k, v]) => ({ t: k, v }))], cols: [C('no', 'الرول'), C('name', 'الصنف'), C('b', 'الفرع'), C('orig', 'الأصلي', 'num'), C('rem', 'المتبقي', 'num'), C('used', '% المستهلك', 'num'), C('lot', 'التشغيلة'), C('loc', 'الموقع'), C('st', 'الحالة'), C('res', 'الحجز'), C('age', 'العمر (يوم)', 'num')], rows, total: { rem: r3(sum(rows, 'rem')) }, note: 'المتبقي = الطول الأصلي + مجموع حركات الرول. الحالة: كامل، مفتوح، بواقي (أقل من ' + S.settings.minCut + ' م)، محجوز، تالف.' };
}, { f: ['item', 'n', 'opt'], fn: 'أقل طول (م)', opts: ['الحالة', [['', 'الكل'], ['كامل', 'كامل'], ['مفتوح', 'مفتوح'], ['بواقي', 'بواقي'], ['محجوز', 'محجوز'], ['تالف', 'تالف']]], asOf: 1 });
R('i-lots', 'المخزون', 'الرولات حسب التشغيلة (الصبغة)', F => {
  const m = {}; for (const x of rollRowsF(F).filter(x => x.rem > 0.0001)) { const k = x.it.id + '|' + (x.r.lot || '—'); const o = m[k] || (m[k] = { name: x.it.code + ' ' + x.it.name, lot: x.r.lot || '— بدون تشغيلة', n: 0, m: 0, bs: new Set() }); o.n++; o.m = r3(o.m + x.rem); o.bs.add(branchName(x.r.branch)); }
  const rows = Object.values(m).map(o => ({ ...o, bs: [...o.bs].join('، ') })).sort(by(o => o.name + o.lot));
  const noLot = rows.filter(r => r.lot.startsWith('—')).reduce((a, r) => a + r.n, 0);
  return { kpis: [{ t: 'تشغيلات', v: rows.length }, { t: 'رولات بدون تشغيلة', v: noLot, cls: noLot ? 'warn' : 'ok' }], cols: [C('name', 'الصنف'), C('lot', 'التشغيلة'), C('n', 'عدد الرولات', 'num'), C('m', 'الأمتار', 'num'), C('bs', 'الفروع')], rows, total: { n: sum(rows, 'n'), m: r3(sum(rows, 'm')) }, note: 'تجميع المتبقي حسب رقم التشغيلة. الطلب الواحد يُصرف من تشغيلة وحدة عشان اللون ما يختلف.' };
}, { f: ['item'], asOf: 1 });
R('i-bins', 'المخزون', 'المخزون حسب الموقع (المنطقة/الصف/الرف)', F => {
  const rows = rollRowsF(F).filter(x => x.rem > 0.0001 && hasBins(x.r.branch) && (!F.text || (x.r.loc || '').startsWith(F.text.toUpperCase()))).sort(by(x => (x.r.loc || 'ZZZ') + x.r.no)).map(x => ({ loc: x.r.loc || '— بدون موقع', zone: (x.r.loc || '').split('-')[0] || '', name: x.it.code + ' ' + x.it.name, no: x.r.no, lot: x.r.lot || '', rem: x.rem }));
  const nl = rows.filter(r => !r.zone).length;
  return { kpis: [{ t: 'رولات', v: rows.length }, { t: 'مواقع مستخدمة', v: new Set(rows.filter(r => r.zone).map(r => r.loc)).size }, { t: 'بدون موقع', v: nl, cls: nl ? 'warn' : 'ok' }], cols: [C('loc', 'الموقع'), C('name', 'الصنف'), C('no', 'الرول'), C('lot', 'التشغيلة'), C('rem', 'الأمتار', 'num')], rows, total: { rem: r3(sum(rows, 'rem')) }, note: 'المواقع الداخلية مفعّلة للمستودع الرئيسي. التخزين من «الرولات ← 📍 تخزين في المواقع» بمسح الموقع ثم الرولات.' };
}, { f: ['item', 'text'], ft: 'يبدأ بالموقع (مثل A أو A-03)', asOf: 1 });
R('i-roll-trace', 'المخزون', 'تتبّع الرول من الاستلام إلى العميل', F => {
  const q = String(F.text || '').trim().toUpperCase(); if (!q) return { cols: [C('x', 'اكتب رقم الرول أو امسحه في خانة «رقم الرول»')], rows: [], note: '' };
  const p = typeof parseScan === 'function' ? parseScan(q) : null;
  const r0 = p && p.roll ? p.roll : S.rolls.find(r => r.no.toUpperCase() === q); if (!r0) return { cols: [C('x', 'رول غير موجود: ' + q)], rows: [], note: '' };
  // السلسلة: الرول الأب (قص قطعة) والرولات المتفرعة بالتحويل
  const ids = new Set([r0.id]); let grow = true;
  while (grow) { grow = false; for (const r of S.rolls) if (!ids.has(r.id) && (ids.has(r.parentId) || [...ids].some(id => (roll(id) || {}).parentId === r.id) || (r.splitFrom || []).some(n => [...ids].some(id => (roll(id) || {}).no === n)) || [...ids].some(id => ((roll(id) || {}).splitFrom || []).includes(r.no)) || r.no.startsWith(r0.no + '-T'))) { ids.add(r.id); grow = true; } }
  const rows = S.moves.filter(m => ids.has(m.rollId)).sort(by(m => m.at)).map(m => { const d = doc(m.refId) || {}; return { date: m.date, roll: (roll(m.rollId) || {}).no, doc: m.refNo, t: (DOC_TYPES[m.refType] || {}).t || ({ cut: 'قص قطعة', rsplit: 'إعادة تقسيم' })[m.refType] || m.refType, b: branchName(m.branch), who: d.partner ? partyName(d.partner) || ((supp(d.partner) || {}).name || '') : '', qty: m.qty, note: m.note || '' }; });
  let run = 0; rows.forEach(x => { if (x.roll === r0.no) { run = r3(run + x.qty); x.bal = run; } });
  return { kpis: [{ t: 'الرول', v: r0.no }, { t: 'التشغيلة', v: r0.lot || '—' }, { t: 'المتبقي', v: fmtQ(rollRemaining(r0.id)) + ' م' }, { t: 'الحالة', v: rollStatus(r0) }], cols: [C('date', 'التاريخ'), C('roll', 'الرول'), C('doc', 'المستند'), C('t', 'النوع'), C('b', 'الفرع'), C('who', 'العميل/المورد'), C('qty', 'الكمية', 'num'), C('bal', 'الرصيد', 'num'), C('note', 'ملاحظة')], rows, note: 'سلسلة حركات الرول مرتبة زمنياً، مع القطع المقصوصة منه والرولات المتفرعة بالتحويل.' };
}, { f: ['text'], ft: 'رقم الرول', asOf: 1 });
R('i-res-roll', 'المخزون', 'حجوزات الرولات وانتهاؤها', F => {
  const rows = S.rolls.filter(r => r.res && inB(r.branch, F) && rollRemaining(r.id) > 0.0001).map(r => { const it = item(r.itemId) || {}; const left = daysBetween(today(), r.res.until); return { no: r.no, name: it.code + ' ' + it.name, b: branchName(r.branch), cust: partyName(r.res.partner), so: r.res.soNo || '', at: r.res.at, until: r.res.until, left, rem: rollRemaining(r.id), st: left < 0 ? 'منتهي' : left <= 2 ? 'ينتهي قريباً' : 'ساري', by: r.res.by }; }).sort(by(r => r.until));
  const ex = rows.filter(r => r.st === 'منتهي').length;
  return { kpis: [{ t: 'محجوز', v: rows.length }, { t: 'الأمتار', v: fmtQ(sum(rows, 'rem')) }, { t: 'منتهي ولم يُفك', v: ex, cls: ex ? 'warn' : 'ok' }], cols: [C('no', 'الرول'), C('name', 'الصنف'), C('b', 'الفرع'), C('cust', 'العميل'), C('so', 'أمر البيع'), C('at', 'تاريخ الحجز'), C('until', 'ينتهي'), C('left', 'متبقٍ (يوم)', 'num'), C('rem', 'الأمتار', 'num'), C('st', 'الحالة'), C('by', 'بواسطة')], rows, total: { rem: r3(sum(rows, 'rem')) }, note: 'الرول المحجوز ما ينصرف ولا يتحوّل لغير عميله لين ينتهي الحجز أو ينفك. الحجز المنتهي يرجع متاح تلقائياً.' };
}, { asOf: 1 });
