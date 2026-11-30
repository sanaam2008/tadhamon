/* ==========================================================
   حاسبة الأمتار — قواعد ثابتة مشتركة بين النظام والموقع
   شركة التضامن الأول للمفروشات والأثاث
   ========================================================== */
(function (root) {
  'use strict';
  var ROLL_WIDTH = 4;          // عرض الرول دائماً 4 م
  var MAX_SIDE = 8;            // أي ضلع أكثر من 8 م يحسبه الموظف
  var TILE_CARTON_M2 = 5;      // الكرتون = 5 م²
  var MOSQUE_ROW = 4 / 3;      // الصف ≈ 1.33 م (الرول 4 م = 3 صفوف)

  // جدول المقاسات الجاهز: المفتاح "العرض×الطول" بخانتين عشريتين ← الأمتار الطولية
  var SIZES = {
    '2.00x3.00': 3, '3.00x3.00': 3, '3.00x4.00': 3, '3.50x4.00': 3.5, '4.00x4.00': 4,
    '4.00x5.00': 5, '4.00x6.00': 6, '5.00x5.00': 7, '5.00x6.00': 8, '6.00x6.00': 9
  };

  function up(x) { x = Number(x) || 0; return Math.ceil(x * 10 - 1e-9) / 10; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function key(w, l) { return w.toFixed(2) + 'x' + l.toFixed(2); }

  /** حساب غرفة مستطيلة */
  function rect(a, b) {
    a = up(a); b = up(b);
    if (!(a > 0 && b > 0)) return { ok: false, error: 'أدخل العرض والطول' };
    var w = Math.min(a, b), l = Math.max(a, b), area = r2(w * l);
    var res = { ok: true, width: w, length: l, area: area, felt: Math.ceil(area - 1e-9), cartons: Math.ceil(area / TILE_CARTON_M2 - 1e-9), options: [] };
    if (l > MAX_SIDE) { res.ok = false; res.staff = true; res.error = 'يحسبها لك الموظف'; return res; }
    var k = key(w, l);
    if (SIZES[k] != null) { res.meters = SIZES[k]; res.rule = 'من جدول المقاسات الجاهز'; res.layout = w <= ROLL_WIDTH ? 'single' : 'filler'; return res; }
    if (l <= ROLL_WIDTH) { res.meters = w; res.rule = 'الضلع الأطول 4 م أو أقل ← الأمتار = الضلع الأقصر'; res.layout = 'cross'; }
    else if (w <= ROLL_WIDTH) { res.meters = l; res.rule = 'العرض 4 م أو أقل ← قطعة واحدة بطول الغرفة'; res.layout = 'single'; }
    else if (w <= 5) { res.meters = r2(l + (w - ROLL_WIDTH) * 2); res.rule = 'العرض 4.1–5 م ← الطول + (العرض − 4) × 2'; res.layout = 'filler'; }
    else if (w <= 6) { res.meters = r2(l * 1.5); res.rule = 'العرض 5.1–6 م ← الطول × 1.5'; res.layout = 'filler'; }
    else {
      var A = r2(l + (w - ROLL_WIDTH) * 2), B = r2(w * 2);
      res.options = [{ meters: A, label: 'الطول + (العرض − 4) × 2', layout: 'filler' }, { meters: B, label: 'العرض × 2 مع وصلة بالنص', layout: 'center' }];
      var best = A <= B ? res.options[0] : res.options[1];
      res.meters = best.meters; res.layout = best.layout; res.rule = 'العرض أكثر من 6 م ← الأوفر من الخيارين';
    }
    return res;
  }

  /** غرفة على شكل L = مستطيلين */
  function lshape(a, b, c, d) {
    var r1 = rect(a, b), r2_ = rect(c, d);
    if (!r1.ok) return r1; if (!r2_.ok) return r2_;
    return { ok: true, parts: [r1, r2_], meters: r2(r1.meters + r2_.meters), area: r2(r1.area + r2_.area),
      felt: Math.ceil(r1.area + r2_.area - 1e-9), cartons: Math.ceil((r1.area + r2_.area) / TILE_CARTON_M2 - 1e-9), rule: 'شكل L = مستطيلين' };
  }

  /** درج: عدد الدرجات × (النائمة + القائمة + 5 سم لف) ، القطع من رول 4 م */
  function stairs(steps, stepWidth, tread, riser) {
    steps = Math.ceil(Number(steps) || 0); stepWidth = up(stepWidth); tread = Number(tread) || 0.3; riser = Number(riser) || 0.17;
    if (!(steps > 0 && stepWidth > 0)) return { ok: false, error: 'أدخل عدد الدرجات وعرض الدرجة' };
    if (stepWidth > ROLL_WIDTH) return { ok: false, staff: true, error: 'يحسبها لك الموظف' };
    var piece = up(tread + riser + 0.05);
    var perRow = Math.max(1, Math.floor(ROLL_WIDTH / stepWidth + 1e-9));
    var rows = Math.ceil(steps / perRow);
    return { ok: true, steps: steps, piece: piece, perRow: perRow, meters: r2(rows * piece), rule: 'كل ' + perRow + ' درجات من صف بطول ' + piece + ' م' };
  }

  /** فرش مساجد: عرض جدار القبلة × عمق المسجد */
  function mosque(qiblaWall, depth) {
    var W = up(qiblaWall), D = up(depth);
    if (!(W > 0 && D > 0)) return { ok: false, error: 'أدخل عرض جدار القبلة وعمق المصلى' };
    var rows = Math.floor(D / MOSQUE_ROW + 1e-9);
    var strips = Math.ceil(rows / 3);
    return { ok: true, rows: rows, strips: strips, meters: r2(strips * W), area: r2(W * D), rule: 'كل رول 4 م = 3 صفوف (الصف ≈ 1.33 م)' };
  }

  /** التكلفة الكاملة */
  function cost(meters, area, perimeter, p) {
    p = p || {};
    var lines = [];
    function add(t, q, u, pr) { if (pr > 0 && q > 0) lines.push({ t: t, q: q, u: u, price: pr, total: r2(q * pr) }); }
    add('موكيت', meters, 'م طولي', +p.carpet || 0);
    add('لباد', Math.ceil(area - 1e-9), 'م²', +p.felt || 0);
    add('براويز', Math.ceil(perimeter - 1e-9), 'م طولي', +p.frame || 0);
    add('تركيب', Math.ceil(area - 1e-9), 'م²', +p.install || 0);
    var total = lines.reduce(function (s, x) { return s + x.total; }, 0);
    return { lines: lines, total: r2(total) };
  }

  /** رسم مكان الوصلة (SVG) */
  function svg(res, opts) {
    opts = opts || {};
    if (!res || !res.ok || !res.width) return '';
    var w = res.width, l = res.length, S = 300 / Math.max(w, l), pad = 24;
    var W = w * S, H = l * S, green = opts.color || '#1f6b3a';
    var o = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (W + pad * 2) + ' ' + (H + pad * 2) + '" width="100%" style="max-width:340px;direction:ltr" role="img" aria-label="رسم توزيع الموكيت">';
    o += '<rect x="' + pad + '" y="' + pad + '" width="' + W + '" height="' + H + '" fill="#efe9dc" stroke="#333" stroke-width="1.5"/>';
    var main = Math.min(w, ROLL_WIDTH) * S;
    if (res.layout === 'cross') {
      o += '<rect x="' + pad + '" y="' + pad + '" width="' + W + '" height="' + H + '" fill="' + green + '" fill-opacity=".18"/>';
    } else if (res.layout === 'center') {
      o += '<rect x="' + pad + '" y="' + pad + '" width="' + W + '" height="' + H + '" fill="' + green + '" fill-opacity=".18"/>';
      o += '<line x1="' + pad + '" y1="' + (pad + H / 2) + '" x2="' + (pad + W) + '" y2="' + (pad + H / 2) + '" stroke="#c0392b" stroke-width="2" stroke-dasharray="6 4"/>';
    } else {
      o += '<rect x="' + pad + '" y="' + pad + '" width="' + main + '" height="' + H + '" fill="' + green + '" fill-opacity=".22"/>';
      if (w > ROLL_WIDTH) {
        o += '<rect x="' + (pad + main) + '" y="' + pad + '" width="' + (W - main) + '" height="' + H + '" fill="' + green + '" fill-opacity=".10"/>';
        o += '<line x1="' + (pad + main) + '" y1="' + pad + '" x2="' + (pad + main) + '" y2="' + (pad + H) + '" stroke="#c0392b" stroke-width="2" stroke-dasharray="6 4"/>';
      }
    }
    o += '<text x="' + (pad + W / 2) + '" y="' + (pad - 7) + '" font-size="12" text-anchor="middle" fill="#333">' + w + ' م</text>';
    o += '<text x="' + (pad - 6) + '" y="' + (pad + H / 2) + '" font-size="12" text-anchor="middle" fill="#333" transform="rotate(-90 ' + (pad - 6) + ' ' + (pad + H / 2) + ')">' + l + ' م</text>';
    o += '</svg>';
    return o;
  }

  root.TCalc = { ROLL_WIDTH: ROLL_WIDTH, MAX_SIDE: MAX_SIDE, SIZES: SIZES, up: up, rect: rect, lshape: lshape, stairs: stairs, mosque: mosque, cost: cost, svg: svg };
})(typeof window !== 'undefined' ? window : globalThis);
