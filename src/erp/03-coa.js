/* =====================================================================
   دليل الحسابات بثماني خانات + جدول «حسابات الربط» + نقل البيانات القديمة
   القاعدة: الحساب التفصيلي = رمز الأب بأربع خانات + تسلسل بأربع خانات (11110001)
   لا يوجد أي رقم حساب مكتوب داخل منطق الترحيل: كل شيء يمر عبر L(مفتاح) أو DL(قسم، نوع)
   ===================================================================== */
const COA_VER = 2;
/** [الرمز، الاسم، النوع A/L/E/R/X/O، تجميعي؟] — O = حسابات نظامية خارج الميزانية */
const COA = [
  ['1', 'الأصول', 'A', 1], ['11', 'الأصول المتداولة', 'A', 1],
  ['1111', 'النقدية والصناديق', 'A', 1],
  ['1121', 'الحسابات البنكية', 'A', 1], ['11210001', 'البنك الرئيسي', 'A'], ['11210009', 'مدى (تسويات نقاط البيع)', 'A'],
  ['1131', 'العملاء والذمم المدينة', 'A', 1], ['11310001', 'العملاء', 'A'], ['11310002', 'ذمة تابي', 'A'], ['11310003', 'ذمة تمارا', 'A'],
  ['1141', 'مخزون السجاد', 'A', 1], ['11410001', 'مخزون السجاد', 'A'], ['11410002', 'مخزون المصليات', 'A'],
  ['1142', 'مخزون الموكيت', 'A', 1], ['11420001', 'مخزون الموكيت', 'A'],
  ['1143', 'مخزون الفينيل والأرضيات', 'A', 1], ['11430001', 'مخزون الفينيل والأرضيات', 'A'],
  ['1144', 'مخزون الإنجيلة الصناعية', 'A', 1], ['11440001', 'مخزون الإنجيلة الصناعية', 'A'],
  ['1145', 'مخزون مستلزمات التركيب', 'A', 1], ['11450001', 'مخزون مستلزمات التركيب', 'A'],
  ['1146', 'مخزون مستلزمات المفروشات', 'A', 1], ['11460001', 'مخزون المفروشات الأخرى', 'A'],
  ['1147', 'حسابات المخزون المساندة', 'A', 1], ['11470001', 'بضاعة في الطريق بين الفروع', 'A'], ['11470002', 'مخزون تحت الفحص', 'A'],
  ['1151', 'تسويات المخزون', 'A', 1], ['11510001', 'تسويات الجرد (وسيط)', 'A'],
  ['1161', 'مخصصات انخفاض قيمة المخزون', 'A', 1], ['11610001', 'مخصص انخفاض المخزون (دائن)', 'A'],
  ['1171', 'المدفوعات المقدمة', 'A', 1], ['11710001', 'دفعات مقدمة للموردين', 'A'],
  ['1181', 'الضرائب المدينة', 'A', 1], ['11810001', 'ضريبة القيمة المضافة – المدخلات', 'A'],
  ['1191', 'ذمم وأرصدة مدينة أخرى', 'A', 1], ['11910001', 'سلف الموظفين', 'A'], ['11910002', 'العهد', 'A'], ['11910003', 'مطالبات موردين وتأمين', 'A'],
  ['12', 'الأصول غير المتداولة', 'A', 1],
  ['1221', 'الأثاث والتجهيزات', 'A', 1], ['12210001', 'الأثاث والتجهيزات', 'A'], ['12210002', 'الديكورات والتحسينات', 'A'],
  ['1231', 'الأجهزة والتقنية', 'A', 1], ['12310001', 'الأجهزة والمعدات', 'A'],
  ['1241', 'السيارات ووسائل النقل', 'A', 1], ['12410001', 'السيارات', 'A'],
  ['1251', 'معدات المستودعات', 'A', 1], ['12510001', 'معدات المستودعات', 'A'],
  ['1261', 'مجمع الإهلاك', 'A', 1], ['12610001', 'مجمع الإهلاك (دائن)', 'A'],
  ['1271', 'الأصول غير الملموسة', 'A', 1], ['12710001', 'البرامج والتراخيص', 'A'],
  ['1281', 'أصول حق الاستخدام', 'A', 1], ['12810001', 'أصول حق الاستخدام (الإيجارات)', 'A'],
  ['2', 'الالتزامات', 'L', 1], ['21', 'الالتزامات المتداولة', 'L', 1],
  ['2111', 'الموردون', 'L', 1], ['21110001', 'الموردون التجاريون', 'L'],
  ['2121', 'أوراق الدفع', 'L', 1], ['21210001', 'أوراق الدفع', 'L'],
  ['2131', 'المصروفات المستحقة', 'L', 1], ['21310001', 'مصروفات مستحقة', 'L'],
  ['2141', 'الالتزامات تجاه الموظفين', 'L', 1], ['21410001', 'الرواتب المستحقة', 'L'], ['21410002', 'التأمينات الاجتماعية', 'L'], ['21410003', 'عمولات مستحقة للموظفين', 'L'],
  ['2151', 'الضرائب والرسوم', 'L', 1], ['21510001', 'ضريبة القيمة المضافة – المخرجات', 'L'], ['21510002', 'تسوية ضريبة القيمة المضافة', 'L'],
  ['2161', 'دفعات العملاء المقدمة', 'L', 1], ['21610001', 'عربون العملاء', 'L'],
  ['2171', 'التزامات تشغيلية أخرى', 'L', 1], ['21710001', 'بضاعة مستلمة لم تفوتر', 'L'],
  ['22', 'الالتزامات طويلة الأجل', 'L', 1],
  ['2211', 'التمويلات والقروض', 'L', 1], ['22110001', 'القروض', 'L'],
  ['2221', 'التزامات عقود الإيجار', 'L', 1], ['22210001', 'التزامات عقود الإيجار', 'L'],
  ['2231', 'التزامات الموظفين طويلة الأجل', 'L', 1], ['22310001', 'مخصص مكافأة نهاية الخدمة', 'L'],
  ['3', 'حقوق الملكية', 'E', 1],
  ['3111', 'رأس المال', 'E', 1], ['31110001', 'رأس المال', 'E'],
  ['3211', 'جاري الشركاء', 'E', 1], ['32110001', 'جاري المالك', 'E'],
  ['3311', 'الاحتياطيات', 'E', 1], ['33110001', 'الاحتياطي النظامي', 'E'],
  ['3411', 'الأرباح والخسائر المرحلة', 'E', 1], ['34110001', 'الأرباح المرحلة', 'E'],
  ['3491', 'حسابات الافتتاح', 'E', 1], ['34910001', 'الأرصدة الافتتاحية (وسيط)', 'E'],
  ['3511', 'نتيجة السنة', 'E', 1], ['35110001', 'نتيجة السنة (آلي)', 'E'],
  ['4', 'الإيرادات', 'R', 1],
  ['4111', 'مبيعات السجاد', 'R', 1], ['41110001', 'مبيعات السجاد', 'R'], ['41110002', 'مبيعات المصليات', 'R'],
  ['4121', 'مبيعات الموكيت', 'R', 1], ['41210001', 'مبيعات الموكيت', 'R'],
  ['4131', 'مبيعات الفينيل والأرضيات', 'R', 1], ['41310001', 'مبيعات الفينيل والأرضيات', 'R'],
  ['4141', 'مبيعات الإنجيلة الصناعية', 'R', 1], ['41410001', 'مبيعات الإنجيلة الصناعية', 'R'],
  ['4151', 'مبيعات مستلزمات التركيب', 'R', 1], ['41510001', 'مبيعات مستلزمات التركيب', 'R'],
  ['4161', 'مبيعات المفروشات الأخرى', 'R', 1], ['41610001', 'مبيعات المفروشات الأخرى', 'R'],
  ['4211', 'إيرادات المشاريع والخدمات', 'R', 1], ['42110001', 'إيراد التركيب', 'R'], ['42110002', 'إيراد التوصيل', 'R'], ['42110003', 'إيراد المشاريع', 'R'],
  ['4311', 'إيرادات أخرى', 'R', 1], ['43110001', 'إيرادات أخرى', 'R'],
  ['4411', 'حسابات مقابلة للإيرادات', 'R', 1], ['44110001', 'مردودات المبيعات', 'R'], ['44110002', 'خصومات ومسموحات المبيعات', 'R'],
  ['5', 'تكلفة المبيعات والخدمات', 'X', 1],
  ['5111', 'تكلفة السجاد', 'X', 1], ['51110001', 'تكلفة السجاد', 'X'], ['51110002', 'تكلفة المصليات', 'X'],
  ['5121', 'تكلفة الموكيت', 'X', 1], ['51210001', 'تكلفة الموكيت', 'X'],
  ['5131', 'تكلفة الفينيل والأرضيات', 'X', 1], ['51310001', 'تكلفة الفينيل والأرضيات', 'X'],
  ['5141', 'تكلفة الإنجيلة الصناعية', 'X', 1], ['51410001', 'تكلفة الإنجيلة الصناعية', 'X'],
  ['5151', 'تكلفة مستلزمات التركيب', 'X', 1], ['51510001', 'تكلفة مستلزمات التركيب', 'X'],
  ['5161', 'تكلفة المفروشات الأخرى', 'X', 1], ['51610001', 'تكلفة المفروشات الأخرى', 'X'],
  ['5211', 'تكاليف الخدمات والمشاريع', 'X', 1], ['52110001', 'أجور تركيب خارجية', 'X'], ['52110002', 'نقل المشاريع', 'X'], ['52110003', 'عمالة المشاريع', 'X'],
  ['5311', 'فروقات وتعديلات تكلفة المخزون', 'X', 1], ['53110001', 'فروقات أسعار الشراء', 'X'],
  ['6', 'المصروفات التشغيلية والإدارية', 'X', 1],
  ['6111', 'الرواتب والمزايا', 'X', 1], ['61110001', 'الرواتب والأجور', 'X'], ['61110002', 'العمل الإضافي والبدلات', 'X'], ['61110003', 'التأمينات الاجتماعية — حصة المنشأة', 'X'],
  ['6211', 'الإيجار والتشغيل', 'X', 1], ['62110001', 'الإيجارات', 'X'], ['62110002', 'الكهرباء والمياه', 'X'], ['62110003', 'الصيانة', 'X'], ['62110004', 'الضيافة والنظافة', 'X'],
  ['6311', 'النقل والخدمات اللوجستية', 'X', 1], ['63110001', 'النقل والمحروقات', 'X'],
  ['6411', 'التسويق والمبيعات', 'X', 1], ['64110001', 'التسويق والإعلان', 'X'], ['64110002', 'عمولات مبيعات الموظفين', 'X'], ['64110003', 'العينات المجانية', 'X'], ['64110009', 'عمولات تابي وتمارا ومدى', 'X'],
  ['6511', 'المصروفات الإدارية والعمومية', 'X', 1], ['65110001', 'القرطاسية والمستلزمات', 'X'], ['65110002', 'الرسوم الحكومية', 'X'], ['65110003', 'العمولات البنكية', 'X'], ['65110004', 'بضاعة مستخدمة داخلياً', 'X'], ['65110009', 'مصروفات متنوعة', 'X'],
  ['6611', 'تقنية المعلومات', 'X', 1], ['66110001', 'الاتصالات والإنترنت', 'X'],
  ['7', 'الخسائر والمصروفات الأخرى', 'X', 1],
  ['7111', 'خسائر المخزون والجرد', 'X', 1], ['71110001', 'عجز الجرد', 'X'], ['71110002', 'التالف', 'X'], ['71110003', 'المفقود', 'X'], ['71110004', 'تكوين مخصص الانخفاض', 'X'],
  ['7211', 'الإهلاك والإطفاء', 'X', 1], ['72110001', 'مصروف الإهلاك', 'X'],
  ['7311', 'المصروفات التمويلية والأخرى', 'X', 1], ['73110001', 'مصروفات تمويلية', 'X'], ['73110009', 'فروقات الصندوق', 'X'],
  ['8', 'الإيرادات والمكاسب الأخرى', 'R', 1],
  ['8111', 'الإيرادات الأخرى', 'R', 1], ['81110001', 'مكاسب أخرى', 'R'],
  ['8211', 'أرباح وفروقات المخزون', 'R', 1], ['82110001', 'زيادة الجرد', 'R'], ['82110002', 'رد مخصص الانخفاض', 'R'],
  ['9', 'حسابات رقابية وإدارية (خارج الميزانية)', 'O', 1],
  ['90000001', 'بضائع أمانة لدى الشركة', 'O'], ['90000002', 'بضائع الشركة لدى الغير', 'O'], ['90000003', 'ضمانات بنكية صادرة', 'O'], ['90000004', 'ضمانات بنكية مستلمة', 'O'],
  ['90000005', 'التزامات تعاقدية غير منفذة', 'O'], ['90000006', 'أوامر شراء غير مستلمة', 'O'], ['90000007', 'أوامر بيع غير منفذة', 'O'], ['90000099', 'مقابل الحسابات النظامية', 'O']
];
ACC_TYPES.O = 'نظامية (خارج الميزانية)';
function baseChart() { return COA.map(([code, name, type, group]) => ({ code, name, type, group: !!group })); }

