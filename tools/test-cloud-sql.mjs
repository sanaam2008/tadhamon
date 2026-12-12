// اختبار قاعدة البيانات السحابية على PostgreSQL محلي (يحاكي auth في Supabase)
// المتطلبات: PostgreSQL 16 يعمل محلياً. يعيد إنشاء قاعدة tdtest من الصفر.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { Client } = require('pg');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = []; const ok = (n, p, i = '') => { results.push(p); console.log((p ? '✔' : '✖') + ' ' + n + (i ? ' — ' + i : '')); };

export function resetDb() {
  execSync(`su postgres -c "dropdb --if-exists tdtest; createdb tdtest"`);
  execSync(`su postgres -c "psql -q -v ON_ERROR_STOP=1 -d tdtest -f ${ROOT}/tools/sql/auth-stub.sql ${fs.readdirSync(ROOT + '/supabase/migrations').filter(f => f.endsWith('.sql')).sort().map(f => '-f ' + ROOT + '/supabase/migrations/' + f).join(' ')}"`, { stdio: 'pipe' });
}
export async function connect() { const c = new Client({ host: '127.0.0.1', user: 'postgres', password: 'pg', database: 'tdtest' }); await c.connect(); return c; }
/** تنفيذ كمستخدم (anon أو authenticated) داخل معاملة مثل PostgREST */
export async function as(c, uid, sql, params = []) {
  await c.query('begin');
  try {
    await c.query(`set local role ${uid ? 'authenticated' : 'anon'}`);
    await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid || '']);
    const r = await c.query(sql, params); await c.query('commit'); return r;
  } catch (e) { await c.query('rollback'); throw e; }
}
export async function signIn(c, username, password) {
  const r = await c.query(`select id from auth.users where email = $1 and encrypted_password = extensions.crypt($2, encrypted_password)`, [username.toLowerCase() + '@tadhamon1st.app', password]);
  if (!r.rows.length) throw new Error('Invalid login credentials'); return r.rows[0].id;
}

