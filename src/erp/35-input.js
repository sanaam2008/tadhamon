/* =====================================================================
   طبقة الإدخال الموحدة لكل النظام:
   - خانات الأرقام: أرقام إنجليزية دائماً (العربية تتحول تلقائياً)، لوحة أرقام بالجوال
   - Enter / Tab / Shift+Tab / الأسهم: انتقال للخانة التالية حتى لو أعادت الشاشة رسم نفسها
   - النقر بالماوس على خانة ثانية بعد تعديل رقم: ما يضيع (يرجع التركيز لها بعد إعادة الرسم)
   - عند دخول خانة رقم: يتحدد محتواها عشان تكتب فوقه مباشرة
   ===================================================================== */
const AR_DIG = '٠١٢٣٤٥٦٧٨٩', FA_DIG = '۰۱۲۳۴۵۶۷۸۹';
const enDigits = s => String(s ?? '').replace(/[٠-٩]/g, d => AR_DIG.indexOf(d)).replace(/[۰-۹]/g, d => FA_DIG.indexOf(d)).replace(/[٫,،]/g, m => m === '٫' ? '.' : m === '،' ? ',' : m);

/** تحويل خانة type=number إلى خانة نصية رقمية (أرقام إنجليزية، اتجاه LTR، لوحة أرقام) */
function upgradeNum(el) {
  if (el.dataset.num) return;
  const step = el.getAttribute('step'), min = el.getAttribute('min');
  el.type = 'text'; el.dataset.num = '1'; el.setAttribute('inputmode', step && step !== 'any' && !/\./.test(step) && step !== '0.01' ? 'numeric' : 'decimal');
  el.setAttribute('dir', 'ltr'); el.setAttribute('lang', 'en'); el.setAttribute('autocomplete', 'off'); el.setAttribute('spellcheck', 'false');
  if (min != null && +min >= 0) el.dataset.nonneg = '1';
  el.classList.add('num-in');
}
function upgradeAll(root) {
  if (!root || !root.querySelectorAll) return;
  if (root.matches && root.matches('input[type=number]')) upgradeNum(root);
  root.querySelectorAll('input[type=number]').forEach(upgradeNum);
}
new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) upgradeAll(n); }).observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener('DOMContentLoaded', () => upgradeAll(document.body));
upgradeAll(document.body);

/* تنظيف الكتابة في خانات الأرقام: أرقام عربية → إنجليزية، وحذف الحروف */
document.addEventListener('input', e => {
  const el = e.target; if (!el || !el.dataset || !el.dataset.num) return;
  const v = el.value, c = enDigits(v).replace(/[^\d.\-+]/g, '').replace(/(?!^)[-+]/g, '').replace(/(\..*)\./g, '$1');
  if (c !== v) { const p = el.selectionStart; el.value = c; try { el.setSelectionRange(Math.max(0, p - (v.length - c.length)), Math.max(0, p - (v.length - c.length))); } catch (x) { } }
}, true);
/* تحويل الأرقام العربية في خانات الرموز (باركود/كود/رقم سري) أيضاً */
document.addEventListener('input', e => {
  const el = e.target; if (!el || el.dataset.num || !(el.tagName === 'INPUT') || !/^(text|search|password|tel)$/.test(el.type || 'text')) return;
  if (el.getAttribute('dir') === 'ltr' || el.type === 'tel' || el.type === 'password' || el.getAttribute('inputmode') === 'numeric') { const c = enDigits(el.value); if (c !== el.value) el.value = c; }
}, true);
let NUM_FOCUS_AT = 0, NUM_FOCUS_EL = null;
document.addEventListener('focusin', e => {
  const el = e.target; if (!el || !el.dataset || !el.dataset.num || el.readOnly) return;
  NUM_FOCUS_AT = Date.now(); NUM_FOCUS_EL = el;
  setTimeout(() => { try { if (document.activeElement === el) el.select(); } catch (x) { } }, 0);
});
/* النقر بالماوس: لا تلغي التحديد اللي صار عند الدخول (عشان الكتابة تستبدل القيمة القديمة) */
document.addEventListener('mouseup', e => { if (e.target === NUM_FOCUS_EL && Date.now() - NUM_FOCUS_AT < 400) { e.preventDefault(); try { e.target.select(); } catch (x) { } } }, true);

