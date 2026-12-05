/* ===================== ترميز الأصناف: تفكيك رقم الصنف =====================
   الصيغة: القسم-المجموعة[-الموديل]-المقاس[اللون]   مثال: 06-123-200300NAV
   • القسم رقمان، المجموعة 3 أرقام، الموديل اختياري (أرقام/حروف)
   • المقاس بالسنتيمتر: 6–7 أرقام = قطعة (أول 3 العرض والباقي الطول)، 3–4 أرقام = عرض رول يباع بالمتر الطولي
   • الحروف بعد المقاس = رمز اللون (اختياري)
   • المقاس في الرقم هو المرجع، واسم المجموعة من جدول الربط أو من اسم الصنف — لا يُستخرج من الرقم */
/** عرض المقاس داخل نص عربي بدون انقلاب (200×300 تظهر 300×200 بدون عزل) */
const szT = s => s ? '\u2066' + s + '\u2069' : '';
const ITEM_CODE_RE = /^(\d{2})-(\d{3})(?:-([A-Za-z0-9]+))?-(\d{3,7})([A-Za-z.\-]*)$/;
const DEPT_CODE_DEF = { '06': 'قطع سجاد' };
const COLOR_CODES = { NAV: 'كحلي', RED: 'أحمر', BLU: 'أزرق', BLK: 'أسود', WHT: 'أبيض', BEG: 'بيج', BEI: 'بيج', BRN: 'بني', BRO: 'بني', GRY: 'رمادي', GRA: 'رمادي', GRN: 'أخضر', YEL: 'أصفر', ORG: 'برتقالي', PNK: 'وردي', PUR: 'بنفسجي', CRM: 'كريمي', GLD: 'ذهبي', SLV: 'فضي', MUL: 'متعدد الألوان' };
/** رموز الأقسام الفعّالة: الافتراضي + ما عُرّف في الإعدادات (فاضي = محذوف) */
function deptCodes() { const m = { ...DEPT_CODE_DEF, ...(S.settings.deptCodes || {}) }; for (const k in m) if (!m[k]) delete m[k]; return m; }
const deptCodeOf = dept => Object.entries(deptCodes()).find(([, d]) => d === dept)?.[0] || '';
const groupNames = () => S.settings.groupNames || {};
const groupName = g => groupNames()[g] || '';
/** وحدة نظام ERP السابق ← وحدة النظام */
function erpUnit(u) { const v = String(u || '').trim(); if (!v) return ''; if (UNITS.includes(v)) return v; if (/^قطع[ةه]?$|^حب[ةه]$|^pcs?$/i.test(v)) return 'قطعة'; if (/^(متر|م|م\.ط|متر طولي|m)$/i.test(v)) return 'م طولي'; if (/^(م2|م²|متر مربع|m2)$/i.test(v)) return 'م²'; return v; }

/** يفكك رقم الصنف — يرجع null إذا ما طابق الصيغة */
function parseItemCode(code) {
  const m = ITEM_CODE_RE.exec(String(code || '').trim().toUpperCase());
  if (!m) return null;
  const [, dc, gc, model, sz, colorRaw] = m;
  const color = colorRaw.replace(/^[.\-]+|[.\-]+$/g, '');
  const o = { deptCode: dc, dept: deptCodes()[dc] || '', group: dc + '-' + gc, groupCode: gc, model: model || '', color, colorName: COLOR_CODES[color] || '', sizeRaw: sz };
  if (sz.length >= 6) {
    const a = +sz.slice(0, 3), b = +sz.slice(3), w = Math.min(a, b), l = Math.max(a, b);
    Object.assign(o, { kind: 'piece', wCm: w, lCm: l, size: w + '×' + l, area: r3((w / 100) * (l / 100)), unit: 'قطعة' });
  } else if (sz.length <= 4) Object.assign(o, { kind: 'roll', wCm: +sz, width: r3(+sz / 100), size: '', area: 0, unit: 'م طولي' });
  else Object.assign(o, { kind: 'odd', size: '', area: 0, unit: '' });
  return o;
}

