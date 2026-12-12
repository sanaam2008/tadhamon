/* =====================================================================
   المجموعات وإضافة الأصناف (#/item-tree)
   - شجرة: المجموعة (رمز رقمين) ← رقم الصنف (3 أرقام) ← الأصناف (الألوان/المقاسات)
   - إنشاء مجموعة جديدة (للمالك/المدير) بحسابات مجموعة قائمة، وإنشاء رقم صنف جديد
   - إضافة أصناف: يدوي (منشئ الرقم)، دفعة ألوان/مقاسات لرقم صنف، أو Excel/لصق
   - نقل أصناف أو رقم صنف كامل لمجموعة أخرى مع إعادة الترقيم، وقيد إعادة تصنيف
     لقيمة المخزون إذا اختلف حساب المخزون (لا يُغيّر أي رصيد كمي)
   - الكميات لا تُدخل هنا: تدخل بفواتير المشتريات أو التحويلات أو الرصيد الافتتاحي
   ===================================================================== */

/** المجموعات المضافة من الشاشة تدخل قائمة المجموعات عند التحميل */
function deptSync() {
  if (!S || !S.settings) return;
  for (const d of (S.settings.extraDepts || [])) if (d && !DEPTS.includes(d)) DEPTS.push(d);
}
{ const _sb = seedBase; seedBase = function () { const r = _sb.apply(this, arguments); deptSync(); return r; }; }

const iaBoss = () => isBoss();
const iaCanAdd = () => can('inventory');
const iaPad = (v, n) => String(v).padStart(n, '0');

/** الشجرة من الأصناف وأسماء أرقام الأصناف المحفوظة */
function iaTree() {
  const dc = deptCodes(), nodes = {}, noCode = [];
  for (const [c, n] of Object.entries(dc)) nodes[c] = { code: c, name: n, groups: {} };
  for (const it of S.items) {
    const p = parseItemCode(it.code);
    if (!p) { noCode.push(it); continue; }
    const N = nodes[p.deptCode] || (nodes[p.deptCode] = { code: p.deptCode, name: '', groups: {} });
    (N.groups[p.groupCode] || (N.groups[p.groupCode] = { code: p.group, gc: p.groupCode, items: [] })).items.push(it);
  }
  for (const k of Object.keys(groupNames())) { const [d, g] = k.split('-'); if (nodes[d] && !nodes[d].groups[g]) nodes[d].groups[g] = { code: k, gc: g, items: [] }; }
  const list = Object.values(nodes).sort(by(n => n.code));
  for (const N of list) { N.list = Object.values(N.groups).sort(by(g => g.gc)); N.n = sum(N.list, g => g.items.length); }
  return { list, noCode };
}
/** أول رمز مجموعة فاضي */
function iaNextDept() { const used = deptCodes(); for (let i = 1; i < 100; i++) { const c = iaPad(i, 2); if (!used[c] && !S.items.some(it => String(it.code).startsWith(c + '-'))) return c; } return ''; }
/** رقم صنف جديد داخل المجموعة: أكبر رقم + 1 */
function iaNextGroup(dc, taken = []) {
  const used = new Set(taken.filter(k => k.startsWith(dc + '-')).map(k => k.slice(3)));
  for (const it of S.items) { const p = parseItemCode(it.code); if (p && p.deptCode === dc) used.add(p.groupCode); }
  for (const k of Object.keys(groupNames())) if (k.startsWith(dc + '-')) used.add(k.slice(3));
  const nums = [...used].filter(x => /^\d{3}$/.test(x)).map(Number);
  const n = (nums.length ? Math.max(...nums) : 0) + 1;
  return n > 999 ? '' : iaPad(n, 3);
}
/** آخر جزء تلقائي داخل رقم الصنف (تسلسل الألوان): أكبر رقم + 1 بنفس عدد الخانات (3 على الأقل) */
function iaNextLast(group, taken = new Set()) {
  let max = 0, w = 3;
  const seen = S.items.map(i => String(i.code)).concat([...taken]);
  for (const c of seen) { if (!c.startsWith(group + '-')) continue; const t = c.slice(group.length + 1).split('-').pop(); const m = /^(\d+)/.exec(t); if (m && m[1].length <= 5) { max = Math.max(max, +m[1]); w = Math.max(w, m[1].length); } }
  let n = max + 1, c;
  do { c = iaPad(n++, w); } while (seen.includes(group + '-' + c) || taken.has(group + '-' + c));
  return c;
}
const iaInvVal = (it, b) => r2(stockQty(it.id, b) * num(it.cost));

/* ---------- محرك الإضافة: صفوف ← خطة (فحص) ← تنفيذ ---------- */
const IA_COLS = [
  ['المجموعة*', 'dept', 'رمز رقمين مثل 01 أو اسم المجموعة'],
  ['رقم الصنف', 'grp', '3 أرقام مثل 003 — فاضي = رقم صنف جديد تلقائي'],
  ['اسم رقم الصنف', 'grpName', 'اسم الرقم الجديد (الصفوف بنفس الاسم تأخذ نفس الرقم)'],
  ['الموديل', 'model', 'اختياري — حروف إنجليزية وأرقام'],
  ['رقم اللون / آخر جزء', 'last', 'فاضي = تسلسل تلقائي، أو من المقاس للقطع'],
  ['المقاس عرض×طول (سم)', 'size', 'للقطع مثل 200×300'],
  ['الرقم الكامل', 'full', 'بديل عن الأعمدة الستة السابقة مثل 01-003-01106'],
  ['اسم الصنف', 'name', 'فاضي = اسم رقم الصنف + اللون/الرقم'],
  ['الوحدة', 'unit', 'متر أو قطعة — فاضي = من الرقم'],
  ['العرض (م)', 'width', 'للرولات'],
  ['اللون', 'color', ''], ['المنشأ', 'origin', ''], ['المورد', 'supplier', 'اسم مورد مسجل'],
  ['سعر البيع شامل الضريبة', 'price', 'فاضي = سعر رقم الصنف الموحد'],
  ['الحد الأدنى', 'minQty', ''], ['الحد الأعلى', 'maxQty', ''], ['باركود المصنع', 'barcode', ''], ['وصف', 'desc', '']
];
const iaHead = h => String(h || '').replace(/[*\s]/g, '').replace(/[ـ]/g, '');
const IA_MAP = Object.fromEntries(IA_COLS.map(([h, k]) => [iaHead(h), k]).concat([['رقمالصنفالكامل', 'full'], ['الكود', 'full'], ['الاسم', 'name'], ['اللون/الرقم', 'last'], ['رقماللون', 'last'], ['السعر', 'price'], ['سعرالبيع', 'price'], ['المقاس', 'size']]));
/** صف من Excel/لصق → مفاتيح داخلية */
function iaRow(obj) { const o = {}; for (const [h, v] of Object.entries(obj)) { const k = IA_MAP[iaHead(h)]; if (k) o[k] = String(v ?? '').trim(); } return o; }
function iaDeptCode(v) {
  v = String(v || '').trim(); if (!v) return '';
  if (/^\d{1,2}$/.test(v)) return iaPad(v, 2);
  return deptCodeOf(v) || (Object.entries(deptCodes()).find(([, n]) => n.replace(/\s/g, '') === v.replace(/\s/g, '')) || [])[0] || '';
}
function iaSizeCode(s) { const m = SIZE_RE.exec(String(s || '')); if (!m) return ''; let a = +m[1].replace(',', '.'), b = +m[2].replace(',', '.'); if (a < 10 && b < 10) { a *= 100; b *= 100; } a = Math.round(a); b = Math.round(b); const w = Math.min(a, b), l = Math.max(a, b); return w > 999 || l > 9999 ? '' : iaPad(w, 3) + iaPad(l, 3); }

