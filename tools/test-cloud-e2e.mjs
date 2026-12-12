// اختبار المزامنة من الطرفين: جهازان (فرعان) على قاعدة PostgreSQL حقيقية بنفس ملف الإعداد
// يحاكي مكتبة Supabase في المتصفح (auth/rpc/select/realtime) ويوصلها بقاعدة البيانات عبر Playwright
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resetDb, connect, as, signIn } from './test-cloud-sql.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'dist/erp'), OUT = path.join(ROOT, 'test-output'); fs.mkdirSync(OUT, { recursive: true });
const results = []; const ok = (n, p, i = '') => { results.push(p); console.log((p ? '✔' : '✖') + ' ' + n + (i ? ' — ' + i : '')); };
let rtQ = Promise.resolve(), dbQ = Promise.resolve();
/** اتصال قاعدة الاختبار مشترك بين الأجهزة: نسلسل الطلبات حتى لا يدخل طلب جهاز داخل معاملة جهاز آخر */
const serial = f => { const p = dbQ.then(f, f); dbQ = p.catch(() => { }); return p; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const MOCK = `window.supabase = { createClient() {
  const LS = 't-cloud-auth'; let session = JSON.parse(localStorage.getItem(LS) || 'null'); const hs = [];
  window.__rt = row => hs.forEach(h => h({ new: row }));
  const call = (op, a) => window.__srv(op, JSON.stringify(a), session ? session.user.id : null).then(r => JSON.parse(r));
  return {
    auth: { async getSession() { return { data: { session } }; },
      async signInWithPassword(a) { const r = await call('signin', a); if (r.error) return { error: r.error }; session = { user: { id: r.data } }; localStorage.setItem(LS, JSON.stringify(session)); return { data: { session } }; },
      async signOut() { session = null; localStorage.removeItem(LS); return {}; } },
    rpc(name, args) { return call('rpc', { name, args }); },
    from() { const q = {}; const b = { select() { return b; }, order() { return b; }, not() { return b; }, is() { return b; }, range(a, z) { q.from = a; q.to = z; return call('select', q); } }; return b; },
    channel() { const ch = { on(e, f, h) { hs.push(h); return ch; }, subscribe(cb) { cb && cb('SUBSCRIBED'); return ch; } }; return ch; },
    removeChannel() {}
  }; } };`;

resetDb();
const db = await connect(), dbRT = await connect();   // اتصال مستقل للبث اللحظي حتى لا يتداخل مع معاملات الرفع
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  if (p === '/vendor/supabase.js') { s.writeHead(200, { 'Content-Type': 'text/javascript' }); return s.end(MOCK); }
  const f = path.join(DIR, p); if (!f.startsWith(DIR) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch();
const devices = [];
async function device(name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage(); const dev = { name, page, offline: false, deaf: false, errors: [] };
  page.on('pageerror', e => dev.errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('t-cloud', JSON.stringify({ url: 'https://test-project.supabase.co', key: 'x'.repeat(60) })));
  await page.exposeFunction('__srv', (op, a, uid) => serial(async () => {
    a = JSON.parse(a); if (uid) dev.uid = uid;
    if (dev.offline) return JSON.stringify({ error: { message: 'TypeError: Failed to fetch' } });
    try {
      if (op === 'signin') return JSON.stringify({ data: await signIn(db, a.email.replace('@tadhamon1st.app', ''), a.password) });
      if (op === 'select') return JSON.stringify({ data: (await as(db, uid, "select coll, id, data from records where coll not in ('versions', 'approvals') and not (data ? '_deleted') order by coll, id offset $1 limit $2", [a.from, a.to - a.from + 1])).rows });
      const keys = Object.keys(a.args || {});
      const sql = a.name === 'admin_members' ? 'select * from public.admin_members()' : `select public.${a.name}(${keys.map((k, i) => `${k} := $${i + 1}`).join(', ')}) as r`;
      const r = await as(db, uid, sql, keys.map(k => typeof a.args[k] === 'object' ? JSON.stringify(a.args[k]) : a.args[k]));
      if (a.name === 'commit_records') { // البث اللحظي لكل الأجهزة
        const rows = a.args.p_rows.map(x => ({ coll: x.coll, id: x.id }));
        // البث يحترم صلاحية القراءة لكل جهاز (مثل Realtime مع RLS)، ويشمل سجلات خزنة التكلفة المرتبطة
        for (const x of a.args.p_rows) if (['items', 'moves', 'docs', 'priceHist', 'counts'].includes(x.coll)) rows.push({ coll: 'costs', id: x.coll + ':' + x.id });
        setTimeout(() => { rtQ = rtQ.then(async () => { for (const x of rows) for (const d of devices) { if (d.deaf || d.offline || !d.uid) continue;
          const rr = (await as(dbRT, d.uid, 'select coll, id, data from records where coll = $1 and id = $2', [x.coll, x.id])).rows[0];
          if (rr) await d.page.evaluate(row => window.__rt && window.__rt(row), rr).catch(() => { }); } }).catch(() => { }); }, 30);
      }
      return JSON.stringify({ data: a.name === 'admin_members' ? r.rows : r.rows[0].r });
    } catch (e) { if (process.env.DBG) console.log("SRVERR", op, a.name, e.message); return JSON.stringify({ error: { message: e.message } }); }
  }));
  await page.goto(URL0); devices.push(dev); return dev;
}
const count = async (coll, where = '') => (await db.query(`select count(*)::int n from records where coll = $1 ${where}`, [coll])).rows[0].n;

// 1) أول تشغيل: إنشاء المالك
const A = await device('الطائف');
await A.page.waitForSelector('#c-boot');
ok('الجهاز الأول يعرض إنشاء المالك', true);
await A.page.fill('#c-u', 'owner'); await A.page.fill('#c-p', 'Owner#2026'); await A.page.fill('#c-pin', '2580');
await A.page.click('#c-boot'); await A.page.waitForSelector('#cloud-st', { timeout: 15000 }); await sleep(1500);
ok('المالك دخل والنظام جاهز', (await A.page.textContent('.who')).includes('المالك'));
ok('البيانات الأساسية رُفعت للسحابة (الفروع ودليل الحسابات)', (await count('branches')) === 9 && (await count('accounts')) > 40, (await count('branches')) + ' فرع، ' + (await count('accounts')) + ' حساب');
ok('حالة المزامنة: متزامن', (await A.page.textContent('#cloud-st')).includes('متزامن'));

// 2) المالك يضيف صنف ورصيد افتتاحي ومستخدم بائع بحساب دخول
await A.page.evaluate(async () => {
  const br = S.branches[0].id;
  const it = { id: 'it1', code: '1001', name: 'موكيت بيج', dept: 'موكيت سادة', unit: 'م طولي', price: 85, cost: 0, width: 4, active: true }; S.items.push(it);
  const d = { id: uid(), type: 'ob', date: today(), branch: br, status: 'draft', lines: [{ itemId: 'it1', qty: 30, rolls: '30', cost: 40, price: 40 }] }; S.docs.push(d); postDoc(d);
  S.customers.push({ id: 'cust1', no: nextNo('C', 4), name: 'عميل سحابي', phone: '0500000001', terms: 30, limit: 0, active: true, createdAt: today() });
  const u = { id: 'u-seller', name: 'بائع الفرع', username: 'seller1', role: 'seller', branch: br, branches: [br], approvalRoles: [], allowedForms: [], active: true }; await setPin(u, '1234'); S.users.push(u);
  commit(); await Cloud.flush();
  await Cloud.rpc('admin_create_login', { p_username: 'seller1', p_password: 'Seller#2026', p_app_user_id: 'u-seller' });
});
ok('الرصيد الافتتاحي والرول وصلوا للسحابة', (await count('rolls')) === 1 && (await count('moves')) === 1 && (await count('docs')) === 1);

// 3) الجهاز الثاني: دخول البائع
const B = await device('فرع آخر');
await B.page.waitForSelector('#c-go'); await B.page.fill('#c-u', 'seller1'); await B.page.fill('#c-p', 'Seller#2026'); await B.page.click('#c-go');
await B.page.waitForSelector('#cloud-st', { timeout: 15000 }); await sleep(800);
ok('البائع دخل من جهاز ثاني', (await B.page.textContent('.who')).includes('بائع الفرع'));
ok('الجهاز الثاني يشوف نفس البيانات', await B.page.evaluate(() => S.items.length === 1 && rollsOf('it1').length === 1 && stockQty('it1') === 30));

// 4) التحديث اللحظي
await A.page.evaluate(() => { S.customers.push({ id: 'cust2', no: nextNo('C', 4), name: 'عميل جديد من الطائف', terms: 0, limit: 0, active: true, createdAt: today() }); commit(); });
await sleep(1500);
ok('عميل أضافه الجهاز الأول ظهر لحظياً في الثاني', await B.page.evaluate(() => S.customers.some(c => c.id === 'cust2')));

// 5) تعارض: بيع نفس الرول من جهازين بنفس اللحظة
A.deaf = true; B.deaf = true;
const sell = (p, q) => p.evaluate(q => { const br = rollsOf('it1')[0].branch; const d = { id: uid(), type: 'inv', date: today(), branch: br, partner: 'cust1', method: 'cash', paid: 1e9, status: 'draft', lines: [{ itemId: 'it1', qty: q, price: 85, rollId: rollsOf('it1', br)[0].id }] }; S.docs.push(d); postDoc(d); commit(); return d.no; }, q);
const [nB, nA] = [await sell(B.page, 20), await sell(A.page, 20)];
await Promise.all([B.page.evaluate(() => Cloud.flush()), sleep(50).then(() => A.page.evaluate(() => Cloud.flush()))]);
await sleep(800);
const invs = await count('docs', `and data->>'type' = 'inv'`);
ok('بيع متزامن من نفس الرول: السحابة قبلت واحد فقط', invs === 1, 'فواتير السحابة ' + invs + ' (' + nB + ' / ' + nA + ')');
const aDocs = await A.page.evaluate(() => docsOf('inv').length), bDocs = await B.page.evaluate(() => docsOf('inv').length);
ok('الجهاز المرفوض تراجع محلياً عن الفاتورة وعرض السبب', aDocs + bDocs === 1, 'الطائف ' + aDocs + ' / الثاني ' + bDocs);
A.deaf = false; B.deaf = false;
await A.page.evaluate(() => Cloud.start(null)); await B.page.evaluate(() => Cloud.start(null)); await sleep(800);
const st = await Promise.all([A, B].map(d => d.page.evaluate(() => ({ stock: stockQty('it1'), inv: docsOf('inv').length, bal: checkBalanced(), rem: rollRemaining(rollsOf('it1')[0].id) }))));
ok('بعد إعادة التحميل الجهازان متطابقان', st[0].stock === st[1].stock && st[0].inv === st[1].inv && st[0].stock === 10, JSON.stringify(st.map(x => x.stock)));
ok('ميزان المراجعة متوازن على الجهازين', st.every(x => x.bal.tbOk && x.bal.bsOk));

// 6) العمل بدون اتصال ثم الرفع تلقائياً
B.offline = true;
await B.page.evaluate(() => { S.customers.push({ id: 'cust-off', no: nextNo('C', 4), name: 'عميل بدون نت', terms: 0, limit: 0, active: true, createdAt: today() }); commit(); });
await sleep(1200);
ok('بدون اتصال: الحالة تبين أن التغييرات بانتظار الرفع', (await B.page.textContent('#cloud-st')).includes('بدون اتصال') && (await count('customers', `and id = 'cust-off'`)) === 0);
ok('بدون اتصال: التغيير محفوظ محلياً', await B.page.evaluate(async () => { const c = await Store.load(); return (c._dirty || []).some(k => k.includes('cust-off')); }));
B.offline = false; await B.page.evaluate(() => Cloud.push()); await sleep(1200);
ok('رجع الاتصال: رُفع تلقائياً', (await count('customers', `and id = 'cust-off'`)) === 1 && (await B.page.textContent('#cloud-st')).includes('متزامن'));

// 7) البائع يحاول يرفع صلاحيته
await B.page.evaluate(() => { me().role = 'owner'; commit(); }); await sleep(1500);
ok('محاولة رفع الصلاحية رُفضت ورجعت محلياً', await B.page.evaluate(() => me().role === 'seller') && (await db.query(`select data->>'role' r from records where coll='users' and id='u-seller'`)).rows[0].r === 'seller');

// 8) حذف مسودة يصل للسحابة كحذف منطقي
await A.page.evaluate(async () => { const d = { id: 'draft1', type: 'quote', date: today(), branch: S.branches[0].id, lines: [], status: 'draft' }; S.docs.push(d); commit(); await Cloud.flush(); S.docs = S.docs.filter(x => x.id !== 'draft1'); commit(); await Cloud.flush(); });
await sleep(600);
ok('حذف المسودة ينعكس على الجهاز الآخر', (await db.query(`select data->>'_deleted' d from records where id='draft1'`)).rows[0].d === 'true' && await B.page.evaluate(() => !S.docs.some(d => d.id === 'draft1')));

// 8ب) فصل الرواتب: الراتب يروح لسجل محمي، والبائع ما يستلمه، والمالك يشوفه بعد إعادة التحميل
await A.page.evaluate(async () => { S.employees.push({ id: 'emp1', no: 'E-1', name: 'موظف سحابي', branch: S.branches[0].id, job: 'بائع', salary: 5000, housing: 1250, iban: 'SA0000000000000000000001', active: true }); commit(); await Cloud.flush(); });
await sleep(800);
const e1 = (await db.query(`select data from records where coll='employees' and id='emp1'`)).rows[0], p1 = (await db.query(`select data from records where coll='empPay' and id='emp1'`)).rows[0];
ok('الراتب ما يُخزّن في ملف الموظف بالسحابة، ينحفظ في سجل الرواتب المحمي', e1 && e1.data.salary === undefined && e1.data.iban === undefined && p1 && p1.data.salary === 5000 && p1.data.iban === 'SA0000000000000000000001');
const bE = await B.page.evaluate(() => JSON.stringify(S.employees.find(x => x.id === 'emp1') || null));
ok('البائع يستلم ملف الموظف بدون راتب ولا آيبان', (() => { const e = JSON.parse(bE); return !!e && e.salary === undefined && e.iban === undefined; })(), bE);
await A.page.evaluate(async () => { const e = S.employees.find(x => x.id === 'emp1'); e.salary = 5500; commit(); await Cloud.flush(); e.name = 'موظف سحابي معدل'; commit(); await Cloud.flush(); });
await sleep(600);
await A.page.evaluate(() => Cloud.start(null)); await sleep(800);
const a1 = await A.page.evaluate(() => { const e = S.employees.find(x => x.id === 'emp1'); return e && [e.name, e.salary, e.housing].join(); });
ok('تعديل الراتب ثم الاسم: المالك يشوف الراتب الجديد بعد إعادة التحميل', a1 === 'موظف سحابي معدل,5500,1250' && (await db.query(`select (data->>'salary')::int s from records where coll='empPay' and id='emp1'`)).rows[0].s === 5500, a1);

// 8ج) خزنة التكاليف: البائع يبيع ويلغي بدون أن يرى أي تكلفة، والخادم يرحّل قيود التكلفة والمالك يراها
await A.page.evaluate(async () => { const u = S.users.find(x => x.id === 'u-seller'); u.xperms = { doc_cancel: true }; commit(); await Cloud.flush(); });
await B.page.evaluate(() => Cloud.start(null)); await sleep(800);
const bc0 = await B.page.evaluate(() => ({ item: S.items.find(i => i.id === 'it1').cost, mv: S.moves.filter(m => m.cost).length, je: S.journals.filter(j => j.cost || j.refType === 'ob').length, cm: costMode() }));
ok('البائع: لا تكلفة في الصنف ولا الحركات ولا قيود التكلفة على جهازه', bc0.cm && bc0.item === undefined && bc0.mv === 0 && bc0.je === 0, JSON.stringify(bc0));
const sale = q => B.page.evaluate(async q => { const r = rollsOf('it1')[0]; const d = { id: uid(), type: 'inv', date: today(), branch: r.branch, partner: 'cust1', method: 'cash', paid: 1e9, status: 'draft', lines: [{ itemId: 'it1', qty: q, price: 85, rollId: r.id }] }; S.docs.push(d); postDoc(d); commit(); await Cloud.flush(); return d.id; }, q);
const s1 = await sale(3); await sleep(800);
const cj = (await db.query(`select data from records where coll='journals' and data->>'refId'=$1 and data ? 'cost'`, [s1])).rows.map(r => r.data);
ok('الخادم رحّل قيد تكلفة بيع البائع بالمتوسط (3 × 40)', cj.length === 1 && cj[0].lines.some(l => l.dr === 120) && cj[0].lines.some(l => l.cr === 120), JSON.stringify(cj.map(j => j.lines)));
const aS1 = await A.page.evaluate(id => { const d = S.docs.find(x => x.id === id), m = S.moves.find(x => x.refId === id); return { lc: d && d.lines[0].cost, mc: m && m.cost }; }, s1);
ok('المالك يستلم البيع لحظياً بتكلفته من الخزنة', aS1.lc === 40 && aS1.mc === 40, JSON.stringify(aS1));
ok('حالة البائع: متزامن بدون رفض', (await B.page.textContent('#cloud-st')).includes('متزامن'));
// إلغاء بعد إعادة التحميل (قيد التكلفة غير موجود عند البائع) + بيع وإلغاء في نفس الجلسة (القيد موجود محلياً كقالب)
await B.page.evaluate(() => Cloud.start(null)); await sleep(800);
await B.page.evaluate(async id => { cancelDoc(S.docs.find(x => x.id === id), 'اختبار'); commit(); await Cloud.flush(); }, s1);
const s2 = await sale(1); await sleep(500);
await B.page.evaluate(async id => { cancelDoc(S.docs.find(x => x.id === id), 'اختبار'); commit(); await Cloud.flush(); }, s2); await sleep(800);
const rv = async id => (await db.query(`select count(*)::int n from records r where coll='journals' and data ? 'reversalOf' and data->>'reversalOf' in (select id from records where coll='journals' and data->>'refId'=$1 and data ? 'cost' and not data ? 'reversalOf')`, [id])).rows[0].n;
ok('الإلغاء يعكس قيد التكلفة مرة واحدة (بعد إعادة التحميل / في نفس الجلسة)', (await rv(s1)) === 1 && (await rv(s2)) === 1, (await rv(s1)) + '/' + (await rv(s2)));
ok('البائع: الإلغاء متزامن بدون رفض', (await B.page.textContent('#cloud-st')).includes('متزامن') && !B.errors.length, B.errors.join('|'));
await A.page.evaluate(() => Cloud.start(null)); await sleep(800);
const aB = await A.page.evaluate(() => { const b = checkBalanced(); return { tb: b.tbOk, bs: b.bsOk, stock: stockQty('it1'), cost: S.items.find(i => i.id === 'it1').cost }; });
ok('المالك بعد إعادة التحميل: الميزانية متوازنة والمخزون والتكلفة صحيحة', aB.tb && aB.bs && aB.stock === 10 && aB.cost === 40, JSON.stringify(aB));

// 9) واجهة: لقطة الحالة
await A.page.evaluate(() => { location.hash = '#/settings?tab=cloud'; }); await sleep(500);
await A.page.screenshot({ path: path.join(OUT, 'erp-cloud-settings.png') });
ok('لا أخطاء JavaScript', !A.errors.length && !B.errors.length, A.errors.concat(B.errors).slice(0, 3).join(' | '));
await browser.close(); srv.close(); await db.end(); await dbRT.end();
const f = results.filter(x => !x).length; console.log(`\n${results.length - f}/${results.length} نجح`); process.exit(f ? 1 : 0);
