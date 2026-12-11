/* ===================== ترميز الأصناف: تفكيك رقم الصنف =====================
   الصيغة: المجموعة-رقم الصنف[-الموديل]-المقاس[اللون]   مثال: 06-123-200300NAV
   • المجموعة رقمان، رقم الصنف 3 أرقام، الموديل اختياري (أرقام/حروف)
   • المقاس بالسنتيمتر: 6–7 أرقام = قطعة (أول 3 العرض والباقي الطول)، 3–4 أرقام = عرض رول يباع بالمتر الطولي
   • الحروف بعد المقاس = رمز اللون (اختياري)
   • المقاس في الرقم هو المرجع، واسم رقم الصنف من جدول الربط أو من اسم الصنف — لا يُستخرج من الرقم
   • أصناف الرولات (موكيت، مشمع، موكيت سجاد، مساجد، الإنجيلة): المجموعة-رقم الصنف-اللون
     اللون رقم (01-571-12) أو اسم (03-140-BEIGE-CREAM)، وفي الإنجيلة السماكة ثم اللون (05-010-30-GREEN = 30 مل أخضر).
     العرض ما يُؤخذ من هذي الصيغة — يُكتب في الاسم أو بطاقة الصنف */
/** عرض المقاس داخل نص عربي بدون انقلاب (200×300 تظهر 300×200 بدون عزل) */
const szT = s => s ? '\u2066' + s + '\u2069' : '';
const ITEM_CODE_RE = /^(\d{2})-(\d{3})(?:-([A-Za-z0-9]+))?-(\d{3,7})([A-Za-z.\-]*)$/;
/** رموز المجموعات من النظام السابق (تتعدّل من الإعدادات ← ترميز الأصناف) */
const DEPT_CODE_DEF = { '01': 'موكيت سادة', '02': 'فينيل (مشمع)', '03': 'موكيت سجاد', '04': 'سجاد المساجد', '05': 'الإنجيلة الصناعية', '06': 'قطع سجاد', '07': 'مصليات', '08': 'بلاطات الموكيت', '09': 'لباد وبراويز' };
const ROLL_CODE_RE = /^(\d{2})-(\d{3})-(.+)$/;
/** أسماء الألوان بكل طرق كتابتها (إنجليزي ومختصرات وتركي) ← اسم موحّد للتقارير */
const COLOR_WORDS = { بيج: 'BEIGE BEIG BIEGE BEGE BEJ BGE BEG BEI BIG BE', كريمي: 'CREAM CRM KREM KREAM CREA CRE CR', رمادي: 'GREY GRAY GRY GRA GRI GR', أزرق: 'BLUE BLU MAVI BL', كحلي: 'NAVY NAV LACIVERT', أبيض: 'WHITE WHT WHAITE WHAIT WHIT WHI BEYAZ', 'أوف وايت': 'KI.BEYAZ K.BEYAZ OFFWHITE', أحمر: 'RED RD KIRMIZI', أخضر: 'GREEN GREE GRN', بني: 'BROWN BRN BRO BROW BRWO BRW', ذهبي: 'GOLD GLD', فضي: 'SILVER SLV', أصفر: 'YELLOW YEL', فيزون: 'VIZON VIZN VIZ VZ VISION', توبي: 'TAUPE', وردي: 'ROSE RO PINK PNK', قهوة: 'CAFEE CAFFE CAFE KAVI COKEN', عنابي: 'BORDO', فحمي: 'ANTHRA ANTRASIT ANTRAST ANT', 'متعدد الألوان': 'MULTI MUL', عاجي: 'IVORY IVOR IVO', برتقالي: 'ORANGE ORG', بنفسجي: 'VIOLET VILOUT PURPLE PUR LILAC PLUM MURDUM', تيرا: 'TERRA TERRS', طوبي: 'RUST', منك: 'MINK', زيتي: 'OLIVE', جملي: 'CAMEL', أسود: 'BLACK BLK' };
const COLOR_MAP = Object.fromEntries(Object.entries(COLOR_WORDS).flatMap(([ar, ws]) => ws.split(' ').map(w => [w, ar])));
const COLOR_TONE = { 'L.': 'فاتح', 'A.': 'فاتح', 'D.': 'غامق', 'K.': 'غامق', 'N.': '' };
/** «D.GREY-L.GREY» ← «رمادي غامق / رمادي فاتح». يرجع '' إذا فيه جزء غير معروف */
function colorNameOf(tok) {
  const parts = String(tok || '').toUpperCase().replace(/\(.*?\)/g, ' ').split(/[-/\s]+/).filter(Boolean);
  if (!parts.length) return '';
  const out = [];
  for (const raw of parts) {
    if (COLOR_MAP[raw]) { out.push(COLOR_MAP[raw]); continue; }
    const m = /^([LADKN]\.?)(.+)$/.exec(raw), base = m && COLOR_MAP[m[2]];
    if (!base) return '';
    const tone = COLOR_TONE[m[1].length === 1 ? m[1] + '.' : m[1]] ?? '';
    out.push(tone ? base + ' ' + tone : base);
  }
  return [...new Set(out)].join(' / ');
}
const COLOR_CODES = { NAV: 'كحلي', RED: 'أحمر', BLU: 'أزرق', BLK: 'أسود', WHT: 'أبيض', BEG: 'بيج', BEI: 'بيج', BRN: 'بني', BRO: 'بني', GRY: 'رمادي', GRA: 'رمادي', GRN: 'أخضر', YEL: 'أصفر', ORG: 'برتقالي', PNK: 'وردي', PUR: 'بنفسجي', CRM: 'كريمي', GLD: 'ذهبي', SLV: 'فضي', MUL: 'متعدد الألوان' };
/** رموز المجموعات الفعّالة: الافتراضي + ما عُرّف في الإعدادات (فاضي = محذوف) */
function deptCodes() { const m = { ...DEPT_CODE_DEF, ...(S.settings.deptCodes || {}) }; for (const k in m) if (!m[k]) delete m[k]; return m; }
const deptCodeOf = dept => Object.entries(deptCodes()).find(([, d]) => d === dept)?.[0] || '';
const groupNames = () => S.settings.groupNames || {};
const savedGroupName = g => groupNames()[g] || '';
/** اسم تلقائي للرقم الصنف من أصنافها: الكلمات المشتركة في بداية أسمائها (بدون «رقم» واللون في الآخر).
    يُستخدم فقط لما رقم الصنف ما لها اسم محفوظ. */