/** يفحص الصفوف ويبني الرقم الكامل لكل صف. update: يحدّث الموجود بدل التخطي */
function iaPlan(rows, { update = false } = {}) {
  const out = [], codes = new Set(), newGroups = {}, grpByName = {}, takenGroups = [];
  const gnAll = groupNames();
  rows.forEach((r, i) => {
    if (!Object.values(r).some(v => String(v ?? '').trim())) return;
    const R = { i: i + 1, r, st: 'new', msg: [], warn: [] }, err = m => { R.st = 'err'; R.msg.push(m); };
    let code = '';
    if (r.full) code = String(r.full).trim().toUpperCase().replace(/\s+/g, '');
    else {
      const dc = iaDeptCode(r.dept);
      if (!r.dept) err('المجموعة فاضية');
      else if (!dc) err('مجموعة غير معرّفة: ' + r.dept);
      else if (!deptCodes()[dc]) err('رمز المجموعة ' + dc + ' غير معرّف — أنشئ المجموعة أولاً');
      let gc = String(r.grp || '').trim();
      if (dc && R.st !== 'err') {
        if (gc) { if (!/^\d{1,3}$/.test(gc)) err('رقم الصنف لازم 3 أرقام: ' + gc); else gc = iaPad(gc, 3); }
        else {
          const nm = String(r.grpName || '').trim(), key = dc + '|' + nm;
          const ex = nm && Object.entries(gnAll).find(([k, v]) => k.startsWith(dc + '-') && v === nm);
          if (ex) gc = ex[0].slice(3);
          else if (nm && grpByName[key]) gc = grpByName[key];
          else { gc = iaNextGroup(dc, takenGroups); if (!gc) err('ما فيه أرقام أصناف فاضية في المجموعة ' + dc); else { takenGroups.push(dc + '-' + gc); if (nm) grpByName[key] = gc; newGroups[dc + '-' + gc] = nm || ''; R.warn.push('رقم صنف جديد ' + dc + '-' + gc); } }
        }
      }
      if (R.st !== 'err') {
        const g = dc + '-' + gc, model = String(r.model || '').trim().toUpperCase();
        if (model && !/^[A-Z0-9]+$/.test(model)) err('الموديل حروف إنجليزية وأرقام فقط');
        let last = String(r.last || '').trim().toUpperCase().replace(/\s+/g, '');
        if (!last && r.size) { last = iaSizeCode(r.size); if (!last) err('المقاس غير مفهوم: ' + r.size); }
        if (!last && R.st !== 'err') { last = iaNextLast(g + (model ? '-' + model : ''), codes); R.warn.push('تسلسل تلقائي ' + last); }
        code = g + (model ? '-' + model : '') + '-' + last;
        if (!r.size && /^\d{1,5}$/.test(last)) R.no = last; // آخر جزء = رقم لون (مو عرض)
      }
    }
    if (code && codes.has(code)) err('الرقم مكرر داخل الملف: ' + code);
    const g = code.split('-').slice(0, 2).join('-');
    const o = { code, name: r.name || '', dept: '', color: r.color || '', origin: r.origin || '', unit: r.unit ? erpUnit(r.unit) : '', width: r.width === '' || r.width == null ? '' : num(r.width), size: '', price: r.price === '' || r.price == null ? '' : num(r.price), minQty: r.minQty ? num(r.minQty) : '', maxQty: r.maxQty ? num(r.maxQty) : '', barcode: r.barcode || '', desc: r.desc || '', supplier: r.supplier || '' };
    if (R.no) o.colorNo = R.no;
    if (code && R.st !== 'err') {
      const gn = groupName(g) || newGroups[g] || '';
      if (!o.name) { const p0 = parseItemCode(code); o.name = [gn || 'صنف ' + g, o.color || (p0 && p0.kind === 'piece' ? p0.size : 'رقم ' + code.split('-').pop())].filter(Boolean).join(' '); R.warn.push('الاسم تلقائي'); }
      const ic = applyItemCode(o);
      if (!ic.p) err('الرقم «' + code + '» ما يطابق الترميز (المجموعة-رقم الصنف-آخر جزء)');
      else {
        if (!ic.p.dept) err('رمز المجموعة ' + ic.p.deptCode + ' غير معرّف');
        if (r.width) o.width = num(r.width);
        if (!o.groupName && newGroups[g]) o.groupName = newGroups[g];
        for (const n of ic.notes) R.warn.push(n);
      }
      if (o.unit && !UNITS.includes(o.unit)) err('وحدة غير معروفة: ' + r.unit);
      if (o.supplier && !S.suppliers.some(s => s.name === o.supplier)) R.warn.push('المورد غير مسجل وسيُترك فاضي');
      const ex = itemByCode(code);
      if (o.barcode && S.items.some(x => x !== ex && (x.barcode === o.barcode || itemEan(x) === o.barcode))) err('الباركود مستخدم لصنف آخر');
      if (R.st !== 'err' && ex) { R.st = update ? 'upd' : 'skip'; R.item = ex; if (!update) R.msg.push('موجود مسبقاً: ' + ex.name); }
    }
    if (code) codes.add(code);
    R.o = o; R.code = code; out.push(R);
  });
  for (const k of Object.keys(newGroups)) if (!out.some(R => R.st !== 'err' && R.code.startsWith(k + '-'))) delete newGroups[k];
  return { rows: out, newGroups, n: c => out.filter(R => R.st === c).length };
}
/** تنفيذ الخطة: يضيف أرقام الأصناف الجديدة ثم الأصناف (بدون كميات) */
function iaApply(plan, src) {
  const CODE_F = ['size', 'area', 'group', 'model', 'colorCode', 'colorNo', 'groupName', 'lengthCm', 'widthCm', 'pile'];
  const gn = { ...(S.settings.groupNames || {}) }; let ng = 0;
  for (const [k, v] of Object.entries(plan.newGroups)) if (v && !gn[k]) { gn[k] = v; ng++; }
  S.settings.groupNames = gn;
  let add = 0, upd = 0; const ids = [];
  for (const R of plan.rows) {
    const o = R.o, s = o.supplier ? S.suppliers.find(x => x.name === o.supplier) : null;
    if (R.st === 'new') {
      const it = { id: uid(), createdAt: new Date().toISOString(), code: o.code, name: o.name, dept: o.dept || DEPTS[0], color: o.color, origin: o.origin, supplierId: s ? s.id : '', width: o.width === '' ? 0 : num(o.width), unit: o.unit || 'م طولي', price: num(o.price), oldPrice: 0, minQty: num(o.minQty), maxQty: num(o.maxQty), barcode: o.barcode, desc: o.desc, cost: 0, active: true, web: true, src: src || 'إضافة أصناف' };
      for (const k of CODE_F) if (o[k] !== undefined && o[k] !== '') it[k] = o[k];
      if (o.price === '' || !(num(o.price) > 0)) { it.price = 0; prodFillNew(it); } else it.ownPrice = (() => { const ip = prodInherit({ ...it, ownPrice: false }); return ip != null && Math.abs(ip - num(o.price)) > 0.001; })();
      it.priceChangedAt = it.createdAt;
      S.items.push(it); ids.push(it.id); add++;
      logAct('إضافة صنف', it.code + ' ' + it.name + ' — ' + (src || 'إضافة أصناف'), it.id);
    } else if (R.st === 'upd') {
      const it = R.item, hasMv = S.moves.some(m => m.itemId === it.id), ch = [];
      for (const k of ['name', 'color', 'origin', 'desc', 'barcode', ...(hasMv ? [] : ['unit', 'width'])]) if (o[k] !== '' && o[k] != null && String(it[k] ?? '') !== String(o[k])) { it[k] = o[k]; ch.push(k); }
      for (const k of ['minQty', 'maxQty']) if (o[k] !== '' && num(it[k]) !== num(o[k])) { it[k] = num(o[k]); ch.push(k); }
      if (s && it.supplierId !== s.id) { it.supplierId = s.id; ch.push('supplier'); }
      if (o.price !== '' && num(o.price) > 0 && num(it.price) !== num(o.price) && canSetPrice()) { priceHistAdd(it, it.price, num(o.price), 'تحديث من ' + (src || 'إضافة أصناف')); it.price = num(o.price); it.priceChangedAt = new Date().toISOString(); ch.push('price'); }
      if (ch.length) { upd++; logAct('تعديل صنف', it.code + ' ' + it.name + ' — ' + ch.join('، '), it.id); }
    }
  }
  if (ng) logAct('إضافة أرقام أصناف', Object.keys(plan.newGroups).join('، '));
  commit();
  return { add, upd, ng, ids };
}
/** معاينة الخطة ثم التنفيذ */
async function iaPreview(plan, src) {
  const C = { new: ['جديد', 'ok'], upd: ['تحديث', 'info'], skip: ['موجود — تخطّي', 'muted'], err: ['خطأ', 'bad'] };
  const ng = Object.entries(plan.newGroups);
  const html = `<div class="kpis mini">${dkpi('أصناف جديدة', plan.n('new'), { cls: 'ok' })}${dkpi('تحديث', plan.n('upd'))}${dkpi('موجودة (تخطّي)', plan.n('skip'))}${dkpi('أخطاء', plan.n('err'), { cls: plan.n('err') ? 'bad' : 'ok' })}</div>
    ${ng.length ? `<p class="small">أرقام أصناف جديدة: ${ng.map(([k, v]) => `<b dir="ltr">${esc(k)}</b> ${esc(v || '(بدون اسم)')}`).join(' · ')}</p>` : ''}
    <p class="muted small">📦 الكميات ما تُدخل هنا — تدخل بفاتورة المشتريات أو التحويل أو الرصيد الافتتاحي. الصفوف اللي فيها خطأ ما تُستورد.</p>
    <div class="tbl-wrap ia-pv"><table class="tbl"><thead><tr><th>#</th><th>الحالة</th><th>الرقم الكامل</th><th>الاسم</th><th>المجموعة</th><th>الوحدة</th><th>السعر</th><th>ملاحظات</th></tr></thead><tbody>
    ${plan.rows.slice(0, 400).map(R => `<tr class="${R.st === 'err' ? 'ia-bad' : ''}"><td>${R.i}</td><td>${badge(C[R.st][0], C[R.st][1])}</td><td dir="ltr">${esc(R.code || '—')}</td><td>${esc(R.o.name || '')}</td><td>${esc(R.o.dept || '')}</td><td>${esc(R.o.unit || '')}</td><td>${R.o.price !== '' && num(R.o.price) ? money(R.o.price) : '<span class="muted small">موحّد</span>'}</td><td class="small">${esc(R.msg.concat(R.warn).join(' · '))}</td></tr>`).join('')}
    </tbody></table></div>${plan.rows.length > 400 ? `<p class="muted small">يعرض أول 400 من ${plan.rows.length}</p>` : ''}`;
  const n = plan.n('new') + plan.n('upd');
  const ok = await modal('معاينة إضافة الأصناف', html, { wide: true, actions: n ? [{ label: 'إضافة ' + n + ' صنف', cls: 'primary', value: true }, { label: 'رجوع', value: false }] : [{ label: 'رجوع', value: false }] });
  if (!ok) return null;
  const r = iaApply(plan, src);
  toast(`تمت إضافة ${r.add} صنف${r.upd ? ' وتحديث ' + r.upd : ''}${r.ng ? ' و' + r.ng + ' رقم صنف' : ''}`);
  return r;
}

