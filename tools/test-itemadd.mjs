// اختبارات: المجموعات وإضافة الأصناف (يدوي، دفعة، Excel، نقل)
import { createRequire } from 'node:module';
const r2 = v => Math.round(v * 100) / 100;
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
const nav = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(250); };
const prim = async () => { await p.click('.modal-ov:last-of-type .modal-f .btn.primary'); await p.waitForTimeout(250); };

// 1) الشجرة
await nav('#/item-tree');
const t1 = await p.evaluate(() => ({ d: document.querySelectorAll('.ia-d').length, codes: Object.keys(deptCodes()).length, acts: document.querySelectorAll('.ia-big').length, nc: !!document.querySelector('.ia-nc'), noCode: iaTree().noCode.length, note: /الكميات ما تُدخل/.test(document.querySelector('.ia-pane').textContent) }));
ok('1. شجرة المجموعات: كل المجموعات المعرّفة + أزرار الإضافة + تنبيه الكميات', t1.d >= t1.codes && t1.acts === 4 && t1.note, JSON.stringify(t1));

// 2) رقم صنف جديد من الشجرة
await nav('#/item-tree?n=01'); await p.click('.ia-tl .ia-add[data-ng="01"]'); await p.waitForSelector('#ng-g');
const sugg = await p.inputValue('#ng-g'); await p.fill('#ng-n', 'موكيت اختبار ستار'); await prim();
const G = '01-' + sugg;
const t2 = await p.evaluate(G => ({ n: groupNames()[G], hash: location.hash, h: document.querySelector('.ia-ph h2').textContent }), G);
ok('2. إنشاء رقم صنف جديد برقم مقترح تلقائي ويظهر في الشجرة', /^\d{3}$/.test(sugg) && t2.n === 'موكيت اختبار ستار' && t2.hash.includes(G) && t2.h.includes(G), G + ' ' + JSON.stringify(t2));

// 3) دفعة ألوان
const mv0 = await p.evaluate(() => S.moves.length);
await p.click('#ia-batch'); await p.waitForSelector('#ib-rows');
const rows = await p.$$('#ib-rows tr');
await (await rows[0].$('.ib-color')).fill('بيج'); await (await rows[0].$('.ib-w')).fill('4');
await (await rows[1].$('.ib-last')).fill('0205'); await (await rows[1].$('.ib-color')).fill('رمادي');
await (await rows[2].$('.ib-color')).fill('كحلي'); await (await rows[2].$('.ib-price')).fill('95');
await prim(); await p.waitForSelector('.ia-pv');
const pv = await p.evaluate(() => ({ rows: document.querySelectorAll('.ia-pv tbody tr').length, txt: document.querySelector('.ia-pv').textContent }));
await prim();
const t3 = await p.evaluate(G => { const xs = S.items.filter(i => (parseItemCode(i.code) || {}).group === G).sort((a, b) => a.code.localeCompare(b.code)); return { codes: xs.map(i => i.code), names: xs.map(i => i.name), dept: [...new Set(xs.map(i => i.dept))], w: xs.map(i => i.width), price: xs.map(i => i.price), mv: S.moves.length, st: xs.map(i => stockQty(i.id)) }; }, G);
ok('3. دفعة ألوان: 3 أصناف بأرقام متسلسلة تحت رقم الصنف، الاسم تلقائي، بدون أي كمية', t3.codes.length === 3 && t3.codes.includes(G + '-0205') && t3.codes.every(c => c.startsWith(G + '-')) && t3.names.some(n => /موكيت اختبار ستار بيج/.test(n)) && t3.dept[0] === 'موكيت سادة' && t3.dept.length === 1 && t3.price.includes(95) && t3.w.join() === '4,0,0' && t3.mv === mv0 && t3.st.every(q => q === 0) && pv.rows === 3, JSON.stringify(t3));

// 4) لصق من Excel: جديد + رقم صنف جديد بالاسم + خطأ + موجود
await nav('#/item-tree'); await p.click('#ia-xl'); await p.waitForSelector('#ia-p');
const ex = t3.codes[0];
const tsv = ['المجموعة\tرقم الصنف\tاسم رقم الصنف\tرقم اللون / آخر جزء\tاسم الصنف\tسعر البيع شامل الضريبة\tالمقاس عرض×طول (سم)',
  '05\t\tإنجيلة اختبار 40 ملم\t\tإنجيلة اختبار أخضر\t60\t', '05\t\tإنجيلة اختبار 40 ملم\t\tإنجيلة اختبار زيتي\t\t', '06\t\tقطع اختبار\t\tزل اختبار\t\t200×300',
  '99\t001\t\t001\tخطأ مجموعة\t\t', `01\t${ex.split('-')[1]}\t\t${ex.split('-')[2]}\tمكرر\t\t`].join('\n');