const GN_TAIL = /^(رقم|لون|مقاس|عرض|-|\/|\(|\)|[-–\/()]+|بيج|كريم|كريمي|رصاصي|رمادي|سماوي|ازرق|أزرق|كحلي|نافي|ابيض|أبيض|احمر|أحمر|اخضر|أخضر|بني|ذهبي|فضي|فيزون|موف|اسود|أسود|وردي|عنابي|زيتي|فاتح|غامق|اوف|وايت|بلاك|تركواز|برتقالي|بنفسجي|فيلوت)$/;
let GN_AUTO = { key: '', m: {} };
function autoGroupNames() {
  const key = S.items.length + ':' + (S.items[0] || {}).id + ':' + (S.items[S.items.length - 1] || {}).id;
  if (GN_AUTO.key === key) return GN_AUTO.m;
  const by = {};
  for (const it of S.items) if (it.group && it.name) (by[it.group] || (by[it.group] = [])).push(String(it.name).trim().split(/\s+/));
  const m = {};
  for (const [g, ns] of Object.entries(by)) {
    let p = ns[0].slice();
    for (const w of ns.slice(1)) { let i = 0; while (i < p.length && i < w.length && p[i] === w[i]) i++; p = p.slice(0, i); }
    const k = p.findIndex((w, i) => i > 0 && /^(رقم|لون|مقاس|عرض)$/.test(w)); if (k > 0) p = p.slice(0, k);
    while (p.length > 1 && GN_TAIL.test(p[p.length - 1])) p.pop();
    const oi = p.lastIndexOf('('); if (oi >= 0 && !p.slice(oi).includes(')')) p = p.slice(0, oi);
    while (p.length > 1 && GN_TAIL.test(p[p.length - 1])) p.pop();
    if (p.length >= 2 || (p.length === 1 && ns.length > 1 && p[0].length > 3)) m[g] = p.join(' ');
  }
  return (GN_AUTO = { key, m }).m;
}
const groupName = g => savedGroupName(g) || autoGroupNames()[g] || '';
/** وحدة نظام ERP السابق ← وحدة النظام */
function erpUnit(u) { const v = String(u || '').trim(); if (!v) return ''; if (UNITS.includes(v)) return v; if (/^قطع[ةه]?$|^حب[ةه]$|^pcs?$/i.test(v)) return 'قطعة'; if (/^(متر|م|م\.ط|متر طولي|m)$/i.test(v)) return 'م طولي'; if (/^(م2|م²|متر مربع|m2)$/i.test(v)) return 'م²'; return v; }

/** يفكك رقم الصنف — يرجع null إذا ما طابق الصيغة */
function parseItemCode(code) {
  const C = String(code || '').trim().toUpperCase(), m = ITEM_CODE_RE.exec(C);
  if (!m) return parseRollCode(C);
  const [, dc, gc, model, sz, colorRaw] = m;
  const color = colorRaw.replace(/^[.\-]+|[.\-]+$/g, '');
  const o = { deptCode: dc, dept: deptCodes()[dc] || '', group: dc + '-' + gc, groupCode: gc, model: model || '', color, colorName: COLOR_CODES[color] || colorNameOf(color), sizeRaw: sz };
  if (sz.length >= 6) {
    // 7 خانات: 3+4 (125/2500) أو 4+3 (2500/125) — الجزء اللي يبدأ بصفر مو مقاس
    const k = sz.length === 7 && sz[3] === '0' ? 4 : 3;
    const a = +sz.slice(0, k), b = +sz.slice(k), w = Math.min(a, b), l = Math.max(a, b);
    Object.assign(o, { kind: 'piece', wCm: w, lCm: l, size: w + '×' + l, area: r3((w / 100) * (l / 100)), unit: 'قطعة' });
  } else if (sz.length <= 4) Object.assign(o, { kind: 'roll', wCm: +sz, width: r3(+sz / 100), size: '', area: 0, unit: 'م طولي' });
  else Object.assign(o, { kind: 'odd', size: '', area: 0, unit: '' });
  return o;
}