/** يعبّي حقول الصنف من رقمه. يرجع { p, notes[] }.
    القسم والمقاس من الرقم هما المرجع (تُسجّل ملاحظة عند الاختلاف). اللون واسم المجموعة يُعبّآن إذا كانت فاضية فقط. */
function applyItemCode(o, { unitFromErp } = {}) {
  const p = parseItemCode(o.code), notes = [];
  if (!p) return { p: null, notes };
  if (p.kind === 'odd') notes.push('المقاس ' + p.sizeRaw + ' (5 أرقام) غير مفهوم — لازم 3–4 للرول أو 6–7 للقطعة');
  if (p.dept) { if (o.dept && o.dept !== p.dept) notes.push('القسم «' + o.dept + '» ← «' + p.dept + '» حسب رمز القسم ' + p.deptCode); o.dept = p.dept; }
  else if (!o.dept) notes.push('رمز القسم ' + p.deptCode + ' غير معرّف — عرّفه في الإعدادات ← ترميز الأصناف');
  o.group = p.group; o.model = p.model; o.colorCode = p.color;
  if (!o.groupName && groupName(p.group)) o.groupName = groupName(p.group);
  if (p.kind === 'piece') {
    if (o.size && normSize(o.size) !== p.size) notes.push('المقاس «' + o.size + '» ← ' + p.size + ' من رقم الصنف');
    o.size = p.size; o.area = p.area; o.lengthCm = p.lCm; o.widthCm = p.wCm;
  } else if (p.kind === 'roll') {
    if (num(o.width) && Math.abs(num(o.width) - p.width) > 0.001) notes.push('العرض ' + o.width + ' م ← ' + p.width + ' م من رقم الصنف');
    o.width = p.width; o.area = 0; o.size = '';
  }
  if (!o.color && p.color) o.color = p.colorName || p.color;
  const u = erpUnit(unitFromErp ?? o.unit);
  if (u) {
    o.unit = u;
    if (u === 'قطعة' && p.kind === 'roll') notes.push('الوحدة «قطعة» والمقاس عرض رول — اعتُمدت الوحدة');
    if (u === 'م طولي' && p.kind === 'piece') notes.push('الوحدة «متر» والمقاس مقاس قطعة — اعتُمدت الوحدة');
  } else if (p.unit) o.unit = p.unit;
  return { p, notes };
}
/** توحيد كتابة المقاس للمقارنة: "300 x 200" ← "200×300" */
function normSize(s) { const n = String(s || '').match(/\d+(\.\d+)?/g); if (!n || n.length < 2) return String(s || ''); let [a, b] = n.map(Number); if (a < 10 && b < 10) { a *= 100; b *= 100; } return Math.min(a, b) + '×' + Math.max(a, b); }
const itemArea = it => num(it.area) || (parseItemCode(it.code) || {}).area || 0;