await p.fill('#ia-p', tsv); await prim(); await p.waitForSelector('.ia-pv');
const t4a = await p.evaluate(() => ({ err: document.querySelectorAll('.ia-pv .badge.bad').length, skip: [...document.querySelectorAll('.ia-pv .badge')].filter(x => /تخطّي/.test(x.textContent)).length, newN: [...document.querySelectorAll('.ia-pv .badge')].filter(x => x.textContent === 'جديد').length, btn: document.querySelector('.modal-ov:last-of-type .modal-f .btn.primary').textContent }));
await prim();
const t4 = await p.evaluate(() => { const xs = S.items.filter(i => /اختبار/.test(i.name) && /^0[56]-/.test(i.code)); const gs = [...new Set(xs.filter(i => i.dept === 'الإنجيلة الصناعية').map(i => i.code.slice(0, 6)))]; const rug = xs.find(i => i.name === 'زل اختبار'); return { n: xs.length, gs, gn: gs.map(g => groupNames()[g]), rug: rug && { code: rug.code, size: rug.size, area: rug.area, unit: rug.unit }, bad: S.items.some(i => i.name === 'خطأ مجموعة') }; });
ok('4. لصق من Excel: الصفوف بنفس «اسم رقم الصنف» تأخذ رقماً جديداً واحداً، القطع من المقاس، والخطأ والموجود لا يُضافان', t4a.err === 1 && t4a.skip === 1 && t4a.newN === 3 && /3/.test(t4a.btn) && t4.n === 3 && t4.gs.length === 1 && t4.gn[0] === 'إنجيلة اختبار 40 ملم' && t4.rug && /-200300$/.test(t4.rug.code) && t4.rug.size === '200×300' && t4.rug.area === 6 && t4.rug.unit === 'قطعة' && !t4.bad, JSON.stringify([t4a, t4]));

// 5) ملف Excel حقيقي (قالب) + تحديث الموجود
const xb64 = await p.evaluate(ex => { const ws = XLSX.utils.aoa_to_sheet([IA_COLS.map(c => c[0]), [], ['', '', '', '', '', '', ex, 'اسم محدّث من الملف', '', '', '', 'تركيا', '', '', 5, 20]]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'الأصناف'); return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }); }, ex);
await p.click('#ia-xl'); await p.waitForSelector('#ia-f', { state: 'attached' });
await p.setInputFiles('#ia-f', { name: 'test.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(xb64, 'base64') });
await p.waitForFunction(() => /سطر/.test(document.querySelector('#ia-fn').textContent));
await p.check('#ia-u'); await prim(); await p.waitForSelector('.ia-pv'); await prim();
const t5 = await p.evaluate(ex => { const it = itemByCode(ex); return { name: it.name, origin: it.origin, min: it.minQty, max: it.maxQty, n: S.items.filter(i => i.code === ex).length }; }, ex);
ok('5. رفع ملف Excel مع «تحديث الموجود»: يحدّث الاسم والمنشأ والحدود بدون تكرار', t5.name === 'اسم محدّث من الملف' && t5.origin === 'تركيا' && t5.min === 5 && t5.max === 20 && t5.n === 1, JSON.stringify(t5));

// 6) القالب يتنزّل بورقتين
const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => iaTemplate())]);
const tp = path.join(OUT, 'tpl.xlsx'); await dl.saveAs(tp);
const t6 = await p.evaluate(b64 => { const wb = XLSX.read(b64, { type: 'base64' }); return { sh: wb.SheetNames, h: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 })[0] }; }, fs.readFileSync(tp).toString('base64'));
ok('6. قالب Excel: ورقة الأصناف (بدون بيانات) + ورقة تعليمات برموز المجموعات', t6.sh.join() === 'الأصناف,تعليمات' && t6.h.includes('المجموعة*') && t6.h.includes('الرقم الكامل'), JSON.stringify(t6));

// 7) مجموعة جديدة (المالك) — تبقى بعد إعادة التحميل
await nav('#/item-tree'); await p.click('#ia-nd'); await p.waitForSelector('#nd-n');
const dc = await p.inputValue('#nd-c'); await p.fill('#nd-n', 'ستائر اختبار'); await p.selectOption('#nd-a', 'فينيل (مشمع)'); await prim();
await p.reload(); await p.waitForSelector('#page-title'); await nav('#/item-tree?n=' + dc);
const t7 = await p.evaluate(dc => ({ inD: DEPTS.includes('ستائر اختبار'), code: deptCodes()[dc], inv: DL('ستائر اختبار', 'inv'), vin: DL('فينيل (مشمع)', 'inv'), h: document.querySelector('.ia-ph h2').textContent, sel: [...document.querySelectorAll('select')].length }), dc);
ok('7. مجموعة جديدة برمز تلقائي وحسابات مجموعة مختارة، وتبقى بعد إعادة التحميل', t7.inD && t7.code === 'ستائر اختبار' && t7.inv === t7.vin && t7.h.includes(dc), dc + ' ' + JSON.stringify(t7));

