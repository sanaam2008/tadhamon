/* =====================================================================
   لوحة اختيار الأصناف (المجموعة ← رقم الصنف ← المقاس/العرض ← الموديل)
   - أرقام الأصناف تتصفّى حسب المجموعة المختار، مع بحث وعدد الأصناف وتحديد متعدد
   - المقاس لقطع السجاد فقط (مرتب بالمساحة + صغير/متوسط/كبير)، والعرض للرولات فقط
   - أقسام تنطوي، وسطر ملخص، و«مسح الكل»، وقائمة أرقام الأصناف اللي ما لها اسم (تسميها مباشرة)
   تُستخدم في: التعديل الجماعي للأسعار، نطاق العروض، نطاق التصفية
   ===================================================================== */
const SIZE_BANDS = [['s', 'صغير (أقل من 2 م²)', 0, 2], ['m', 'متوسط (2–6 م²)', 2, 6], ['l', 'كبير (أكثر من 6 م²)', 6, 1e9]];
const itemSizeKey = it => { const p = it.unit !== 'م طولي' ? pieceSize(it) : null; return p ? String(p.size) : String(it.size || ''); };
const sizeArea = s => { const m = String(s).match(/(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)/); return m ? m[1] * m[2] / 10000 : 0; };
const bandOf = s => { const a = r2(sizeArea(s)); return !(a > 0) ? '' : a < 2 ? 's' : a <= 6 ? 'm' : 'l'; };
const isPieceItem = it => it.unit !== 'م طولي' && !!pieceSize(it);
const isRollLike = it => it.unit === 'م طولي';
/** هل الصنف داخل اختيار اللوحة؟ skip = اسم فلتر نتجاهله (لحساب الأعداد) */
function scopeHit(sc, it, skip) {
  if (skip !== 'depts' && sc.depts && sc.depts.length && !sc.depts.includes(it.dept)) return false;
  if (skip !== 'groups' && sc.groups && sc.groups.length && !sc.groups.includes(it.group || '')) return false;
  if (skip !== 'sizes' && ((sc.sizes && sc.sizes.length) || (sc.sizeBand && sc.sizeBand.length))) { const s = itemSizeKey(it); if (sc.sizes && sc.sizes.length && !sc.sizes.includes(s)) return false; if (sc.sizeBand && sc.sizeBand.length && !sc.sizeBand.includes(bandOf(s))) return false; }
  if (skip !== 'widths' && sc.widths && sc.widths.length && !sc.widths.includes(String(num(it.width)))) return false;
  if (skip !== 'models' && sc.models && sc.models.length && !sc.models.includes(it.model || '')) return false;
  return true;
}
const SCP = new WeakMap();
const scpState = sc => SCP.get(sc) || (SCP.set(sc, { gq: '', open: { depts: true, groups: true, sizes: true, widths: true } }), SCP.get(sc));
function scopeSummary(sc) {
  const p = [];
  if ((sc.depts || []).length) p.push('المجموعة: ' + sc.depts.join('، '));
  if ((sc.groups || []).length) p.push('رقم الصنف: ' + (sc.groups.length <= 3 ? sc.groups.map(g => g + (groupName(g) ? ' ' + groupName(g) : '')).join('، ') : sc.groups.length + ' رقم صنف'));
  if ((sc.sizeBand || []).length) p.push('الحجم: ' + sc.sizeBand.map(b => SIZE_BANDS.find(x => x[0] === b)[1].split(' (')[0]).join('، '));
  if ((sc.sizes || []).length) p.push('المقاس: ' + (sc.sizes.length <= 4 ? sc.sizes.map(szT).join('، ') : sc.sizes.length + ' مقاس'));
  if ((sc.widths || []).length) p.push('العرض: ' + sc.widths.map(w => w + ' م').join('، '));
  if ((sc.models || []).length) p.push('الموديل: ' + sc.models.join('، '));
  return p;
}
function scopePanel(sc, o = {}) {
  for (const k of ['depts', 'groups', 'sizes', 'sizeBand', 'widths', 'models']) if (!Array.isArray(sc[k])) sc[k] = [];
  const st = scpState(sc), pool = (o.pool || S.items).filter(i => i.active !== false && i.unit !== 'خدمة');
  const cnt = (skip, key) => { const m = {}; for (const it of pool) if (scopeHit(sc, it, skip)) { const k = key(it); if (k !== '' && k != null) m[k] = (m[k] || 0) + 1; } return m; };
  const chip = (key, v, label, n) => `<button type="button" class="chip ${sc[key].includes(String(v)) ? 'on' : ''}" data-sk="${key}" data-sv="${esc(String(v))}">${label}${n != null ? ` <small>${n}</small>` : ''}</button>`;
  const sec = (key, title, inner, badge) => `<details class="scp-sec" data-sec="${key}" ${st.open[key] ? 'open' : ''}><summary><b>${title}</b> <small class="muted">${badge || ''}</small></summary><div class="scp-in">${inner}</div></details>`;
  const dc = cnt('depts', i => i.dept);
  const deptsHtml = `<div class="chips">${DEPTS.filter(d => dc[d] || sc.depts.includes(d)).map(d => chip('depts', d, esc(d), dc[d] || 0)).join('')}</div>`;
  // أرقام الأصناف (حسب المجموعة المختار)
  const gc = cnt('groups', i => i.group), gs = Object.keys(gc).concat(sc.groups.filter(g => !gc[g])).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const unnamed = gs.filter(g => !savedGroupName(g));
  const groupsHtml = `<div class="toolbar scp-gt"><input type="search" class="scp-gq" placeholder="ابحث برقم الصنف أو اسمه" value="${esc(st.gq)}"><button type="button" class="btn sm" data-sa="gall">تحديد الظاهر</button><button type="button" class="btn sm" data-sa="gnone">إلغاء التحديد</button>${unnamed.length ? `<button type="button" class="btn sm" data-sa="unnamed" title="مجموعات اسمها مأخوذ تلقائياً من أصنافها أو بدون اسم — راجعها واحفظها">تأكيد الأسماء (${unnamed.length})</button>` : ''}</div><div class="scp-gl"></div>`;
  // المقاس: لقطع السجاد فقط
  const pieces = pool.filter(i => isPieceItem(i) && scopeHit(sc, i, 'sizes')), sc2 = {}; for (const it of pieces) { const s = itemSizeKey(it); if (s) sc2[s] = (sc2[s] || 0) + 1; }
  const sizes = Object.keys(sc2).sort((a, b) => sizeArea(a) - sizeArea(b) || a.localeCompare(b)), bc = {}; for (const s of sizes) { const b = bandOf(s); bc[b] = (bc[b] || 0) + sc2[s]; }
  const sizesHtml = `<div class="chips">${SIZE_BANDS.map(([k, t]) => chip('sizeBand', k, esc(t), bc[k] || 0)).join('')}</div><div class="chips">${sizes.filter(s => !sc.sizeBand.length || sc.sizeBand.includes(bandOf(s))).map(s => chip('sizes', s, `<bdi dir="ltr">${esc(szT(s))}</bdi>`, sc2[s])).join('')}</div>`;
  // العرض: للرولات فقط
  const wc = {}; for (const it of pool) if (isRollLike(it) && num(it.width) && scopeHit(sc, it, 'widths')) { const w = String(num(it.width)); wc[w] = (wc[w] || 0) + 1; }
  const widths = Object.keys(wc).sort((a, b) => a - b);
  const mc = cnt('models', i => i.model || ''), models = Object.keys(mc).sort();
  const total = pool.filter(i => scopeHit(sc, i)).length, sum_ = scopeSummary(sc);
  return `<div class="scp" data-scp="1">
    <div class="scp-sum">${sum_.length ? sum_.map(x => `<span class="badge">${esc(x)}</span>`).join(' ') : '<span class="muted">كل الأصناف</span>'} <b class="scp-n">${total} صنف</b> ${sum_.length ? '<button type="button" class="btn sm" data-sa="clear">مسح الكل</button>' : ''}</div>
    ${sec('depts', 'المجموعة', deptsHtml, sc.depts.length ? sc.depts.length + ' محدد' : '')}
    ${gs.length ? sec('groups', 'رقم الصنف', groupsHtml, (sc.groups.length ? sc.groups.length + ' محدد من ' : '') + gs.length) : ''}
    ${sizes.length ? sec('sizes', 'المقاس (قطع السجاد)', sizesHtml, (sc.sizes.length + sc.sizeBand.length ? (sc.sizes.length + sc.sizeBand.length) + ' محدد من ' : '') + sizes.length) : ''}
    ${widths.length ? sec('widths', 'العرض (الرولات)', `<div class="chips">${widths.map(w => chip('widths', w, w + ' م', wc[w])).join('')}</div>`, sc.widths.length ? sc.widths.length + ' محدد' : '') : ''}
    ${models.length ? sec('models', 'الموديل', `<div class="chips">${models.map(m => chip('models', m, esc(m), mc[m])).join('')}</div>`, sc.models.length ? sc.models.length + ' محدد' : '') : ''}
  </div>`;
}
/** يربط اللوحة: onChange() يُستدعى بعد أي تغيير (المتصل يعيد رسمها) */
function bindScopePanel(root, sc, onChange, o = {}) {
  const box = $('[data-scp]', root); if (!box) return; const st = scpState(sc);
  const pool = () => (o.pool || S.items).filter(i => i.active !== false && i.unit !== 'خدمة');
  const visGroups = () => { const m = {}; for (const it of pool()) if (scopeHit(sc, it, 'groups') && it.group) m[it.group] = (m[it.group] || 0) + 1; for (const g of sc.groups) if (!(g in m)) m[g] = 0; return Object.entries(m).filter(([g]) => !st.gq || smartMatch(g + ' ' + groupName(g), st.gq)).sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true })); };
  const drawG = () => {
    const gl = $('.scp-gl', box); if (!gl) return; const xs = visGroups();
    gl.innerHTML = xs.length ? xs.slice(0, 400).map(([g, n]) => `<label class="scp-g ${sc.groups.includes(g) ? 'on' : ''}"><input type="checkbox" data-g="${esc(g)}" ${sc.groups.includes(g) ? 'checked' : ''}><bdi dir="ltr">${hl(g, st.gq)}</bdi> <span${savedGroupName(g) || !groupName(g) ? '' : ' title="اسم تلقائي من أصناف رقم الصنف"'}>${groupName(g) ? hl(groupName(g), st.gq) : '<i class="muted">بدون اسم</i>'}</span> <small class="muted">${n}</small></label>`).join('') + (xs.length > 400 ? `<p class="muted small">+${xs.length - 400} — ضيّق البحث</p>` : '') : '<p class="muted small">لا توجد مجموعات مطابقة</p>';
    $$('[data-g]', gl).forEach(c => c.onchange = () => { const g = c.dataset.g, i = sc.groups.indexOf(g); if (c.checked && i < 0) sc.groups.push(g); if (!c.checked && i >= 0) sc.groups.splice(i, 1); onChange(); });
  };
  $$('details[data-sec]', box).forEach(d => d.addEventListener('toggle', () => { st.open[d.dataset.sec] = d.open; }));
  $$('[data-sk]', box).forEach(b => b.onclick = () => {
    const a = sc[b.dataset.sk], v = b.dataset.sv, i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v);
    if (b.dataset.sk === 'depts') { const ok = new Set(pool().filter(it => scopeHit(sc, it, 'groups')).map(it => it.group)); sc.groups = sc.groups.filter(g => ok.has(g)); } // مجموعات خارج المجموعة تنشال
    if (b.dataset.sk === 'sizeBand') sc.sizes = sc.sizes.filter(s => !sc.sizeBand.length || sc.sizeBand.includes(bandOf(s)));
    onChange();
  });
  const gq = $('.scp-gq', box); if (gq) gq.oninput = debounce(() => { st.gq = gq.value.trim(); drawG(); }, 120);
  $$('[data-sa]', box).forEach(b => b.onclick = async () => {
    const a = b.dataset.sa;
    if (a === 'clear') { for (const k of ['depts', 'groups', 'sizes', 'sizeBand', 'widths', 'models']) sc[k] = []; st.gq = ''; return onChange(); }
    if (a === 'gall') { for (const [g] of visGroups()) if (!sc.groups.includes(g)) sc.groups.push(g); return onChange(); }
    if (a === 'gnone') { sc.groups = []; return onChange(); }
    if (a === 'unnamed') { if (await nameGroupsModal(visGroups().map(x => x[0]).filter(g => !savedGroupName(g)))) onChange(); }
  });
  drawG();
}
/** تسمية أرقام الأصناف اللي ما لها اسم مباشرة */
async function nameGroupsModal(gs) {
  if (!gs.length) return toast('كل أرقام الأصناف لها أسماء', 'ok');
  const ex = g => S.items.find(i => i.group === g) || {};
  const r = await modal('تأكيد أسماء أرقام الأصناف (' + gs.length + ')', `<p class="muted small">الاسم المقترح مأخوذ من أسماء أصناف رقم الصنف — عدّله إذا تبي ثم احفظ. الفاضي يبقى بدون اسم.</p><div class="tbl-wrap" style="max-height:55vh"><table class="tbl"><thead><tr><th>رقم الصنف</th><th>مثال من أصنافها</th><th>الاسم</th></tr></thead><tbody>${gs.slice(0, 300).map(g => `<tr><td><bdi dir="ltr">${esc(g)}</bdi></td><td class="small">${esc(ex(g).name || '')}</td><td><input class="ng" data-g="${esc(g)}" value="${esc(groupName(g))}" style="min-width:160px"></td></tr>`).join('')}</tbody></table></div>`,
    { wide: true, actions: [{ label: 'حفظ الأسماء', cls: 'primary', onClick: ov => { const m = {}; $$('.ng', ov).forEach(i => { if (i.value.trim()) m[i.dataset.g] = i.value.trim(); }); return m; } }, { label: 'إلغاء', value: null }] });
  if (!r || !Object.keys(r).length) return false;
  S.settings.groupNames = { ...(S.settings.groupNames || {}), ...r };
  for (const it of S.items) if (r[it.group] && !it.groupName) it.groupName = r[it.group];
  logAct('تسمية مجموعات', Object.keys(r).length + ' مجموعة'); commit(); toast('تم حفظ ' + Object.keys(r).length + ' اسم', 'ok'); return true;
}