/* ---------- Excel: قالب + رفع + لصق ---------- */
function iaTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([IA_COLS.map(c => c[0])]);
  ws['!cols'] = IA_COLS.map(c => ({ wch: Math.max(10, c[0].length + 2) }));
  const help = [['العمود', 'الشرح']].concat(IA_COLS.map(c => [c[0], c[2]]), [[], ['ملاحظة', 'الكميات لا تُدخل في هذا الملف — تدخل بفواتير المشتريات أو التحويلات'], ['ملاحظة', 'اكتب «الرقم الكامل» أو اترك النظام يبنيه من المجموعة ورقم الصنف وآخر جزء'], [], ['رموز المجموعات', '']],
    Object.entries(deptCodes()).sort().map(([c, n]) => [c, n]), [[], ['أرقام الأصناف المسماة', '']], Object.entries(groupNames()).sort().map(([k, v]) => [k, v]));
  const ws2 = XLSX.utils.aoa_to_sheet(help); ws2['!cols'] = [{ wch: 22 }, { wch: 60 }];
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }, { RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'الأصناف'); XLSX.utils.book_append_sheet(wb, ws2, 'تعليمات');
  XLSX.writeFile(wb, 'قالب-إضافة-أصناف.xlsx');
}
function iaParsePaste(txt) {
  const lines = String(txt || '').split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) throw new Error('الصق سطر العناوين ثم سطر صنف واحد على الأقل');
  const H = lines[0].split('\t');
  if (!H.some(h => IA_MAP[iaHead(h)])) throw new Error('سطر العناوين ما فيه أعمدة معروفة — انسخ من القالب');
  return lines.slice(1).map(l => { const v = l.split('\t'), o = {}; H.forEach((h, i) => o[h] = v[i] ?? ''); return iaRow(o); });
}
async function iaImportModal() {
  if (!iaCanAdd()) return toast('لا تملك صلاحية إضافة الأصناف', 'err');
  let rows = null, src = '';
  await modal('إضافة أصناف من Excel', `<ol class="small ia-steps"><li>نزّل القالب <button type="button" class="btn sm" id="ia-tpl">⬇ قالب Excel</button> (فيه ورقة تعليمات برموز المجموعات وأرقام الأصناف)</li>
      <li>عبّه: المجموعة + رقم الصنف + رقم اللون، أو «الرقم الكامل» مباشرة. اترك رقم الصنف فاضي مع «اسم رقم الصنف» ويُنشأ رقم جديد تلقائياً</li><li>ارفعه أو الصقه، وراجع المعاينة قبل الإضافة</li></ol>
    <div class="ia-up"><label class="btn primary">📂 اختيار ملف Excel<input type="file" id="ia-f" accept=".xlsx,.xls,.csv" hidden></label><span id="ia-fn" class="muted small"></span></div>
    <label class="fld"><span>أو الصق من Excel (مع سطر العناوين)</span><textarea id="ia-p" rows="6" dir="auto" placeholder="المجموعة	رقم الصنف	رقم اللون / آخر جزء	اسم الصنف"></textarea></label>
    <label class="chk"><input type="checkbox" id="ia-u"> حدّث بيانات الأصناف الموجودة (الاسم، اللون، الحدود، المورد، السعر) بدل تخطّيها</label>
    <p class="muted small">📦 الكميات لا تُدخل هنا — تدخل بفاتورة المشتريات أو التحويل أو الرصيد الافتتاحي.</p>`, {
    wide: true,
    onOpen: ov => {
      $('#ia-tpl', ov).onclick = () => { try { iaTemplate(); } catch (e) { toast(e.message, 'err'); } };
      $('#ia-f', ov).onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const wb = await xlsxRead(await f.arrayBuffer(), { type: 'array' }); const sh = wb.Sheets[wb.SheetNames.find(n => n === 'الأصناف') || wb.SheetNames[0]]; rows = XLSX.utils.sheet_to_json(sh, { defval: '', raw: false }).map(iaRow); src = 'Excel ' + f.name; $('#ia-fn', ov).textContent = f.name + ' — ' + rows.length + ' سطر'; } catch (err) { toast('ملف غير مقروء: ' + err.message, 'err'); } };
    },
    actions: [{ label: 'معاينة', cls: 'primary', onClick: async ov => {
      if (!rows) { const t = $('#ia-p', ov).value; if (!t.trim()) throw new Error('اختر ملف أو الصق البيانات'); rows = iaParsePaste(t); src = 'لصق من Excel'; }
      if (!rows.length) throw new Error('الملف فاضي');
      const plan = iaPlan(rows, { update: $('#ia-u', ov).checked });
      ov.remove();
      const r = await iaPreview(plan, src);
      if (r) { if (r.ids.length === 1) go('#/item/' + r.ids[0]); else router(); }
      return null;
    } }, { label: 'إلغاء', value: null }]
  });
}