// 8) نقل صنف عليه رصيد لمجموعة بحساب مخزون مختلف: قيد إعادة تصنيف متوازن والرصيد الكمي كما هو
const pre = await p.evaluate(() => { const it = S.items.find(i => isStock(i) && stockQty(i.id) > 0 && num(i.cost) > 0 && DL(i.dept, 'inv') !== DL('فينيل (مشمع)', 'inv')); return it && { id: it.id, code: it.code, q: stockQty(it.id), from: DL(it.dept, 'inv'), fromB: accBalance(DL(it.dept, 'inv')), toB: accBalance(DL('فينيل (مشمع)', 'inv')), val: r2(stockQty(it.id) * it.cost), je: S.journals.length }; });
await nav('#/item-tree?n=' + (await p.evaluate(id => { const p0 = parseItemCode(item(id).code); return p0 ? p0.group : '_'; }, pre.id)));
await p.check(`.ia-c[value="${pre.id}"]`); await p.click('#ia-mv'); await p.waitForSelector('#mt-d');
await p.selectOption('#mt-d', '02'); await p.fill('#mt-n', 'رقم نقل اختبار'); await prim();
await p.waitForSelector('.ia-pv'); const warn = await p.evaluate(() => !!document.querySelector('.modal-ov:last-of-type .alert.warn')); await prim(); await p.waitForTimeout(300);
const t8 = await p.evaluate(pre => { const it = item(pre.id), to = DL('فينيل (مشمع)', 'inv'), jes = S.journals.slice(pre.je).filter(j => j.refType === 'reclass'); const cb = checkBalanced(); return { code: it.code, dept: it.dept, prev: it.prevCodes, q: stockQty(it.id), jes: jes.length, dFrom: r2(pre.fromB - accBalance(pre.from)), dTo: r2(accBalance(to) - pre.toB), bal: cb.tbOk && cb.bsOk, found: searchItems(pre.code, { limit: 3 })[0] === it, gn: groupNames()[it.code.slice(0, 6)] }; }, pre);
ok('8. نقل صنف عليه رصيد: رقم جديد بالمجموعة الجديدة، قيد إعادة تصنيف بقيمة المخزون، الكمية كما هي، والبحث بالرقم القديم يجده', warn && t8.code.startsWith('02-') && t8.dept === 'فينيل (مشمع)' && t8.prev.includes(pre.code) && t8.q === pre.q && t8.jes >= 1 && Math.abs(t8.dFrom - pre.val) < 0.05 && Math.abs(t8.dTo - pre.val) < 0.05 && t8.bal && t8.found && t8.gn === 'رقم نقل اختبار', JSON.stringify([pre, t8]));

// 9) نقل رقم صنف كامل لمجموعة أخرى (بنفس الرقم إن كان فاضياً)
await nav('#/item-tree?n=' + G); await p.click('#ia-mvg'); await p.waitForSelector('#mt-d'); await p.selectOption('#mt-d', '03'); await prim(); await p.waitForSelector('.ia-pv'); await prim(); await p.waitForTimeout(300);
const t9 = await p.evaluate(G => { const ng = '03-' + G.slice(3); const xs = S.items.filter(i => (parseItemCode(i.code) || {}).group === ng); return { n: xs.length, dept: [...new Set(xs.map(i => i.dept))], gn: groupNames()[ng], old: groupNames()[G], left: S.items.filter(i => i.code.startsWith(G + '-')).length, hash: location.hash }; }, G);
ok('9. نقل رقم صنف كامل: كل ألوانه تنتقل والاسم ينتقل معه', t9.n === 3 && t9.dept.join() === 'موكيت سجاد' && t9.gn === 'موكيت اختبار ستار' && !t9.old && !t9.left, JSON.stringify(t9));

// 10) ترميز صنف بدون ترميز (نقله لرقم صنف)
const nc = await p.evaluate(() => { const it = iaTree().noCode.find(i => !S.moves.some(m => m.itemId === i.id)) || iaTree().noCode[0]; return it && { id: it.id, code: it.code }; });
let t10 = { skip: true };
if (nc) { await nav('#/item-tree?n=_'); await p.check(`.ia-c[value="${nc.id}"]`); await p.click('#ia-mv'); await p.waitForSelector('#mt-d'); await p.selectOption('#mt-d', '01'); await p.fill('#mt-n', 'ترميز اختبار'); await prim(); await p.waitForSelector('.ia-pv'); await prim(); await p.waitForTimeout(300);
  t10 = await p.evaluate(nc => { const it = item(nc.id); return { code: it.code, ok: !!parseItemCode(it.code), prev: (it.prevCodes || []).includes(nc.code) }; }, nc); }
