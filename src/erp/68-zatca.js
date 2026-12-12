/* =====================================================================
   الفوترة الإلكترونية — جاهزية المرحلة الثانية (الربط والتكامل)
   - توليد XML بصيغة UBL 2.1 لكل فاتورة/مرتجع (مبسطة 0200000 أو قياسية 0100000)
   - سلسلة الترابط لكل فرع (وحدة EGS): العدّاد ICV + تجزئة الفاتورة السابقة PIH + تجزئة SHA-256
   - الختم الرقمي (ECDSA) والإرسال لمنصة فاتورة يحتاجان شهادة CSID من بوابة الهيئة (رمز OTP من المالك)
     ويتمان من خادم وسيط آمن — لا تُوضع المفاتيح الخاصة داخل الواجهة إطلاقاً
   ===================================================================== */
const ZATCA_PIH0 = 'NWZlY2ViNjZmZmM4NmYzOGQ5NTI3ODZjNmQ2OTZjNzljMmRiYzIzOWRkNGU5MWI0NjcyOWQ3M2EyN2ZiNTdlOQ==';
const xe = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const a2 = n => (Math.round(num(n) * 100) / 100).toFixed(2);
async function sha256b64(str) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)));
  const hex = [...h].map(b => b.toString(16).padStart(2, '0')).join('');
  return btoa(hex);   // صيغة الهيئة: Base64 لتمثيل hex
}
/** فواتير الفرع المرحّلة بترتيب الإصدار (سلسلة الترابط) */
function zatcaChainDocs(branch) {
  return S.docs.filter(d => ['inv', 'sret'].includes(d.type) && d.branch === branch && ['posted', 'cancelled'].includes(d.status))
    .sort((x, y) => (x.date + (x.time || '') + x.no).localeCompare(y.date + (y.time || '') + y.no));
}
/** بنود بصافي قبل الضريبة (الأسعار شاملة الضريبة) مع توزيع الخصم الإجمالي وتصحيح التقريب في آخر بند */
function zatcaLines(d) {
  const t = docTotals(d), rate = vatRate(), ls = (d.lines || []).filter(l => num(l.qty));
  const share = t.sub ? (t.sub - num(d.discount)) / t.sub : 1;
  const out = ls.map(l => { const inc = lineTotal(l) * share; const net = r2(inc / (1 + rate)); return { l, net, vat: r2(net * rate) }; });
  if (out.length) { const dn = r2(t.net - sum(out, 'net')); out[out.length - 1].net = r2(out[out.length - 1].net + dn); const dv = r2(t.vat - sum(out, 'vat')); out[out.length - 1].vat = r2(out[out.length - 1].vat + dv); }
  return { t, out, rate };
}
function zatcaXml(d, icv, pih) {
  const s = S.settings, c = cust(d.partner) || {}, std = !!(c.vatNo && !c.cash), credit = d.type === 'sret';
  const { t, out, rate } = zatcaLines(d), pct = a2(rate * 100);
  const src = credit && d.srcId ? doc(d.srcId) : null;
  const party = (p, vat, cr) => `<cac:Party>${cr ? `<cac:PartyIdentification><cbc:ID schemeID="CRN">${xe(cr)}</cbc:ID></cac:PartyIdentification>` : ''}<cac:PostalAddress><cbc:StreetName>${xe(p.address || '-')}</cbc:StreetName><cbc:CityName>${xe(p.city || 'الطائف')}</cbc:CityName><cac:Country><cbc:IdentificationCode>SA</cbc:IdentificationCode></cac:Country></cac:PostalAddress>${vat ? `<cac:PartyTaxScheme><cbc:CompanyID>${xe(vat)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : ''}<cac:PartyLegalEntity><cbc:RegistrationName>${xe(p.name)}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
<cbc:ProfileID>reporting:1.0</cbc:ProfileID>
<cbc:ID>${xe(d.no)}</cbc:ID>
<cbc:UUID>${xe(d.zuuid)}</cbc:UUID>
<cbc:IssueDate>${xe(d.date)}</cbc:IssueDate>
<cbc:IssueTime>${xe((d.time || '00:00') + (String(d.time || '').length === 5 ? ':00' : ''))}</cbc:IssueTime>
<cbc:InvoiceTypeCode name="${std ? '0100000' : '0200000'}">${credit ? 381 : 388}</cbc:InvoiceTypeCode>
<cbc:DocumentCurrencyCode>SAR</cbc:DocumentCurrencyCode>
<cbc:TaxCurrencyCode>SAR</cbc:TaxCurrencyCode>
${credit ? `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${xe(src ? src.no : '-')}</cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>` : ''}
<cac:AdditionalDocumentReference><cbc:ID>ICV</cbc:ID><cbc:UUID>${icv}</cbc:UUID></cac:AdditionalDocumentReference>
<cac:AdditionalDocumentReference><cbc:ID>PIH</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${pih}</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference>
<cac:AccountingSupplierParty>${party({ name: s.company, address: s.address, city: 'الطائف' }, s.vatNo, s.crNo)}</cac:AccountingSupplierParty>
<cac:AccountingCustomerParty>${party({ name: c.name || 'عميل نقدي', address: c.address, city: c.city }, std ? c.vatNo : '', '')}</cac:AccountingCustomerParty>
${credit ? `<cac:PaymentMeans><cbc:PaymentMeansCode>10</cbc:PaymentMeansCode><cbc:InstructionNote>${xe(d.memo || d.cancelReason || 'مرتجع')}</cbc:InstructionNote></cac:PaymentMeans>` : `<cac:PaymentMeans><cbc:PaymentMeansCode>${d.method === 'credit' ? 30 : d.method === 'mada' ? 48 : 10}</cbc:PaymentMeansCode></cac:PaymentMeans>`}
<cac:TaxTotal><cbc:TaxAmount currencyID="SAR">${a2(t.vat)}</cbc:TaxAmount></cac:TaxTotal>
<cac:TaxTotal><cbc:TaxAmount currencyID="SAR">${a2(t.vat)}</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount currencyID="SAR">${a2(t.net)}</cbc:TaxableAmount><cbc:TaxAmount currencyID="SAR">${a2(t.vat)}</cbc:TaxAmount><cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>${pct}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal>
<cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="SAR">${a2(t.net)}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="SAR">${a2(t.net)}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="SAR">${a2(t.total)}</cbc:TaxInclusiveAmount><cbc:PrepaidAmount currencyID="SAR">0.00</cbc:PrepaidAmount><cbc:PayableAmount currencyID="SAR">${a2(t.total)}</cbc:PayableAmount></cac:LegalMonetaryTotal>
${out.map((x, i) => { const it = item(x.l.itemId) || {}; const q = num(x.l.qty); return `<cac:InvoiceLine><cbc:ID>${i + 1}</cbc:ID><cbc:InvoicedQuantity unitCode="PCE">${q}</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="SAR">${a2(x.net)}</cbc:LineExtensionAmount><cac:TaxTotal><cbc:TaxAmount currencyID="SAR">${a2(x.vat)}</cbc:TaxAmount><cbc:RoundingAmount currencyID="SAR">${a2(x.net + x.vat)}</cbc:RoundingAmount></cac:TaxTotal><cac:Item><cbc:Name>${xe(it.name || x.l.name || 'صنف')}</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>${pct}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item><cac:Price><cbc:PriceAmount currencyID="SAR">${(q ? x.net / q : 0).toFixed(6)}</cbc:PriceAmount></cac:Price></cac:InvoiceLine>`; }).join('\n')}
</Invoice>`;
}
/** يبني السلسلة لفرع كامل ويعيد لكل مستند: icv، pih، hash، xml */
async function zatcaChain(branch) {
  let pih = ZATCA_PIH0; const res = []; res.changed = false;
  for (const [i, d] of zatcaChainDocs(branch).entries()) {
    if (!d.zuuid) { d.zuuid = crypto.randomUUID ? crypto.randomUUID() : uid(); res.changed = true; }
    const xml = zatcaXml(d, i + 1, pih), hash = await sha256b64(xml);
    res.push({ d, icv: i + 1, pih, hash, xml }); pih = hash;
  }
  return res;
}
/** فحص جاهزية بيانات المنشأة والعملاء للمرحلة الثانية */
function zatcaReadiness() {
  const s = S.settings, inv = S.docs.filter(d => d.type === 'inv' && d.status === 'posted');
  const b2b = inv.filter(d => { const c = cust(d.partner) || {}; return !c.cash && c.vatNo; });
  const badVat = S.customers.filter(c => c.vatNo && !/^3\d{13}3$/.test(String(c.vatNo).trim()));
  return [
    ['الرقم الضريبي للمنشأة (15 رقم يبدأ وينتهي بـ3)', /^3\d{13}3$/.test(String(s.vatNo || '').trim())],
    ['السجل التجاري', !!s.crNo], ['العنوان الوطني للمنشأة', !!s.address], ['الاسم الرسمي', !!s.company],
    ['أرقام ضريبية صحيحة للعملاء (' + badVat.length + ' غير صحيح)', !badVat.length],
    ['فواتير قياسية لمنشآت (B2B) — تحتاج اعتماد فوري من المنصة', true, b2b.length + ' فاتورة'],
    ['شهادة الختم CSID من بوابة فاتورة', !!s.zatcaCsid, s.zatcaCsid ? 'مسجلة' : 'يطلبها المالك ببوابة الهيئة (OTP)'],
  ];
}
route('zatca', async () => {
  guard('accounting'); setTitle('الفوترة الإلكترونية — المرحلة الثانية');
  const b = CUR.q.get('b') || (S.branches[0] || {}).id;
  const chain = await zatcaChain(b); const rd = zatcaReadiness();
  view().innerHTML = `<div class="toolbar">${fld('الفرع (وحدة الفوترة)', `<select id="zt-b">${branchOptions(b)}</select>`)}<button class="btn primary" id="zt-all">⬇ تنزيل XML لكل فواتير الفرع</button></div>
    <div class="card"><h3>قائمة الجاهزية</h3>${table([{ k: 0, t: 'البند' }, { k: 1, t: 'الحالة', f: 'html', v: r => r[1] ? '<span class="badge ok">جاهز</span>' : '<span class="badge warn">ناقص</span>' }, { k: 2, t: 'ملاحظة', v: r => r[2] || '' }], rd)}
    <p class="small muted">النظام يولّد ملف UBL 2.1 لكل فاتورة مع عدّاد الفواتير وتجزئة الفاتورة السابقة (سلسلة لا تقبل التلاعب). خطوة الختم الرقمي والإرسال لمنصة «فاتورة» تتم بعد إصدار شهادة CSID برمز OTP من بوابة الهيئة، عبر خادم وسيط آمن — لا تُحفظ المفاتيح الخاصة في المتصفح.</p></div>
    <div class="card"><h3>سلسلة الفواتير (${chain.length})</h3>${table([{ k: 'icv', t: 'العدّاد', v: r => r.icv }, { k: 'no', t: 'المستند', v: r => r.d.no }, { k: 'dt', t: 'التاريخ', v: r => r.d.date }, { k: 'tp', t: 'النوع', v: r => r.d.type === 'sret' ? 'إشعار دائن' : ((cust(r.d.partner) || {}).vatNo ? 'قياسية' : 'مبسطة') }, { k: 'tt', t: 'الإجمالي', f: 'money', v: r => docTotals(r.d).total }, { k: 'h', t: 'التجزئة', f: 'html', v: r => `<code dir="ltr" class="small">${esc(r.hash.slice(0, 16))}…</code>` }, { k: 'x', t: '', f: 'html', v: (r, i) => `<button class="btn sm" data-zx="${i}">XML</button>` }], chain.slice().reverse().slice(0, 300))}</div>`;
  $('#zt-b').onchange = () => go('#/zatca?b=' + $('#zt-b').value);
  const rev = chain.slice().reverse();
  for (const x of $$('[data-zx]')) x.onclick = () => { const r = rev[+x.dataset.zx]; downloadFile(r.d.no + '.xml', r.xml, 'application/xml'); };
  $('#zt-all').onclick = () => { if (!chain.length) return toast('لا توجد فواتير', 'warn'); downloadFile('فواتير-' + branchName(b) + '.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<Invoices>\n' + chain.map(r => r.xml.replace(/^<\?xml[^>]*>\n/, '')).join('\n') + '\n</Invoices>', 'application/xml'); logAct('تصدير الفواتير الإلكترونية', branchName(b) + ' — ' + chain.length); };
  if (chain.changed) commit();   // حفظ المعرّف الفريد UUID لكل فاتورة مرة واحدة
});