/* ---------- حسابات الربط ---------- */
const LINK_DEF = {
  cashGroup: ['1111', 'مجموعة صناديق الفروع'], bank: ['11210001', 'البنك (التحويل البنكي)'], mada: ['11210009', 'مدى / نقاط البيع'],
  ar: ['11310001', 'العملاء'], tabby: ['11310002', 'ذمة تابي'], tamara: ['11310003', 'ذمة تمارا'],
  transit: ['11470001', 'بضاعة في الطريق'], countSusp: ['11510001', 'تسويات الجرد (وسيط)'], vatIn: ['11810001', 'ضريبة المدخلات'],
  empAdv: ['11910001', 'سلف الموظفين'], custody: ['11910002', 'العهد'], fixedAsset: ['12210001', 'الأصل الثابت الافتراضي'], accumDep: ['12610001', 'مجمع الإهلاك'],
  ap: ['21110001', 'الموردون'], salaries: ['21410001', 'الرواتب المستحقة'], commPay: ['21410003', 'عمولات مستحقة للموظفين'], vatOut: ['21510001', 'ضريبة المخرجات'], deposits: ['21610001', 'عربون العملاء'], grni: ['21710001', 'بضاعة مستلمة لم تفوتر'],
  capital: ['31110001', 'رأس المال'], owner: ['32110001', 'جاري المالك'], retained: ['34110001', 'الأرباح المرحلة'], yearResult: ['35110001', 'نتيجة السنة'], openBal: ['34910001', 'الأرصدة الافتتاحية'],
  services: ['42110001', 'إيراد الخدمات (التركيب)'], otherRev: ['43110001', 'إيرادات أخرى'], salesRet: ['44110001', 'مردودات المبيعات'],
  extInstall: ['52110001', 'أجور تركيب خارجية'], projTransport: ['52110002', 'نقل المشاريع'], projLabor: ['52110003', 'عمالة المشاريع'], priceDiff: ['53110001', 'فروقات أسعار الشراء'],
  salaryExp: ['61110001', 'الرواتب والأجور'], commExp: ['64110002', 'عمولات مبيعات الموظفين'], otExp: ['61110002', 'العمل الإضافي والبدلات'], gosiExp: ['61110003', 'التأمينات الاجتماعية — حصة المنشأة'], gosiPay: ['21410002', 'التأمينات الاجتماعية المستحقة'], rentExp: ['62110001', 'الإيجارات'], maintExp: ['62110003', 'الصيانة'], mktExp: ['64110001', 'التسويق والإعلان'], sampleExp: ['64110003', 'العينات المجانية'], internalUse: ['65110004', 'بضاعة مستخدمة داخلياً'], miscExp: ['65110009', 'مصروفات متنوعة (افتراضي سند الصرف)'],
  invShort: ['71110001', 'عجز الجرد'], invDamage: ['71110002', 'التالف'], invLost: ['71110003', 'المفقود'], depExp: ['72110001', 'مصروف الإهلاك'], cashDiff: ['73110009', 'فروقات الصندوق'],
  invGain: ['82110001', 'زيادة الجرد'], nrvProv: ['11610001', 'مخصص انخفاض المخزون'], nrvExp: ['71110004', 'تكوين مخصص الانخفاض'], nrvRev: ['82110002', 'رد مخصص الانخفاض']
};
/** القسم ← حسابات المخزون والمبيعات والتكلفة */
const DEPT_LINK_DEF = {
  'موكيت سادة': ['11420001', '41210001', '51210001'], 'موكيت سجاد': ['11420001', '41210001', '51210001'], 'بلاطات الموكيت': ['11420001', '41210001', '51210001'],
  'قطع سجاد': ['11410001', '41110001', '51110001'], 'سجاد المساجد': ['11410001', '41110001', '51110001'], 'مصليات': ['11410002', '41110002', '51110002'],
  'فينيل (مشمع)': ['11430001', '41310001', '51310001'], 'الإنجيلة الصناعية': ['11440001', '41410001', '51410001'],
  'لباد وبراويز': ['11450001', '41510001', '51510001'], 'المشاريع': ['11460001', '41610001', '51610001'], 'خدمات التركيب': ['11460001', '42110001', '52110001']
};
const DEPT_FALLBACK = ['11460001', '41610001', '51610001'];
const DK = { inv: 0, sales: 1, cogs: 2 };
function links() { S.settings.links = S.settings.links || {}; return S.settings.links; }
/** حساب ربط حسب المفتاح */
function L(key) { const v = links()[key]; return v && acc(v) ? v : (LINK_DEF[key] || [])[0]; }
/** حساب القسم: kind = inv | sales | cogs */
function DL(dept, kind) { const m = (S.settings.deptLinks || {})[dept]; const v = m && m[kind]; if (v && acc(v)) return v; return (DEPT_LINK_DEF[dept] || DEPT_FALLBACK)[DK[kind]]; }
const itemAcc = (itemOrId, kind) => { const it = typeof itemOrId === 'string' ? item(itemOrId) : itemOrId; return DL(it && it.dept, kind); };
/** كل حسابات المخزون (بدون في الطريق) */
const invAccs = () => [...new Set(DEPTS.map(d => DL(d, 'inv')).concat(DEPT_FALLBACK[0]))];
const invBalance = (o = {}) => r2(sum(invAccs().concat(L('transit')), a => accBalance(a, o)));
const isCashAcc = code => code.startsWith(L('cashGroup')) || code === L('bank') || code === L('mada') || (acc(code) && acc(code).cash);
const cashAccs = () => postable().filter(a => isCashAcc(a.code));
/** تجميع مبالغ حسب الحساب → أسطر قيد */
function byAcc(pairs, side) {
  const m = {}; for (const [a, v] of pairs) if (a && v) m[a] = (m[a] || 0) + v;
  return Object.entries(m).map(([a, v]) => ({ acc: a, [side]: r2(v) })).filter(l => l[side]);
}
/** تكلفة مستند لكل قسم: [[حساب، قيمة]] */
const cogsPairs = (d, kind) => d.lines.map(l => { const it = item(l.itemId); return isStock(it) ? [DL(it.dept, kind), num(l.qty) * num(l.cost ?? it.cost)] : null; }).filter(Boolean);
/** صافي مبيعات البضاعة لكل قسم بعد توزيع خصم المستند، والمجموع = goods بالضبط */
function salesPairs(d, goods, kind = 'sales') {
  const ls = d.lines.filter(l => (item(l.itemId) || {}).unit !== 'خدمة'), base = sum(ls, l => lineTotal(l));
  if (!ls.length || !goods) return goods ? [[DEPT_FALLBACK[1], goods]] : [];
  const m = {}; for (const l of ls) { const a = kind === 'ret' ? L('salesRet') : DL((item(l.itemId) || {}).dept, 'sales'); m[a] = (m[a] || 0) + (base ? lineTotal(l) / base : 1 / ls.length) * goods; }
  const ks = Object.keys(m); let acc2 = 0; ks.forEach((k, i) => { if (i < ks.length - 1) { m[k] = r2(m[k]); acc2 += m[k]; } else m[k] = r2(goods - acc2); });
  return Object.entries(m);
}

