/* ===================== أمن تشغيلي: نسخ مشفّرة + الأحداث الأمنية ===================== */
const _b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const _unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function _bkKey(pw, salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** تشفير نص النسخة: AES-256-GCM بمفتاح PBKDF2-SHA256 */
async function backupEncrypt(text, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), iter = 250000;
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await _bkKey(pw, salt, iter), new TextEncoder().encode(text));
  return { tadhamonEnc: 1, alg: 'AES-256-GCM/PBKDF2-SHA256', iter, salt: _b64(salt), iv: _b64(iv), ct: _b64(new Uint8Array(ct)), at: new Date().toISOString() };
}
async function backupDecrypt(o, pw) {
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: _unb64(o.iv) }, await _bkKey(pw, _unb64(o.salt), o.iter || 250000), _unb64(o.ct));
    return new TextDecoder().decode(pt);
  } catch (e) { throw new Error('كلمة المرور خاطئة أو الملف تالف'); }
}

/* الأحداث الأمنية: تصنيف من سجل النشاط (للاطلاع والمراجعة — التنبيه لا يعني اتهاماً) */
const SEC_EVENTS = [
  ['login', 'دخول فاشل / قفل', /محاولة دخول فاشلة|قفل حساب|رقم مدير خاطئ/],
  ['approval', 'موافقات المدير والتوقيع', /موافقة مدير|توقيع نيابةً/],
  ['perm', 'صلاحيات وأرقام سرية', /تعديل الصلاحيات|تغيير الرقم السري|إضافة مستخدم|تعديل مستخدم|إيقاف مستخدم/],
  ['backup', 'نسخ واسترجاع وأرشفة', /نسخة احتياطية|استرجاع|أرشفة|لقطة سحابية/],
  ['export', 'تصدير بيانات', /تنزيل البيانات|تصدير/],
  ['rates', 'أسعار ونسب وتكاليف', /تعديل نسب|رفع أسعار|تعديل التكلفة والأسعار|تعديل قائمة أسعار|تعديل إعدادات التسعير/],
  ['period', 'إلغاء وترحيل مرفوض', /^إلغاء |ترحيل مرفوض|رفض السحابة/],
];
function securityEvents(from) {
  const out = [];
  for (const l of S.log || []) {
    if (from && String(l.at || '') < from) continue;
    const a = String(l.action || '');
    const c = SEC_EVENTS.find(x => x[2].test(a));
    if (c) out.push({ ...l, cat: c[0], catName: c[1] });
  }
  return out.reverse();
}
function securityEventsHtml() {
  const from = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const ev = securityEvents(from);
  const cnt = k => ev.filter(e => e.cat === k).length;
  return `<p class="muted small">آخر 30 يوم من سجل النشاط — الأحداث الحساسة فقط. هذه قائمة مراجعة وليست اتهاماً؛ تحقق من السياق قبل أي إجراء.</p>`
    + kpis(SEC_EVENTS.map(x => ({ t: x[1], v: cnt(x[0]) })))
    + table([{ k: 'at', t: 'الوقت', v: l => String(l.at || '').replace('T', ' ').slice(0, 19) }, { k: 'catName', t: 'التصنيف' }, { k: 'user', t: 'المستخدم' }, { k: 'action', t: 'العملية' }, { k: 'detail', t: 'التفاصيل' }], ev.slice(0, 500));
}