/** صيغة الرولات: المجموعة-رقم الصنف-اللون (رقم لون من خانة أو خانتين، أو اسم لون، أو سماكة-لون للإنجيلة) */
function parseRollCode(C) {
  const m = ROLL_CODE_RE.exec(C);
  if (!m) return null;
  const [, dc, gc, rest] = m;
  if (/^\d{3,7}[A-Z.\-]*$/.test(rest)) return null; // شكل مقاس لكنه ما طابق الصيغة — نتركه
  const o = { deptCode: dc, dept: deptCodes()[dc] || '', group: dc + '-' + gc, groupCode: gc, model: '', color: '', colorName: '', sizeRaw: '', kind: 'roll', width: 0, wCm: 0, size: '', area: 0, unit: 'م طولي', fmt: 'colour' };
  let tok = rest;
  const pile = /^(\d{1,2}(?:\.\d)?)-(?=[A-Z])(.+)$/.exec(tok);
  if (pile) { o.pile = +pile[1]; tok = pile[2]; }
  if (/^\d{1,2}$/.test(tok)) o.no = tok;
  else if (/[A-Z]/.test(tok)) { o.color = tok; o.colorName = colorNameOf(tok); }
  else o.no = tok;
  return o;
}
/** يعبّي حقول الصنف من رقمه. يرجع { p, notes[] }.
    المجموعة والمقاس من الرقم هما المرجع (تُسجّل ملاحظة عند الاختلاف). اللون واسم رقم الصنف يُعبّآن إذا كانت فاضية فقط. */
/** آخر جزء في رقم الرول (3–5 أرقام): عرض بالسنتيمتر، إلا لو الاسم فيه نفس الرقم («رقم 532») فهو رقم اللون/الموديل.
    والعرض المكتوب في الاسم («عرض 4 متر») يغلب. يرجع { no, width } */