/* ---------- الأبعاد: مراكز التكلفة ---------- */
const costCenters = () => (S.settings.costCenters || []);
const ccName = c => (costCenters().find(x => x.code === c) || {}).name || c || '';
const ccOptions = (v, any) => opt('', any ? 'كل مراكز التكلفة' : '— بدون —', v) + costCenters().map(c => opt(c.code, c.code + ' ' + c.name, v)).join('');

/* ---------- نقل البيانات من الدليل القديم (4–6 خانات) ---------- */
const OLD_MAP = {
  '110201': '11210001', '110202': '11210009', '1104': '11310001', '1105': '11310002', '1106': '11910001', '1107': '11910002', '1108': '11810001',
  '1301': '12210001', '1302': '12410001', '1303': '12310001', '1304': '12210002', '1309': '12610001',
  '2101': '21110001', '2102': '21710001', '2103': '21510001', '2104': '21410001', '2105': '22110001',
  '3101': '31110001', '3102': '32110001', '3103': '34110001', '3104': '34910001',
  '4102': '42110001', '4103': '44110001', '4104': '43110001',
  '6101': '61110001', '6102': '62110001', '6103': '62110002', '6104': '66110001', '6105': '62110003', '6106': '63110001', '6107': '64110001', '6108': '65110001',
  '6109': '65110002', '6110': '72110001', '6111': '65110003', '6112': '62110004', '6113': '61110002', '6114': '52110001', '6198': '73110009', '6199': '65110009'
};
const OLD_GROUPS = ['1', '11', '1101', '1102', '12', '13', '2', '21', '3', '4', '5', '6'];
const isOldChart = st => (st.accounts || []).some(a => a.code === '1201' || a.code === '4101') && !(st.settings || {}).coaVer;
/** يرجع { map, custom } لحساب قديم مفرد (بدون أقسام) */
function migrateCOA() {
  if (S.settings.coaVer >= COA_VER) return null;
  if (!isOldChart(S)) { if (!S.accounts.length) S.accounts = baseChart(); S.settings.coaVer = COA_VER; return null; }
  const rep = { journals: 0, lines: 0, split: 0, custom: [], at: new Date().toISOString() };
  const old = S.accounts.slice();
  S.accounts = baseChart();
  const map = { ...OLD_MAP };
  // صناديق الفروع
  S.branches.forEach((b, i) => { const oc = b.cashAcc; b.cashAcc = '1111' + String(i + 1).padStart(4, '0'); if (oc) map[oc] = b.cashAcc; if (!acc(b.cashAcc)) S.accounts.push({ code: b.cashAcc, name: 'صندوق ' + b.name, type: 'A' }); });
  // حسابات أضافها المستخدم
  const grpFor = a => /^1101/.test(a.code) ? '1111' : /^1102/.test(a.code) ? '1121' : /^13/.test(a.code) ? '1221' : /^5/.test(a.code) ? '5211' : /^6/.test(a.code) ? '6511' : { A: '1191', L: '2131', E: '3311', R: '4311', X: '6511' }[a.type] || '6511';
  for (const a of old) {
    if (a.group || map[a.code] || ['1201', '4101', '5101', '5102'].includes(a.code) || OLD_GROUPS.includes(a.code)) continue;
    const g = grpFor(a); let n = 101; while (acc(g + String(n).padStart(4, '0'))) n++;
    const code = g + String(n).padStart(4, '0'); map[a.code] = code; S.accounts.push({ ...a, code }); rep.custom.push(a.code + ' ← ' + code + ' ' + a.name);
  }
  const M = c => map[c] || c;
  // القيود: الحسابات المفردة بالجدول، والمخزون/المبيعات/التكلفة تُوزّع على الأقسام من المستند
  const docById = {}; for (const d of S.docs) docById[d.id] = d;
  const movesBy = {}; for (const m of S.moves) (movesBy[m.refId] || (movesBy[m.refId] = [])).push(m);
  const splitBy = (pairs, total) => { const s = sum(pairs, p => p[1]); if (!pairs.length || !s) return null; const out = {}; let used = 0; pairs.forEach(([a, v], i) => { out[a] = (out[a] || 0) + v; }); const ks = Object.keys(out); return ks.map((k, i) => { let v = i < ks.length - 1 ? r2(out[k] / s * total) : 0; if (i < ks.length - 1) used += v; else v = r2(total - used); return [k, v]; }); };
  const valPairs = (j, kind) => { const ms = (movesBy[j.refId] || []).concat(j.refType === 'inv' && docById[j.refId] ? [] : []); const ps = ms.map(m => [DL((item(m.itemId) || {}).dept, kind), Math.abs(m.qty * m.cost)]); if (!ps.length && docById[j.refId]) return cogsPairs(docById[j.refId], kind); return ps; };
  for (const j of S.journals) {
    let touched = false; const out = [];
    for (const l of j.lines) {
      if (l.acc === '1201' || l.acc === '5101' || l.acc === '4101') {
        const kind = l.acc === '1201' ? 'inv' : l.acc === '5101' ? 'cogs' : 'sales', amt = l.dr || l.cr, side = l.dr ? 'dr' : 'cr';
        const d = docById[j.refId];
        const pairs = kind === 'sales' ? (d ? salesPairs(d, amt) : []) : valPairs(j, kind);
        const sp = kind === 'sales' ? (pairs.length ? pairs : null) : splitBy(pairs, amt);
        if (sp && sp.length) { for (const [a, v] of sp) if (v) out.push({ ...l, acc: a, dr: side === 'dr' ? v : 0, cr: side === 'cr' ? v : 0 }); rep.split++; }
        else out.push({ ...l, acc: DEPT_FALLBACK[DK[kind]] });
        touched = true;
      } else if (l.acc === '5102') {
        const d = docById[j.refId];
        let a = L('priceDiff');
        if (j.refType === 'adj' || (d && d.type === 'adj')) { const reason = d ? d.reason : ''; a = l.cr ? L('invGain') : reason === 'تالف' ? L('invDamage') : reason === 'مفقود' ? L('invLost') : L('invShort'); }
        out.push({ ...l, acc: a }); touched = true;
      } else { const n = M(l.acc); if (n !== l.acc) touched = true; out.push({ ...l, acc: n }); }
    }
    if (touched) { j.lines = out; rep.journals++; rep.lines += out.length; }
  }
  // الحقول التي تحمل أرقام حسابات
  for (const d of S.docs) { for (const k of ['acc', 'fromAcc', 'toAcc']) if (d[k]) d[k] = M(d[k]); for (const l of d.jl || []) if (l.acc) l.acc = M(l.acc); }
  for (const a of S.assets || []) { a.acc = M(a.acc); if (a.payAcc) a.payAcc = M(a.payAcc); }
  for (const b of S.budgets || []) b.acc = b.acc === '4101' ? '41210001' : b.acc === '5101' ? '51210001' : M(b.acc);
  for (const r of S.requests || []) { if (r.posted) { r.posted.dr = M(r.posted.dr); r.posted.cr = M(r.posted.cr); } if (r.data) for (const k in r.data) if (typeof r.data[k] === 'string' && map[r.data[k]] && /^\d{4,6}$/.test(r.data[k])) r.data[k] = map[r.data[k]]; }
  S.settings.coaVer = COA_VER; S.settings.coaMigration = rep;
  return rep;
}