/* ---------- دفعة ألوان/مقاسات لرقم صنف واحد ---------- */
async function iaBatchModal(group) {
  if (!iaCanAdd()) return toast('لا تملك صلاحية إضافة الأصناف', 'err');
  const tr = iaTree(), p0 = group ? group.split('-') : [];
  const dsel = p0[0] || (tr.list[0] || {}).code || '';
  const row = () => `<tr><td><input class="ib-last" dir="ltr" placeholder="تلقائي"></td><td><input class="ib-size" dir="ltr" placeholder="200×300"></td><td><input class="ib-color"></td><td><input class="ib-name" placeholder="تلقائي"></td><td><input class="ib-w" data-num="1" inputmode="decimal" style="width:70px"></td><td><input class="ib-price" data-num="1" inputmode="decimal" placeholder="موحّد" style="width:90px"></td></tr>`;
  await modal('إضافة دفعة ألوان / مقاسات', `<div class="form-grid">
      ${fld('المجموعة', `<select id="ib-d">${tr.list.filter(N => N.name).map(N => opt(N.code, N.code + ' — ' + N.name, dsel)).join('')}</select>`)}
      ${fld('رقم الصنف', `<select id="ib-g"></select>`)}
      ${fld('اسم رقم الصنف الجديد', `<input id="ib-gn" placeholder="مثل: موكيت تركي ستار">`, 'ib-gnw')}
      ${fld('الموديل (اختياري)', `<input id="ib-m" dir="ltr" maxlength="10">`)}
      ${fld('الوحدة', `<select id="ib-u">${opt('', 'من الرقم', '')}${UNITS.map(u => opt(u, u, '')).join('')}</select>`)}
    </div>
    <p class="muted small">سطر لكل لون أو مقاس. «رقم اللون» فاضي = تسلسل تلقائي. للقطع اكتب المقاس ويُبنى الرقم منه. الاسم فاضي = اسم رقم الصنف + اللون. الكميات تدخل بالمشتريات أو التحويل.</p>
    <div class="tbl-wrap"><table class="tbl ia-bt"><thead><tr><th>رقم اللون / آخر جزء</th><th>المقاس (قطع)</th><th>اللون</th><th>اسم الصنف</th><th>العرض م</th><th>سعر البيع</th></tr></thead><tbody id="ib-rows">${row().repeat(6)}</tbody></table></div>
    <button type="button" class="btn sm" id="ib-more">＋ سطر</button> <span id="ib-pv" class="small muted" dir="ltr"></span>`, {
    wide: true,
    onOpen: ov => {
      const gUi = () => {
        const N = tr.list.find(x => x.code === $('#ib-d', ov).value) || { list: [] };
        $('#ib-g', ov).innerHTML = opt('', '＋ رقم صنف جديد (' + N.code + '-' + iaNextGroup(N.code) + ')', '') + N.list.map(g => opt(g.gc, g.code + ' — ' + (groupName(g.code) || '(بدون اسم)') + ' · ' + g.items.length, p0[1] || '')).join('');
        if (p0[1] && N.code === p0[0]) $('#ib-g', ov).value = p0[1];
        nUi();
      };
      const nUi = () => { $('.ib-gnw', ov).hidden = !!$('#ib-g', ov).value; const g = $('#ib-d', ov).value + '-' + ($('#ib-g', ov).value || iaNextGroup($('#ib-d', ov).value)); $('#ib-pv', ov).textContent = 'مثال: ' + g + ($('#ib-m', ov).value ? '-' + $('#ib-m', ov).value.toUpperCase() : '') + '-' + iaNextLast(g); };
      $('#ib-d', ov).onchange = gUi; $('#ib-g', ov).onchange = nUi; $('#ib-m', ov).oninput = nUi;
      $('#ib-more', ov).onclick = () => $('#ib-rows', ov).insertAdjacentHTML('beforeend', row());
      gUi();
    },
    actions: [{ label: 'معاينة', cls: 'primary', onClick: async ov => {
      const d = $('#ib-d', ov).value, g = $('#ib-g', ov).value, gn = $('#ib-gn', ov).value.trim();
      if (!g && !gn) throw new Error('اكتب اسم رقم الصنف الجديد');
      const rows = $$('#ib-rows tr', ov).map(tr => ({ dept: d, grp: g, grpName: g ? '' : gn, model: $('#ib-m', ov).value.trim(), unit: $('#ib-u', ov).value, last: $('.ib-last', tr).value.trim(), size: $('.ib-size', tr).value.trim(), color: $('.ib-color', tr).value.trim(), name: $('.ib-name', tr).value.trim(), width: $('.ib-w', tr).value.trim(), price: $('.ib-price', tr).value.trim() }))
        .filter(r => r.last || r.size || r.color || r.name);
      if (!rows.length) throw new Error('عبّ سطر واحد على الأقل (لون أو رقم أو مقاس)');
      if (!g && gn) { const ex = Object.entries(groupNames()).find(([k, v]) => k.startsWith(d + '-') && v === gn); if (ex) rows.forEach(r => { r.grp = ex[0].slice(3); r.grpName = ''; }); }
      const plan = iaPlan(rows);
      if (!g && gn) for (const k of Object.keys(plan.newGroups)) plan.newGroups[k] = gn;
      ov.remove();
      const r = await iaPreview(plan, 'دفعة ألوان/مقاسات');
      if (r && r.ids.length) go('#/item-tree?n=' + encodeURIComponent(item(r.ids[0]).code.split('-').slice(0, 2).join('-')));
      return null;
    } }, { label: 'إلغاء', value: null }]
  });
}
/** صنف واحد يدوي داخل رقم صنف محدد: يفتح منشئ الرقم معبّى بأول رقم فاضي */
async function iaNewIn(group) {
  if (!iaCanAdd()) return toast('لا تملك صلاحية إضافة الأصناف', 'err');
  const dc = group.slice(0, 2), it0 = S.items.find(i => (parseItemCode(i.code) || {}).group === group);
  const base = { id: uid(), code: group + '-' + iaNextLast(group), dept: deptCodes()[dc] || DEPTS[0], unit: it0 ? it0.unit : 'م طولي', width: it0 ? it0.width : 0, origin: it0 ? it0.origin : '', supplierId: it0 ? it0.supplierId : '', name: groupName(group) ? groupName(group) + ' ' : '', web: true, active: true, cost: 0 };
  const r = await itemModal(base, { isNew: true });
  if (r) go('#/item/' + r.id);
}