/** العرض المكتوب في الاسم: «عرض 4 متر» أو «1م عرض» */
function widthFromName(name) { const n = String(name || ''), m = n.match(/عرض\s*(\d+(?:[.,]\d+)?)\s*(?:م|متر)/) || n.match(/(\d+(?:[.,]\d+)?)\s*(?:م|متر)\s*عرض/); return m ? +m[1].replace(',', '.') : 0; }
function rollNoWidth(p, name, colorNo) {
  const n = String(name || ''), v = +p.sizeRaw, nums = (n.match(/\d+/g) || []);
  const isNo = (colorNo != null && colorNo !== '' && String(colorNo) === p.sizeRaw) || nums.some(x => +x === v || (v >= 100 && x.length > p.sizeRaw.replace(/^0+/, '').length && x.endsWith(String(v))));
  const wName = widthFromName(n);
  // عرض أقل من 50 سم مو عرض رول — غالباً رقم لون
  return { no: isNo ? p.sizeRaw : '', width: wName || (isNo || p.kind === 'odd' || p.width < 0.5 ? 0 : p.width) };
}
function applyItemCode(o, { unitFromErp } = {}) {
  const p = parseItemCode(o.code), notes = [];
  if (!p) return { p: null, notes };
  // رقم من 6–7 خانات مكتوب في الاسم («رقم 20100») = رقم لون لرول، مو مقاس قطعة
  if (p.kind === 'piece' && o.name && (o.unit === 'م طولي' || erpUnit(o.unit) === 'م طولي') && (String(o.name).match(/\d+/g) || []).some(x => x === p.sizeRaw || +x === +p.sizeRaw)) Object.assign(p, { kind: 'odd', size: '', area: 0, unit: 'م طولي', wCm: 0, lCm: 0 });
  if (p.kind !== 'piece' && p.fmt !== 'colour' && (o.name || o.colorNo)) { const rw = rollNoWidth(p, o.name, o.colorNo); if (rw.no || (p.kind === 'odd' && rw.width)) { p.kind = 'roll'; p.no = rw.no; p.width = rw.width; p.wCm = Math.round(rw.width * 100); p.unit = 'م طولي'; } else { p.width = rw.width; p.wCm = Math.round(rw.width * 100); } }
  if (p.kind === 'odd') notes.push('المقاس ' + p.sizeRaw + ' (5 أرقام) غير مفهوم — لازم 3–4 للرول أو 6–7 للقطعة');
  if (p.dept) { if (o.dept && o.dept !== p.dept) notes.push('المجموعة «' + o.dept + '» ← «' + p.dept + '» حسب رمز المجموعة ' + p.deptCode); o.dept = p.dept; }
  else if (!o.dept) notes.push('رمز المجموعة ' + p.deptCode + ' غير معرّف — عرّفه في الإعدادات ← ترميز الأصناف');
  o.group = p.group; o.model = p.model; o.colorCode = p.color;
  if (!o.groupName && groupName(p.group)) o.groupName = groupName(p.group);
  if (p.kind === 'piece') {
    if (o.size && normSize(o.size) !== p.size) notes.push('المقاس «' + o.size + '» ← ' + p.size + ' من رقم الصنف');
    o.size = p.size; o.area = p.area; o.lengthCm = p.lCm; o.widthCm = p.wCm;
  } else if (p.kind === 'roll') {
    if (p.width) { if (num(o.width) && Math.abs(num(o.width) - p.width) > 0.001) notes.push('العرض ' + o.width + ' م ← ' + p.width + ' م من رقم الصنف'); o.width = p.width; }
    if (p.no) o.colorNo = p.no;
    if (p.pile) o.pile = p.pile;
    if (p.fmt === 'colour' && o.name) { const w = widthFromName(o.name); if (w && !num(o.width)) o.width = w; }
    o.area = 0; o.size = '';
  }
  if (p.color && (!o.color || o.color === p.color)) o.color = p.colorName || p.color;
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
  B.innerHTML = `<p class="muted small">الصيغة: <b>المجموعة-رقم الصنف[-الموديل]-المقاس[اللون]</b> مثل <code dir="ltr">06-123-200300NAV</code>. المقاس 6–7 أرقام = قطعة (العرض×الطول بالسم)، 3–4 أرقام = عرض رول بالمتر الطولي. المجموعة والمقاس من الرقم هما المرجع.<br>والرولات: <b>المجموعة-رقم الصنف-اللون</b> مثل <code dir="ltr">01-571-12</code> (رقم لون) أو <code dir="ltr">03-140-BEIGE-CREAM</code> (اسم لون)، والإنجيلة <code dir="ltr">05-010-30-GREEN</code> (سماكة 30 مل أخضر).</p>
    <div class="kpis">${[['أصناف مطابقة للصيغة', ok.length + ' / ' + S.items.length], ['مجموعات', groups.length], ['رموز أقسام غير معرّفة', unknownDept.length ? unknownDept.join('، ') : '—']].map(([t, v]) => `<div class="kpi"><span>${t}</span><b>${esc(String(v))}</b></div>`).join('')}</div>
    <details class="lb-sec" open><summary>جرّب رقم صنف</summary>
      <div class="form-grid">${fld('رقم الصنف', `<input id="ic-try" dir="ltr" placeholder="06-123-200300NAV">`)}${fld('الوحدة في النظام السابق (اختياري)', `<input id="ic-unit" placeholder="قطعة / متر">`)}</div><div id="ic-out" class="small"></div></details>
    <details class="lb-sec" open><summary>رموز المجموعات</summary>
      <table class="tbl"><thead><tr><th>المجموعة</th><th>الرمز (رقمان)</th></tr></thead><tbody>
      ${DEPTS.map((d, i) => `<tr><td>${esc(d)}</td><td><input name="dc_${i}" dir="ltr" maxlength="2" inputmode="numeric" style="max-width:90px" value="${esc(deptCodeOf(d))}" ${dis}></td></tr>`).join('')}
      </tbody></table></details>
    <details class="lb-sec" ${groups.length ? 'open' : ''}><summary>أسماء أرقام الأصناف (${Object.keys(gn).length})</summary>
      <p class="muted small">سطر لكل مجموعة: <code dir="ltr">06-123</code> ثم الاسم. تقدر تلصقها من Excel (عمودين).</p>
      <textarea id="ic-groups" rows="8" dir="auto" ${dis} placeholder="06-123	سجاد تركي كلاسيك">${esc(Object.entries(gn).sort().map(([k, v]) => k + '\t' + v).join('\n'))}</textarea>
      ${groups.filter(g => !gn[g]).length ? `<p class="small">مجموعات في الأصناف بدون اسم: <span dir="ltr">${esc(groups.filter(g => !gn[g]).join(', '))}</span></p>` : ''}</details>
    ${boss ? `<button class="btn primary" id="ic-save">حفظ</button> <button class="btn" id="ic-apply">تطبيق على الأصناف الحالية…</button>` : '<p class="muted small">التعديل للمالك والمدير العام.</p>'}`;
  const show = () => {
    const o = { code: $('#ic-try').value.trim() }, r = applyItemCode(o, { unitFromErp: $('#ic-unit').value.trim() || undefined });
    $('#ic-out').innerHTML = !o.code ? '' : !r.p ? badge('ما يطابق الصيغة', 'bad') : `<table class="tbl"><tbody>${[['المجموعة', (r.p.dept || '—') + ' (' + r.p.deptCode + ')'], ['رقم الصنف', r.p.group + (groupName(r.p.group) ? ' — ' + groupName(r.p.group) : '')], ['الموديل', r.p.model || '—'], ['النوع', r.p.kind === 'piece' ? 'قطعة' : r.p.kind === 'roll' ? 'رول (متر طولي)' : '؟'], ['المقاس', r.p.kind === 'piece' ? szT(r.p.size) + ' سم' : r.p.kind === 'roll' ? (r.p.width ? 'عرض ' + r.p.width + ' م' : 'العرض يُدخل يدوياً') + (r.p.no ? ' · رقم اللون ' + r.p.no : '') + (r.p.pile ? ' · سماكة ' + r.p.pile + ' مل' : '') : r.p.sizeRaw], ['المساحة', r.p.area ? r.p.area + ' م²' : '—'], ['اللون', r.p.color ? r.p.color + (r.p.colorName ? ' — ' + r.p.colorName : '') : '—'], ['الوحدة', o.unit || '—']].map(([a, b]) => `<tr><td>${a}</td><td>${esc(String(b))}</td></tr>`).join('')}</tbody></table>${r.notes.map(n => `<p>${badge(n, 'warn')}</p>`).join('')}`;
  };
  $('#ic-try').oninput = show; $('#ic-unit').oninput = show;
  if (!boss) return;
  const readCodes = () => {
    const out = {}, seen = {};
    DEPTS.forEach((d, i) => { const v = ($(`[name="dc_${i}"]`, B).value || '').trim(); if (!v) return; if (!/^\d{2}$/.test(v)) throw new Error('رمز المجموعة لازم رقمين: ' + d); if (seen[v]) throw new Error('الرمز ' + v + ' مكرر بين «' + seen[v] + '» و«' + d + '»'); seen[v] = d; out[v] = d; });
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
    const html = `<p>${rows.length} صنف بيتعدّل.</p>${moved.length ? `<div class="alert warn">⚠ ${moved.length} صنف عليه حركات وبيتغيّر قسمه: الرصيد الحالي باقٍ في حساب مخزون المجموعة القديم. بعد التطبيق سوّ قيد تحويل بين حسابات المخزون (تقرير مطابقة المخزون يبيّن الفرق).</div>` : ''}${unitCh.length ? `<div class="alert bad">${unitCh.length} صنف عليه حركات وبتتغيّر وحدته — ما راح تتغيّر الوحدة لهذي الأصناف.</div>` : ''}
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>الرقم</th><th>الاسم</th><th>التغيير</th></tr></thead><tbody>${rows.slice(0, 300).map(r => `<tr><td dir="ltr">${esc(r.it.code)}</td><td>${esc(r.it.name)}</td><td class="small">${r.ch.map(k => esc(k + ': ' + (r.it[k] ?? '—') + ' ← ' + (r.c[k] ?? '—'))).join('<br>')}</td></tr>`).join('')}</tbody></table></div>`;
    const go2 = await modal('تطبيق ترميز الأصناف', html, { wide: true, actions: [{ label: 'تطبيق', cls: 'primary', value: true }, { label: 'إلغاء', value: false }] });
    if (!go2) return;
    for (const r of rows) { const keepUnit = unitCh.includes(r); for (const k of r.ch) if (!(k === 'unit' && keepUnit)) r.it[k] = r.c[k]; for (const k of ['colorCode', 'groupName', 'lengthCm', 'widthCm']) if (r.c[k] !== undefined) r.it[k] = r.c[k]; }
    logAct('تطبيق ترميز الأصناف', rows.length + ' صنف'); commit(); toast('تم تحديث ' + rows.length + ' صنف'); ROUTES.settings();
  };
}