if (process.argv[1] && process.argv[1].endsWith('test-cloud-sql.mjs')) {
  resetDb(); const c = await connect();
  const tryErr = async f => { try { await f(); return ''; } catch (e) { return e.message; } };
  const B1 = 'b1', B2 = 'b2';
  const owner = { id: 'u-owner', name: 'المالك', role: 'owner', branches: [], active: true };
  ok('حالة السحابة قبل التهيئة', (await as(c, null, 'select cloud_status() s')).rows[0].s.initialized === false);
  ok('الزائر لا يقرأ السجلات', /permission denied/.test(await tryErr(() => as(c, null, 'select * from records'))));
  await c.query("insert into public.setup_code (hash) values (extensions.crypt('ABCD-1234', extensions.gen_salt('bf')))");
  ok('رمز التهيئة: بدونه أو برمز خطأ ما ينشأ المالك', /رمز التهيئة/.test(await tryErr(() => as(c, null, 'select bootstrap_owner($1,$2,$3)', ['owner', 'Owner#2026', owner]))) && /رمز التهيئة/.test(await tryErr(() => as(c, null, 'select bootstrap_owner($1,$2,$3,$4)', ['owner', 'Owner#2026', owner, 'WRONG']))));
  ok('الزائر ما يقدر يستدعي دوال الإدارة', /permission denied/.test(await tryErr(() => as(c, null, 'select admin_members()'))));
  await as(c, null, 'select bootstrap_owner($1,$2,$3,$4)', ['owner', 'Owner#2026', owner, 'ABCD-1234']);
  ok('الرمز ينحذف بعد إنشاء المالك', (await c.query('select count(*)::int n from public.setup_code')).rows[0].n === 0);
  ok('إنشاء المالك أول مرة', (await as(c, null, 'select cloud_status() s')).rows[0].s.initialized === true);
  ok('لا يمكن إنشاء مالك ثاني', /مهيأ مسبقاً/.test(await tryErr(() => as(c, null, 'select bootstrap_owner($1,$2,$3)', ['x2', 'Owner#2026x', { ...owner, id: 'u2' }]))));
  const uO = await signIn(c, 'owner', 'Owner#2026');
  ok('دخول المالك بكلمة المرور', !!uO);
  ok('كلمة مرور خاطئة مرفوضة', /Invalid/.test(await tryErr(() => signIn(c, 'owner', 'wrong-pass'))));
  const commit = (uid, rows) => as(c, uid, 'select commit_records($1::jsonb) r', [JSON.stringify(rows)]);
  // المالك يرفع بيانات أساسية: بائع مقيد بفرع، صنف، رول، حركة وارد
  const seller = { id: 'u-seller', name: 'بائع', role: 'seller', branches: [B1], active: true };
  await commit(uO, [{ coll: 'users', id: seller.id, data: seller }, { coll: 'items', id: 'i1', data: { id: 'i1', name: 'موكيت' } }, { coll: 'rolls', id: 'r1', data: { id: 'r1', no: 'R1001-001', itemId: 'i1', branch: B1 } },
    { coll: 'moves', id: 'm0', data: { id: 'm0', itemId: 'i1', branch: B1, rollId: 'r1', qty: 30 } }, { coll: 'meta', id: 'seq', data: { INV: 5 } }]);
  await as(c, uO, 'select admin_create_login($1,$2,$3)', ['seller1', 'Seller#2026', seller.id]);
  const uS = await signIn(c, 'seller1', 'Seller#2026');
  ok('المالك ينشئ حساب دخول لبائع', !!uS);
  ok('البائع يقرأ السجلات', (await as(c, uS, 'select count(*)::int n from records')).rows[0].n >= 5);
  ok('البائع لا يقدر ينشئ حسابات', /FORBIDDEN/.test(await tryErr(() => as(c, uS, 'select admin_create_login($1,$2,$3)', ['hack', 'Hack#20266', 'u-x']))));
  ok('البائع لا يكتب في فرع غير فرعه', /row-level security/.test(await tryErr(() => commit(uS, [{ coll: 'docs', id: 'd-x', data: { id: 'd-x', type: 'inv', no: 'INV-00099', branch: B2 } }]))));
  ok('البائع لا يرفع صلاحيته', /صلاحياتك/.test(await tryErr(() => commit(uS, [{ coll: 'users', id: seller.id, data: { ...seller, role: 'owner' } }]))));
  await commit(uS, [{ coll: 'users', id: seller.id, data: { ...seller, signature: 'data:image/png;base64,AAA' } }]);
  ok('البائع يحفظ توقيعه فقط', (await as(c, uS, `select data->>'signature' s from records where coll='users' and id=$1`, [seller.id])).rows[0].s.startsWith('data:'));
  ok('البائع لا يعدل الإعدادات', /row-level security/.test(await tryErr(() => commit(uS, [{ coll: 'meta', id: 'settings', data: { vat: 0 } }]))));
  // بيع من الرول
  await commit(uS, [{ coll: 'docs', id: 'd1', data: { id: 'd1', type: 'inv', no: 'INV-00006', branch: B1 } }, { coll: 'moves', id: 'm1', data: { id: 'm1', itemId: 'i1', branch: B1, refType: 'inv', refId: 'd1', rollId: 'r1', qty: -20 } }]);
  ok('بيع 20 م من رول 30 م', true);
  ok('منع بيع أكثر من المتبقي في الرول', /STOCK/.test(await tryErr(() => commit(uS, [{ coll: 'moves', id: 'm2', data: { id: 'm2', itemId: 'i1', branch: B1, refType: 'inv', refId: 'd1', rollId: 'r1', qty: -15 } }]))));
  ok('الرفض يلغي الدفعة كلها', (await as(c, uO, `select count(*)::int n from records where id='m2'`)).rows[0].n === 0);
  ok('منع تكرار رقم الفاتورة', /duplicate key/.test(await tryErr(() => commit(uS, [{ coll: 'docs', id: 'd2', data: { id: 'd2', type: 'inv', no: 'INV-00006', branch: B1 } }]))));
  ok('حركات المخزون لا تُعدّل', /IMMUTABLE/.test(await tryErr(() => commit(uO, [{ coll: 'moves', id: 'm1', data: { id: 'm1', itemId: 'i1', branch: B1, refType: 'inv', refId: 'd1', rollId: 'r1', qty: -1 } }]))));
  await commit(uS, [{ coll: 'meta', id: 'seq', data: { INV: 3, QT: 2 } }]);
  const seq = (await as(c, uO, `select data from records where coll='meta' and id='seq'`)).rows[0].data;
  ok('الترقيم لا يرجع للخلف (أخذ الأكبر)', seq.INV === 5 && seq.QT === 2, JSON.stringify(seq));
  // تزامن: عمليتان على نفس الرول بنفس اللحظة — وحدة فقط تنجح
  const c2 = await connect();
  const tx = async (cl, id, q) => { try { await cl.query('begin'); await cl.query('set local role authenticated'); await cl.query(`select set_config('request.jwt.claim.sub',$1,true)`, [uS]); await cl.query('select commit_records($1::jsonb)', [JSON.stringify([{ coll: 'moves', id, data: { id, itemId: 'i1', branch: B1, refType: 'inv', refId: 'd1', rollId: 'r1', qty: q } }])]); await new Promise(r => setTimeout(r, 150)); await cl.query('commit'); return 'ok'; } catch (e) { await cl.query('rollback'); return e.message; } };
  const [a, b] = await Promise.all([tx(c, 'm3', -8), tx(c2, 'm4', -8)]);
  ok('بيع متزامن لنفس الرول: واحد ينجح والثاني يُرفض', [a, b].filter(x => x === 'ok').length === 1 && [a, b].some(x => /STOCK/.test(x)), a + ' / ' + b);
  // العمولات وقراءة حسب الدور
  await commit(uO, [{ coll: 'users', id: seller.id, data: { ...seller, signature: 'data:image/png;base64,AAA', empId: 'e1' } },
    { coll: 'payruns', id: 'pr1', data: { id: 'pr1', month: '2026-11', lines: [{ empId: 'e2', net: 9000 }] } },
    { coll: 'commCycles', id: 'cc1', data: { id: 'cc1', status: 'draft', total: 300 } },
    { coll: 'commLines', id: 'l1', data: { id: 'l1', emp: 'e1', amount: 100, status: 'draft' } }, { coll: 'commLines', id: 'l2', data: { id: 'l2', emp: 'e2', amount: 200, status: 'draft' } },
    { coll: 'commPlans', id: 'p1', data: { id: 'p1', name: 'خطة', approvedAt: '2026-12-01', rules: [{ type: 'pct', rate: 1 }] } }]);
  const sees = async (coll) => (await as(c, uS, 'select id from records where coll = $1 order by id', [coll])).rows.map(r => r.id).join(',');
  ok('البائع يقرأ سطر عمولته فقط (مو عمولات غيره)', (await sees('commLines')) === 'l1', await sees('commLines'));
  ok('البائع ما يقرأ الدورات ولا المسيرات', (await sees('commCycles')) === '' && (await sees('payruns')) === '');
  ok('البائع يقرأ خطط العمولات', (await sees('commPlans')) === 'p1');
  ok('المالك يقرأ كل سطور العمولات', (await as(c, uO, "select count(*)::int n from records where coll = 'commLines'")).rows[0].n === 2);
  ok('البائع ما يكتب في العمولات', /row-level security/.test(await tryErr(() => commit(uS, [{ coll: 'commLines', id: 'l9', data: { id: 'l9', emp: 'e1', amount: 1e6 } }]))));
  await commit(uO, [{ coll: 'commLines', id: 'l1', data: { id: 'l1', emp: 'e1', amount: 100, status: 'approved' } }]);
  ok('العمولة المعتمدة ما تتعدّل ولا تنحذف', /IMMUTABLE/.test(await tryErr(() => commit(uO, [{ coll: 'commLines', id: 'l1', data: { id: 'l1', emp: 'e1', amount: 999, status: 'approved' } }]))) && /IMMUTABLE/.test(await tryErr(() => commit(uO, [{ coll: 'commLines', id: 'l1', data: { id: 'l1', emp: 'e1', amount: 100, status: 'approved', _deleted: true } }]))));
  ok('الخطة المعتمدة ما تتغير قواعدها (الإيقاف مسموح)', /IMMUTABLE/.test(await tryErr(() => commit(uO, [{ coll: 'commPlans', id: 'p1', data: { id: 'p1', name: 'خطة', approvedAt: '2026-12-01', rules: [{ type: 'pct', rate: 5 }] } }]))) && !(await tryErr(() => commit(uO, [{ coll: 'commPlans', id: 'p1', data: { id: 'p1', name: 'خطة', approvedAt: '2026-12-01', rules: [{ type: 'pct', rate: 1 }], status: 'stopped', to: '2026-12-31' } }]))));
  await commit(uO, [{ coll: 'commPays', id: 'cp1', data: { id: 'cp1', emp: 'e1', amount: 50, status: 'paid' } }]);
  ok('سجل صرف العمولة ما ينحذف', /IMMUTABLE/.test(await tryErr(() => commit(uO, [{ coll: 'commPays', id: 'cp1', data: { id: 'cp1', emp: 'e1', amount: 50, status: 'paid', _deleted: true } }]))));
  // فصل الرواتب
  await commit(uO, [{ coll: 'employees', id: 'e1', data: { id: 'e1', name: 'بائع', branch: B1, salary: 5000, housing: 1250, iban: 'SA00TEST' } }]);
  const emp1 = (await as(c, uO, "select data from records where coll = 'employees' and id = 'e1'")).rows[0].data, pay1 = (await as(c, uO, "select data from records where coll = 'empPay' and id = 'e1'")).rows[0];
  ok('الراتب ينتقل تلقائياً من ملف الموظف لسجل محمي', emp1.salary === undefined && emp1.iban === undefined && pay1 && pay1.data.salary === 5000 && pay1.data.iban === 'SA00TEST', JSON.stringify({ emp1, pay: pay1 && pay1.data }));
  ok('البائع يشوف ملف الموظف بدون راتب، وما يقرأ سجل الرواتب', (await sees('employees')) === 'e1' && (await sees('empPay')) === '');
  ok('البائع ما يقدر يكتب راتب', /row-level security|FORBIDDEN/.test(await tryErr(() => commit(uS, [{ coll: 'empPay', id: 'e1', data: { id: 'e1', salary: 99999 } }]))) && /FORBIDDEN|row-level/.test(await tryErr(() => commit(uS, [{ coll: 'employees', id: 'e9', data: { id: 'e9', name: 'x', branch: B1, salary: 1 } }]))));
  await commit(uO, [{ coll: 'targets', id: 't1', data: { id: 't1', metric: 'sales', value: 1000 } }]);
  await commit(uO, [{ coll: 'targets', id: 't3', data: { id: 't3', scope: 'emp', emp: 'e1', value: 500 } }, { coll: 'targets', id: 't4', data: { id: 't4', scope: 'emp', emp: 'e2', value: 700 } }]);
  ok('الأهداف: البائع يقرأ هدفه وأهداف الفريق فقط (مو أهداف زملائه) وما يكتبها', (await sees('targets')) === 't1,t3' && /row-level security/.test(await tryErr(() => commit(uS, [{ coll: 'targets', id: 't2', data: { id: 't2' } }]))));
  await commit(uO, [{ coll: 'clearance', id: 'cl1', data: { id: 'cl1', name: 'تصفية', target: 'items', items: ['i1'], disc: 30 } }]);
  ok('التصفية: المالك يحددها والبائع ما يقدر', /row-level security/.test(await tryErr(() => commit(uS, [{ coll: 'clearance', id: 'cl2', data: { id: 'cl2', disc: 90 } }]))) && (await as(c, uS, `select count(*)::int n from records where coll='clearance'`)).rows[0].n === 1);
  // ===== التحصين =====
  const inv = { id: 'dh1', type: 'inv', no: 'INV-00050', branch: B1, date: '2026-12-01', status: 'posted', lines: [{ itemId: 'i1', qty: 1, price: 100 }], total: 115, seller: seller.id };
  await commit(uS, [{ coll: 'docs', id: 'dh1', data: inv }]);
  ok('المستند المرحّل: البائع ما يغير السعر أو السطور', /IMMUTABLE/.test(await tryErr(() => commit(uS, [{ coll: 'docs', id: 'dh1', data: { ...inv, lines: [{ itemId: 'i1', qty: 1, price: 1 }], total: 1.15 } }]))));
  ok('المستند المرحّل ما ينحذف', /IMMUTABLE/.test(await tryErr(() => commit(uO, [{ coll: 'docs', id: 'dh1', data: { ...inv, _deleted: true } }]))));
  ok('ملاحظة على المستند المرحّل مسموحة', !(await tryErr(() => commit(uS, [{ coll: 'docs', id: 'dh1', data: { ...inv, note: 'اتصل بالعميل' } }]))));
  ok('البائع ما يلغي بدون موافقة مدير', /موافقة|IMMUTABLE|APPROVAL/.test(await tryErr(() => commit(uS, [{ coll: 'docs', id: 'dh1', data: { ...inv, status: 'cancelled' } }]))));
  ok('ما يقدر يزوّر موافقة', /row-level security/.test(await tryErr(() => commit(uS, [{ coll: 'approvals', id: 'ap-x', data: { id: 'ap-x', perm: 'doc_cancel', forId: seller.id, at: new Date().toISOString() } }]))));
  // رقم المدير السري في الخادم
  const salt = 'abc123', pinHash = (await c.query(`select encode(extensions.digest(convert_to($1,'UTF8'),'sha256'),'hex') h`, [salt + ':2580:tadhamon'])).rows[0].h;
  await commit(uO, [{ coll: 'users', id: owner.id, data: { ...owner, pinHash, salt } }]);
  const ownerRow = (await as(c, uO, `select data from records where coll='users' and id=$1`, [owner.id])).rows[0].data;
  ok('الرقم السري ما يُخزن مع المستخدم', !ownerRow.pinHash && !ownerRow.salt, JSON.stringify(ownerRow));
  ok('البائع ما يقرأ أرقام غيره السرية', (await sees('userPins')) === '' );
  ok('المالك يقرأ رقمه', (await as(c, uO, `select count(*)::int n from records where coll='userPins' and id=$1`, [owner.id])).rows[0].n === 1);
  const bad = (await as(c, uS, 'select grant_approval($1,$2,$3,$4,$5) r', [owner.id, '0000', 'إلغاء', 'doc_cancel', 'dh1'])).rows[0].r;
  ok('رقم خاطئ يُرفض ويُحسب', bad.ok === false);
  const good = (await as(c, uS, 'select grant_approval($1,$2,$3,$4,$5) r', [owner.id, '٢٥٨٠', 'إلغاء', 'doc_cancel', 'dh1'])).rows[0].r;
  ok('رقم صحيح (أرقام عربية) يعطي موافقة', good.ok === true && !!good.id, JSON.stringify(good));
  ok('الإلغاء بموافقة الخادم ينجح', !(await tryErr(() => commit(uS, [{ coll: 'docs', id: 'dh1', data: { ...inv, status: 'cancelled', cancelApproval: good.id } }]))));
  ok('الملغى نهائي', /IMMUTABLE/.test(await tryErr(() => commit(uO, [{ coll: 'docs', id: 'dh1', data: { ...inv, status: 'posted' } }]))));
  for (let i = 0; i < 5; i++) await as(c, uS, 'select grant_approval($1,$2,$3) r', [owner.id, '1111', 'x']);
  const locked = (await as(c, uS, 'select grant_approval($1,$2,$3) r', [owner.id, '2580', 'x'])).rows[0].r;
  ok('قفل بعد المحاولات الخاطئة', locked.ok === false && /مقفل|قفل/.test(locked.msg || ''), JSON.stringify(locked));
  // القيود والسجل
  ok('قيد غير متوازن مرفوض', /UNBALANCED|متوازن/.test(await tryErr(() => commit(uO, [{ coll: 'journals', id: 'j-bad', data: { id: 'j-bad', branch: B1, lines: [{ acc: '1100', dr: 100, cr: 0 }, { acc: '4100', dr: 0, cr: 90 }] } }]))));
  ok('البائع ما يسجل قيد يدوي', /FORBIDDEN|صلاحية|row-level/.test(await tryErr(() => commit(uS, [{ coll: 'journals', id: 'j-m', data: { id: 'j-m', branch: B1, refType: 'mj', lines: [{ acc: '1100', dr: 50, cr: 0 }, { acc: '4100', dr: 0, cr: 50 }] } }]))));
  ok('قيد البيع المتوازن مقبول', !(await tryErr(() => commit(uS, [{ coll: 'journals', id: 'j-ok', data: { id: 'j-ok', branch: B1, refType: 'inv', refId: 'dh1', lines: [{ acc: '1100', dr: 115, cr: 0 }, { acc: '4100', dr: 0, cr: 115 }] } }]))));
  await commit(uS, [{ coll: 'log', id: 'lg1', data: { id: 'lg1', action: 'بيع', userId: 'u-owner', user: 'المالك' } }]);
  const lg = (await as(c, uO, `select data from records where coll='log' and id='lg1'`)).rows[0].data;
  ok('السجل يُختم بالمستخدم الحقيقي ووقت الخادم', lg.userId === seller.id && !!lg.srvAt, JSON.stringify(lg));
  ok('السجل ما يتعدّل', /IMMUTABLE/.test(await tryErr(() => commit(uO, [{ coll: 'log', id: 'lg1', data: { ...lg, action: 'غير' } }]))));
  ok('البائع ما يعدل سعر الصنف', /FORBIDDEN|صلاحية/.test(await tryErr(() => commit(uS, [{ coll: 'items', id: 'i1', data: { id: 'i1', name: 'موكيت', price: 1 } }]))));
  await commit(uO, [{ coll: 'customers', id: 'c5', data: { id: 'c5', name: 'عميل', limit: 1000 } }]);
  ok('البائع ما يرفع حد الائتمان', /FORBIDDEN|صلاحية/.test(await tryErr(() => commit(uS, [{ coll: 'customers', id: 'c5', data: { id: 'c5', name: 'عميل', limit: 99999 } }]))));
  ok('البائع ما ينقل سجل فرع ثاني لفرعه', await (async () => { await commit(uO, [{ coll: 'customers', id: 'c6', data: { id: 'c6', name: 'ب2', branch: B2 } }]); await tryErr(() => commit(uS, [{ coll: 'customers', id: 'c6', data: { id: 'c6', name: 'ب2', branch: B1 } }])); return (await as(c, uO, `select data->>'branch' b from records where id='c6'`)).rows[0].b === B2; })());
  await commit(uS, [{ coll: 'customers', id: 'cv1', data: { id: 'cv1', name: 'عميل أ', branch: B1, phone: '1' } }]);
  await commit(uO, [{ coll: 'customers', id: 'cv1', data: { id: 'cv1', name: 'عميل أ', branch: B1, phone: '2' } }]);
  const vs = (await as(c, uO, `select data from records where coll='versions' and data->>'recId'='cv1'`)).rows;
  ok('تعديل مستخدم آخر يحفظ النسخة السابقة', vs.length === 1 && vs[0].data.data.phone === '1', JSON.stringify(vs.map(v => v.data.data)));
  ok('البائع ما يقرأ النسخ', (await sees('versions')) === '');
  await commit(uO, [{ coll: 'customers', id: 'cv2', data: { id: 'cv2', name: 'محذوف', _deleted: true } }]);
  await c.query('alter table records disable trigger user'); await c.query(`update records set updated_at = now() - interval '60 days' where id = 'cv2'`); await c.query('alter table records enable trigger user');
  ok('البائع ما يؤرشف', /FORBIDDEN/.test(await tryErr(() => as(c, uS, 'select admin_archive_deleted(30)'))));
  const arch = (await as(c, uO, 'select admin_archive_deleted(30) n')).rows[0].n;
  ok('أرشفة المحذوفات القديمة للنسخة الاحتياطية', arch === 1 && (await c.query(`select count(*)::int n from backup.records_archive where id='cv2'`)).rows[0].n === 1 && (await c.query(`select count(*)::int n from records where id='cv2'`)).rows[0].n === 0);
  // تدقيق 2: الموارد البشرية تقرأ قيود الرواتب فقط
  const hrU = { id: 'u-hr', name: 'موارد', role: 'hr', branches: [], active: true };
  await commit(uO, [{ coll: 'users', id: hrU.id, data: hrU }]);
  await as(c, uO, 'select admin_create_login($1,$2,$3)', ['hr1', 'HrUser#2026', hrU.id]);
  const uH = await signIn(c, 'hr1', 'HrUser#2026');
  ok('الموارد البشرية ترحّل قيد الرواتب', !(await tryErr(() => commit(uH, [{ coll: 'journals', id: 'j-pay', data: { id: 'j-pay', refType: 'pay', lines: [{ acc: '6100', dr: 500, cr: 0 }, { acc: '2100', dr: 0, cr: 500 }] } }]))));
  const hrJ = (await as(c, uH, `select string_agg(id, ',' order by id) s from records where coll='journals'`)).rows[0].s || '';
  ok('الموارد البشرية ما تقرأ قيود المبيعات والتكلفة', hrJ === 'j-pay', hrJ);
  ok('البائع ما يأخذ لقطة احتياطية', /صلاحية/.test(await tryErr(() => as(c, uS, 'select admin_snapshot(7)'))));
  const snap = (await as(c, uO, 'select admin_snapshot(7) r')).rows[0].r;
  const liveSum = (await c.query(`select md5(string_agg(coll || ':' || id || ':' || md5(data::text), ',' order by coll, id)) s from records`)).rows[0].s;
  ok('اللقطة الاحتياطية اليومية مطابقة للبيانات (checksum)', snap.rows > 0 && snap.checksum === liveSum, snap.rows + ' صف');
  ok('اللقطات غير مقروءة من الواجهة', /permission denied/.test(await tryErr(() => as(c, uO, 'select count(*) from backup.snapshots'))));
  ok('البائع ما يضيف حركة مخزون بلا مستند', /مستنداً مرجعياً/.test(await tryErr(() => commit(uS, [{ coll: 'moves', id: 'm-x', data: { id: 'm-x', itemId: 'i1', branch: B1, qty: 50 } }]))));
  ok('حركة المخزون المرتبطة بمستند تمر', !(await tryErr(() => commit(uS, [{ coll: 'moves', id: 'm-y', data: { id: 'm-y', itemId: 'i1', branch: B1, qty: -1, refType: 'inv', refId: 'dh1' } }]))));
  // ===== خزنة التكاليف: الترحيل في الخادم وإغلاق قراءة التكلفة =====
  {
    const sk = { id: 'u-store', name: 'أمين', role: 'storekeeper', branches: [], active: true };
    await commit(uO, [{ coll: 'users', id: sk.id, data: sk }, { coll: 'users', id: seller.id, data: { ...seller, xperms: { doc_cancel: true } } },
      { coll: 'items', id: 'iv', data: { id: 'iv', name: 'سجاد خزنة', price: 50, cost: 0 } }]);
    await as(c, uO, 'select admin_create_login($1,$2,$3)', ['store1', 'Store#20266', sk.id]);
    const uK = await signIn(c, 'store1', 'Store#20266');
    const vault = async k => (await c.query(`select data from records where coll='costs' and id=$1`, [k])).rows[0]?.data || {};
    const row = async (coll, id) => (await c.query(`select data from records where coll=$1 and id=$2`, [coll, id])).rows[0]?.data;
    const grn = (n, q, p) => [
      { coll: 'docs', id: 'g' + n, data: { id: 'g' + n, type: 'grn', no: 'GRN-' + n, branch: B1, status: 'posted', lines: [{ itemId: 'iv', qty: q, price: p }] } },
      { coll: 'moves', id: 'gm' + n, data: { id: 'gm' + n, itemId: 'iv', branch: B1, qty: q, refType: 'grn', refId: 'g' + n, li: 0, pc: p } },
      { coll: 'journals', id: 'jg' + n, data: { id: 'jg' + n, refType: 'grn', refId: 'g' + n, branch: B1, memo: 'استلام', lines: [{ acc: '1140', s: 'dr', mv: ['gm' + n], dr: 0, cr: 0 }, { acc: '2150', dr: 0, cr: q * p }] } }];
    await commit(uK, grn(1, 10, 20)); await commit(uK, grn(2, 10, 30));
    ok('الاستلام من أمين المستودع: الخادم يحسب المتوسط المرجح', (await vault('items:iv')).cost === 25 && (await vault('items:iv')).lastCost === 30, JSON.stringify(await vault('items:iv')));
    const jg = await row('journals', 'jg1');
    ok('قيد الاستلام يُعبأ من الحركات ويوسم تكلفة', jg && jg.cost === true && jg.lines.length === 2 && jg.lines[0].dr === 200 && !jg.lines[0].mv, JSON.stringify(jg && jg.lines));
    ok('الحركة العامة بدون تكلفة ولا سعر شراء', !('pc' in (await row('moves', 'gm1'))) && !('cost' in (await row('moves', 'gm1'))) && (await vault('moves:gm1')).cost === 20);
    ok('أمين المستودع لا يقرأ قيد الاستلام ولا الخزنة', (await as(c, uK, `select count(*)::int n from records where coll in ('costs') or (coll='journals' and id like 'jg%')`)).rows[0].n === 0);
    // بيع من بائع لا يرى التكلفة
    const sale = [
      { coll: 'docs', id: 's1', data: { id: 's1', type: 'inv', no: 'INV-701', branch: B1, status: 'posted', jeIds: ['js1'], lines: [{ itemId: 'iv', qty: 4, price: 50 }] } },
      { coll: 'moves', id: 'sm1', data: { id: 'sm1', itemId: 'iv', branch: B1, qty: -4, refType: 'inv', refId: 's1', li: 0 } },
      { coll: 'journals', id: 'js1', data: { id: 'js1', refType: 'inv', refId: 's1', branch: B1, memo: 'تكلفة مبيعات INV-701', lines: [{ acc: '5100', s: 'dr', mv: ['sm1'], dr: 0, cr: 0 }, { acc: '1140', s: 'cr', mv: ['sm1'], dr: 0, cr: 0 }] } }];
    ok('البائع يرحّل بيعاً بدون تكلفة', !(await tryErr(() => commit(uS, sale))));
    const js = await row('journals', 'js1');
    ok('الخادم يعبئ قيد تكلفة المبيعات بالمتوسط', js && js.cost === true && js.lines[0].dr === 100 && js.lines[1].cr === 100, JSON.stringify(js && js.lines));
    ok('تكلفة سطر البيع في الخزنة لا في المستند', (await vault('docs:s1')).lc['0'] === 25 && !('cost' in (await row('docs', 's1')).lines[0]));
    const sv = (await as(c, uS, `select count(*) filter (where coll='costs')::int c, count(*) filter (where coll='journals' and data ? 'cost')::int j, count(*) filter (where coll='docs' and data->>'type'='grn')::int g,
      count(*) filter (where coll='items' and data ? 'cost')::int i, count(*) filter (where coll='moves' and (data ? 'cost' or data ? 'pc'))::int m from records`)).rows[0];
    ok('البائع لا يقرأ أي تكلفة (خزنة/قيود تكلفة/استلام/صنف/حركة)', sv.c + sv.j + sv.g + sv.i + sv.m === 0, JSON.stringify(sv));
    ok('البائع لا يكتب في الخزنة', /row-level security/.test(await tryErr(() => commit(uS, [{ coll: 'costs', id: 'items:iv', data: { id: 'items:iv', cost: 1 } }]))));
    const below = async u => (await as(c, uS, 'select cost_below($1::jsonb) r', [JSON.stringify([{ itemId: 'iv', unit: u }])])).rows[0].r;
    ok('فحص البيع تحت التكلفة يرجع الصنف فقط بدون رقم', JSON.stringify(await below(24)) === '["iv"]' && JSON.stringify(await below(26)) === '[]');
    // مرتجع بتكلفة البيع الأصلي ثم إلغاء البيع
    await commit(uS, [{ coll: 'docs', id: 'r1', data: { id: 'r1', type: 'sret', no: 'SR-1', branch: B1, status: 'posted', srcId: 's1', lines: [{ itemId: 'iv', qty: 1, price: 50, src: { id: 's1', i: 0 } }] } },
      { coll: 'moves', id: 'rm1', data: { id: 'rm1', itemId: 'iv', branch: B1, qty: 1, refType: 'sret', refId: 'r1', li: 0, src: { id: 's1', i: 0 } } }]);
    ok('المرتجع يدخل بتكلفة البيع الأصلي', (await vault('moves:rm1')).cost === 25);
    ok('البائع يلغي البيع: الخادم يعكس قيد التكلفة', !(await tryErr(() => commit(uS, [
      { coll: 'docs', id: 's1', data: { ...sale[0].data, status: 'cancelled', cancelReason: 'تجربة' } },
      { coll: 'moves', id: 'sv1', data: { id: 'sv1', itemId: 'iv', branch: B1, qty: 4, refType: 'inv', refId: 's1', rev: 'sm1', note: 'إلغاء' } },
      { coll: 'journals', id: 'js1', data: { ...sale[2].data, reversedBy: 'jr1' } },
      { coll: 'journals', id: 'jr1', data: { id: 'jr1', refType: 'inv', refId: 's1', branch: B1, reversalOf: 'js1', memo: 'إلغاء', lines: [{ acc: '5100', s: 'dr', mv: ['sm1'], dr: 0, cr: 0 }, { acc: '1140', s: 'cr', mv: ['sm1'], dr: 0, cr: 0 }] } }]))));
    const revs = (await c.query(`select data from records where coll='journals' and data->>'reversalOf'='js1'`)).rows.map(r => r.data);
    ok('عكس واحد فقط بمبالغ القيد الأصلي', revs.length === 1 && revs[0].lines[0].cr === 100 && revs[0].lines[1].dr === 100 && (await row('journals', 'js1')).reversedBy === revs[0].id, JSON.stringify(revs.map(r => r.lines)));
    ok('حركة الإلغاء بتكلفة الحركة الأصلية', (await vault('moves:sv1')).cost === 25);
    // تحويل بين الفروع: الاستلام بتكلفة الإرسال
    await commit(uK, [{ coll: 'docs', id: 't1', data: { id: 't1', type: 'trf', no: 'TRF-1', branch: B1, toBranch: B2, status: 'sent', lines: [{ itemId: 'iv', qty: 2 }] } },
      { coll: 'moves', id: 'tm1', data: { id: 'tm1', itemId: 'iv', branch: B1, qty: -2, refType: 'trf', refId: 't1', li: 0 } },
      { coll: 'journals', id: 'jt1', data: { id: 'jt1', refType: 'trf', refId: 't1', branch: B1, memo: 'إرسال', lines: [{ acc: '1190', rest: 1, branch: B2, dr: 0, cr: 0 }, { acc: '1140', s: 'cr', mv: ['tm1'], dr: 0, cr: 0 }] } }]);
    await commit(uO, [{ coll: 'items', id: 'iv', data: { id: 'iv', name: 'سجاد خزنة', price: 50, cost: 40 } }]);   // تغيّر المتوسط بين الإرسال والاستلام
    await commit(uK, [{ coll: 'moves', id: 'tm2', data: { id: 'tm2', itemId: 'iv', branch: B2, qty: 2, refType: 'trf', refId: 't1', li: 0 } }]);
    const jt = await row('journals', 'jt1');
    ok('التحويل: الاستلام بتكلفة الإرسال وقيد الطريق متوازن', (await vault('moves:tm2')).cost === 25 && jt.lines[0].dr === 50 && jt.lines[1].cr === 50, JSON.stringify(jt.lines));
    ok('المالك يعدّل التكلفة: تُحفظ في الخزنة وتُحذف من السجل العام', (await vault('items:iv')).cost === 40 && !('cost' in (await row('items', 'iv'))));
    ok('المالك يقرأ الخزنة وقيود التكلفة', (await as(c, uO, `select count(*)::int n from records where coll='costs' or (coll='journals' and data ? 'cost')`)).rows[0].n >= 8);
    const bal = (await c.query(`select round(sum((l->>'dr')::numeric) - sum((l->>'cr')::numeric), 2)::float d from records r, jsonb_array_elements(r.data->'lines') l where r.coll='journals'`)).rows[0].d;
    ok('كل القيود متوازنة بعد الترحيل في الخادم', bal === 0, String(bal));
    // نقل بيانات قديمة فيها تكلفة إلى الخزنة
    await c.query('alter table records disable trigger user');
    await c.query(`insert into records (coll,id,data) values ('items','old1','{"id":"old1","cost":12.5,"lastCost":13}'), ('moves','oldm','{"id":"oldm","itemId":"old1","qty":3,"cost":12.5,"refType":"ob","refId":"ob1"}'),
      ('docs','ob1','{"id":"ob1","type":"ob","lines":[{"itemId":"old1","qty":3,"cost":12.5}]}'), ('journals','ojc','{"id":"ojc","refType":"dn","lines":[]}')`);
    await c.query('alter table records enable trigger user');
    const mig = fs.readFileSync(ROOT + '/supabase/migrations/20261213000000_tadhamon_costvault.sql', 'utf8'); await c.query(mig.slice(mig.lastIndexOf('do $$ begin')));
    ok('ترحيل البيانات القديمة: التكلفة تنتقل للخزنة', (await vault('items:old1')).cost === 12.5 && (await vault('moves:oldm')).cost === 12.5 && (await vault('docs:ob1')).lc['0'] === 12.5
      && !('cost' in (await row('items', 'old1'))) && !('cost' in (await row('moves', 'oldm'))) && !('cost' in (await row('docs', 'ob1')).lines[0]) && (await row('journals', 'ojc')).cost === true);
  }
  ok('إيقاف الحساب يمنع الوصول', await (async () => { await as(c, uO, 'select admin_set_active($1,false)', [seller.id]); return /NOT_MEMBER/.test(await tryErr(() => commit(uS, [{ coll: 'customers', id: 'c1', data: { id: 'c1' } }]))); })());
  ok('لا حذف للسجلات', /permission denied/.test(await tryErr(() => as(c, uO, `delete from records where id='d1'`))));
  await c.end(); await c2.end();
  const f = results.filter(x => !x).length; console.log(`\n${results.length - f}/${results.length} نجح`); process.exit(f ? 1 : 0);
}