/* ---------- المجموعات وأرقام الأصناف ---------- */
async function iaNewDept() {
  if (!iaBoss()) return toast('إنشاء مجموعة للمالك والمدير العام', 'err');
  const sugg = iaNextDept();
  const r = await modal('مجموعة جديدة', `<div class="form-grid">${fld('اسم المجموعة', `<input id="nd-n" placeholder="مثل: ستائر">`)}${fld('الرمز (رقمين)', `<input id="nd-c" dir="ltr" maxlength="2" inputmode="numeric" value="${sugg}">`)}
      ${fld('حساباتها (مخزون/مبيعات/تكلفة) مثل مجموعة', `<select id="nd-a">${DEPTS.map(d => opt(d, d + ' — ' + ((acc(DL(d, 'inv')) || {}).name || DL(d, 'inv')), 'المشاريع')).join('')}</select>`)}</div>
    <p class="muted small">تقدر تغيّر الحسابات لاحقاً من الإعدادات ← الربط المحاسبي. الرمز يصير أول جزء في أرقام أصنافها (مثل <span dir="ltr">${sugg}-001-…</span>).</p>`, {
    actions: [{ label: 'إنشاء', cls: 'primary', onClick: ov => {
      const n = $('#nd-n', ov).value.trim().replace(/\s+/g, ' '), c = iaPad($('#nd-c', ov).value.trim(), 2), a = $('#nd-a', ov).value;
      if (!n) throw new Error('اكتب اسم المجموعة');
      if (DEPTS.includes(n)) throw new Error('المجموعة «' + n + '» موجودة');
      if (!/^\d{2}$/.test(c) || c === '00') throw new Error('الرمز رقمين من 01 إلى 99');
      if (deptCodes()[c]) throw new Error('الرمز ' + c + ' مستخدم لـ «' + deptCodes()[c] + '»');
      return { n, c, a };
    } }, { label: 'إلغاء', value: null }]
  });
  if (!r) return;
  S.settings.extraDepts = (S.settings.extraDepts || []).concat(r.n);
  S.settings.deptCodes = { ...(S.settings.deptCodes || {}), [r.c]: r.n };
  S.settings.deptLinks = { ...(S.settings.deptLinks || {}), [r.n]: { inv: DL(r.a, 'inv'), sales: DL(r.a, 'sales'), cogs: DL(r.a, 'cogs') } };
  deptSync(); logAct('إنشاء مجموعة أصناف', r.c + ' ' + r.n + ' — حسابات مثل ' + r.a); commit(); toast('أُنشئت المجموعة ' + r.c + ' ' + r.n);
  go('#/item-tree?n=' + r.c);
}
async function iaNewGroup(dc) {
  if (!iaCanAdd()) return toast('لا تملك صلاحية', 'err');
  const r = await modal('رقم صنف جديد', `<div class="form-grid">${fld('المجموعة', `<select id="ng-d">${Object.entries(deptCodes()).sort().map(([c, n]) => opt(c, c + ' — ' + n, dc)).join('')}</select>`)}${fld('رقم الصنف (3 أرقام)', `<input id="ng-g" dir="ltr" maxlength="3" inputmode="numeric">`)}${fld('اسم رقم الصنف', `<input id="ng-n" placeholder="مثل: موكيت بلجيكي">`)}</div>`, {
    onOpen: ov => { const s = () => $('#ng-g', ov).value = iaNextGroup($('#ng-d', ov).value); $('#ng-d', ov).onchange = s; s(); },
    actions: [{ label: 'إنشاء', cls: 'primary', onClick: ov => {
      const d = $('#ng-d', ov).value, g = iaPad($('#ng-g', ov).value.trim(), 3), n = $('#ng-n', ov).value.trim(), k = d + '-' + g;
      if (!/^\d{3}$/.test(g) || g === '000') throw new Error('رقم الصنف 3 أرقام');
      if (!n) throw new Error('اكتب اسم رقم الصنف');
      if (groupNames()[k] || S.items.some(i => (parseItemCode(i.code) || {}).group === k)) throw new Error('رقم الصنف ' + k + ' موجود');
      return { k, n };
    } }, { label: 'إلغاء', value: null }]
  });
  if (!r) return;
  S.settings.groupNames = { ...(S.settings.groupNames || {}), [r.k]: r.n };
  logAct('إضافة رقم صنف', r.k + ' ' + r.n); commit(); toast('أُنشئ رقم الصنف ' + r.k);
  go('#/item-tree?n=' + r.k);
}
async function iaRenameGroup(k) {
  if (!iaCanAdd()) return;
  const n = await promptBox('اسم رقم الصنف ' + k, 'الاسم', groupName(k));
  if (n == null) return;
  const v = n.trim(), gn = { ...(S.settings.groupNames || {}) };
  if (v) gn[k] = v; else delete gn[k];
  S.settings.groupNames = gn; logAct('تعديل اسم رقم صنف', k + ' ← ' + (v || '(بدون)')); commit(); go('#/item-tree?n=' + k);
}
async function iaRenameDept(c) {
  const old = deptCodes()[c];
  if (!iaBoss() || !(S.settings.extraDepts || []).includes(old)) return toast('إعادة التسمية متاحة للمجموعات المضافة من هذه الشاشة فقط', 'err');
  const n = (await promptBox('اسم المجموعة ' + c, 'الاسم', old) || '').trim();
  if (!n || n === old) return;
  if (DEPTS.includes(n)) return toast('الاسم مستخدم', 'err');
  S.settings.extraDepts = S.settings.extraDepts.map(x => x === old ? n : x);
  S.settings.deptCodes = { ...S.settings.deptCodes, [c]: n };
  const L2 = { ...(S.settings.deptLinks || {}) }; if (L2[old]) { L2[n] = L2[old]; delete L2[old]; } S.settings.deptLinks = L2;
  const i = DEPTS.indexOf(old); if (i >= 0) DEPTS[i] = n;
  let k = 0; for (const it of S.items) if (it.dept === old) { it.dept = n; k++; }
  logAct('تعديل اسم مجموعة', c + ' ' + old + ' ← ' + n + ' (' + k + ' صنف)'); commit(); go('#/item-tree?n=' + c);
}
async function iaDelete(node) {
  if (node.length === 2) {
    const n = deptCodes()[node];
    if (!iaBoss() || !(S.settings.extraDepts || []).includes(n)) return toast('حذف المجموعات المضافة من هذه الشاشة فقط', 'err');
    if (S.items.some(i => i.dept === n || String(i.code).startsWith(node + '-')) || Object.keys(groupNames()).some(k => k.startsWith(node + '-'))) return toast('المجموعة فيها أصناف أو أرقام أصناف — انقلها أولاً', 'err');
    if (!(await confirmBox('حذف المجموعة ' + node + ' ' + n + '؟'))) return;
    S.settings.extraDepts = S.settings.extraDepts.filter(x => x !== n);
    const dc = { ...S.settings.deptCodes }; delete dc[node]; S.settings.deptCodes = dc;
    const i = DEPTS.indexOf(n); if (i >= 0) DEPTS.splice(i, 1);
    logAct('حذف مجموعة أصناف', node + ' ' + n); commit(); return go('#/item-tree');
  }
  if (S.items.some(i => (parseItemCode(i.code) || {}).group === node)) return toast('رقم الصنف فيه أصناف — انقلها أولاً', 'err');
  if (!(await confirmBox('حذف رقم الصنف ' + node + '؟'))) return;
  const gn = { ...(S.settings.groupNames || {}) }; delete gn[node]; S.settings.groupNames = gn;
  logAct('حذف رقم صنف', node); commit(); go('#/item-tree?n=' + node.slice(0, 2));
}