/* ---------- بناء رقم الصنف داخل شاشة الصنف ---------- */
const isBoss = () => ['owner', 'gm'].includes((me() || {}).role);
/** اقتراح أول موديل فاضي في رقم الصنف */
function nextModel(group) {
  const ms = S.items.map(i => parseItemCode(i.code)).filter(p => p && p.group === group && p.model).map(p => p.model);
  const nums = ms.filter(m => /^\d+$/.test(m)).map(Number);
  if (!ms.length) return '1';
  if (!nums.length) return '';
  let n = 1; while (nums.includes(n)) n++;
  return String(n);
}
function codeBuilderHtml(it, isNew) {
  const p = parseItemCode(it.code);
  const kind = p ? p.kind : (it.unit === 'قطعة' ? 'piece' : 'roll');
  return `<details class="lb-sec ib" ${isNew || p ? 'open' : ''}><summary>ترميز الصنف <span class="muted small">— ابنِ الرقم من القوائم أو اكتبه في «رقم الصنف» وتتعبّى الحقول</span></summary>
    <div class="form-grid">
      ${fld('المجموعة', `<select id="ib-dept">${DEPTS.map(d => opt(d, (deptCodeOf(d) || '؟؟') + ' — ' + d, p && p.dept ? p.dept : it.dept)).join('')}</select>`)}
      <div id="ib-dcw"></div>
      ${fld('رقم الصنف (3 أرقام)', `<input id="ib-grp" dir="ltr" maxlength="3" inputmode="numeric" list="ib-grps" value="${esc(p ? p.groupCode : '')}"><datalist id="ib-grps"></datalist>`)}
      ${fld('الموديل (اختياري)', `<div class="row-in"><input id="ib-mod" dir="ltr" maxlength="10" value="${esc(p ? p.model : '')}"><button type="button" class="btn sm" id="ib-sug" hidden></button></div>`)}
      ${fld('النوع', `<select id="ib-kind">${opt('piece', 'قطعة (عرض × طول)', kind)}${opt('roll', 'رول (يباع بالمتر الطولي)', kind)}</select>`)}
      ${fld('العرض (سم)', `<input id="ib-w" type="number" min="1" max="999" value="${esc(p && p.wCm ? p.wCm : '')}">`)}
      ${fld('الطول (سم)', `<input id="ib-l" type="number" min="1" max="9999" value="${esc(p && p.lCm ? p.lCm : '')}">`, 'ib-lw')}
      ${fld('اللون (رمز اختياري)', `<input id="ib-col" dir="ltr" maxlength="8" list="ib-cols" value="${esc(p ? p.color : '')}"><datalist id="ib-cols">${Object.entries(COLOR_CODES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</datalist>`)}
    </div><div id="ib-sum" class="small"></div></details>`;
}
/** يربط الشاشة: الرقم ← الحقول، والقوائم ← الرقم. يرجع دالة تحقق تُستدعى قبل الحفظ */
function bindCodeBuilder(ov, { isNew, hasMv }) {
  const F = n => $(`[name="${n}"]`, ov), B = id => $('#' + id, ov);
  const code = F('code'), dept = F('dept'), unit = F('unit');
  const fill = (fromCode) => {
    const p = parseItemCode(code.value);
    const lock = !!p;
    for (const n of ['width', 'size']) if (F(n)) F(n).readOnly = lock;
    if (!p) { dept.disabled = false; B('ib-sum').innerHTML = code.value.trim() ? badge(isNew ? 'الرقم ما يطابق صيغة الترميز — بيُسأل عند الحفظ' : 'رقم بدون ترميز', 'warn') : ''; return; }
    const o = { code: code.value, name: F('name') ? F('name').value : '', dept: dept.value, color: F('color').value, width: F('width').value, size: F('size').value, unit: hasMv ? unit.value : '', groupName: '' };
    const r = applyItemCode(o);
    if (p.kind !== 'piece' && F('width')) F('width').readOnly = !!r.p.width; // رقم لون: العرض يُدخل يدوياً
    if (p.dept) { dept.value = p.dept; dept.disabled = true; } else dept.disabled = false;
    if (F('width').readOnly) F('width').value = o.width ?? ''; F('size').value = o.size || ''; if (!F('color').value && o.color) F('color').value = o.color;
    if (!hasMv && o.unit) unit.value = o.unit;
    if (fromCode) { B('ib-dept').value = p.dept || B('ib-dept').value; B('ib-grp').value = p.groupCode; B('ib-mod').value = p.model; B('ib-kind').value = p.kind === 'roll' ? 'roll' : 'piece'; B('ib-w').value = p.wCm || ''; B('ib-l').value = p.lCm || ''; B('ib-col').value = p.color; kindUi(); }
    const gnm = groupName(p.group);
    B('ib-sum').innerHTML = `<p>${badge('✔ مرمّز', 'ok')} ${esc([p.dept || 'قسم ' + p.deptCode + ' غير معرّف', 'مجموعة ' + p.groupCode + (gnm ? ' ' + gnm : ''), p.model ? 'موديل ' + p.model : '', p.kind === 'piece' ? szT(p.size) + ' سم · ' + p.area + ' م²' : p.kind === 'roll' ? (p.width ? 'رول عرض ' + p.width + ' م' : 'رول') : '', p.color ? (p.colorName || p.color) : ''].filter(Boolean).join(' · '))}</p>${r.notes.filter(n => !/^المجموعة|^المقاس|^العرض/.test(n)).map(n => `<p>${badge(n, 'warn')}</p>`).join('')}`;
  };
  const kindUi = () => { const roll = B('ib-kind').value === 'roll'; ov.querySelector('.ib-lw').hidden = roll; };
  const deptUi = () => {
    const d = B('ib-dept').value, dc = deptCodeOf(d);
    B('ib-dcw').innerHTML = dc ? '' : isBoss() ? fld('رمز المجموعة (غير معرّف — رقمين)', `<input id="ib-dc" dir="ltr" maxlength="2" inputmode="numeric">`) : `<p class="small">${badge('رمز «' + d + '» غير معرّف — اطلب من المدير تعريفه (الإعدادات ← ترميز الأصناف)', 'warn')}</p>`;
    const c = dc || '', gs = new Set(Object.keys(groupNames()).filter(g => c && g.startsWith(c + '-')));
    for (const i of S.items) { const p = parseItemCode(i.code); if (p && p.deptCode === c) gs.add(p.group); }
    B('ib-grps').innerHTML = [...gs].sort().map(g => `<option value="${g.slice(3)}">${esc(groupName(g))}</option>`).join('');
    const dci = B('ib-dc'); if (dci) dci.oninput = compose;
  };
  const sugUi = () => { const dc = deptCodeOf(B('ib-dept').value) || (B('ib-dc') || {}).value || '', g = B('ib-grp').value, b = B('ib-sug'); const s = /^\d{2}$/.test(dc) && /^\d{3}$/.test(g) ? nextModel(dc + '-' + g) : ''; b.hidden = !s || B('ib-mod').value === s; b.textContent = 'مقترح: ' + s; b.onclick = () => { B('ib-mod').value = s; compose(); }; };
  function compose() {
    sugUi();
    const dc = deptCodeOf(B('ib-dept').value) || ((B('ib-dc') || {}).value || '').trim(), g = B('ib-grp').value.trim(), m = B('ib-mod').value.trim().toUpperCase(), col = B('ib-col').value.trim().toUpperCase().replace(/[^A-Z.\-]/g, '');
    const w = Math.round(num(B('ib-w').value)), l = Math.round(num(B('ib-l').value)), roll = B('ib-kind').value === 'roll';
    if (!/^\d{2}$/.test(dc) || !/^\d{3}$/.test(g) || !w || (!roll && !l)) return;
    if (m && !/^[A-Z0-9]+$/.test(m)) return toast('الموديل حروف إنجليزية وأرقام فقط', 'err');
    let sz;
    if (roll) { if (w > 9999) return; sz = String(w).padStart(3, '0'); }
    else { const a = Math.min(w, l), b = Math.max(w, l); if (a > 999 || b > 9999) return toast('المقاس كبير: العرض 3 أرقام والطول 3–4 أرقام', 'err'); sz = String(a).padStart(3, '0') + String(b).padStart(3, '0'); }
    code.value = dc + '-' + g + (m ? '-' + m : '') + '-' + sz + col;
    if (!deptCodeOf(B('ib-dept').value)) dept.value = B('ib-dept').value;
    fill(false);
  }
  B('ib-dept').onchange = () => { deptUi(); compose(); };
  for (const id of ['ib-grp', 'ib-mod', 'ib-w', 'ib-l', 'ib-col']) B(id).oninput = compose;
  B('ib-kind').onchange = () => { kindUi(); compose(); };
  code.addEventListener('input', () => fill(true));
  deptUi(); kindUi(); sugUi(); fill(false);
  /** تحقق قبل الحفظ: يعرّف رمز قسم جديد (للمدير) أو يمنع، ويسأل عن الرقم غير المرمّز */
  return async o => {
    const p = parseItemCode(o.code);
    if (p && !p.dept) {
      const dci = B('ib-dc'), v = dci ? dci.value.trim() : '';
      if (v === p.deptCode && isBoss()) { const d = B('ib-dept').value; if (deptCodes()[v]) throw new Error('الرمز ' + v + ' مستخدم لمجموعة آخر'); S.settings.deptCodes = { ...(S.settings.deptCodes || {}), [v]: d }; o.dept = d; applyItemCode(o); logAct('تعريف رمز قسم', v + ' = ' + d); }
      else throw new Error('رمز المجموعة ' + p.deptCode + ' غير معرّف — عرّفه من الإعدادات ← ترميز الأصناف');
    }
    if (!p && isNew && !(await confirmBox('رقم الصنف «' + o.code + '» ما يطابق صيغة الترميز (المجموعة-رقم الصنف-المقاس). تحفظه بدون ترميز؟', 'حفظ بدون ترميز'))) throw new Error('أُلغي الحفظ — عدّل رقم الصنف');
  };
}

/* ---------- مقاس القطعة الأصلي: من رقم الصنف أولاً، ثم من الاسم بعد تصحيح أخطاء الكتابة ----------
   أخطاء شائعة في الاسم: 2*3 = 200*300 = 300*200، و2.50*3.50 = 250*350 = 2500*3500 (صفر زائد) أو 25*35 (صفر ناقص) */
const SIZE_RE = /(\d+(?:[.,]\d+)?)\s*(?:م|سم)?\s*[*xX×]\s*(\d+(?:[.,]\d+)?)/;
/** احتمالات القيمة بالسنتيمتر لرقم مكتوب */
function sizeCands(tok) {
  const t = String(tok).replace(',', '.'), v = +t;
  if (!(v > 0)) return [];
  if (t.includes('.') || v < 10) return [Math.round(v * 100)];
  const c = [v]; if (v % 10 === 0) c.push(v / 10); if (v % 100 === 0) c.push(v / 100); if (v < 100) c.push(v * 10);
  return c.filter(x => x >= 30 && x <= 3000);
}
/** يقرأ المقاس من نص (اسم الصنف). ref = مقاس الرقم للمطابقة. يرجع { size, raw, fixed } */
function sizeFromText(s, ref) {
  const m = SIZE_RE.exec(String(s || '')); if (!m) return null;
  const A = sizeCands(m[1]), B = sizeCands(m[2]); if (!A.length || !B.length) return null;
  const key = (a, b) => Math.min(a, b) + '×' + Math.max(a, b);
  const raw = m[0].replace(/\s+/g, ''), plain = key(A[0], B[0]);
  if (ref) for (const a of A) for (const b of B) if (key(a, b) === ref) return { size: ref, raw, fixed: key(a, b) !== plain };
  // بدون مرجع: نفضّل المقاس اللي ضلعيه بين 40 و999 سم (3 أرقام)، وإلا المكتوب كما هو
  let best = null;
  for (const a of A) for (const b of B) { const sc = (a >= 40 && a < 1000 ? 0 : 1) + (b >= 40 && b < 1000 ? 0 : 1) + (a === A[0] && b === B[0] ? 0 : 0.5); if (!best || sc < best.sc) best = { sc, size: key(a, b) }; }
  return { size: best.size, raw, fixed: best.size !== plain };
}
/** المقاس الأصلي للقطعة: { size, src: 'code'|'name', name: مقاس الاسم, status } */
function pieceSize(it) {
  if (!it || it.unit === 'م طولي' || it.unit === 'خدمة') return null; // الرول والممرات بالمتر ما لها مقاس قطعة
  const p = parseItemCode(it.code), code = p && p.kind === 'piece' ? p.size : (it.unit === 'قطعة' && it.size ? normSize(it.size) : '');
  const n = sizeFromText(it.name, code || null);
  if (!code && !n) return null;
  const size = code || n.size;
  const status = !n ? 'بدون مقاس في الاسم' : !code ? 'من الاسم' : n.size !== code ? 'الاسم مختلف عن الرقم' : n.fixed ? 'خطأ كتابة في الاسم (مصحّح)' : 'مطابق';
  return { size, src: code ? 'code' : 'name', name: n ? n.raw : '', status };
}
const pieceSizeT = it => { const p = pieceSize(it); return p ? szT(p.size) : ''; };
R('i-sizes', 'المخزون', 'تدقيق مقاسات قطع السجاد (الرقم مقابل الاسم)', F => {
  const ST = ['الاسم مختلف عن الرقم', 'من الاسم', 'بدون مقاس في الاسم', 'خطأ كتابة في الاسم (مصحّح)', 'مطابق'];
  const rows = S.items.filter(i => i.unit !== 'م طولي' && (i.dept === 'قطع سجاد' || (i.unit === 'قطعة' && pieceSize(i)))).filter(i => itemMatches(i, F.text)).map(i => {
    const p = pieceSize(i) || { size: '', name: '', status: 'بدون مقاس' };
    return { code: i.code, name: i.name, size: p.size ? szT(p.size) : '—', area: p.size ? r3(p.size.split('×').reduce((a, b) => a * b / 100, 1) / 100) : '', raw: p.name ? szT(p.name) : '—', st: p.status, qty: isStock(i) ? stockQty(i.id, F.b) : '', o: ST.indexOf(p.status) < 0 ? -1 : ST.indexOf(p.status) };
  }).filter(r => F.opt === 'all' || !F.opt ? true : F.opt === 'bad' ? r.o <= 2 : r.o === 3).sort(by(r => r.o + r.code));
  const cnt = s => rows.filter(r => r.st === s).length;
  return { kpis: [{ t: 'الأصناف', v: rows.length }, { t: 'مطابق', v: cnt('مطابق') }, { t: 'خطأ كتابة مصحّح', v: cnt('خطأ كتابة في الاسم (مصحّح)') }, { t: 'مختلف — راجعه', v: cnt('الاسم مختلف عن الرقم') + cnt('بدون مقاس') }],
    cols: [C('code', 'رقم الصنف'), C('name', 'اسم الصنف'), C('size', 'المقاس الأصلي (سم)'), C('area', 'المساحة م²', 'num'), C('raw', 'المكتوب في الاسم'), C('st', 'الحالة'), C('qty', 'الرصيد', 'num')], rows,
    note: 'المقاس الأصلي من رقم الصنف (العرض × الطول بالسنتيمتر، الأصغر أولاً). المكتوب في الاسم يُصحّح لو فيه صفر زائد أو ناقص أو مكتوب بالمتر (2.50*3.50 = 250*350 = 2500*3500) أو مقلوب (300*200 = 200*300). «مختلف» = الاسم والرقم ما يتطابقون حتى بعد التصحيح — راجعهم.' };
}, { asOf: 1, f: ['text', 'opt'], ft: 'بحث بالرقم أو الاسم', opts: ['الحالة', [['', 'الكل'], ['bad', 'اللي تحتاج مراجعة'], ['fixed', 'أخطاء كتابة مصحّحة']]] });