/* ---------- شاشة الإعدادات: ترميز الأصناف ---------- */
function itemCodeTab(B) {
  const boss = ['owner', 'gm'].includes((me() || {}).role), dis = boss ? '' : 'disabled';
  const dc = deptCodes(), gn = groupNames();
  const parsed = S.items.map(it => ({ it, p: parseItemCode(it.code) }));
  const ok = parsed.filter(x => x.p), unknownDept = [...new Set(ok.filter(x => !x.p.dept).map(x => x.p.deptCode))];
  const groups = [...new Set(ok.map(x => x.p.group))].sort();
  B.innerHTML = `<p class="muted small">الصيغة: <b>القسم-المجموعة[-الموديل]-المقاس[اللون]</b> مثل <code dir="ltr">06-123-200300NAV</code>. المقاس 6–7 أرقام = قطعة (العرض×الطول بالسم)، 3–4 أرقام = عرض رول بالمتر الطولي. القسم والمقاس من الرقم هما المرجع.</p>
    <div class="kpis">${[['أصناف مطابقة للصيغة', ok.length + ' / ' + S.items.length], ['مجموعات', groups.length], ['رموز أقسام غير معرّفة', unknownDept.length ? unknownDept.join('، ') : '—']].map(([t, v]) => `<div class="kpi"><span>${t}</span><b>${esc(String(v))}</b></div>`).join('')}</div>
    <details class="lb-sec" open><summary>جرّب رقم صنف</summary>
      <div class="form-grid">${fld('رقم الصنف', `<input id="ic-try" dir="ltr" placeholder="06-123-200300NAV">`)}${fld('الوحدة في النظام السابق (اختياري)', `<input id="ic-unit" placeholder="قطعة / متر">`)}</div><div id="ic-out" class="small"></div></details>
    <details class="lb-sec" open><summary>رموز الأقسام</summary>
      <table class="tbl"><thead><tr><th>القسم</th><th>الرمز (رقمان)</th></tr></thead><tbody>
      ${DEPTS.map((d, i) => `<tr><td>${esc(d)}</td><td><input name="dc_${i}" dir="ltr" maxlength="2" inputmode="numeric" style="max-width:90px" value="${esc(deptCodeOf(d))}" ${dis}></td></tr>`).join('')}
      </tbody></table></details>
    <details class="lb-sec" ${groups.length ? 'open' : ''}><summary>أسماء المجموعات (${Object.keys(gn).length})</summary>
      <p class="muted small">سطر لكل مجموعة: <code dir="ltr">06-123</code> ثم الاسم. تقدر تلصقها من Excel (عمودين).</p>
      <textarea id="ic-groups" rows="8" dir="auto" ${dis} placeholder="06-123	سجاد تركي كلاسيك">${esc(Object.entries(gn).sort().map(([k, v]) => k + '\t' + v).join('\n'))}</textarea>
      ${groups.filter(g => !gn[g]).length ? `<p class="small">مجموعات في الأصناف بدون اسم: <span dir="ltr">${esc(groups.filter(g => !gn[g]).join(', '))}</span></p>` : ''}</details>
    ${boss ? `<button class="btn primary" id="ic-save">حفظ</button> <button class="btn" id="ic-apply">تطبيق على الأصناف الحالية…</button>` : '<p class="muted small">التعديل للمالك والمدير العام.</p>'}`;
  const show = () => {
    const o = { code: $('#ic-try').value.trim() }, r = applyItemCode(o, { unitFromErp: $('#ic-unit').value.trim() || undefined });
    $('#ic-out').innerHTML = !o.code ? '' : !r.p ? badge('ما يطابق الصيغة', 'bad') : `<table class="tbl"><tbody>${[['القسم', (r.p.dept || '—') + ' (' + r.p.deptCode + ')'], ['المجموعة', r.p.group + (groupName(r.p.group) ? ' — ' + groupName(r.p.group) : '')], ['الموديل', r.p.model || '—'], ['النوع', r.p.kind === 'piece' ? 'قطعة' : r.p.kind === 'roll' ? 'رول (متر طولي)' : '؟'], ['المقاس', r.p.kind === 'piece' ? szT(r.p.size) + ' سم' : r.p.kind === 'roll' ? 'عرض ' + r.p.width + ' م' : r.p.sizeRaw], ['المساحة', r.p.area ? r.p.area + ' م²' : '—'], ['اللون', r.p.color ? r.p.color + (r.p.colorName ? ' — ' + r.p.colorName : '') : '—'], ['الوحدة', o.unit || '—']].map(([a, b]) => `<tr><td>${a}</td><td>${esc(String(b))}</td></tr>`).join('')}</tbody></table>${r.notes.map(n => `<p>${badge(n, 'warn')}</p>`).join('')}`;
  };
  $('#ic-try').oninput = show; $('#ic-unit').oninput = show;
  if (!boss) return;
  const readCodes = () => {
    const out = {}, seen = {};
    DEPTS.forEach((d, i) => { const v = ($(`[name="dc_${i}"]`, B).value || '').trim(); if (!v) return; if (!/^\d{2}$/.test(v)) throw new Error('رمز القسم لازم رقمين: ' + d); if (seen[v]) throw new Error('الرمز ' + v + ' مكرر بين «' + seen[v] + '» و«' + d + '»'); seen[v] = d; out[v] = d; });
    const res = {}; for (const k in DEPT_CODE_DEF) if (!out[k]) res[k] = ''; return Object.assign(res, out);
  };
  const readGroups = () => { const g = {}; for (const line of $('#ic-groups').value.split(/\r?\n/)) { const m = /^\s*(\d{2})\s*-\s*(\d{3})\s*[\t,،;:\s]\s*(.+?)\s*$/.exec(line); if (m) g[m[1] + '-' + m[2]] = m[3]; else if (line.trim()) throw new Error('سطر غير مفهوم: ' + line.trim()); } return g; };
  $('#ic-save').onclick = () => { try { S.settings.deptCodes = readCodes(); S.settings.groupNames = readGroups(); } catch (e) { return toast(e.message, 'err'); } logAct('تعديل ترميز الأصناف', JSON.stringify(S.settings.deptCodes)); commit(); toast('حُفظ'); ROUTES.settings(); };
  $('#ic-apply').onclick = async () => {
    try { S.settings.deptCodes = readCodes(); S.settings.groupNames = readGroups(); } catch (e) { return toast(e.message, 'err'); }
    const rows = [];
    for (const it of S.items) { const c = JSON.parse(JSON.stringify(it)); const r = applyItemCode(c); if (!r.p) continue; const ch = ['dept', 'size', 'width', 'color', 'unit', 'group', 'model', 'area'].filter(k => String(c[k] ?? '') !== String(it[k] ?? '')); if (ch.length) rows.push({ it, c, ch, notes: r.notes }); }
    if (!rows.length) return toast('كل الأصناف مطابقة لأرقامها');
    const moved = rows.filter(r => r.ch.includes('dept') && S.moves.some(m => m.itemId === r.it.id));
    const unitCh = rows.filter(r => r.ch.includes('unit') && S.moves.some(m => m.itemId === r.it.id));
    const html = `<p>${rows.length} صنف بيتعدّل.</p>${moved.length ? `<div class="alert warn">⚠ ${moved.length} صنف عليه حركات وبيتغيّر قسمه: الرصيد الحالي باقٍ في حساب مخزون القسم القديم. بعد التطبيق سوّ قيد تحويل بين حسابات المخزون (تقرير مطابقة المخزون يبيّن الفرق).</div>` : ''}${unitCh.length ? `<div class="alert bad">${unitCh.length} صنف عليه حركات وبتتغيّر وحدته — ما راح تتغيّر الوحدة لهذي الأصناف.</div>` : ''}
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>الرقم</th><th>الاسم</th><th>التغيير</th></tr></thead><tbody>${rows.slice(0, 300).map(r => `<tr><td dir="ltr">${esc(r.it.code)}</td><td>${esc(r.it.name)}</td><td class="small">${r.ch.map(k => esc(k + ': ' + (r.it[k] ?? '—') + ' ← ' + (r.c[k] ?? '—'))).join('<br>')}</td></tr>`).join('')}</tbody></table></div>`;
    const go2 = await modal('تطبيق ترميز الأصناف', html, { wide: true, actions: [{ label: 'تطبيق', cls: 'primary', value: true }, { label: 'إلغاء', value: false }] });
    if (!go2) return;
    for (const r of rows) { const keepUnit = unitCh.includes(r); for (const k of r.ch) if (!(k === 'unit' && keepUnit)) r.it[k] = r.c[k]; for (const k of ['colorCode', 'groupName', 'lengthCm', 'widthCm']) if (r.c[k] !== undefined) r.it[k] = r.c[k]; }
    logAct('تطبيق ترميز الأصناف', rows.length + ' صنف'); commit(); toast('تم تحديث ' + rows.length + ' صنف'); ROUTES.settings();
  };
}
