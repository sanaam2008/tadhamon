// اختبارات إعادة تقسيم الأوصال: التطابق، الرفض، الحركات، التكلفة، القيود، الاستثناءات، الصلاحيات، التتبّع، الواجهة والجوال
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'dist/erp'), OUT = process.argv[2] || path.join(ROOT, 'test-output'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(DIR, p); if (!f.startsWith(DIR) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/`;
const results = []; const ok = (name, pass, info = '') => { results.push({ name, pass, info }); console.log((pass ? '✔' : '✖') + ' ' + name + (info ? ' — ' + info : '')); };
const b = await chromium.launch();
const login = async (ctx, idx = 0) => {
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('t-test-init')) { localStorage.setItem('t-cloud-off', '1'); sessionStorage.setItem('t-test-init', '1'); } } catch (e) { } });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(URL0); await p.click('#l-demo'); await p.waitForSelector('#l-go', { timeout: 30000 });
  await p.selectOption('#l-user', { index: idx }); await p.fill('#l-pin', '1234'); await p.click('#l-go'); await p.waitForSelector('#page-title'); return { p, errs };
};
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
const { p, errs } = await login(ctx);

// تجهيز: 3 رولات لصنف 1002 في الفرع الأول بفاتورة مورد
const sc = await p.evaluate(() => {
  const br = S.branches[0].id, it = S.items.find(i => i.code === '1002'), sp = S.suppliers[0];
  const d = { id: uid(), type: 'bill', status: 'draft', date: today(), branch: br, partner: sp.id, dueDate: addDays(today(), 10), lines: [{ itemId: it.id, qty: 35, price: 40, rolls: '20,10,5' }] };
  S.docs.push(d); postDoc(d); commit();
  const rs = S.rolls.filter(r => r.itemId === it.id && r.branch === br && d.lines[0] && S.moves.some(m => m.refId === d.id && m.rollId === r.id));
  return { br, it: it.id, rolls: rs.map(r => r.id), lens: rs.map(r => rollRemaining(r.id)) };
});
ok('تجهيز 3 رولات (20، 10، 5)', sc.rolls.length === 3 && sc.lens.join() === '20,10,5', sc.lens.join());

const base = await p.evaluate(sc => ({ q: stockQty(sc.it, sc.br), v: S.moves.filter(m => m.itemId === sc.it && m.branch === sc.br).reduce((a, m) => a + mval(m), 0), j: S.journals.length, nRolls: S.rolls.length }), sc);

// قراءة القطع
const parse = await p.evaluate(() => { const a = rsplitParse('10, 6، 5 4\n10'), b = rsplitParse('١٠×٢ 2.5'); let e = ''; try { rsplitParse('10, abc'); } catch (x) { e = x.message; } return { a, b, e }; });
ok('قراءة القطع: فواصل متعددة، أرقام عربية، تكرار ×', parse.a.join() === '10,6,5,4,10' && parse.b.join() === '10,10,2.5' && /غير مفهومة/.test(parse.e), JSON.stringify(parse));

// رفض عند عدم التطابق
const rej = await p.evaluate(sc => { try { rsplitApply({ branch: sc.br, itemId: sc.it, rollIds: sc.rolls, pieces: [10, 10, 10, 4] }); return ''; } catch (e) { return e.message; } }, sc);
ok('يرفض إذا المجموع غير متطابق ويوجّه للجرد', /غير متطابق/.test(rej) && /الجرد/.test(rej), rej);
const after0 = await p.evaluate(() => ({ n: S.rolls.length, ops: (S.rollSplits || []).length }));
ok('الرفض لا يغيّر شيئاً', after0.n === base.nRolls && after0.ops === 0);

// تنفيذ صحيح 35 = 10+6+5+4+10
const res = await p.evaluate(sc => { const r = rsplitApply({ branch: sc.br, itemId: sc.it, rollIds: sc.rolls, pieces: [10, 6, 5, 4, 10], note: 'مراجعة' }); return { no: r.no, news: r.news.map(x => ({ id: x.id, no: x.no, len: rollRemaining(x.id), lot: x.lot, from: x.splitFrom, op: x.splitOp, piece: !!x.piece })), olds: sc.rolls.map(id => rollRemaining(id)) }; }, sc);
ok('ينشئ 5 رولات بالأطوال الفعلية', res.news.map(x => x.len).join() === '10,6,5,4,10', res.news.map(x => x.len).join());
ok('يصفّر الرولات القديمة', res.olds.every(x => Math.abs(x) < 0.0001), res.olds.join());
ok('كل رول جديد يحمل مصدره ورقم العملية', res.news.every(x => x.op === res.no && x.from.length === 3) && /^RS-/.test(res.no), res.no);
ok('بدون تصنيف آلي: القطعة 4 م تبقى رولاً عادياً', res.news.every(x => !x.piece));
const post = await p.evaluate(([sc, base]) => ({ q: stockQty(sc.it, sc.br), v: S.moves.filter(m => m.itemId === sc.it && m.branch === sc.br).reduce((a, m) => a + mval(m), 0), j: S.journals.length, rs: S.moves.filter(m => m.refType === 'rsplit').length, op: (S.rollSplits || [])[0], log: S.log.some(l => /إعادة تقسيم/.test(l.action || l.a || JSON.stringify(l))) }), [sc, base]);
ok('رصيد الصنف لم يتغير', Math.abs(post.q - base.q) < 0.0001, post.q + ' / ' + base.q);
ok('قيمة المخزون لم تتغير', Math.abs(post.v - base.v) < 0.01, post.v + ' / ' + base.v);
ok('لا قيد محاسبي', post.j === base.j);
ok('حركات خروج ودخول (3 + 5)', post.rs === 8, String(post.rs));
ok('سجل العملية محفوظ ومسجّل في سجل النشاط', post.op && post.op.from.length === 3 && post.op.to.length === 5 && post.log);

// الاستثناءات: محجوز، تالف، في مستند غير مرحّل
const busy = await p.evaluate(([sc, news]) => {
  const a = roll(news[0].id), b2 = roll(news[1].id), c = roll(news[2].id), cu = S.customers.find(x => !x.cash) || S.customers[0];
  reserveRoll(a, { partner: cu.id, until: addDays(today(), 3) }); b2.damaged = true;
  S.docs.push({ id: uid(), type: 'inv', no: 'INV-T', status: 'draft', date: today(), branch: sc.br, partner: cu.id, lines: [{ itemId: sc.it, qty: 1, price: 100, rollId: c.id }] });
  const bz = rsplitBusy(); const tryIt = id => { try { rsplitApply({ branch: sc.br, itemId: sc.it, rollIds: [id], pieces: [rollRemaining(id)] }); return ''; } catch (e) { return e.message; } };
  return { a: bz[a.id], b: bz[b2.id], c: bz[c.id], ta: tryIt(a.id), tb: tryIt(b2.id), tc: tryIt(c.id) };
}, [sc, res.news]);
ok('يستثني المحجوز والتالف والمرتبط بمستند غير مرحّل', /محجوز/.test(busy.a) && /تالف/.test(busy.b) && /غير مكتمل/.test(busy.c) && busy.ta && busy.tb && busy.tc, JSON.stringify(busy));

// الصلاحيات
const perm = await p.evaluate(sc => { const U = me(), r0 = U.role, o = {}; for (const r of ['seller', 'cashier', 'accountant', 'storekeeper', 'branch_manager']) { U.role = r; o[r] = canX('roll_split'); } U.role = 'seller'; try { rsplitApply({ branch: sc.br, itemId: sc.it, rollIds: [], pieces: [1] }); o.err = ''; } catch (e) { o.err = e.message; } U.role = r0; return o; }, sc);
ok('الصلاحية: أمين المستودع ومدير الفرع نعم، البائع والكاشير والمحاسب لا', perm.storekeeper && perm.branch_manager && !perm.seller && !perm.cashier && !perm.accountant && /صلاحية/.test(perm.err), JSON.stringify(perm));

// لا يظهر في سجل الخروج، ويظهر في التتبّع والسجل
const rep = await p.evaluate(([sc, res]) => { const ex = exitRows().some(x => x.m.refType === 'rsplit'); const tr = (REPORTS.find(r => r.id === 'i-roll-trace') || {}).run({ text: res.news[3].no }); const lg = (REPORTS.find(r => r.id === 'i-rsplit') || {}).run({ from: '2000-01-01', to: today(), b: '' }); return { ex, tr: tr && tr.rows.map(r => r.roll + ':' + r.t), lg: lg && lg.rows.length }; }, [sc, res]);
ok('إعادة التقسيم لا تظهر كخروج في سجل الخروج', rep.ex === false);
ok('تتبّع الرول الجديد يوصل للرولات الأصلية', rep.tr && rep.tr.some(x => /إعادة تقسيم/.test(x)) && new Set(rep.tr.map(x => x.split(':')[0])).size >= 4, JSON.stringify(rep.tr && rep.tr.slice(0, 4)));
ok('تقرير سجل إعادة التقسيم', rep.lg === 1, String(rep.lg));

// الواجهة
await p.evaluate(() => { location.hash = '#/rolls'; }); await p.waitForTimeout(500);
await p.click('#rl-rs'); await p.waitForSelector('#rs-p');
await p.selectOption('#rs-i', sc.it); await p.waitForTimeout(200);
const ui = await p.evaluate(() => ({ n: $$('.rs-r').length, dis: $$('.rs-r:disabled').length }));
const free = await p.$$('.rs-r:not(:disabled)'); for (const c of free.slice(0, 2)) await c.check();
const sel = await p.evaluate(() => $$('.rs-r:checked').map(c => rollRemaining(c.dataset.id)));
await p.fill('#rs-p', '1'); await p.waitForTimeout(150);
const bad = await p.evaluate(() => $('#rs-sum').innerText);
await p.fill('#rs-p', sel.join(' ')); await p.waitForTimeout(150);
const good = await p.evaluate(() => $('#rs-sum').innerText);
await p.screenshot({ path: path.join(OUT, 'rsplit.png') });
ok('الشاشة: الرولات المستثناة معطّلة، والفرق يظهر، والتطابق يُعتمد', ui.dis >= 3 && /غير متطابق/.test(bad) && /متطابق/.test(good) && !/غير متطابق/.test(good), JSON.stringify({ ui, sel }));
await p.click('text=✔ اعتماد التقسيم'); await p.waitForTimeout(200); await p.click('.modal-ov:last-child .btn.primary'); await p.waitForTimeout(300);
await p.click('.modal-ov:last-child >> text=إلغاء'); await p.waitForTimeout(400);
const ops = await p.evaluate(() => (S.rollSplits || []).length);
ok('الاعتماد من الشاشة ينفذ العملية الثانية', ops === 2, String(ops));

// الجوال
const m = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const { p: mp, errs: merrs } = await login(m);
await mp.evaluate(() => { location.hash = '#/rolls'; }); await mp.waitForTimeout(500); await mp.click('#rl-rs'); await mp.waitForSelector('#rs-p');
const w = await mp.evaluate(() => document.querySelector('.modal').scrollWidth <= document.querySelector('.modal').clientWidth + 2 && document.documentElement.scrollWidth <= 392);
await mp.screenshot({ path: path.join(OUT, 'rsplit-mobile.png') });
ok('الجوال 390: الشاشة بدون تمرير أفقي', w);
ok('لا أخطاء في الكونسول', !errs.length && !merrs.length, [...errs, ...merrs].slice(0, 3).join(' | '));

await b.close(); srv.close();
const f = results.filter(r => !r.pass);
console.log(`\n${results.length - f.length}/${results.length} ناجح`);
process.exit(f.length ? 1 : 0);