/** ترقية الدليل عند الفتح: نسخة احتياطية ثم نقل، ويُوقف في الوضع السحابي */
const COA_BACKUP_KEY = 'backup-pre-coa-v2';
/** يضيف حسابات الدليل الجديدة الناقصة لبيانات قائمة (بدون تغيير أي حساب موجود) */
function ensureCoaAccounts() {
  if (!S || !S.accounts || !S.accounts.length || isOldChart(S)) return 0;
  // في السحابة: الحسابات يضيفها المالك/المدير العام/المحاسب فقط (غيرهم يرفضه السيرفر)
  if (typeof Cloud !== 'undefined' && Cloud.on && !['owner', 'gm', 'accountant'].includes((me() || {}).role)) return 0;
  const have = new Set(S.accounts.map(a => a.code)); let n = 0;
  for (const a of baseChart()) if (!have.has(a.code)) { S.accounts.push(a); n++; }
  return n;
}
function coaUpgrade() {
  if (S && S.settings && (S.settings.coaVer || 0) >= COA_VER) { ensureCoaAccounts(); return null; }
  if (!S || !S.settings) return null;
  if (!isOldChart(S)) { if (S.accounts.length) S.settings.coaVer = COA_VER; return null; }
  if (typeof Cloud !== 'undefined' && Cloud.on) {
    S.settings.coaBlocked = true;
    setTimeout(() => toast('دليل الحسابات قديم والبيانات سحابية: النقل للدليل الجديد يحتاج ترحيل على الخادم. لا ترحّل قيوداً قبل التواصل مع الدعم.', 'err'), 800);
    return null;
  }
  const raw = JSON.stringify(S);
  Store.putRaw(COA_BACKUP_KEY, raw);
  const before = coaSnapshot();
  const rep = migrateCOA();
  if (rep) {
    const after = coaSnapshot();
    rep.check = { before, after, ok: Math.abs(before.assets - after.assets) < 0.05 && Math.abs(before.inv - after.inv) < 0.05 && Math.abs(before.pnl - after.pnl) < 0.05 && after.balanced };
    rep.backupKey = COA_BACKUP_KEY;
    delete S.settings.coaBlocked;
    if (typeof logAct === 'function') logAct('نقل دليل الحسابات للدليل الجديد', rep.journals + ' قيد');
    if (typeof Store !== 'undefined') Store.save(S);
  }
  return rep;
}
/** لقطة للتحقق: الأصول، المخزون، صافي الربح، التوازن */
function coaSnapshot() {
  const tb = trialBalance({});
  const dr = r2(sum(tb, t => t.dr)), cr = r2(sum(tb, t => t.cr));
  const bal = p => r2(sum(tb.filter(t => t.acc.startsWith(p)), t => t.dr - t.cr));
  const inv = isOldChart(S) ? bal('1201') : invBalance();
  return { dr, cr, balanced: Math.abs(dr - cr) < 0.01, assets: bal('1'), liab: -bal('2'), pnl: r2(-bal('4') - bal('5') - bal('6') - bal('7') - bal('8')), inv };
}

