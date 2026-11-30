/* =====================================================================
   المخرجات: الترويسة الموحدة، الطباعة، PDF A4 متعدد الصفحات، Excel RTL، المشاركة
   ===================================================================== */
const QUOTE_TERMS = [
  'الأسعار لا تشمل التركيب والتوصيل ما لم يُذكر.',
  'الموكيت لا يُرجع ولا يُستبدل بعد القص.',
  'الزل يُستبدل أو يُسترجع خلال 24 ساعة إذا لم يُستخدم.',
  'العرض صالح 7 أيام.'
];
function paperHeader(title, sub) {
  const s = S.settings;
  return `<div class="ph">
    <div class="ph-co"><h1>${esc(s.company)}</h1><h2>${esc(s.branchLine)}</h2><p>جوال: ${s.phones.map(esc).join(' ، ')}</p>${s.vatNo ? `<p>الرقم الضريبي: ${esc(s.vatNo)}</p>` : ''}</div>
    <img class="ph-logo" src="${LOGO}" alt="الشعار">
  </div><div class="ph-title"><h3>${esc(title)}</h3>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
}
function paperFooter(sigs = [], opts = {}) {
  const u = me();
  const sigHtml = sigs.length ? `<div class="sigs">${sigs.map(sg => `<div class="sig">${sg.img ? `<img src="${esc(sg.img)}" alt="">` : '<div class="sig-blank"></div>'}${sg.stamp ? '<div class="stamp">ختم الشركة</div>' : ''}<b>${esc(sg.role)}</b><span>${esc(sg.name || '')}</span>${sg.at ? `<small>${esc(sg.at)}</small>` : ''}${sg.note ? `<small>${esc(sg.note)}</small>` : ''}</div>`).join('')}</div>` : '';
  return `${sigHtml}<div class="pf">أُعد بواسطة: ${esc(opts.by || (u ? u.name : ''))} — ${esc(today())} ${esc(nowTime())}<span>${esc(S.settings.email)} · ${esc(S.settings.social)}</span></div>`;
}
const metaGrid = pairs => `<div class="meta">${pairs.filter(p => p && p[1] !== undefined && p[1] !== '').map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
function paper(title, body, { sub, sigs, by } = {}) {
  return `<div class="paper">${paperHeader(title, sub)}<div class="pb">${body}</div>${paperFooter(sigs || [], { by })}</div>`;
}

/* ---------- عارض المخرجات ---------- */
function showOutput(title, paperHtml, { fileName, phone, waText } = {}) {
  const ov = document.createElement('div'); ov.className = 'viewer';
  ov.innerHTML = `<div class="viewer-bar"><b>${esc(title)}</b><div class="out-btns">
      <button class="btn sm" data-a="print">🖨 طباعة</button><button class="btn sm" data-a="pdf">PDF</button>
      <button class="btn sm" data-a="xls">Excel</button><button class="btn sm wa" data-a="share">مشاركة واتساب</button>
      <button class="btn sm" data-a="close">إغلاق</button></div></div><div class="viewer-body">${paperHtml}</div>`;
  document.body.appendChild(ov); document.body.classList.add('has-viewer');
  const p = $('.paper', ov), name = (fileName || title).replace(/[\\/:*?"<>|]/g, '-');
  $$('[data-a]', ov).forEach(b => b.onclick = async () => {
    const a = b.dataset.a;
    try {
      if (a === 'close') { ov.remove(); document.body.classList.remove('has-viewer'); }
      if (a === 'print') printPaper(p);
      if (a === 'pdf') { b.disabled = true; const blob = await toPdf(p); downloadFile(name + '.pdf', blob); b.disabled = false; }
      if (a === 'xls') toExcel(p, name, title);
      if (a === 'share') { b.disabled = true; await sharePdf(p, name, phone, waText || title); b.disabled = false; }
    } catch (e) { b.disabled = false; toast(e.message || String(e), 'err'); }
  });
  return ov;
}
function printPaper(p) {
  const holder = document.createElement('div'); holder.id = 'print-root'; holder.appendChild(p.cloneNode(true));
  document.body.appendChild(holder); document.body.classList.add('printing');
  setTimeout(() => { window.print(); setTimeout(() => { holder.remove(); document.body.classList.remove('printing'); }, 300); }, 50);
}
async function toPdf(p) {
  if (!window.html2canvas || !window.jspdf) throw new Error('مكتبات PDF غير محمّلة (مجلد vendor)');
  await document.fonts.ready;
  const clone = p.cloneNode(true); clone.classList.add('pdf-render');
  const box = document.createElement('div'); box.className = 'pdf-box'; box.appendChild(clone); document.body.appendChild(box);
  try {
    const canvas = await html2canvas(clone, { scale: 2, backgroundColor: '#ffffff', useCORS: false, logging: false, windowWidth: 794 });
    const pdf = new jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const pw = 210, ph = 297, margin = 0;
    const pxPerMm = canvas.width / pw, pagePx = Math.floor(ph * pxPerMm);
    // تجنب قطع السطور: ابحث عن حدود صفوف الجداول
    const rowsY = $$('tr, .sigs, .meta, .terms', clone).map(el => (el.getBoundingClientRect().bottom - clone.getBoundingClientRect().top) * 2);
    let y = 0, page = 0;
    while (y < canvas.height - 2) {
      let end = Math.min(canvas.height, y + pagePx);
      if (end < canvas.height) { const cut = rowsY.filter(b => b > y + pagePx * 0.6 && b <= end).pop(); if (cut) end = Math.floor(cut); }
      const slice = document.createElement('canvas'); slice.width = canvas.width; slice.height = end - y;
      const sctx = slice.getContext('2d'); sctx.fillStyle = '#fff'; sctx.fillRect(0, 0, slice.width, slice.height); sctx.drawImage(canvas, 0, y, canvas.width, end - y, 0, 0, canvas.width, end - y);
      if (page) pdf.addPage();
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, pw, (end - y) / pxPerMm);
      y = end; page++;
    }
    return pdf.output('blob');
  } finally { box.remove(); }
}
function tableToAoa(t) {
  const aoa = [];
  $$('tr', t).forEach(tr => {
    const row = [];
    $$('th,td', tr).forEach(td => {
      const txt = td.innerText.trim();
      const n = txt.replace(/,/g, '').replace(/ ر\.س$/, '').replace(/%$/, '');
      row.push(/^-?\d+(\.\d+)?$/.test(n) && txt.length < 20 && !/^0\d/.test(n) ? Number(n) : txt);
      const span = +td.getAttribute('colspan') || 1; for (let i = 1; i < span; i++) row.push('');
    });
    aoa.push(row);
  });
  return aoa;
}
function toExcel(p, name, title) {
  if (!window.XLSX) throw new Error('مكتبة Excel غير محمّلة (مجلد vendor)');
  const tables = $$('table', p).filter(t => !t.closest('.ph'));
  const aoa = [[S.settings.company], [S.settings.branchLine], [title], []];
  $$('.meta > div', p).forEach(d => aoa.push([d.children[0].innerText, d.children[1].innerText]));
  if ($$('.meta > div', p).length) aoa.push([]);
  $$('.kpi', p).forEach(k => aoa.push([k.children[0].innerText, k.children[1].innerText]));
  tables.forEach((t, i) => { if (i || $$('.kpi', p).length) aoa.push([]); aoa.push(...tableToAoa(t)); });
  if (!tables.length) $$('.pb p, .pb .field-row', p).forEach(x => aoa.push([x.innerText]));
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = Array.from({ length: Math.max(...aoa.map(r => r.length)) }, () => ({ wch: 18 }));
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'تقرير');
  XLSX.writeFile(wb, name + '.xlsx');
}
async function sharePdf(p, name, phone, text) {
  const blob = await toPdf(p);
  const file = new File([blob], name + '.pdf', { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name, text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  downloadFile(name + '.pdf', blob);
  window.open(waLink(phone || '', text + ' — الملف مرفق (تم تنزيله على جهازك)'), '_blank', 'noopener');
}

/* ---------- قوالب المستندات ---------- */
function docPaper(d) {
  const T = DOC_TYPES[d.type], t = docTotals(d), sale = T.side === 'sale', buy = T.side === 'buy';
  const p = sale ? cust(d.partner) : buy ? supp(d.partner) : null;
  const meta = [['رقم المستند', d.no || 'مسودة'], ['التاريخ', d.date + (d.time ? ' ' + d.time : '')], d.type === 'quote' ? ['صالح حتى', d.validUntil || addDays(d.date || today(), 7)] : null,
    ['الفرع', branchName(d.branch)], p ? [sale ? 'العميل' : 'المورد', p.name] : null, p && p.phone ? ['الجوال', p.phone] : null, p && p.vatNo ? ['الرقم الضريبي للعميل', p.vatNo] : null,
    d.type === 'trf' ? ['إلى فرع', branchName(d.toBranch)] : null, d.reason ? ['السبب', d.reason] : null, d.method && d.type === 'inv' ? ['طريقة الدفع', PAY[d.method]] : null,
    d.expected ? ['تاريخ التوريد المتوقع', d.expected] : null, d.supplierRef ? ['رقم فاتورة المورد', d.supplierRef] : null, d.projectId ? ['المشروع', (S.projects.find(x => x.id === d.projectId) || {}).name] : null,
    d.status === 'cancelled' ? ['الحالة', 'ملغي'] : null, d.seller ? ['البائع', userName(d.seller)] : null];
  let body = metaGrid(meta);
  if (['rv', 'pv', 'tv'].includes(d.type)) {
    const party = d.partyType === 'customer' ? (cust(d.partner) || {}).name : d.partyType === 'supplier' ? (supp(d.partner) || {}).name : d.partyType === 'employee' ? (emp(d.empId) || {}).name : accName(d.acc);
    body += `<div class="voucher"><div class="field-row"><span>${d.type === 'rv' ? 'استلمنا من' : d.type === 'pv' ? 'صرفنا إلى' : 'من حساب'}</span><b>${esc(d.type === 'tv' ? accLabel(d.fromAcc) : party || '')}</b></div>
      ${d.type === 'tv' ? `<div class="field-row"><span>إلى حساب</span><b>${esc(accLabel(d.toAcc))}</b></div>` : ''}
      <div class="field-row"><span>مبلغ وقدره</span><b class="amt">${money(d.amount)}</b></div>
      <div class="field-row"><span>المبلغ كتابةً</span><b>${esc(tafqeet(d.amount))}</b></div>
      ${d.method ? `<div class="field-row"><span>طريقة الدفع</span><b>${esc(PAY[d.method])}</b></div>` : ''}
      <div class="field-row"><span>وذلك عن</span><b>${esc(d.memo || '')}</b></div>
      ${(d.allocations || []).length ? `<div class="field-row"><span>موزّع على</span><b>${d.allocations.map(a => esc(a.no) + ' (' + fmt(a.amount) + ')').join(' ، ')}</b></div>` : ''}</div>`;
    return paper(T.t, body, { sigs: [{ role: 'المستلم' }, { role: 'المحاسب' }, { role: 'المدير', stamp: true }], by: d.by });
  }
  if (d.type === 'mj') {
    body += table([{ k: 'acc', t: 'الحساب', v: l => accLabel(l.acc) }, { k: 'memo', t: 'البيان' }, { k: 'dr', t: 'مدين', f: 'money' }, { k: 'cr', t: 'دائن', f: 'money' }], d.jl, { total: { dr: sum(d.jl, l => num(l.dr)), cr: sum(d.jl, l => num(l.cr)) } });
    return paper(T.t, body, { sigs: [{ role: 'المحاسب' }, { role: 'المدير العام' }], by: d.by });
  }
  const showPrice = !['dn', 'trf', 'adj', 'grn'].includes(d.type) || (d.type === 'grn' && canCost());
  const cols = [{ k: 'i', t: '#' }, { k: 'code', t: 'رقم الصنف' }, { k: 'name', t: 'الصنف' }, { k: 'size', t: 'المقاس' }, { k: 'roll', t: 'الرول' }, { k: 'qty', t: 'الكمية', f: 'num' }, { k: 'unit', t: 'الوحدة' }];
  if (showPrice) cols.push({ k: 'price', t: buy ? 'السعر (غير شامل)' : 'السعر (شامل)', f: 'money' }, { k: 'disc', t: 'خصم %', f: 'num' }, { k: 'total', t: 'الإجمالي', f: 'money' });
  const rows = d.lines.map((l, i) => { const it = item(l.itemId) || {}; return { i: i + 1, code: it.code, name: it.name + (it.color ? ' — ' + it.color : ''), size: l.size || '', roll: l.rollId ? (roll(l.rollId) || {}).no : (l.rolls || ''), qty: num(l.qty), unit: it.unit, price: num(l.price), disc: num(l.disc) || '', total: lineTotal(l) }; });
  body += table(cols, rows);
  if (showPrice) {
    body += `<div class="totals">${t.totalDiscount ? `<div><span>إجمالي الخصم</span><b>${money(t.totalDiscount)}</b></div>` : ''}
      <div><span>الإجمالي قبل الضريبة</span><b>${money(t.net)}</b></div><div><span>ضريبة القيمة المضافة ${S.settings.vat}%</span><b>${money(t.vat)}</b></div>
      <div class="grand"><span>الإجمالي شامل الضريبة</span><b>${money(t.total)}</b></div>
      <div class="words">${esc(tafqeet(t.total))}</div>
      ${d.type === 'inv' ? `<div><span>المدفوع</span><b>${money(invPaid(d))}</b></div><div><span>المتبقي</span><b>${money(Math.max(0, invDue(d)))}</b></div>` : ''}</div>`;
  }
  if (d.notes) body += `<p class="notes"><b>ملاحظات:</b> ${esc(d.notes)}</p>`;
  if (d.type === 'quote') body += `<div class="terms"><b>الشروط:</b><ol>${QUOTE_TERMS.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>`;
  const sigs = sale ? [{ role: 'البائع', name: d.seller ? userName(d.seller) : d.by }, { role: 'المستلم / العميل' }, { role: 'المدير', stamp: true }]
    : d.type === 'trf' ? [{ role: 'المرسل' }, { role: 'المستلم', name: d.receivedBy || '' }, { role: 'أمين المستودع' }]
      : [{ role: 'أمين المستودع' }, { role: 'المحاسب' }, { role: 'المدير', stamp: true }];
  return paper(T.t, body, { sigs, by: d.by });
}
function openDocOutput(d) {
  const p = cust(d.partner);
  showOutput(DOC_TYPES[d.type].t + ' ' + (d.no || ''), docPaper(d), { fileName: (d.no || DOC_TYPES[d.type].t), phone: p && p.phone, waText: DOC_TYPES[d.type].t + ' رقم ' + d.no + ' من ' + S.settings.company + ' بمبلغ ' + money(docTotals(d).total || d.amount) });
}