/* ---------- النقل ---------- */
/** يبني خطة النقل: الرقم الجديد لكل صنف + قيود إعادة التصنيف لقيمة المخزون */
function iaMovePlan(items, target) {
  const dc = target.slice(0, 2), dept = deptCodes()[dc], taken = new Set(), ids = new Set(items.map(i => i.id)), rows = [];
  for (const it of items) {
    const p = parseItemCode(it.code), tail = p ? String(it.code).trim().toUpperCase().slice(p.group.length) : '';
    let code = tail ? target + tail : '', note = '';
    const clash = c => taken.has(c) || S.items.some(x => !ids.has(x.id) && String(x.code).toUpperCase() === c);
    if (!code || clash(code)) { code = target + '-' + iaNextLast(target, taken); note = tail ? 'الرقم ' + target + tail + ' مستخدم — تسلسل جديد' : 'ترميز جديد'; }
    taken.add(code);
    const from = DL(it.dept, 'inv'), to = DL(dept, 'inv'), vals = from === to ? [] : S.branches.map(b => ({ b: b.id, v: iaInvVal(it, b.id) })).filter(x => x.v);
    rows.push({ it, code, note, oldDept: it.dept, dept, from, to, vals });
  }
  return rows;
}
async function iaMove(items, target, { groupName: gnNew } = {}) {
  if (!iaBoss()) return toast('نقل الأصناف للمالك والمدير العام', 'err');
  if (!items.length) return toast('اختر أصناف أولاً', 'warn');
  const rows = iaMovePlan(items, target), rc = rows.filter(r => r.vals.length), tot = r2(sum(rc, r => sum(r.vals, 'v')));
  const html = `<p>نقل <b>${rows.length}</b> صنف إلى <b dir="ltr">${esc(target)}</b> ${esc(groupName(target) || gnNew || '')} — مجموعة «${esc(deptCodes()[target.slice(0, 2)])}».</p>
    <p class="muted small">يتغيّر الرقم الكامل والمجموعة فقط. الأرصدة والحركات والفواتير السابقة تبقى مرتبطة بنفس الصنف. الرقم القديم يُحفظ ويظل البحث به ممكناً.</p>
    ${rc.length ? `<div class="alert warn">حساب المخزون يختلف بين المجموعتين: يُرحّل قيد إعادة تصنيف بقيمة ${canCost() ? money(tot) : 'المخزون الحالي'} من الحساب القديم إلى الجديد (${rc.length} صنف عليه رصيد).</div>` : ''}
    <div class="tbl-wrap ia-pv"><table class="tbl"><thead><tr><th>الصنف</th><th>الرقم الحالي</th><th>الرقم الجديد</th><th>المجموعة</th><th>ملاحظة</th></tr></thead><tbody>
    ${rows.slice(0, 300).map(r => `<tr><td>${esc(r.it.name)}</td><td dir="ltr">${esc(r.it.code)}</td><td dir="ltr"><b>${esc(r.code)}</b></td><td>${r.oldDept === r.dept ? esc(r.dept) : esc(r.oldDept) + ' ← ' + esc(r.dept)}</td><td class="small">${esc(r.note)}</td></tr>`).join('')}</tbody></table></div>`;
  if (!(await modal('نقل أصناف', html, { wide: true, actions: [{ label: 'تأكيد النقل', cls: 'primary', value: true }, { label: 'إلغاء', value: false }] }))) return false;
  // القيد أولاً: لو الفترة مقفلة أو خطأ ما يتغيّر شيء
  const jes = [];
  try {
    const agg = {};
    for (const r of rc) for (const x of r.vals) { const k = x.b + '|' + r.from + '|' + r.to; agg[k] = r2((agg[k] || 0) + x.v); }
    for (const [k, v] of Object.entries(agg)) {
      if (!v) continue; const [b, from, to] = k.split('|');
      const je = postJE({ date: today(), memo: 'إعادة تصنيف مخزون — نقل أصناف إلى ' + target, refType: 'reclass', branch: b, lines: v > 0 ? [{ acc: to, dr: v, cr: 0 }, { acc: from, dr: 0, cr: v }] : [{ acc: from, dr: -v, cr: 0 }, { acc: to, dr: 0, cr: -v }] });
      if (je) jes.push(je);
    }
  } catch (e) { for (const je of jes) S.journals.splice(S.journals.indexOf(je), 1); toast(e.message, 'err'); return false; }
  if (gnNew && !groupNames()[target]) S.settings.groupNames = { ...(S.settings.groupNames || {}), [target]: gnNew };
  for (const r of rows) {
    const it = r.it, old = it.code, hasMv = S.moves.some(m => m.itemId === it.id), u0 = it.unit;
    it.prevCodes = [...new Set((it.prevCodes || []).concat(old))];
    it.code = r.code; it.dept = r.dept; delete it.groupName;
    applyItemCode(it); if (hasMv) it.unit = u0;
    logAct('نقل صنف', old + ' ← ' + it.code + ' ' + it.name + (r.oldDept !== r.dept ? ' (' + r.oldDept + ' ← ' + r.dept + ')' : ''), it.id);
  }
  logAct('نقل أصناف', rows.length + ' صنف إلى ' + target + (jes.length ? ' — قيود ' + jes.map(j => j.no).join('، ') : ''));
  commit(); toast('نُقل ' + rows.length + ' صنف' + (jes.length ? ' + قيد إعادة تصنيف' : ''));
  return true;
}
/** اختيار وجهة النقل: مجموعة + رقم صنف (قائم أو جديد) */
async function iaPickTarget(title, { exclude, deptOnly } = {}) {
  const tr = iaTree();
  return modal(title, `<div class="form-grid">${fld('إلى المجموعة', `<select id="mt-d">${tr.list.filter(N => N.name).map(N => opt(N.code, N.code + ' — ' + N.name, '')).join('')}</select>`)}
      ${deptOnly ? '' : fld('رقم الصنف', `<select id="mt-g"></select>`)}${fld('اسم رقم الصنف الجديد', `<input id="mt-n">`, 'mt-nw')}</div>`, {
    onOpen: ov => {
      const u = () => { const N = tr.list.find(x => x.code === $('#mt-d', ov).value) || { list: [] }; if (!deptOnly) { $('#mt-g', ov).innerHTML = opt('', '＋ رقم جديد ' + N.code + '-' + iaNextGroup(N.code), '') + N.list.filter(g => g.code !== exclude).map(g => opt(g.gc, g.code + ' — ' + (groupName(g.code) || '(بدون اسم)'), '')).join(''); } w(); };
      const w = () => { $('.mt-nw', ov).hidden = !deptOnly && !!$('#mt-g', ov).value; };
      $('#mt-d', ov).onchange = u; if (!deptOnly) $('#mt-g', ov).onchange = w; u();
    },
    actions: [{ label: 'متابعة', cls: 'primary', onClick: ov => { const d = $('#mt-d', ov).value, g = deptOnly ? '' : $('#mt-g', ov).value; return { target: d + '-' + (g || iaNextGroup(d)), name: g ? '' : $('#mt-n', ov).value.trim(), dc: d, isNew: !g }; } }, { label: 'إلغاء', value: null }]
  });
}
async function iaMoveGroup(k) {
  const items = S.items.filter(i => (parseItemCode(i.code) || {}).group === k);
  const t = await iaPickTarget('نقل رقم الصنف ' + k + ' كاملاً لمجموعة أخرى', { deptOnly: true });
  if (!t) return;
  if (t.dc === k.slice(0, 2)) return toast('اختر مجموعة غير الحالية', 'warn');
  const same = t.dc + '-' + k.slice(3), free = !groupNames()[same] && !S.items.some(i => (parseItemCode(i.code) || {}).group === same);
  const target = free ? same : t.target, nm = groupName(k) || t.name;
  if (!items.length) { const gn = { ...(S.settings.groupNames || {}) }; gn[target] = nm; delete gn[k]; S.settings.groupNames = gn; logAct('نقل رقم صنف', k + ' ← ' + target); commit(); return go('#/item-tree?n=' + target); }
  if (await iaMove(items, target, { groupName: nm })) { const gn = { ...(S.settings.groupNames || {}) }; if (gn[k]) { gn[target] = gn[target] || gn[k]; delete gn[k]; } S.settings.groupNames = gn; commit(); go('#/item-tree?n=' + target); }
}