/* ---------- شاشة دليل الحسابات والربط (الإعدادات) ---------- */
function linksTab(B) {
  const boss = ['owner', 'gm'].includes((me() || {}).role), dis = boss ? '' : 'disabled';
  const post = postable().filter(a => a.type !== 'O');
  const accSel = (name, v, f = () => true, extra = '') => `<select name="${name}" ${dis} ${extra}>${post.filter(f).map(a => opt(a.code, a.code + ' ' + a.name, v)).join('')}</select>`;
  const grpSel = (name, v) => `<select name="${name}" ${dis}>${S.accounts.filter(a => a.group && a.code.length === 4).sort(by(a => a.code)).map(a => opt(a.code, a.code + ' ' + a.name, v)).join('')}</select>`;
  const dl = S.settings.deptLinks || {};
  const rep = S.settings.coaMigration;
  const cc = costCenters();
  B.innerHTML = `${S.settings.coaBlocked ? '<div class="alert bad">⚠ دليل الحسابات قديم ولم يُنقل لأن البيانات سحابية. لا ترحّل قيوداً قبل ترحيل الخادم.</div>' : ''}
    <p class="muted small">النظام يرحّل لهذه الحسابات تلقائياً. التغيير يسري على القيود الجديدة فقط، والقيود السابقة تبقى على حساباتها.${boss ? '' : ' <b>التعديل للمالك والمدير العام.</b>'}</p>
    <details class="lb-sec" open><summary>حسابات الربط العامة (${Object.keys(LINK_DEF).length})</summary>
      <table class="tbl"><thead><tr><th>الاستخدام</th><th>الحساب</th></tr></thead><tbody>
      ${Object.entries(LINK_DEF).map(([k, [, t]]) => `<tr><td>${esc(t)}</td><td>${k === 'cashGroup' ? grpSel('lk_' + k, L(k)) : accSel('lk_' + k, L(k))}</td></tr>`).join('')}
      </tbody></table></details>
    <details class="lb-sec" open><summary>حسابات الأقسام (المخزون · المبيعات · التكلفة)</summary>
      <table class="tbl"><thead><tr><th>القسم</th><th>المخزون</th><th>المبيعات</th><th>تكلفة المبيعات</th></tr></thead><tbody>
      ${DEPTS.map((d, i) => `<tr><td>${esc(d)}</td><td>${accSel('dl_' + i + '_inv', DL(d, 'inv'), a => /^11[4-6]/.test(a.code))}</td><td>${accSel('dl_' + i + '_sales', DL(d, 'sales'), a => /^4[12]/.test(a.code))}</td><td>${accSel('dl_' + i + '_cogs', DL(d, 'cogs'), a => /^5/.test(a.code))}</td></tr>`).join('')}
      </tbody></table></details>
    ${boss ? '<button class="btn primary" id="lk-save">حفظ الربط</button> <button class="btn" id="lk-reset">إرجاع الافتراضي</button>' : ''}
    <details class="lb-sec" open><summary>مراكز التكلفة (${cc.length})</summary>
      <p class="muted small">بُعد اختياري يظهر في القيود والسندات وبيانات البيع، ويُفلتر عليه ميزان المراجعة.</p>
      ${cc.length ? table([{ k: 'code', t: 'الرمز' }, { k: 'name', t: 'الاسم' }, { k: 'n', t: 'السطور المرحّلة', v: c => String(S.journals.reduce((n, j) => n + j.lines.filter(l => l.cc === c.code).length, 0)) }], cc, { onRow: boss ? 1 : 0 }) : '<p class="muted">لا توجد مراكز تكلفة.</p>'}
      ${boss ? '<button class="btn" id="cc-new">+ مركز تكلفة</button>' : ''}</details>
    <details class="lb-sec" ${rep ? 'open' : ''}><summary>نقل البيانات للدليل الجديد</summary>
      ${rep ? `<p>تم النقل: ${esc((rep.at || '').replace('T', ' ').slice(0, 16))} — ${rep.journals} قيد، ${rep.split} سطر وُزّع على الأقسام.</p>
        ${rep.check ? `<table class="tbl"><thead><tr><th>البند</th><th>قبل</th><th>بعد</th></tr></thead><tbody>${[['إجمالي المدين', 'dr'], ['إجمالي الأصول', 'assets'], ['قيمة المخزون', 'inv'], ['صافي الربح', 'pnl']].map(([t, k]) => `<tr><td>${t}</td><td>${money(rep.check.before[k])}</td><td>${money(rep.check.after[k])}</td></tr>`).join('')}</tbody></table><p>${rep.check.ok ? badge('مطابق ✔', 'ok') : badge('غير مطابق — راجع الدعم', 'err')}</p>` : ''}
        ${rep.custom.length ? `<p class="small">حسابات مضافة نُقلت:</p><ul class="small">${rep.custom.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${boss ? '<button class="btn" id="coa-bk">تنزيل النسخة قبل النقل</button>' : ''}` : '<p class="muted">البيانات على الدليل الجديد من البداية — ما احتاجت نقل.</p>'}
    </details>`;
  if (!boss) return;
  $('#lk-save').onclick = () => {
    const f = readForm(B), lk = {}, dm = {};
    for (const k of Object.keys(LINK_DEF)) { const v = f['lk_' + k]; if (v && v !== LINK_DEF[k][0]) lk[k] = v; }
    DEPTS.forEach((d, i) => { const def = DEPT_LINK_DEF[d] || DEPT_FALLBACK, m = {}; ['inv', 'sales', 'cogs'].forEach(kind => { const v = f['dl_' + i + '_' + kind]; if (v && v !== def[DK[kind]]) m[kind] = v; }); if (Object.keys(m).length) dm[d] = m; });
    S.settings.links = lk; S.settings.deptLinks = dm;
    logAct('تعديل حسابات الربط', JSON.stringify({ lk, dm })); commit(); toast('حُفظ الربط'); ROUTES.settings();
  };
  $('#lk-reset').onclick = async () => { if (!(await confirmBox('إرجاع كل حسابات الربط للافتراضي؟'))) return; S.settings.links = {}; S.settings.deptLinks = {}; logAct('إرجاع حسابات الربط للافتراضي'); commit(); ROUTES.settings(); };
  const ed = async c => {
    const isNew = !c;
    const r = await editModal(isNew ? 'مركز تكلفة جديد' : c.name, [{ k: 'code', t: 'الرمز', req: 1 }, { k: 'name', t: 'الاسم', req: 1 }], { ...(c || {}) }, { onSave: o => {
      o.code = String(o.code).trim();
      const list = S.settings.costCenters = S.settings.costCenters || [];
      if (list.some(x => x.code === o.code && x !== c)) throw new Error('الرمز مستخدم');
      if (isNew) list.push({ code: o.code, name: o.name });
      else { if (o.code !== c.code && S.journals.some(j => j.lines.some(l => l.cc === c.code))) throw new Error('ما ينفع تغيير رمز مركز عليه قيود'); c.code = o.code; c.name = o.name; }
      logAct(isNew ? 'إضافة مركز تكلفة' : 'تعديل مركز تكلفة', o.code + ' ' + o.name);
    } });
    if (r) ROUTES.settings();
  };
  if (cc.length) bindRows(B.querySelector('details:nth-of-type(3)'), cc, ed);
  $('#cc-new').onclick = () => ed();
  const bk = $('#coa-bk'); if (bk) bk.onclick = async () => { const t = await Store.getRaw(COA_BACKUP_KEY); if (!t) return toast('النسخة غير موجودة على هذا الجهاز', 'err'); downloadFile('tadhamon-before-coa-' + today() + '.json', t); };
}