/* ---------- التنقل بين الخانات ---------- */
const NAV_SEL = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]):not([disabled]):not([readonly]),select:not([disabled]),textarea:not([disabled]):not([readonly])';
/** حاوية التنقل: أقرب عنصر له id (حتى نلقاه بعد إعادة الرسم) */
function navRoot(el) { return el.closest('.modal-b') || el.closest('#view') || el.closest('[data-nav]') || document.body; }
const visible = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
const navFields = root => [...root.querySelectorAll(NAV_SEL)].filter(x => visible(x) && !x.closest('[data-nonav]') && x.tabIndex !== -1);
function navDesc(el) { const root = navRoot(el), xs = navFields(root); return { root, rootSel: root.classList.contains('modal-b') ? '.modal-ov:last-of-type .modal-b' : root.id ? '#' + root.id : null, i: xs.indexOf(el), n: xs.length }; }
function navFocus(rootSel, i, root) {
  const r = (rootSel && document.querySelector(rootSel)) || root; if (!r) return false;
  const xs = navFields(r); const el = xs[Math.max(0, Math.min(i, xs.length - 1))]; if (!el) return false;
  el.focus(); try { if (el.select && el.tagName === 'INPUT') el.select(); } catch (x) { } return true;
}
/** عناصر لها سلوك Enter خاص (بحث/مسح باركود/دخول) — ما نتدخل فيها */
const ownEnter = el => !!(el.onkeydown || el.dataset.ownEnter || el.type === 'search' || el.list || /^(l-pin|p-q|cs-in|pa-in|cam-t|gs-q|q|r-find)$/.test(el.id || '') || el.closest('#gsearch,.gs-pop,.login-card'));
let NAV_PENDING = null;
document.addEventListener('keydown', e => {
  const el = e.target; if (!el || !el.matches || !el.matches(NAV_SEL) || e.isComposing) return;
  const isEnter = e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && el.tagName !== 'TEXTAREA';
  const isTab = e.key === 'Tab' && !e.ctrlKey && !e.altKey;
  const isArrow = (e.key === 'ArrowDown' || e.key === 'ArrowUp') && el.dataset.num && el.closest('table');
  if (!isEnter && !isTab && !isArrow) return;
  if (isEnter && (e.defaultPrevented || ownEnter(el))) return;
  const d = navDesc(el); if (d.i < 0) return;
  let to = d.i + (isTab && e.shiftKey ? -1 : 1);
  if (isArrow) { // نفس العمود في الصف التالي/السابق
    const td = el.closest('td'), tr = el.closest('tr'), col = td ? [...tr.children].indexOf(td) : -1, rows = [...tr.parentElement.children];
    const tr2 = rows[rows.indexOf(tr) + (e.key === 'ArrowDown' ? 1 : -1)]; const t2 = tr2 && tr2.children[col]; const x = t2 && t2.querySelector(NAV_SEL);
    if (!x) return; e.preventDefault(); to = navFields(d.root).indexOf(x); if (to < 0) return;
  }
  if (isEnter && to >= d.n) { // آخر خانة: في النافذة المنبثقة → زر التأكيد
    const m = el.closest('.modal'); const b = m && (m.querySelector('.modal-f .btn.primary') || m.querySelector('.modal-f .btn'));
    if (b) { e.preventDefault(); el.blur(); setTimeout(() => b.click(), 0); }
    return;
  }
  if (isTab && (to < 0 || to >= d.n)) return; // خلي المتصفح يكمل
  e.preventDefault();
  NAV_PENDING = { rootSel: d.rootSel, root: d.root, i: to, t: Date.now() };
  el.blur(); // يطلق change (وقد تعيد الشاشة رسم نفسها) — ثم نروح للخانة التالية بترتيبها
  setTimeout(() => { const p = NAV_PENDING; NAV_PENDING = null; if (p) navFocus(p.rootSel, p.i, p.root); }, 0);
});
/* النقر بالماوس على خانة ثانية: لو أعادت الشاشة رسم نفسها بعد change نرجع التركيز للخانة اللي انضغطت */
let CLICK_PENDING = null;
document.addEventListener('pointerdown', e => {
  const el = e.target && e.target.closest && e.target.closest(NAV_SEL); const a = document.activeElement;
  if (!el || !a || a === el || !a.matches || !a.matches(NAV_SEL)) { CLICK_PENDING = null; return; }
  const d = navDesc(el); CLICK_PENDING = d.i >= 0 ? { rootSel: d.rootSel, root: d.root, i: d.i, t: Date.now() } : null;
}, true);
document.addEventListener('focusout', () => {
  const p = CLICK_PENDING; if (!p) return;
  setTimeout(() => { if (CLICK_PENDING !== p || Date.now() - p.t > 800) return; CLICK_PENDING = null; const a = document.activeElement; if (!a || a === document.body || !document.contains(a)) navFocus(p.rootSel, p.i, p.root); }, 0);
}, true);
