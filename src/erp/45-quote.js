/* =====================================================================
   عرض السعر: شروط اختيارية، مواصفات المنتج، شروط إضافية، الحساب البنكي
   ===================================================================== */
/** الشروط الاختيارية — on: مفعّل افتراضياً */
const QX_TERMS = [
  { k: 'instIn', t: 'السعر شامل التركيب.' },
  { k: 'feltFree', t: 'اللباد مجاناً.' },
  { k: 'feltInstIn', t: 'السعر شامل اللباد والتركيب.' },
  { k: 'instCust', t: 'التركيب على حساب العميل.' },
  { k: 'noInst', t: QUOTE_TERMS[0], on: 1 },
  { k: 'noReturn', t: QUOTE_TERMS[1], on: 1 },
  { k: 'grass', t: QUOTE_TERMS[2], on: 1 },
  { k: 'valid', t: QUOTE_TERMS[3], on: 1 }
];
/** حقول مواصفات المنتج */
const QX_SPEC = [['origin', 'الصناعة (بلد المنشأ)', 'مثال: تركي'], ['yarn', 'نوع الخيط', 'مثال: بولي بروبلين'], ['knots', 'عدد العقد للمتر المربع', 'مثال: 320,000'], ['pile', 'ارتفاع الوبرة', 'مثال: 12 مم'], ['weight', 'وزن المتر المربع', 'مثال: 2.1 كجم']];
const qxTerms = d => Array.isArray(d.qTerms) ? d.qTerms : QX_TERMS.filter(x => x.on).map(x => x.k);
const qxBankOn = d => d.qBank !== false && !!(S.settings.bankIban || S.settings.bankAcc);
/** الأصناف المختلفة في العرض */
const qxItems = d => [...new Set((d.lines || []).map(l => l.itemId).filter(Boolean))].map(item).filter(Boolean);
const qxSpecOf = (d, it) => Object.assign({}, it.spec || {}, (d.specs || {})[it.id] || {});

/** قسم المحرر (يُعاد رسمه مع تغيّر السطور) */
function qxRender(W) {
  const box = $('#qx'); if (!box) return;
  if (box.contains(document.activeElement)) return; // لا نقاطع الكتابة
  const on = new Set(qxTerms(W)), its = qxItems(W), st = S.settings;
  box.innerHTML = `<h4 style="margin:0 0 8px">شروط وملاحظات العرض</h4>
    <div class="qx-terms">${QX_TERMS.map(x => `<label class="chk"><input type="checkbox" class="qx-t" value="${x.k}" ${on.has(x.k) ? 'checked' : ''}> ${esc(x.t)}</label>`).join('')}</div>
    <label class="fld wide"><span>شروط إضافية (كل شرط في سطر)</span><textarea class="qx-extra" rows="3" placeholder="مثال: الدفع 50% مقدماً والباقي بعد التركيب">${esc(W.qExtra || '')}</textarea></label>
    <div class="row" style="gap:16px;flex-wrap:wrap;margin:8px 0">
      <label class="chk"><input type="checkbox" class="qx-sp" ${W.qSpecs ? 'checked' : ''}> إظهار مواصفات المنتج</label>
      <label class="chk"><input type="checkbox" class="qx-bk" ${qxBankOn(W) ? 'checked' : ''} ${st.bankIban || st.bankAcc ? '' : 'disabled'}> إظهار الحساب البنكي${st.bankIban || st.bankAcc ? '' : ' <small class="muted">(أدخله من الإعدادات ← بيانات الشركة)</small>'}</label></div>
    ${W.qSpecs ? (its.length ? `<div class="tbl-wrap"><table class="tbl qx-spec"><thead><tr><th>الصنف</th>${QX_SPEC.map(s => `<th>${esc(s[1])}</th>`).join('')}</tr></thead><tbody>
      ${its.map(it => { const v = qxSpecOf(W, it); return `<tr data-id="${esc(it.id)}"><td>${esc(it.name)}</td>${QX_SPEC.map(s => `<td><input class="qx-s" data-k="${s[0]}" value="${esc(v[s[0]] || '')}" placeholder="${esc(s[2])}"></td>`).join('')}</tr>`; }).join('')}</tbody></table></div>
      <small class="muted">المواصفات تُحفظ في بطاقة الصنف وتظهر تلقائياً في العروض القادمة.</small>` : '<p class="muted">أضف أصنافاً لإدخال مواصفاتها.</p>') : ''}`;
  // الشروط المتعارضة: «شامل التركيب» يلغي «على حساب العميل» و«لا تشمل التركيب»، والعكس
  const CLASH = { instIn: ['instCust', 'noInst'], feltInstIn: ['instCust', 'noInst'], instCust: ['instIn', 'feltInstIn'] };
  $$('.qx-t', box).forEach(c => c.onchange = () => {
    if (c.checked) (CLASH[c.value] || []).forEach(k => { const o = $(`.qx-t[value="${k}"]`, box); if (o) o.checked = false; });
    W.qTerms = $$('.qx-t', box).filter(x => x.checked).map(x => x.value);
  });
  $('.qx-extra', box).oninput = e => { W.qExtra = e.target.value; };
  $('.qx-sp', box).onchange = e => { W.qSpecs = e.target.checked; e.target.blur(); qxRender(W); };
  $('.qx-bk', box).onchange = e => { W.qBank = e.target.checked; };
  $$('.qx-s', box).forEach(inp => inp.oninput = () => {
    const id = inp.closest('tr').dataset.id, k = inp.dataset.k, v = inp.value.trim(), it = item(id);
    W.specs = W.specs || {}; W.specs[id] = W.specs[id] || {}; W.specs[id][k] = v;
    if (it) { it.spec = it.spec || {}; it.spec[k] = v; }
  });
}