ok('10. ترميز صنف قديم بدون ترميز: يأخذ رقماً مرمّزاً ويُحفظ القديم', t10.skip || (t10.ok && t10.prev), JSON.stringify(t10));

// 11) حذف رقم صنف/مجموعة فاضية فقط
const t11 = await p.evaluate(async (dc) => { const r = {}; location.hash = '#/item-tree?n=' + dc; await new Promise(x => setTimeout(x, 200)); r.delBtn = !!document.querySelector('#ia-del'); return r; }, dc);
await p.click('#ia-del'); await prim();
const t11b = await p.evaluate(dc => ({ inD: DEPTS.includes('ستائر اختبار'), code: deptCodes()[dc] || '' }), dc);
ok('11. حذف مجموعة فاضية مضافة', t11.delBtn && !t11b.inD && !t11b.code, JSON.stringify([t11, t11b]));

// 12) أزرار في صفحة بيانات الأصناف والأنظمة
await nav('#/item'); await p.waitForSelector('#ic-xl');
const t12 = await p.evaluate(() => ({ xl: !!document.querySelector('#ic-xl'), tree: !!document.querySelector('.ic-bar a[href="#/item-tree"], a.bt[href="#/item-tree"]'), sys: SYSTEMS.find(s => s.id === 'inventory').setup.some(x => x[0] === '#/item-tree') }));
await p.click('#ic-xl'); const t12b = await p.evaluate(() => !!document.querySelector('#ia-p')); await p.click('.modal-ov:last-of-type .modal-f .btn:not(.primary)');
ok('12. زر Excel والمجموعات في صفحة بيانات الأصناف + رابط في نظام المخزون', t12.xl && t12.tree && t12.sys && t12b, JSON.stringify(t12));

// 13) البائع: لا إنشاء مجموعات ولا نقل
const t13 = await p.evaluate(async () => { const sel = S.users.find(u => u.role === 'seller'); if (!sel) return { skip: true }; const own = SESSION.userId; SESSION.userId = sel.id; location.hash = '#/item-tree?x=' + Date.now(); await new Promise(r => setTimeout(r, 250)); const r = { inv: can('inventory'), nd: !!document.querySelector('#ia-nd'), mv: !!document.querySelector('#ia-mv'), denied: /لا تملك صلاحية/.test(document.querySelector('#view, main').textContent) }; SESSION.userId = own; return r; });
ok('13. البائع: بدون إنشاء مجموعات ولا نقل', t13.skip || (!t13.nd && !t13.mv), JSON.stringify(t13));
await nav('#/home');

// لقطات
await nav('#/item-tree'); await p.screenshot({ path: path.join(OUT, 'itree.png'), fullPage: true });
await nav('#/item-tree?n=05'); await p.screenshot({ path: path.join(OUT, 'itree-dept.png'), fullPage: true });
await nav('#/item-tree?n=' + t4.gs[0]); await p.screenshot({ path: path.join(OUT, 'itree-group.png'), fullPage: true });
await p.click('#ia-batch'); await p.waitForSelector('#ib-rows'); await p.screenshot({ path: path.join(OUT, 'itree-batch.png') }); await p.click('.modal-ov:last-of-type .x');
await nav('#/item-tree?n=05'); await p.click('#ia-xl'); await p.waitForSelector('#ia-p'); await p.fill('#ia-p', tsv.replace(/اختبار/g, 'تجربة')); await prim(); await p.waitForSelector('.ia-pv'); await p.screenshot({ path: path.join(OUT, 'itree-preview.png') }); await p.click('.modal-ov:last-of-type .x');
const mctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
const { p: mp, errs: merrs } = await login(mctx);
const ovf = [];
for (const h of ['#/item-tree', '#/item-tree?n=01', '#/item-tree?n=_']) { await mp.evaluate(h => { location.hash = h; }, h); await mp.waitForTimeout(250); ovf.push(await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth)); }
await mp.evaluate(() => { location.hash = '#/item-tree?n=01'; }); await mp.waitForTimeout(250); await mp.screenshot({ path: path.join(OUT, 'itree-mobile.png'), fullPage: true });
ok('الجوال: بلا تمرير أفقي', ovf.every(x => x <= 2), ovf.join(','));
const errs2 = errs.filter(e => !/صلاحية/.test(e)); ok('لا أخطاء JavaScript', !errs2.length && !merrs.length, [...errs2, ...merrs].slice(0, 3).join(' | '));

await b.close(); srv.close();
const f = results.filter(r => !r.pass).length;
console.log(`\n${results.length - f}/${results.length} نجح`);
process.exit(f ? 1 : 0);
