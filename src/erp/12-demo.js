/* =====================================================================
   البيانات الأساسية + البيانات التجريبية (تغطي كل الدورات)
   لا تحتوي أي بيانات حقيقية — أسماء وأرقام وهمية
   ===================================================================== */
const BRANCHES_SEED = [['91', 'فرع الطائف (91)'], ['JED', 'فرع جدة'], ['HAW', 'الحوية مثملة'], ['MTB', 'الطائف شارع الامير متعب'], ['K7', 'فرع جدة كيلو 7'], ['MHS', 'فرع جدة محمدو سعيد'], ['SUL', 'فرع جدة السليمانية'], ['HRM', 'فرع جدة طريق الحرمين'], ['WH', 'مستودع قسم السجاد الرئيسي']];
function seedBase() {
  coaUpgrade();
  if (!S.accounts.length) { S.accounts = baseChart(); S.settings.coaVer = COA_VER; }
  if (!S.branches.length) S.branches = BRANCHES_SEED.map(([code, name]) => ({ id: uid(), code, name, city: /جدة/.test(name) ? 'جدة' : 'الطائف' }));
  S.branches.forEach((b, i) => ensureBranchCash(b, i));
  if (!S.customers.some(c => c.cash)) S.customers.unshift({ id: 'cash', no: 'C-0000', name: 'عميل نقدي', cash: true, terms: 0, limit: 0, active: true, createdAt: today() });
}
function makeSig(name) {
  const c = document.createElement('canvas'); c.width = 360; c.height = 120; const x = c.getContext('2d');
  x.strokeStyle = '#173a6b'; x.fillStyle = '#173a6b'; x.lineWidth = 2.2; x.font = 'italic 34px IBM Plex Sans Arabic, Tahoma'; x.textAlign = 'center'; x.fillText(name.split(' ')[0], 180, 70);
  x.beginPath(); x.moveTo(60, 88); x.bezierCurveTo(140, 70, 220, 110, 310, 80); x.stroke();
  return c.toDataURL('image/png');
}
async function loadDemo() {
  S = emptyState(); S.demo = true; seedBase();
  const B = code => S.branches.find(b => b.code === code).id;
  const TF = B('91'), JD = B('JED'), WH = B('WH'), MT = B('MTB');
  const D = n => addDays(today(), -n);
  // المستخدمون (الرقم السري التجريبي 1234 — يُمسح مع "بدء الاستخدام الفعلي")
  const mkU = async (name, role, branch, ar, extra = {}) => { const u = { id: uid(), name, username: role, role, branch, branches: branch && !['owner', 'gm', 'accountant'].includes(role) ? [branch] : [], approvalRoles: ar.map(r => typeof r === 'string' ? { role: r, branches: [] } : r), allowedForms: [], active: true, ...extra }; await setPin(u, '1234'); u.signature = makeSig(name); S.users.push(u); return u; };
  const owner = await mkU('أبو علي', 'owner', TF, []);
  SESSION.userId = owner.id;
  const gm = await mkU('مدير عام (تجريبي)', 'gm', TF, ['GM']);
  const accU = await mkU('محاسب (تجريبي)', 'accountant', TF, ['AC']);
  const bm = await mkU('مدير فرع الطائف (تجريبي)', 'branch_manager', TF, [{ role: 'BM', branches: [TF, MT] }, { role: 'BA', branches: [TF] }]);
  const seller = await mkU('بائع (تجريبي)', 'seller', TF, []);
  const sk = await mkU('أمين مستودع (تجريبي)', 'storekeeper', WH, [{ role: 'SK', branches: [] }, { role: 'CU', branches: [] }]);
  const hrU = await mkU('موارد بشرية (تجريبي)', 'hr', TF, ['HR']);
  const cashier = await mkU('كاشير (تجريبي)', 'cashier', TF, []);
  const bmJ = await mkU('مدير فرع جدة (تجريبي)', 'branch_manager', JD, [{ role: 'BM', branches: [JD] }, { role: 'BA', branches: [JD] }]);
  // الموردون والعملاء
  const sup = ['مصنع الموكيت الوطني (تجريبي)', 'شركة السجاد التركي (تجريبي)', 'مؤسسة الفينيل الحديث (تجريبي)', 'مورد الإنجيلة الصناعية (تجريبي)'].map((n, i) => { const s = { id: uid(), no: nextNo('S', 4), name: n, terms: 30 + i * 15, country: ['السعودية', 'تركيا', 'الصين', 'الصين'][i], phone: '05000000' + (10 + i) }; S.suppliers.push(s); return s; });
  const cus = [['فندق النخبة (تجريبي)', 60, 150000], ['جامع الحي (تجريبي)', 30, 50000], ['أبو فهد (تجريبي)', 0, 0], ['أم خالد (تجريبي)', 15, 5000], ['مكتب الريادة (تجريبي)', 30, 20000], ['شركة المقاولات (تجريبي)', 45, 80000], ['أبو سعود (تجريبي)', 0, 0], ['استراحة الوادي (تجريبي)', 15, 3000]].map(([n, t, l], i) => { const c = { id: uid(), no: nextNo('C', 4), name: n, phone: '0500000' + (100 + i), terms: t, limit: l, active: true, createdAt: D(80 - i * 9), address: 'الطائف — حي تجريبي ' + (i + 1), city: 'الطائف' }; S.customers.push(c); return c; });
  // الأصناف
  const mkI = (code, name, dept, unit, price, cost, sid, extra = {}) => { const it = { id: uid(), code, name, dept, unit, price, cost: 0, lastCost: cost, supplierId: sup[sid].id, width: unit === 'م طولي' ? 4 : 0, minQty: unit === 'م طولي' ? 30 : 5, web: true, active: true, color: extra.color || '', origin: extra.origin || 'السعودية', ...extra }; S.items.push(it); return it; };
  const I = {
    plainBeige: mkI('1001', 'موكيت سادة بيج فاخر', 'موكيت سادة', 'م طولي', 85, 42, 0, { color: 'بيج' }),
    plainGrey: mkI('1002', 'موكيت سادة رمادي', 'موكيت سادة', 'م طولي', 75, 36, 0, { color: 'رمادي' }),
    plainRed: mkI('1003', 'موكيت سادة عنابي', 'موكيت سادة', 'م طولي', 79, 38, 0, { color: 'عنابي' }),
    patTurk: mkI('2001', 'موكيت سجاد تركي نقشة كلاسيك', 'موكيت سجاد', 'م طولي', 145, 78, 1, { color: 'كحلي', origin: 'تركيا' }),
    patMod: mkI('2002', 'موكيت سجاد مودرن', 'موكيت سجاد', 'م طولي', 125, 66, 1, { color: 'رمادي فاتح', origin: 'تركيا' }),
    rug1: mkI('3001', 'قطعة سجاد 2×3 م', 'قطع سجاد', 'قطعة', 690, 360, 1, { origin: 'تركيا' }),
    rug2: mkI('3002', 'قطعة سجاد 0.80×1.50 م', 'قطع سجاد', 'قطعة', 190, 85, 1, { origin: 'تركيا' }),
    vinyl: mkI('4001', 'فينيل 3 ملم سادة', 'فينيل (مشمع)', 'م طولي', 55, 24, 2, { origin: 'الصين' }),
    vinylH: mkI('4002', 'فينيل 5 ملم هيرنقبون', 'فينيل (مشمع)', 'م طولي', 95, 48, 2, { origin: 'الصين' }),
    grass: mkI('5001', 'الإنجيلة الصناعية 3 سم', 'الإنجيلة الصناعية', 'م طولي', 65, 29, 3, { origin: 'الصين' }),
    tiles: mkI('6001', 'بلاطات موكيت 50×50 (كرتون 5 م²)', 'بلاطات الموكيت', 'كرتون', 420, 240, 0),
    mosque: mkI('7001', 'سجاد مساجد عرض 4 م', 'سجاد المساجد', 'م طولي', 160, 88, 1, { color: 'أحمر', origin: 'تركيا' }),
    felt: mkI('8001', 'لباد إسفنج 8 ملم', 'لباد وبراويز', 'م²', 9, 4, 0, { minQty: 50 }),
    frame: mkI('8002', 'براويز ألمنيوم (م طولي)', 'لباد وبراويز', 'م طولي', 12, 5, 0, { noRolls: true, width: 0, minQty: 50 }),
    install: mkI('9001', 'تركيب موكيت (م²)', 'خدمات التركيب', 'خدمة', 10, 0, 0, { web: false }),
    delivery: mkI('9002', 'توصيل داخل المدينة', 'خدمات التركيب', 'خدمة', 100, 0, 0, { web: false })
  };
  const P = (d) => { d.id = d.id || uid(); d.status = 'draft'; d.by = d.by || owner.name; S.docs.push(d); postDoc(d); return d; };
  // رأس المال
  postJE({ date: D(90), memo: 'رأس المال — إيداع بنكي', ref: 'CAP', refType: 'mj', lines: [{ acc: '11210001', dr: 400000 }, { acc: S.branches.find(b => b.id === TF).cashAcc, dr: 20000, branch: TF }, { acc: '31110001', cr: 420000 }] });
  // أرصدة افتتاحية للمخزون (المستودع + الطائف)
  const ob = (branch, list, n) => P({ type: 'ob', date: D(n), branch, lines: list.map(([it, rolls, cost]) => ({ itemId: it.id, qty: r3(sum(String(rolls).split(',').map(Number))), rolls: String(rolls), cost, price: cost })) });
  ob(WH, [[I.plainBeige, '30,30,30,25', 42], [I.plainGrey, '30,30,28', 36], [I.plainRed, '30,22', 38], [I.patTurk, '25,25,20', 78], [I.patMod, '25,25', 66], [I.vinyl, '30,30', 24], [I.vinylH, '25', 48], [I.grass, '25,25,25', 29], [I.mosque, '30,30,30,30', 88], [I.rug1, '12', 360], [I.rug2, '30', 85], [I.tiles, '40', 240], [I.felt, '600', 4], [I.frame, '400', 5]], 88);
  ob(TF, [[I.plainBeige, '30,30,30,12,4.5', 42], [I.plainGrey, '30,8', 36], [I.patTurk, '25,9', 78], [I.patMod, '20', 66], [I.vinyl, '30', 24], [I.grass, '25,6', 29], [I.mosque, '30', 88], [I.rug1, '6', 360], [I.rug2, '15', 85], [I.tiles, '12', 240], [I.felt, '250', 4], [I.frame, '200', 5]], 88);
  // دورة شراء كاملة: أمر شراء ← استلام ← فاتورة مورد ← سند صرف
  const po1 = P({ type: 'po', date: D(60), branch: WH, partner: sup[0].id, expected: D(50), lines: [{ itemId: I.plainBeige.id, qty: 60, price: 43 }, { itemId: I.plainGrey.id, qty: 60, price: 37 }] });
  const g1 = P({ type: 'grn', date: D(52), branch: WH, partner: sup[0].id, lines: remainingLines(po1, 'grn').map(l => ({ ...l, rolls: '30,30' })) });
  const b1 = P({ type: 'bill', date: D(51), branch: WH, partner: sup[0].id, supplierRef: 'INV-77821', lines: remainingLines(g1, 'bill') });
  P({ type: 'pv', date: D(30), branch: WH, partyType: 'supplier', partner: sup[0].id, amount: 3000, method: 'transfer', memo: 'دفعة لمصنع الموكيت' });
  // أمر شراء متأخر جزئي + أمر فوق حد الاعتماد بانتظار الاعتماد
  const po2 = P({ type: 'po', date: D(40), branch: WH, partner: sup[1].id, expected: D(15), lines: [{ itemId: I.patTurk.id, qty: 50, price: 80 }, { itemId: I.mosque.id, qty: 60, price: 90 }] });
  const g2 = P({ type: 'grn', date: D(20), branch: WH, partner: sup[1].id, lines: [{ ...remainingLines(po2, 'grn')[0], qty: 25, rolls: '25' }] });
  P({ type: 'bill', date: D(19), branch: WH, partner: sup[1].id, supplierRef: 'TR-5521', lines: remainingLines(g2, 'bill') });
  P({ type: 'po', date: D(3), branch: WH, partner: sup[3].id, expected: addDays(today(), 20), lines: [{ itemId: I.grass.id, qty: 750, price: 30 }] });
  // مرتجع مشتريات
  const rr = rollsOf(I.vinyl.id, WH)[0];
  P({ type: 'pret', date: D(45), branch: WH, partner: sup[2].id, lines: [{ itemId: I.vinyl.id, rollId: rr.id, qty: 3, price: 24 }] });
  // تحويل بين الفروع (مستلم + في الطريق)
  const t1 = P({ type: 'trf', date: D(48), branch: WH, toBranch: JD, lines: autoRolls([{ itemId: I.plainBeige.id, qty: 30 }, { itemId: I.patTurk.id, qty: 25 }, { itemId: I.mosque.id, qty: 30 }, { itemId: I.tiles.id, qty: 10 }, { itemId: I.felt.id, qty: 150 }], WH) });
  receiveTransfer(t1);
  P({ type: 'trf', date: D(2), branch: WH, toBranch: TF, lines: autoRolls([{ itemId: I.plainGrey.id, qty: 30 }, { itemId: I.grass.id, qty: 25 }], WH) });
  // مصروفات
  const ex = (n, acc, amount, branch, memo, method = 'transfer', vat = false) => P({ type: 'pv', date: D(n), branch, partyType: 'account', acc, amount, method, memo, vatIncluded: vat });
  for (const [n, b] of [[85, TF], [55, TF], [25, TF], [55, JD], [25, JD]]) ex(n, '62110001', 8000, b, 'إيجار المعرض');
  ex(50, '62110002', 1450, TF, 'فاتورة الكهرباء', 'transfer', true); ex(20, '62110002', 1380, TF, 'فاتورة الكهرباء', 'transfer', true);
  ex(70, '64110001', 3500, TF, 'إعلانات سناب شات'); ex(40, '64110001', 2500, TF, 'إعلانات تيك توك'); ex(10, '64110001', 2000, JD, 'إعلانات انستقرام');
  ex(15, '63110001', 420, TF, 'محروقات سيارة التوصيل', 'cash'); ex(8, '62110004', 180, TF, 'ضيافة', 'cash');
  // الأصول والإهلاك
  for (const [name, a, cost, life, n] of [['سيارة توصيل (تجريبي)', '12410001', 85000, 60, 80], ['تجهيزات المعرض', '12210001', 36000, 48, 80]]) { const as = { id: uid(), no: nextNo('AS', 3), name, acc: a, date: D(n), cost, salvage: 0, life, branch: TF, payAcc: '11210001', depr: [] }; S.assets.push(as); postAssetPurchase(as); }
  runDepreciation(monthOf(D(35))); runDepreciation(monthOf(D(5)));
  // مشروع فندق ومسجد
  const pj1 = { id: uid(), no: nextNo('PJ', 3), name: 'فرش فندق النخبة — 40 غرفة', customerId: cus[0].id, kind: 'فندق', contractValue: 98000, start: D(45), end: addDays(today(), 10), status: 'جاري', branch: TF, tasks: [{ title: 'قياس الغرف', owner: bm.id, due: D(40), status: 'منجزة' }, { title: 'توريد الموكيت', owner: sk.id, due: D(20), status: 'منجزة' }, { title: 'تركيب الدور الأول', owner: bm.id, due: D(5), status: 'جارية' }, { title: 'تركيب الدور الثاني', owner: bm.id, due: addDays(today(), 7), status: 'جديدة' }] };
  const pj2 = { id: uid(), no: nextNo('PJ', 3), name: 'فرش جامع الحي', customerId: cus[1].id, kind: 'مسجد', contractValue: 24000, start: D(30), end: D(3), status: 'جاري', branch: TF, tasks: [{ title: 'رفع مقاسات المصلى', owner: seller.id, due: D(28), status: 'منجزة' }, { title: 'تركيب السجاد', owner: bm.id, due: D(4), status: 'جارية' }] };
  S.projects.push(pj1, pj2);
  // دورة بيع كاملة: عرض ← أمر ← تسليم ← بيان بيع ← سند قبض
  const q1 = P({ type: 'quote', date: D(42), branch: TF, partner: cus[0].id, seller: seller.id, projectId: pj1.id, lines: [{ itemId: I.plainBeige.id, qty: 40, price: 80, disc: 0, size: 'غرف فندقية' }, { itemId: I.felt.id, qty: 160, price: 9 }, { itemId: I.install.id, qty: 160, price: 10 }] });
  const so1 = P({ type: 'so', date: D(40), branch: TF, partner: cus[0].id, seller: seller.id, projectId: pj1.id, lines: remainingLines(q1, 'so') });
  const dn1 = P({ type: 'dn', date: D(35), branch: TF, partner: cus[0].id, seller: seller.id, projectId: pj1.id, lines: autoRolls(remainingLines(so1, 'dn').map(l => ({ ...l, rollId: '' })), TF) });
  const inv1 = P({ type: 'inv', date: D(34), branch: TF, partner: cus[0].id, seller: seller.id, projectId: pj1.id, method: 'credit', paid: 0, lines: remainingLines(dn1, 'inv') });
  P({ type: 'rv', date: D(20), branch: TF, partyType: 'customer', partner: cus[0].id, amount: 3000, method: 'transfer', memo: 'دفعة أولى — فندق النخبة', projectId: pj1.id });
  // أمر بيع لم يُسلّم بالكامل + عرض مفتوح
  const so2 = P({ type: 'so', date: D(12), branch: TF, partner: cus[5].id, seller: bm.id, lines: [{ itemId: I.patTurk.id, qty: 20, price: 140 }, { itemId: I.grass.id, qty: 25, price: 62 }] });
  P({ type: 'dn', date: D(10), branch: TF, partner: cus[5].id, lines: autoRolls([{ ...remainingLines(so2, 'dn')[0], qty: 12, rollId: '' }], TF) });
  P({ type: 'quote', date: D(4), branch: TF, partner: cus[4].id, seller: seller.id, lines: [{ itemId: I.tiles.id, qty: 8, price: 410 }, { itemId: I.install.id, qty: 40, price: 10 }] });
  P({ type: 'quote', date: D(30), branch: JD, partner: cus[6].id, seller: bmJ.id, lines: [{ itemId: I.patMod.id, qty: 12, price: 125 }] });
  // مشروع المسجد: بيان بيع مباشر
  P({ type: 'inv', date: D(8), branch: TF, partner: cus[1].id, seller: bm.id, projectId: pj2.id, method: 'transfer', paid: 10000, lines: autoRolls([{ itemId: I.mosque.id, qty: 24, price: 160 }, { itemId: I.install.id, qty: 96, price: 10 }], TF) });
  // ورديات الكاشير ونقطة البيع
  const sh1 = { id: uid(), no: nextNo('SH', 5), branch: TF, cashierId: cashier.id, openAt: D(1) + 'T09:00:00.000Z', float: 500, status: 'open' }; S.shifts.push(sh1);
  const pos = (n, cust, lines, method, sh) => P({ type: 'inv', date: D(n), branch: TF, partner: cust, seller: cashier.id, method, paid: method === 'credit' ? 0 : 1e12, shiftId: sh && sh.id, lines: autoRolls(lines, TF) });
  pos(1, 'cash', [{ itemId: I.plainGrey.id, qty: 4, price: 75 }, { itemId: I.felt.id, qty: 16, price: 9 }], 'cash', sh1);
  pos(1, 'cash', [{ itemId: I.rug2.id, qty: 2, price: 190 }], 'mada', sh1);
  pos(1, cus[2].id, [{ itemId: I.patMod.id, qty: 4.5, price: 125, disc: 5 }], 'tabby', sh1);
  closeShift(sh1, shiftCash(sh1).expected - 20);
  const sh2 = openShift(TF, 300); sh2.cashierId = cashier.id;
  pos(0, 'cash', [{ itemId: I.grass.id, qty: 6, price: 65 }], 'cash', sh2);
  pos(0, cus[3].id, [{ itemId: I.vinyl.id, qty: 5, price: 55 }, { itemId: I.delivery.id, qty: 1, price: 100 }], 'tamara', sh2);
  const sales = [[70, TF, 'cash', I.plainBeige, 5], [66, TF, 'mada', I.patTurk, 4], [60, MT, 'cash', I.rug1, 1], [58, JD, 'mada', I.plainBeige, 6], [52, JD, 'cash', I.mosque, 8], [47, TF, 'mada', I.vinyl, 6], [44, JD, 'transfer', I.tiles, 3], [38, TF, 'cash', I.grass, 5], [33, JD, 'mada', I.patTurk, 5], [27, TF, 'cash', I.rug2, 3], [22, JD, 'cash', I.felt, 40], [16, TF, 'mada', I.plainBeige, 4], [13, JD, 'tabby', I.plainBeige, 5], [6, TF, 'cash', I.tiles, 2]];
  for (const [n, b, m, it, q] of sales) { if (stockQty(it.id, b) < q) continue; P({ type: 'inv', date: D(n), branch: b, partner: 'cash', seller: seller.id, method: m, paid: 1e12, lines: autoRolls([{ itemId: it.id, qty: q, price: it.price }], b) }); }
  const credInv = P({ type: 'inv', date: D(55), branch: TF, partner: cus[3].id, seller: seller.id, method: 'credit', paid: 0, lines: autoRolls([{ itemId: I.plainBeige.id, qty: 4, price: 85 }, { itemId: I.felt.id, qty: 16, price: 9 }], TF) });
  P({ type: 'inv', date: D(9), branch: TF, partner: cus[7].id, seller: seller.id, method: 'credit', paid: 0, lines: autoRolls([{ itemId: I.grass.id, qty: 8, price: 65 }], TF) });
  // مرتجع مبيعات
  P({ type: 'sret', date: D(50), branch: TF, partner: cus[3].id, srcId: credInv.id, reason: 'اختلاف اللون', refund: 'credit', restock: true, lines: [{ ...remainingLines(credInv, 'sret')[1], qty: 4 }] });
  // تسوية جرد
  const tr = rollsOf(I.plainRed.id, WH)[0];
  P({ type: 'adj', date: D(18), branch: WH, reason: 'تالف', lines: [{ itemId: I.plainRed.id, rollId: tr.id, qty: -2 }] });
  // الموارد البشرية
  const emps = [['فني تركيب 1 (تجريبي)', 'فني تركيب', TF, 3200], ['فني تركيب 2 (تجريبي)', 'فني تركيب', TF, 3000], ['بائع معرض (تجريبي)', 'بائع', TF, 4000], ['كاشير (تجريبي)', 'كاشير', TF, 3800], ['بائع جدة (تجريبي)', 'بائع', JD, 4200], ['فني جدة (تجريبي)', 'فني تركيب', JD, 3100], ['أمين مستودع (تجريبي)', 'أمين مستودع', WH, 4500], ['محاسب الفرع (تجريبي)', 'محاسب', TF, 6000]].map(([name, job, b, sal], i) => { const e = { id: uid(), no: nextNo('E', 4), name, job, branch: b, salary: sal, housing: r2(sal * 0.25), transport: 400, otherAllow: 0, hireDate: D(400 + i * 50), contractEnd: i === 2 ? addDays(today(), 40) : addDays(today(), 200 + i * 30), annualLeave: 21, active: true }; S.employees.push(e); return e; });
  // العمولات (تجريبي): مدير مبيعات + ربط البائعين بملفاتهم + خطة معتمدة حسب القسم وشرائح
  const smU = await mkU('مدير مبيعات (تجريبي)', 'sales_manager', TF, []);
  seller.empId = emps[2].id;
  const cp = { id: uid(), key: uid(), ver: 1, no: nextNo('CMP', 4), name: 'خطة عمولة المبيعات (تجريبي)', status: 'active', from: D(90), earnOn: 'sale', combine: 'sum', rules: [{ type: 'dept', def: 1, rates: { 'قطع سجاد': 3, 'لباد وبراويز': 2, 'الإنجيلة الصناعية': 1.5 } }, { type: 'tiers', tiers: '0:0, 20000:0.5' }], createdBy: smU.name, createdAt: new Date().toISOString(), approvedBy: owner.name, approvedAt: new Date().toISOString() };
  S.commPlans.push(cp);
  for (const e of [emps[2], emps[4]]) Object.assign(e, { commPlan: cp.key, commFrom: D(90), salesTarget: 25000, section: 'موكيت سادة' });
  { const m0 = today().slice(0, 8) + '01', m1 = addDays(addMonths(m0, 1), -1), by0 = { createdBy: smU.name, createdAt: new Date().toISOString(), itemId: '', split: 'sales', note: 'تجريبي' };
    S.targets.push({ id: uid(), no: nextNo('TGT', 4), name: 'هدف الشهر — بائع المعرض (تجريبي)', period: 'month', from: m0, to: m1, scope: 'emp', emp: emps[2].id, branch: '', dept: '', metric: 'sales', value: 25000, bonus: 300, ...by0 },
      { id: uid(), no: nextNo('TGT', 4), name: 'هدف فرع الطائف (تجريبي)', period: 'month', from: m0, to: m1, scope: 'branch', emp: '', branch: TF, dept: '', metric: 'sales', value: 60000, bonus: 0, ...by0 },
      { id: uid(), no: nextNo('TGT', 4), name: 'هدف قسم قطع السجاد (تجريبي)', period: 'quarter', from: m0, to: addDays(addMonths(m0, 3), -1), scope: 'dept', emp: '', branch: '', dept: 'قطع سجاد', metric: 'sales', value: 30000, bonus: 0, ...by0 }); }
  const pm = monthOf(D(32));
  for (let n = 1; n <= 20; n++) { const dt = D(n + 2); for (const e of emps) S.attendance.push({ id: uid(), empId: e.id, date: dt, status: (n === 3 && e === emps[1]) || (n === 9 && e === emps[4]) ? 'absent' : n % 6 === 0 && e === emps[3] ? 'late' : 'present', lateMin: n % 6 === 0 && e === emps[3] ? 25 : 0 }); }
  addLoan({ id: uid(), empId: emps[0].id, kind: 'سلفة', amount: 3000, installments: 3, startMonth: pm, method: 'cash', date: D(40) });
  addOvertime({ id: uid(), empId: emps[1].id, month: pm, hours: 12 });
  runPayroll(pm, '');
  P({ type: 'pv', date: D(28), branch: TF, partyType: 'account', acc: '21410001', amount: r2(sum(S.payruns[0].lines, 'net')), method: 'transfer', memo: 'صرف رواتب ' + monthName(pm) });
  // الموازنات
  const y = yearOf(today());
  S.budgets.push({ id: uid(), year: y, acc: '64110001', branch: '', months: Array(12).fill(4000) }, { id: uid(), year: y, acc: '62110001', branch: TF, months: Array(12).fill(8000) }, { id: uid(), year: y, acc: '41210001', branch: '', months: Array(12).fill(60000) });
  // العملاء المحتملون
  const leadsData = [['أبو ناصر (تجريبي)', 'سناب شات', 'جديد'], ['أم عبدالله (تجريبي)', 'تيك توك', 'تم التواصل'], ['مؤسسة البناء (تجريبي)', 'جوجل', 'قياس / زيارة موقع'], ['أبو ريان (تجريبي)', 'انستقرام', 'عرض سعر'], ['فندق الضيافة (تجريبي)', 'إحالة', 'تفاوض'], ['أبو فهد (تجريبي)', 'زيارة المعرض', 'مكسوب'], ['أبو ماجد (تجريبي)', 'واتساب', 'خاسر'], ['أم سلطان (تجريبي)', 'سناب شات', 'خاسر'], ['مدرسة أهلية (تجريبي)', 'اتصال', 'عرض سعر'], ['أبو سعود (تجريبي)', 'تيك توك', 'مكسوب']];
  leadsData.forEach(([name, source, stage], i) => S.leads.push({ id: uid(), no: nextNo('LD', 4), name, phone: '0500001' + (100 + i), source, stage, branch: i % 3 ? TF : JD, ownerId: i % 2 ? seller.id : bm.id, value: 1500 + i * 1200, date: D(60 - i * 5), nextDate: ['مكسوب', 'خاسر'].includes(stage) ? '' : D(i % 4 - 1), lostReason: stage === 'خاسر' ? (i % 2 ? 'السعر' : 'اشترى من منافس') : '', customerId: name.startsWith('أبو فهد') ? cus[2].id : name.startsWith('أبو سعود') ? cus[6].id : '', followups: [{ date: D(58 - i * 5), note: 'تواصل أولي', by: seller.name }] }));
  // جدولة التركيب
  const techs = emps.filter(e => e.job === 'فني تركيب' && e.branch === TF).map(e => e.id);
  S.installs.push({ id: uid(), no: nextNo('IN', 4), date: D(33), period: 'صباحي', techs, customerId: cus[0].id, branch: TF, refId: inv1.id, projectId: pj1.id, address: cus[0].address, meters: 160, status: 'منجز', doneAt: D(33) },
    { id: uid(), no: nextNo('IN', 4), date: D(7), period: 'طوال اليوم', techs, customerId: cus[1].id, branch: TF, projectId: pj2.id, address: cus[1].address, meters: 96, status: 'منجز' },
    { id: uid(), no: nextNo('IN', 4), date: addDays(today(), 1), period: 'مسائي', techs: [techs[0]], customerId: cus[5].id, branch: TF, refId: so2.id, address: cus[5].address, meters: 12, status: 'مجدول' },
    { id: uid(), no: nextNo('IN', 4), date: addDays(today(), 3), period: 'صباحي', techs, customerId: cus[0].id, branch: TF, projectId: pj1.id, address: cus[0].address, meters: 120, status: 'مجدول' });
  // النماذج والموافقات
  const mkReq = (key, branch, by, vals, opts = {}) => {
    const f = formDef(key); const data = {}; f.fields.forEach(fd => { if (vals[fd.label] != null) data[fd.k] = vals[fd.label]; });
    const e = S.employees.find(x => x.name === vals['الموظف']);
    const r = { id: uid(), formKey: key, no: nextNo(key), title: f.name, cat: f.cat, branch, createdBy: by.id, createdAt: (opts.at || D(5)) + 'T08:30:00.000Z', data, empId: e ? e.id : '', items: opts.items || [], attachments: [], approvals: {}, notes: [], timeline: [{ at: (opts.at || D(5)) + 'T08:30:00.000Z', by: by.name, action: 'رفع الطلب' }], status: 'pending' };
    S.requests.push(r);
    for (const role of opts.sign || []) { const u = S.users.find(x => x.role !== 'owner' && canSignRole(x, role, r)) || owner; applySignature(r, role, role === 'EMP' ? { userId: '', name: vals['الموظف'], sig: makeSig(vals['الموظف'] || 'موظف'), by: hrU.name } : { userId: u.id, name: u.name, sig: u.signature, by: u.name, note: '' }); }
    return r;
  };
  mkReq('HR01', TF, hrU, { 'الموظف': emps[2].name, 'نوع الإجازة': 'سنوية', 'من': D(14), 'إلى': D(10), 'عدد الأيام': 5, 'السبب': 'ظرف عائلي' }, { at: D(20), sign: ['BM', 'EMP', 'HR', 'AC', 'GM'] });
  mkReq('HR02', TF, hrU, { 'الموظف': emps[1].name, 'المبلغ': 1500, 'عدد الأقساط': 3, 'بداية الخصم': monthOf(today()), 'السبب': 'ظروف خاصة' }, { at: D(3), sign: ['BM', 'EMP'] });
  mkReq('HR07', TF, bm, { 'الموظف': emps[0].name, 'الشهر': monthOf(today()), 'عدد الساعات': 10, 'الأعمال المنجزة': 'تركيب فندق النخبة' }, { at: D(2), sign: ['BM', 'EMP', 'HR'] });
  const cashReq = mkReq('FI05', TF, bm, { 'المستفيد': 'محل الأدوات (تجريبي)', 'المبلغ': 850, 'البند': '62110003', 'البيان': 'صيانة مكينة القص' }, { at: D(9), sign: ['BM', 'BA', 'AC', 'GM'] });
  const j = postJE({ date: D(8), memo: cashReq.title + ' ' + cashReq.no, ref: cashReq.no, refType: 'req', refId: cashReq.id, branch: TF, lines: [{ acc: '62110003', dr: 850 }, { acc: S.branches.find(b => b.id === TF).cashAcc, cr: 850 }] });
  cashReq.posted = { jeId: j.id, no: j.no, at: new Date().toISOString(), amount: 850, dr: '62110003', cr: S.branches.find(b => b.id === TF).cashAcc };
  mkReq('FI01', TF, bm, { 'المستفيد': 'مكتب الدعاية (تجريبي)', 'المبلغ': 2300, 'الغرض': 'تصوير منتجات للموقع' }, { at: D(4), sign: ['BM', 'BA', 'AC', 'GM'] });
  mkReq('IN10', TF, sk, { 'رقم الصنف': '1004', 'اسم الصنف': 'موكيت سادة أخضر زيتي', 'القسم': 'موكيت سادة', 'اللون': 'أخضر زيتي', 'المنشأ': 'السعودية', 'العرض': 4, 'الوحدة': 'م طولي', 'سعر البيع': 82, 'المورد': sup[0].name }, { at: D(6), sign: ['BM', 'BA'] });
  mkReq('IN02', WH, sk, { 'المورد': sup[1].name, 'رقم الشحنة / الفاتورة': 'TR-5521' }, { at: D(19), sign: ['SK', 'BM', 'AC', 'GM'], items: [{ code: '2001', name: I.patTurk.name, written: 25, actual: 24.4 }] });
  mkReq('FI11', TF, accU, { 'من': D(30), 'إلى': today() }, { at: D(1) });
  mkReq('SA09', TF, seller, { 'العميل': cus[1].name, 'العنوان': cus[1].address, 'تاريخ التركيب': D(7), 'الفترة': 'طوال اليوم', 'الفنيون': emps[0].name + '، ' + emps[1].name, 'الأمتار المركبة': 96 }, { at: D(7), sign: ['BM', 'BA'] });
  mkReq('CS01', TF, seller, { 'العميل': cus[3].name, 'نوع الشكوى': 'التأخير', 'التفاصيل': 'تأخر موعد التركيب يوم' }, { at: D(11), sign: ['BM'] });
  mkReq('CS05', TF, seller, { 'العميل': cus[0].name, 'جودة المنتجات': 5, 'التعامل': 5, 'التركيب': 4, 'الأسعار': 4 }, { at: D(6), sign: ['BM'] });
  mkReq('VE04', TF, bm, { 'المركبة': 'سيارة التوصيل', 'رقم اللوحة': 'أ ب ج 1234', 'التاريخ': D(5), 'اللترات': 60, 'المبلغ': 140, 'قراءة العداد': 45210 }, { at: D(5), sign: ['BM'] });
  mkReq('MA01', JD, bmJ, { 'الموقع / المعدة': 'مكيف المعرض', 'نوع العطل': 'تكييف', 'الأولوية': 'عاجل', 'الوصف': 'المكيف لا يبرد' }, { at: D(2) });
  mkReq('PU05', WH, sk, { 'البيان': 'شراء مكينة قص جديدة', 'المورد': sup[0].name, 'المبلغ': 6500, 'المبررات': 'المكينة الحالية كثيرة الأعطال' }, { at: D(1), sign: ['BM'] });
  S.settings.lastBackup = null;
  logAct('تحميل بيانات تجريبية');
  await Store.save(S);
  SESSION.userId = null;
}