/** رمز QR كـ SVG مباشر */
function qrSvg(text, px = 96) {
  if (!window.qrcode || !text) return '';
  const q = qrcode(0, 'M'); q.addData(String(text)); q.make(); const n = q.getModuleCount(); let p = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c} ${r}h1v1h-1z`;
  return `<svg width="${px}" height="${px}" viewBox="-1 -1 ${n + 2} ${n + 2}" shape-rendering="crispEdges"><rect x="-1" y="-1" width="${n + 2}" height="${n + 2}" fill="#fff"/><path d="${p}" fill="#111"/></svg>`;
}

/** أقسام العرض في الورقة: المواصفات، الشروط، الحساب البنكي */
function qxPaper(d) {
  let h = '';
  if (d.qSpecs) {
    const rows = qxItems(d).map(it => ({ it, v: qxSpecOf(d, it) })).filter(r => QX_SPEC.some(s => r.v[s[0]]));
    if (rows.length) h += `<div class="qx-sec"><h4>مواصفات المنتج</h4>` + table([{ k: 'n', t: 'الصنف' }, ...QX_SPEC.filter(s => rows.some(r => r.v[s[0]])).map(s => ({ k: s[0], t: s[1] }))], rows.map(r => Object.assign({ n: r.it.name }, r.v))) + '</div>';
  }
  const on = new Set(qxTerms(d));
  const terms = QX_TERMS.filter(x => on.has(x.k)).map(x => x.t).concat(String(d.qExtra || '').split(/\n+/).map(x => x.trim()).filter(Boolean));
  if (terms.length) h += `<div class="terms"><b>الشروط والأحكام:</b><ol>${terms.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>`;
  if (qxBankOn(d)) {
    const s = S.settings;
    h += `<div class="qx-bank"><div class="qx-bank-t"><b>🏦 بيانات التحويل البنكي</b>
      ${s.bankName ? `<div><span>البنك</span><b>${esc(s.bankName)}</b></div>` : ''}<div><span>اسم الحساب</span><b>${esc(s.bankHolder || s.company)}</b></div>
      ${s.bankAcc ? `<div><span>رقم الحساب</span><b dir="ltr">${esc(s.bankAcc)}</b></div>` : ''}${s.bankIban ? `<div><span>الآيبان</span><b dir="ltr">${esc(String(s.bankIban).replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim())}</b></div>` : ''}</div>
      ${s.bankIban ? `<div class="qx-qr">${qrSvg(String(s.bankIban).replace(/\s+/g, ''))}<small>امسح لنسخ الآيبان</small></div>` : ''}</div>`;
  }
  return h;
}
