/* =====================================================================
   نظام التضامن ERP — النواة: أدوات، تخزين، صلاحيات، ترقيم، سجل نشاط
   ===================================================================== */
'use strict';

/* ---------- أدوات عامة ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
/** كل نص معروض يمر من هنا ضد حقن HTML */
function esc(v) { return v == null ? '' : String(v).replace(/[&<>"'`]/g, c => ESC_MAP[c]); }
/** رقم صنف داخل نص عربي (قوائم الاختيار): عزل من اليسار لليمين حتى لا ينقلب 03-127-BEIGE — للعرض فقط، لا يُحفظ ولا يُصدَّر */
const codeTxt = c => '\u2066' + String(c ?? '') + '\u2069';
const r2 = x => Math.round((Number(x) || 0) * 100) / 100;
const r3 = x => Math.round((Number(x) || 0) * 1000) / 1000;
const num = x => { const n = parseFloat(String(x ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/,/g, '')); return isNaN(n) ? 0 : n; };
const fmt = (x, d = 2) => (Number(x) || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtQ = x => { const n = Number(x) || 0; return Number.isInteger(n) ? n.toLocaleString('en-US') : fmt(n, 2); };
const money = x => fmt(x) + ' ر.س';
const pct = x => fmt(x, 1) + '%';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const today = () => isoDate(new Date());
const nowTime = () => new Date().toTimeString().slice(0, 5);
function isoDate(d) { const z = new Date(d); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); return z.toISOString().slice(0, 10); }
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
const monthOf = iso => (iso || '').slice(0, 7);
const yearOf = iso => (iso || '').slice(0, 4);
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const monthName = ym => { const [y, m] = (ym || '').split('-'); return m ? MONTHS[+m - 1] + ' ' + y : ym; };
const sum = (arr, f) => arr.reduce((s, x) => s + (Number(f == null ? x : typeof f === 'function' ? f(x) : x[f]) || 0), 0);
const groupBy = (arr, f) => arr.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});
const by = (f, desc) => (a, b) => { const x = f(a), y = f(b); return (x > y ? 1 : x < y ? -1 : 0) * (desc ? -1 : 1); };
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
/** بحث حي: يفلتر من أول حرف وأنت تكتب، ويرجّع المؤشر لنفس الخانة ونفس الموضع بعد إعادة رسم الصفحة */
function liveInput(el, fn, ms = 250) {
  const sel = el.id ? '#' + el.id : el.dataset.f ? `[data-f="${el.dataset.f}"]` : '';
  el.oninput = debounce(() => {
    const pos = el.selectionStart; fn(el.value);
    const n = sel && document.querySelector(sel);
    if (n && n !== document.activeElement) { n.focus(); try { n.setSelectionRange(pos, pos); } catch { /* حقل رقمي */ } }
  }, ms);
}

/* ---------- التفقيط ---------- */
function tafqeet(amount) {
  amount = r2(amount);
  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
  function below1000(n) {
    const h = Math.floor(n / 100), rest = n % 100, parts = [];
    if (h) parts.push(hundreds[h]);
    if (rest) {
      if (rest < 20) parts.push(ones[rest]);
      else { const o = rest % 10, t = Math.floor(rest / 10); parts.push(o ? ones[o] + ' و' + tens[t] : tens[t]); }
    }
    return parts.join(' و');
  }
  function scale(n, one, two, few, many) {
    if (n === 0) return '';
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return below1000(n) + ' ' + few;
    return below1000(n) + ' ' + many;
  }
  function words(n) {
    if (n === 0) return 'صفر';
    const parts = [];
    const b = Math.floor(n / 1e9), m = Math.floor(n % 1e9 / 1e6), t = Math.floor(n % 1e6 / 1000), r = n % 1000;
    if (b) parts.push(scale(b, 'مليار', 'ملياران', 'مليارات', 'مليار'));
    if (m) parts.push(scale(m, 'مليون', 'مليونان', 'ملايين', 'مليون'));
    if (t) parts.push(scale(t, 'ألف', 'ألفان', 'آلاف', 'ألف'));
    if (r) parts.push(below1000(r));
    return parts.join(' و');
  }
  const riyals = Math.floor(amount), halalas = Math.round((amount - riyals) * 100);
  const rw = riyals === 1 ? 'ريال واحد' : riyals === 2 ? 'ريالان' : (riyals % 100 >= 3 && riyals % 100 <= 10 ? words(riyals) + ' ريالات' : words(riyals) + ' ريال');
  let out = riyals ? rw : '';
  if (halalas) out += (out ? ' و' : '') + words(halalas) + ' هللة';
  return (out || 'صفر ريال') + ' فقط لا غير';
}

/* ---------- الحالة والتخزين ---------- */
const DB_NAME = 'tadhamon-erp', DB_STORE = 'kv', STATE_KEY = 'state';
let S = null;              // الحالة الكاملة
let SESSION = { userId: null };

function emptyState() {
  return {
    v: 3, createdAt: new Date().toISOString(), demo: false,
    settings: {
      company: 'شركة التضامن الأول للمفروشات والأثاث', branchLine: 'فرع الطائف – شارع الجيش',
      phones: ['0556866447', '0535333008', '0557273731'], email: 'tadhamon1st@gmail.com', social: '@tadhamon1st',
      unified: '920009309', vatNo: '301380493100003', crNo: '',
      tagline: 'موكيت - سجاد - فينيل (مشمع) - قطع سجاد - إنجيلة صناعية', tagline2: 'قسم خاص للمشاريع وفرش المساجد والفنادق',
      companyEn: 'TADHAMON 1ST FURNITURE COMPANY', taglineEn: 'CARPET - RUGS - VINYL (LINOLEUM) - RUG PIECES - ARTIFICIAL GRASS', tagline2En: 'SPECIAL DIVISION FOR PROJECTS, MOSQUES & HOTELS FURNISHING', address: 'الطائف – شارع الجيش',
      vat: 15, maxDiscount: 10, poApproval: 20000, minCut: 5, staleDays: 180, creditDays: 30, lastBackup: null
    },
    branches: [], users: [], accounts: [], journals: [], items: [], rolls: [], moves: [],
    customers: [], suppliers: [], docs: [], assets: [], budgets: [], employees: [], attendance: [], leaves: [],
    loans: [], overtime: [], payruns: [], counts: [], promos: [], priceLists: [], priceHist: [], priceBatches: [], projects: [], leads: [], installs: [], shifts: [], requests: [], commPlans: [], commCycles: [], commLines: [], commPays: [], commAdj: [], targets: [], clearance: [], gatePasses: [], rollSplits: [], crmContacts: [], crmCampaigns: [], crmMerges: [], crmMeasures: [], crmTickets: [], loyaltyAdj: [], memos: [], recurJE: [], rfqs: [], assetEvents: [], empContracts: [], eosSettles: [], appraisals: [], progBills: [], stockReqs: [], log: [], seq: {}
  };
}

const Store = {
  db: null,
  async open() {
    if (!('indexedDB' in window)) return null;
    return new Promise(res => {
      try {
        const rq = indexedDB.open(DB_NAME, 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore(DB_STORE);
        rq.onsuccess = () => { this.db = rq.result; res(this.db); };
        rq.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  },
  async load() {
    await this.open();
    if (this.db) {
      const v = await new Promise(res => {
        const tx = this.db.transaction(DB_STORE, 'readonly'); const g = tx.objectStore(DB_STORE).get(STATE_KEY);
        g.onsuccess = () => res(g.result); g.onerror = () => res(null);
      });
      if (v) return typeof v === 'string' ? JSON.parse(v) : v;
    }
    try { const t = localStorage.getItem(DB_NAME); if (t) return JSON.parse(t); } catch (e) { }
    return null;
  },
  /** تخزين نص خام بمفتاح مستقل (نسخ احتياطية داخلية) */
  async putRaw(key, text) {
    await this.open();
    if (this.db) return new Promise(res => { const tx = this.db.transaction(DB_STORE, 'readwrite'); tx.objectStore(DB_STORE).put(text, key); tx.oncomplete = () => res(true); tx.onerror = () => res(false); });
    try { localStorage.setItem(DB_NAME + ':' + key, text); return true; } catch (e) { return false; }
  },
  async getRaw(key) {
    await this.open();
    if (this.db) return new Promise(res => { const g = this.db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(key); g.onsuccess = () => res(g.result || null); g.onerror = () => res(null); });
    try { return localStorage.getItem(DB_NAME + ':' + key); } catch (e) { return null; }
  },
  async save(state) {
    const json = JSON.stringify(state);
    if (this.db) {
      await new Promise(res => {
        const tx = this.db.transaction(DB_STORE, 'readwrite'); tx.objectStore(DB_STORE).put(json, STATE_KEY);
        tx.oncomplete = res; tx.onerror = res;
      });
    } else {
      try { localStorage.setItem(DB_NAME, json); } catch (e) { toast('تعذّر الحفظ: مساحة التخزين ممتلئة', 'err'); }
    }
  }
};
const saveSoon = debounce(() => Store.save(S), 250);
function commit() { saveSoon(); if (typeof Cloud !== 'undefined' && Cloud.on) Cloud.pushSoon(); }

/* ---------- الترقيم التسلسلي ---------- */
function nextNo(prefix, pad = 5) {
  S.seq[prefix] = (S.seq[prefix] || 0) + 1;
  return prefix + '-' + String(S.seq[prefix]).padStart(pad, '0');
}

/* ---------- الأدوار والصلاحيات ---------- */
const ROLES = {
  owner: 'المالك', gm: 'المدير العام', accountant: 'المحاسب', branch_manager: 'مدير الفرع',
  sales_manager: 'مدير المبيعات', seller: 'البائع', storekeeper: 'أمين المستودع', hr: 'الموارد البشرية', cashier: 'الكاشير'
};
const APPROVAL_ROLES = {
  BM: 'مدير الفرع', BA: 'محاسب الفرع', SK: 'أمين المستودع', CU: 'أمين العهدة',
  AC: 'الحسابات', HR: 'الموارد البشرية', GM: 'المدير العام', EMP: 'توقيع الموظف'
};
const MODULES = {
  home: 'الرئيسية', sales: 'المبيعات', leads: 'العملاء المحتملون', installs: 'جدولة التركيب', purchases: 'المشتريات',
  inventory: 'المخزون', accounting: 'المحاسبة', hr: 'الموارد البشرية', projects: 'المشاريع', forms: 'النماذج والموافقات',
  commissions: 'العمولات والحوافز', reports: 'التقارير', settings: 'الإعدادات'
};
const ROLE_MODULES = {
  owner: Object.keys(MODULES),
  gm: Object.keys(MODULES),
  accountant: ['home', 'sales', 'purchases', 'inventory', 'accounting', 'hr', 'projects', 'forms', 'commissions', 'reports'],
  branch_manager: ['home', 'sales', 'leads', 'installs', 'purchases', 'inventory', 'projects', 'forms', 'commissions', 'reports'],
  sales_manager: ['home', 'sales', 'leads', 'installs', 'projects', 'forms', 'commissions', 'reports'],
  seller: ['home', 'sales', 'leads', 'installs', 'forms', 'commissions'],
  storekeeper: ['home', 'inventory', 'purchases', 'forms'],
  hr: ['home', 'hr', 'forms', 'commissions', 'reports'],
  cashier: ['home', 'sales', 'forms']
};
const COST_ROLES = ['owner', 'gm', 'accountant'];
/** صلاحيات الإجراءات (فوق صلاحيات الوحدات): الدور يعطي الافتراضي، ويمكن تخصيصها لكل مستخدم */
const XPERMS = {
  exit_view: ['مشاهدة سجل الخروج', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager', 'storekeeper']],
  gp_req: ['طلب إذن خروج', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager', 'seller', 'storekeeper', 'cashier']],
  gp_prep: ['تجهيز ومطابقة البضاعة', ['owner', 'gm', 'branch_manager', 'storekeeper']],
  gp_out: ['اعتماد خروج البضاعة', ['owner', 'gm', 'branch_manager']],
  gp_force: ['تجاوز عدم المطابقة', ['owner', 'gm']],
  gp_cancel: ['إلغاء إذن خروج قبل الخروج', ['owner', 'gm', 'branch_manager', 'storekeeper']],
  iss_ok: ['اعتماد أذونات الصرف (مشروع/عينات/داخلي)', ['owner', 'gm', 'branch_manager', 'accountant']],
  doc_cancel: ['إلغاء المستندات المرحّلة', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager']],
  backdate: ['الترحيل بتاريخ رجعي (أقدم من المسموح)', ['owner', 'gm', 'accountant']],
  export: ['تصدير PDF وExcel', ['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager', 'seller', 'storekeeper', 'hr', 'cashier']],
  price_below: ['البيع بأقل من الحد الأدنى للسعر', ['owner', 'gm']],
  view_log: ['مشاهدة سجل النشاط والأمان', ['owner', 'gm', 'accountant']]
};
/** أدوار الإجراء الافتراضية (قابلة للتعديل من مصفوفة الصلاحيات) */
const xRoles = k => (((S && S.settings.roleX) || {})[k]) || (XPERMS[k] || [])[1] || [];
const canX = k => { const u = me(); if (!u) return false; if (u.role === 'owner') return true; if (u.xperms && u.xperms[k] !== undefined) return !!u.xperms[k]; return xRoles(k).includes(u.role); };
/** وحدات الدور (قابلة للتعديل) ووحدات المستخدم (تخصيص فردي يغلب الدور) */
const roleMods = r => r === 'owner' ? Object.keys(MODULES) : ((((S && S.settings.roleMods) || {})[r]) || ROLE_MODULES[r] || []);
const userMods = u => !u ? [] : u.role === 'owner' ? Object.keys(MODULES) : (Array.isArray(u.mods) ? u.mods : roleMods(u.role));

const me = () => S && S.users.find(u => u.id === SESSION.userId);
const isOwner = (u = me()) => u && u.role === 'owner';
const can = mod => { const u = me(); return !!u && userMods(u).includes(mod); };
const canCost = () => { const u = me(); return !!u && (COST_ROLES.includes(u.role) || u.canCost); };
const isManager = u => u && ['owner', 'gm', 'branch_manager', 'sales_manager'].includes(u.role);
const userName = id => (S.users.find(u => u.id === id) || {}).name || '—';
/** فروع المستخدم المسموحة (فاضي = الكل) */
/** الفروع الفعّالة (الموقوفة/المدموجة تختفي من كل الشاشات وتبقى بياناتها) */
const activeBranches = () => S.branches.filter(b => b.active !== false);
const oneBranch = () => activeBranches().length === 1;
const myBranches = () => { const u = me(); const bs = activeBranches(); if (!u || !u.branches || !u.branches.length || ['owner', 'gm', 'accountant'].includes(u.role)) return bs; const m = bs.filter(b => u.branches.includes(b.id)); return m.length ? m : bs.slice(0, 1); };
const defaultBranch = () => { const u = me(); return (u && u.branch) || (myBranches()[0] || {}).id; };

/* ---------- الرقم السري: لا يُخزن نصاً واضحاً ---------- */
/** الرقم السري يقبل الأرقام العربية (١٢٣٤) والفارسية والإنجليزية، وتُحوّل كلها للإنجليزية */
const normPin = p => String(p ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\s/g, '');
const secCfg = () => ({ pinMin: 4, noWeak: true, maxFails: 5, lockMin: 15, idleMin: 30, pinDays: 0, backdateDays: 3, ...((S && S.settings.sec) || {}) });
/** رقم سري ضعيف: كله نفس الرقم أو متسلسل (1234، 4321) */
const pinWeak = p => { p = normPin(p); if (/^(\d)\1+$/.test(p)) return true; const up = '01234567890', dn = '09876543210'; return up.includes(p) || dn.includes(p); };
const pinOk = p => { const c = secCfg(), x = normPin(p); return new RegExp('^\\d{' + Math.max(4, num(c.pinMin)) + ',}$').test(x) && !(c.noWeak && pinWeak(x)); };
const pinRule = () => 'الرقم السري ' + Math.max(4, num(secCfg().pinMin)) + ' أرقام أو أكثر' + (secCfg().noWeak ? '، وما يكون متسلسل (1234) أو مكرر (1111)' : '');
async function hashPin(pin, salt) {
  pin = normPin(pin);
  const data = new TextEncoder().encode(salt + ':' + pin + ':tadhamon');
  if (crypto && crypto.subtle) {
    const h = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261; for (const b of data) { h ^= b; h = Math.imul(h, 16777619); } return 'f' + (h >>> 0).toString(16);
}
async function setPin(user, pin) { user.salt = uid(); user.pinHash = await hashPin(pin, user.salt); user.pinAt = today(); delete user.fails; delete user.lockUntil; }
async function checkPin(user, pin) { return !!user && !!user.pinHash && (await hashPin(pin, user.salt)) === user.pinHash; }

/* ---------- سجل النشاط ---------- */
function logAct(action, detail, ref) {
  const u = me();
  S.log.push({ id: uid(), at: new Date().toISOString(), user: u ? u.name : 'النظام', userId: u && u.id, action, detail: detail || '', ref: ref || '' });
  if (S.log.length > 20000 && !(typeof Cloud !== 'undefined' && Cloud.on)) S.log.splice(0, S.log.length - 20000);   // في السحابة السجل للإضافة فقط
}

/* ---------- الفروع ---------- */
const branchName = id => (S.branches.find(b => b.id === id) || {}).name || '—';
const branchCash = id => (S.branches.find(b => b.id === id) || {}).cashAcc || (L('cashGroup') + '0001');