/* ---------- الشاشة ---------- */
route('item-tree', () => {
  guard('inventory'); deptSync(); setTitle('المجموعات وإضافة الأصناف');
  const q = CUR.q, node = q.get('n') || '', tr = iaTree(), boss = iaBoss(), add = iaCanAdd(), sm = stockMap();
  const allQ = id => { let t = 0; for (const b of S.branches) t += stockQty(id, b.id); return r3(t); };
  const tree = `<aside class="ia-tree card"><input type="search" id="ia-q" placeholder="🔎 بحث في المجموعات وأرقام الأصناف"><div class="ia-tl">
      ${tr.list.map(N => `<details class="ia-d" data-s="${esc(N.code + ' ' + N.name + ' ' + N.list.map(g => g.code + ' ' + groupName(g.code)).join(' '))}" ${node.slice(0, 2) === N.code ? 'open' : ''}>
        <summary><a href="#/item-tree?n=${N.code}" class="${node === N.code ? 'on' : ''}"><b dir="ltr">${N.code}</b> ${esc(N.name || 'غير معرّف')} <em>${N.n}</em></a></summary>
        ${N.list.map(g => `<a href="#/item-tree?n=${g.code}" class="ia-g ${node === g.code ? 'on' : ''}" data-s="${esc(g.code + ' ' + groupName(g.code))}"><b dir="ltr">${g.gc}</b> ${esc(groupName(g.code) || '—')} <em>${g.items.length}</em></a>`).join('')}
        ${add && N.name ? `<button class="ia-add" data-ng="${N.code}">＋ رقم صنف</button>` : ''}</details>`).join('')}
      ${tr.noCode.length ? `<a href="#/item-tree?n=_" class="ia-nc ${node === '_' ? 'on' : ''}">⚠ بدون ترميز <em>${tr.noCode.length}</em></a>` : ''}</div>
      ${boss ? `<button class="btn sm" id="ia-nd">＋ مجموعة جديدة</button>` : ''}</aside>`;
  let pane = '';
  const itemsTbl = (xs, sel) => `<div class="tbl-wrap"><table class="tbl ia-it"><thead><tr>${sel ? '<th><input type="checkbox" id="ia-all"></th>' : ''}<th>الرقم الكامل</th><th>الاسم</th><th>اللون/المقاس</th><th>الوحدة</th><th>السعر</th><th>الرصيد</th></tr></thead><tbody>
      ${xs.length ? xs.slice(0, 500).map(it => `<tr>${sel ? `<td><input type="checkbox" class="ia-c" value="${it.id}"></td>` : ''}<td dir="ltr"><a href="#/item/${it.id}">${esc(it.code)}</a></td><td>${esc(it.name)}${it.active === false ? ' ' + badge('موقوف', 'muted') : ''}</td><td>${esc(it.color || it.size || it.colorNo || '')}</td><td>${esc(it.unit || '')}</td><td>${num(it.price) ? money(it.price) : '—'}</td><td>${isStock(it) ? fmtQ(sm[it.id] || 0) : '—'}</td></tr>`).join('') : `<tr><td colspan="7" class="muted">لا أصناف بعد — أضف من الأزرار أعلاه. الكميات تدخل بالمشتريات أو التحويل.</td></tr>`}</tbody></table></div>`;
  if (!node) {
    pane = `<div class="ia-hero"><h2>🌳 المجموعات وإضافة الأصناف</h2><p>كل صنف رقمه <b dir="ltr">المجموعة-رقم الصنف-اللون/المقاس</b> مثل <span dir="ltr">01-003-01106</span>. اختر مجموعة من الشجرة، أو أضف أصنافاً مباشرة:</p>
      <div class="ia-acts">${add ? `<button class="ia-big" id="ia-one"><i>➕</i><b>صنف واحد</b><span>منشئ الرقم يبني الرقم من القوائم</span></button>
        <button class="ia-big" id="ia-batch"><i>🎨</i><b>دفعة ألوان / مقاسات</b><span>عدة ألوان لرقم صنف قائم أو جديد</span></button>
        <button class="ia-big" id="ia-xl"><i>📥</i><b>من Excel أو لصق</b><span>قالب جاهز ومعاينة قبل الإضافة</span></button>` : ''}
        ${boss ? `<button class="ia-big" id="ia-nd2"><i>🗂</i><b>مجموعة جديدة</b><span>برمز رقمين وحسابات محاسبية</span></button>` : ''}</div>
      <p class="muted small">📦 الكميات ما تُدخل عند إضافة الصنف — تدخل بفاتورة المشتريات أو التحويل المخزني أو الرصيد الافتتاحي.</p></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>الرمز</th><th>المجموعة</th><th>أرقام الأصناف</th><th>الأصناف</th><th>حساب المخزون</th></tr></thead><tbody>
      ${tr.list.map(N => `<tr><td dir="ltr"><a href="#/item-tree?n=${N.code}">${N.code}</a></td><td>${esc(N.name || 'غير معرّف')}${(S.settings.extraDepts || []).includes(N.name) ? ' ' + badge('مضافة', 'info') : ''}</td><td>${N.list.length}</td><td>${N.n}</td><td class="small">${N.name ? esc(DL(N.name, 'inv') + ' ' + ((acc(DL(N.name, 'inv')) || {}).name || '')) : '—'}</td></tr>`).join('')}</tbody></table></div>`;
  } else if (node === '_') {
    pane = `<div class="ia-ph"><div><h2>⚠ أصناف بدون ترميز</h2><p class="muted small">أرقامها ما تطابق صيغة المجموعة-رقم الصنف. حدّدها وانقلها لرقم صنف ليُبنى لها رقم مرمّز (الرقم القديم يُحفظ للبحث).</p></div></div>
      ${boss ? `<div class="toolbar"><button class="btn primary" id="ia-mv" disabled>⇄ ترميز / نقل المحدد…</button></div>` : ''}${itemsTbl(tr.noCode.sort(by(i => String(i.code))), boss)}`;
  } else if (node.length === 2) {
    const N = tr.list.find(x => x.code === node) || { code: node, name: deptCodes()[node] || '', list: [], n: 0 }, extra = (S.settings.extraDepts || []).includes(N.name);
    pane = `<div class="ia-ph"><div><span class="ia-crumb"><a href="#/item-tree">المجموعات</a></span><h2><b dir="ltr">${N.code}</b> ${esc(N.name || 'غير معرّف')}</h2>
      <p class="muted small">${N.list.length} رقم صنف · ${N.n} صنف${N.name ? ' · المخزون: ' + esc(DL(N.name, 'inv') + ' ' + ((acc(DL(N.name, 'inv')) || {}).name || '')) : ''}</p></div>
      <div class="ia-pa">${add && N.name ? `<button class="btn primary" data-ng="${N.code}">＋ رقم صنف</button><button class="btn" id="ia-batch">🎨 دفعة ألوان</button><button class="btn" id="ia-xl">📥 Excel</button>` : ''}${boss && extra ? `<button class="btn" id="ia-rnd">✏ تسمية</button>${!N.n && !N.list.length ? '<button class="btn danger" id="ia-del">🗑 حذف</button>' : ''}` : ''}</div></div>
      <div class="ia-cards">${N.list.length ? N.list.map(g => { const q2 = sum(g.items.filter(isStock), it => sm[it.id] || 0); return `<a class="ia-gc" href="#/item-tree?n=${g.code}"><b dir="ltr">${g.code}</b><span>${esc(groupName(g.code) || '(بدون اسم)')}</span><em>${g.items.length} صنف${q2 ? ' · رصيد ' + fmtQ(q2) : ''}</em></a>`; }).join('') : '<p class="muted">لا أرقام أصناف بعد.</p>'}</div>`;
  } else {
    const g = node, xs = S.items.filter(i => (parseItemCode(i.code) || {}).group === g).sort(by(i => String(i.code))), N = tr.list.find(x => x.code === g.slice(0, 2)) || {};
    pane = `<div class="ia-ph"><div><span class="ia-crumb"><a href="#/item-tree">المجموعات</a> › <a href="#/item-tree?n=${g.slice(0, 2)}">${esc(g.slice(0, 2) + ' ' + (N.name || ''))}</a></span><h2><b dir="ltr">${g}</b> ${esc(groupName(g) || '(بدون اسم)')}</h2>
      <p class="muted small">${xs.length} صنف${prodOf(xs[0] || {}) ? ` · <a href="#/product?g=${encodeURIComponent(g)}">بطاقة رقم الصنف والسعر الموحد ←</a>` : ''}</p></div>
      <div class="ia-pa">${add ? `<button class="btn primary" id="ia-one-in">＋ صنف</button><button class="btn" id="ia-batch">🎨 دفعة ألوان / مقاسات</button><button class="btn" id="ia-rng">✏ الاسم</button>` : ''}${boss ? `<button class="btn" id="ia-mvg">⇄ نقل الرقم لمجموعة أخرى</button>` : ''}${add && !xs.length ? '<button class="btn danger" id="ia-del">🗑 حذف</button>' : ''}</div></div>
      ${boss && xs.length ? `<div class="toolbar"><button class="btn" id="ia-mv" disabled>⇄ نقل المحدد…</button><span class="muted small" id="ia-sel"></span></div>` : ''}${itemsTbl(xs, boss)}`;
  }
  view().innerHTML = `<div class="ia-wrap">${tree}<section class="ia-pane card">${pane}</section></div>`;
  // ربط
  const on = (id, f) => { const e = $('#' + id); if (e) e.onclick = f; };
  on('ia-nd', iaNewDept); on('ia-nd2', iaNewDept); on('ia-xl', iaImportModal);
  on('ia-one', async () => { const r = await itemModal(); if (r) go('#/item/' + r.id); });
  on('ia-batch', () => iaBatchModal(node.length === 6 ? node : node.length === 2 ? node + '-' : ''));
  on('ia-one-in', () => iaNewIn(node)); on('ia-rng', () => iaRenameGroup(node)); on('ia-rnd', () => iaRenameDept(node));
  on('ia-del', () => iaDelete(node)); on('ia-mvg', () => iaMoveGroup(node));
  $$('[data-ng]').forEach(b => b.onclick = e => { e.preventDefault(); iaNewGroup(b.dataset.ng); });
  const qi = $('#ia-q'); qi.oninput = () => { const v = qi.value.trim(); $$('.ia-d').forEach(d => { const hit = !v || smartMatch(d.dataset.s, v); d.hidden = !hit; if (v && hit) d.open = true; $$('.ia-g', d).forEach(a => a.hidden = !!v && !smartMatch(a.dataset.s, v) && !smartMatch(d.dataset.s.split(' ').slice(0, 2).join(' '), v)); }); };
  const mv = $('#ia-mv');
  if (mv) {
    const sel = () => $$('.ia-c:checked').map(c => item(c.value)).filter(Boolean);
    const upd = () => { const n = sel().length; mv.disabled = !n; const s = $('#ia-sel'); if (s) s.textContent = n ? n + ' محدد' : ''; };
    $$('.ia-c').forEach(c => c.onchange = upd);
    const all = $('#ia-all'); if (all) all.onchange = () => { $$('.ia-c').forEach(c => c.checked = all.checked); upd(); };
    mv.onclick = async () => {
      const t = await iaPickTarget('نقل ' + sel().length + ' صنف إلى', { exclude: node });
      if (!t) return;
      if (t.isNew && !t.name) return toast('اكتب اسم رقم الصنف الجديد', 'err');
      if (await iaMove(sel(), t.target, { groupName: t.name })) go('#/item-tree?n=' + t.target);
    };
  }
});
