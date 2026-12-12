/* =====================================================================
   خزنة التكاليف وترحيل التكلفة في الخادم
   1) حقول التكلفة (متوسط تكلفة الصنف، تكلفة الحركة، تكلفة سطر المستند، تكلفة سجل السعر/الجرد)
      تُفصل عن السجل العام وتُحفظ في سجل خاص coll='costs' لا يقرؤه إلا المالك والمدير العام والمحاسب
      (أو من مُنح canCost صراحةً)
   2) غير المخوّل بالتكلفة (بائع، أمين مستودع، مدير فرع…) يرحّل مستنداته بدون أي تكلفة:
      الخادم يحسب تكلفة كل حركة (متوسط مرجّح / سعر الشراء / تكلفة الإرسال / تكلفة البيع الأصلي)
      ويعبّئ مبالغ قيود التكلفة من الحركات المرتبطة، ويعكسها عند الإلغاء
   3) قيود التكلفة والمخزون والمشتريات لا يقرؤها إلا المخوّل بالتكلفة، ومستندات المشتريات
      وطلبات عروض الأسعار لمن لديه وحدة المشتريات فقط
   ===================================================================== */

-- المخوّل بالتكلفة
create or replace function public.can_cost() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select (u.data->>'role') in ('owner', 'gm', 'accountant') or coalesce((u.data->>'canCost')::boolean, false)
    from public.members m join public.records u on u.coll = 'users' and u.id = m.app_user_id
    where m.user_id = auth.uid() and m.active and coalesce((u.data->>'active')::boolean, true)), false)
$$;

-- من يرى مستندات المشتريات: المخوّل بالتكلفة أو من لديه وحدة المشتريات (تخصيص المستخدم ← افتراضي الدور)
create or replace function public.can_purch() returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_cost() or coalesce((
    select case when jsonb_typeof(u.data->'mods') = 'array' then (u.data->'mods') ? 'purchases'
                else (u.data->>'role') in ('branch_manager', 'storekeeper') end
    from public.members m join public.records u on u.coll = 'users' and u.id = m.app_user_id
    where m.user_id = auth.uid() and m.active), false)
$$;

create or replace function public.can_read(p_coll text, p_data jsonb) returns boolean
language plpgsql stable set search_path = public as $$
declare r text;
begin
  r := public.app_role();
  if r is null then return false; end if;
  if p_coll = 'costs' then return public.can_cost(); end if;
  if p_coll = 'versions' then return r in ('owner', 'gm'); end if;
  if p_coll = 'userPins' then return public.is_admin() or p_data->>'id' = public.app_user_id(); end if;
  if p_coll = 'approvals' then return r in ('owner', 'gm') or p_data->>'forId' = public.app_user_id(); end if;
  if p_coll = 'log' then return public.has_perm('view_log', array['owner', 'gm', 'accountant']) or p_data->>'userId' = public.app_user_id(); end if;
  if r in ('owner', 'gm', 'accountant') then return true; end if;
  -- التكلفة: قيود التكلفة/المخزون/المشتريات وسجل تعديل التكلفة للمخوّل فقط
  if p_coll = 'journals' and p_data ? 'cost' then return public.can_cost(); end if;
  if p_coll = 'priceHist' and p_data->>'kind' = 'cost' then return public.can_cost(); end if;
  if (p_coll = 'docs' and p_data->>'type' in ('po', 'grn', 'bill', 'pret')) or p_coll = 'rfqs' then return public.can_purch(); end if;
  if p_coll = 'journals' and r = 'hr' then return coalesce(p_data->>'refType', '') in ('pay', 'loan', 'eos', 'comm', 'commpay'); end if;
  if p_coll in ('payruns', 'empPay', 'eosSettles') then return r = 'hr'; end if;
  if p_coll in ('loans', 'overtime') then return r in ('hr', 'branch_manager'); end if;
  if p_coll in ('commCycles', 'commLines', 'commPays', 'commAdj') then
    if r in ('hr', 'sales_manager', 'branch_manager') then return true; end if;
    if p_coll = 'commCycles' then return false; end if;
    return coalesce(p_data->>'emp', '') <> '' and p_data->>'emp' = public.app_emp_id();
  end if;
  if p_coll = 'targets' and coalesce(p_data->>'scope', '') = 'emp' and r not in ('hr', 'sales_manager', 'branch_manager') then
    return p_data->>'emp' = public.app_emp_id();
  end if;
  return true;
end $$;

create or replace function public.can_write(p_coll text, p_id text, p_branch text, p_to text) returns boolean
language plpgsql stable set search_path = public as $$
declare b text[];
begin
  if not public.is_member() then return false; end if;
  if p_coll in ('approvals', 'versions') then return false; end if;
  if p_coll = 'costs' then return public.can_cost(); end if;
  if p_coll = 'userPins' then return public.is_admin() or p_id = public.app_user_id(); end if;
  if p_coll = 'meta' then return p_id <> 'settings' or public.is_admin(); end if;
  if p_coll in ('branches', 'accounts') then return public.is_priv(); end if;
  if p_coll = 'users' then return public.is_admin() or p_id = public.app_user_id(); end if;
  if p_coll = 'empPay' then return coalesce(public.app_role() in ('owner', 'gm', 'accountant', 'hr'), false); end if;
  if p_coll in ('commPlans', 'commCycles', 'commLines', 'commPays', 'commAdj', 'targets') then return coalesce(public.app_role() in ('owner', 'gm', 'accountant', 'sales_manager'), false); end if;
  if p_coll = 'clearance' then return coalesce(public.app_role() in ('owner', 'gm', 'accountant', 'branch_manager'), false); end if;
  if public.is_priv() then return true; end if;
  b := public.app_branches();
  if cardinality(b) = 0 or coalesce(p_branch, '') = '' then return true; end if;
  return p_branch = any (b) or coalesce(p_to, '') = any (b);
end $$;

/* ---------- أدوات الخزنة ---------- */
create or replace function public.cost_get(p_key text) returns jsonb
language sql stable security definer set search_path = public as $$
  select data from public.records where coll = 'costs' and id = p_key
$$;

-- دمج في سجل الخزنة (الحقول المتداخلة lc/snap/extra تُدمج دمجاً عميقاً)
create or replace function public.cost_put(p_key text, p_patch jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare prev text;
begin
  if p_patch is null or p_patch = '{}'::jsonb then return; end if;
  prev := coalesce(current_setting('app.bypass', true), '');
  perform set_config('app.bypass', 'on', true);
  insert into public.records (coll, id, data) values ('costs', p_key, p_patch || jsonb_build_object('id', p_key))
  on conflict (coll, id) do update set data = public.records.data || excluded.data
    || case when excluded.data ? 'lc' then jsonb_build_object('lc', coalesce(public.records.data->'lc', '{}') || (excluded.data->'lc')) else '{}' end
    || case when excluded.data ? 'snap' then jsonb_build_object('snap', coalesce(public.records.data->'snap', '{}') || (excluded.data->'snap')) else '{}' end
    || case when excluded.data ? 'extra' then jsonb_build_object('extra', coalesce(public.records.data->'extra', '{}') || (excluded.data->'extra')) else '{}' end;
  perform set_config('app.bypass', prev, true);
end $$;

-- متوسط التكلفة الحالي للصنف
create or replace function public.cost_avg(p_item text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((data->>'cost')::numeric, 0) from public.records where coll = 'costs' and id = 'items:' || p_item
$$;

-- رصيد الصنف (كل الفروع) من الحركات القائمة
create or replace function public.cost_qty(p_item text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum((data->>'qty')::numeric), 0) from public.records
  where coll = 'moves' and data->>'itemId' = p_item and not (data ? '_deleted')
$$;

-- هل القيد قيد تكلفة/مخزون/مشتريات؟
create or replace function public.cost_je(d jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select d ? 'cost'
    or coalesce(d->>'refType', '') in ('dn', 'trf', 'iss', 'adj', 'grn', 'ob', 'bill', 'pret', 'nrv', 'landed', 'reval', 'reclass', 'yclose', 'cut', 'rsplit')
    or coalesce(d->>'memo', '') like 'تكلفة%' or coalesce(d->>'memo', '') like 'إرجاع تكلفة%'
    or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(d->'lines') = 'array' then d->'lines' else '[]' end) l where l ? 'mv' or l ? 'rest')
    or exists (select 1 from public.records o where o.coll = 'journals' and o.id = coalesce(d->>'reversalOf', '') and o.data ? 'cost')
$$;

-- تعبئة مبالغ قيد التكلفة من الحركات المرتبطة (lines[].mv + s) وسطر الموازنة (rest)
create or replace function public.cost_fill_je(d jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l jsonb; out jsonb := '[]'; amt numeric; sdr numeric := 0; scr numeric := 0; diff numeric; ri int := -1; lm int := -1; i int := 0; side text;
begin
  for l in select value from jsonb_array_elements(coalesce(d->'lines', '[]')) loop
    if l ? 'mv' then
      select round(coalesce(sum(abs((m.data->>'qty')::numeric * coalesce((v.data->>'cost')::numeric, 0) + coalesce((v.data->>'val')::numeric, 0))), 0), 2) into amt
        from jsonb_array_elements_text(l->'mv') x(mid)
        join public.records m on m.coll = 'moves' and m.id = x.mid
        left join public.records v on v.coll = 'costs' and v.id = 'moves:' || x.mid;
      side := coalesce(l->>'s', 'dr');
      l := (l - 'mv' - 's') || jsonb_build_object('dr', case when side = 'dr' then amt else 0 end, 'cr', case when side = 'cr' then amt else 0 end);
      lm := i;
    end if;
    if l ? 'rest' then ri := i; l := l || '{"dr":0,"cr":0}'; end if;
    sdr := sdr + coalesce((l->>'dr')::numeric, 0); scr := scr + coalesce((l->>'cr')::numeric, 0);
    out := out || jsonb_build_array(l); i := i + 1;
  end loop;
  diff := round(sdr - scr, 2);
  if ri >= 0 then
    out := jsonb_set(out, array[ri::text], ((out->ri) - 'rest') || jsonb_build_object('dr', case when diff < 0 then -diff else 0 end, 'cr', case when diff > 0 then diff else 0 end));
  elsif lm >= 0 and diff <> 0 and abs(diff) <= 0.05 then
    l := out->lm;
    if coalesce((l->>'dr')::numeric, 0) > 0 then l := l || jsonb_build_object('dr', round((l->>'dr')::numeric - diff, 2));
    else l := l || jsonb_build_object('cr', round((l->>'cr')::numeric + diff, 2)); end if;
    out := jsonb_set(out, array[lm::text], l);
  end if;
  select coalesce(jsonb_agg(x), '[]') into out from jsonb_array_elements(out) x
    where coalesce((x->>'dr')::numeric, 0) <> 0 or coalesce((x->>'cr')::numeric, 0) <> 0;
  return d || jsonb_build_object('lines', out, 'cost', true);
end $$;

-- إدراج قيد تكلفة نيابة عن مستخدم لا يقرأ قيود التكلفة (صلاحية الكتابة وفحوص القيد تبقى سارية)
create or replace function public.cost_insert_je(p_id text, d jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare prev text;
begin
  if not public.can_write('journals', p_id, d->>'branch', d->>'toBranch') then
    raise exception 'FORBIDDEN: لا تملك صلاحية الترحيل في هذا الفرع';
  end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(d->'lines', '[]')) l where coalesce((l->>'dr')::numeric, 0) > 0) then return; end if;
  prev := coalesce(current_setting('app.costins', true), '');
  perform set_config('app.costins', 'on', true);
  insert into public.records (coll, id, data) values ('journals', p_id, d) on conflict (coll, id) do nothing;
  perform set_config('app.costins', prev, true);
end $$;

-- عكس قيود التكلفة لمستند ملغي (نيابة عن مستخدم لا يقرؤها)
create or replace function public.cost_reverse(p_je text, p_memo text) returns void
language plpgsql security definer set search_path = public as $$
declare o jsonb; nid text := gen_random_uuid()::text; prev text;
begin
  select data into o from public.records where coll = 'journals' and id = p_je and data ? 'cost' for update;
  if o is null or coalesce(o->>'reversedBy', '') <> '' then return; end if;
  perform public.cost_insert_je(nid, jsonb_build_object('id', nid, 'no', coalesce(o->>'no', 'JE') || '-R', 'date', to_char(current_date, 'YYYY-MM-DD'), 'time', to_char(localtime, 'HH24:MI'),
    'at', now(), 'memo', p_memo, 'ref', o->'ref', 'refType', o->'refType', 'refId', o->'refId', 'branch', o->'branch', 'projectId', o->'projectId', 'cc', o->'cc',
    'lines', (select jsonb_agg(l || jsonb_build_object('dr', coalesce(l->'cr', '0'), 'cr', coalesce(l->'dr', '0'))) from jsonb_array_elements(o->'lines') l),
    'manual', false, 'by', (select data->>'name' from public.records where coll = 'users' and id = public.app_user_id()), 'reversalOf', p_je, 'cost', true, 'srv', true));
  prev := coalesce(current_setting('app.costins', true), '');
  perform set_config('app.costins', 'on', true);
  update public.records set data = data || jsonb_build_object('reversedBy', nid) where coll = 'journals' and id = p_je;
  perform set_config('app.costins', prev, true);
end $$;

/* ---------- المحرك: يعمل قبل كل حماية أخرى (الترتيب الأبجدي للمشغّلات) ---------- */
create or replace function public.records_0cost() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  d jsonb := new.data; costu boolean; isnew boolean; ex jsonb; lc jsonb; o jsonb; l jsonb; i int;
  it text; q numeric; c numeric; v numeric; pq numeric; av numeric; li text; src jsonb;
begin
  if new.coll not in ('items', 'moves', 'docs', 'priceHist', 'counts', 'journals') then return new; end if;
  if current_setting('app.costins', true) = 'on' then return new; end if;
  costu := current_setting('app.bypass', true) = 'on' or auth.uid() is null or public.can_cost();
  isnew := tg_op = 'INSERT' and not exists (select 1 from public.records r where r.coll = new.coll and r.id = new.id);

  /* ===== القيود ===== */
  if new.coll = 'journals' then
    if d ? '_deleted' then return new; end if;
    if costu then
      if public.cost_je(d) or (tg_op = 'UPDATE' and old.data ? 'cost') then new.data := d || '{"cost":true}'; end if;
      return new;
    end if;
    if tg_op = 'INSERT' and not isnew then
      -- قيد تكلفة موجود (مثلاً تعليم reversedBy من جهاز البائع): الخادم يتولاه، يُتجاهل بدون خطأ
      if exists (select 1 from public.records r where r.coll = 'journals' and r.id = new.id and r.data ? 'cost') then return null; end if;
      return new;
    end if;
    if tg_op = 'UPDATE' then return new; end if;
    if coalesce(d->>'reversalOf', '') <> '' then
      select data into o from public.records where coll = 'journals' and id = d->>'reversalOf';
      if o is not null and o ? 'cost' then
        if coalesce(o->>'reversedBy', '') <> '' then return null; end if;   -- عُكس مسبقاً (مثلاً بالخادم عند الإلغاء)
        perform public.cost_insert_je(new.id, d || jsonb_build_object('cost', true,
          'lines', (select jsonb_agg((l - 'mv' - 's' - 'rest') || jsonb_build_object('dr', coalesce(l->'cr', '0'), 'cr', coalesce(l->'dr', '0'))) from jsonb_array_elements(o->'lines') l)));
        perform set_config('app.costins', 'on', true);
        update public.records set data = data || jsonb_build_object('reversedBy', new.id) where coll = 'journals' and id = d->>'reversalOf';
        perform set_config('app.costins', '', true);
        return null;
      end if;
      if o is null and exists (select 1 from jsonb_array_elements(coalesce(d->'lines', '[]')) x where x ? 'mv') then return null; end if;
    end if;
    if exists (select 1 from jsonb_array_elements(coalesce(d->'lines', '[]')) x where x ? 'mv' or x ? 'rest') then d := public.cost_fill_je(d); end if;
    if public.cost_je(d) then
      perform public.cost_insert_je(new.id, d || '{"cost":true}');
      return null;
    end if;
    new.data := d; return new;
  end if;

  /* ===== الأصناف ===== */
  if new.coll = 'items' then
    select coalesce(jsonb_object_agg(k, val), '{}') into ex from jsonb_each(d) e(k, val) where k in ('cost', 'lastCost', 'priceCost');
    new.data := d - array['cost', 'lastCost', 'priceCost'];
    if d ? '_deleted' then return new; end if;
    if costu then perform public.cost_put('items:' || new.id, ex);
    elsif isnew and public.cost_get('items:' || new.id) is null then perform public.cost_put('items:' || new.id, ex - 'priceCost');   -- صنف جديد بتكلفته الأولى
    elsif tg_op = 'UPDATE' and (new.data->'price') is distinct from (old.data->'price') then
      perform public.cost_put('items:' || new.id, jsonb_build_object('priceCost', public.cost_avg(new.id)));
    end if;
    return new;
  end if;

  /* ===== حركات المخزون ===== */
  if new.coll = 'moves' then
    select coalesce(jsonb_object_agg(k, val), '{}') into ex from jsonb_each(d) e(k, val) where k in ('cost', 'val');
    new.data := d - array['cost', 'val', 'pc', 'pval'];
    if d ? '_deleted' then return new; end if;
    if costu then
      perform public.cost_put('moves:' || new.id, ex);
      li := d->>'li';
      if li is not null and coalesce(d->>'refId', '') <> '' and not (d ? 'rev') and ex ? 'cost' then
        perform public.cost_put('docs:' || (d->>'refId'), jsonb_build_object('lc', jsonb_build_object(li, ex->'cost')));
      end if;
      return new;
    end if;
    if not isnew then return new; end if;
    it := d->>'itemId'; q := coalesce((d->>'qty')::numeric, 0); li := d->>'li'; v := null;
    perform pg_advisory_xact_lock(hashtext('cost:' || coalesce(it, '')));
    av := public.cost_avg(it);
    if coalesce(d->>'rev', '') <> '' then
      o := public.cost_get('moves:' || (d->>'rev'));
      c := coalesce((o->>'cost')::numeric, av); v := -(nullif(coalesce((o->>'val')::numeric, 0), 0));
    elsif q > 0 and d->>'refType' in ('grn', 'ob', 'bill') and jsonb_typeof(d->'pc') = 'number' then
      c := round((d->>'pc')::numeric, 2);
      pq := greatest(0, public.cost_qty(it));
      perform public.cost_put('items:' || it, jsonb_build_object('cost', case when pq + q > 0 then round((pq * av + q * c) / (pq + q), 2) else c end, 'lastCost', c));
    elsif q = 0 and d->>'refType' = 'bill' and jsonb_typeof(d->'pval') = 'number' then
      c := 0; v := round((d->>'pval')::numeric, 2);
      pq := public.cost_qty(it);
      if pq > 0 then perform public.cost_put('items:' || it, jsonb_build_object('cost', round(av + v / pq, 2))); end if;
    elsif q > 0 and d->>'refType' = 'trf' and li is not null then
      c := coalesce((public.cost_get('docs:' || (d->>'refId'))->'lc'->>li)::numeric, av);
    elsif q > 0 and d->>'refType' = 'sret' and jsonb_typeof(d->'src') = 'object' then
      c := coalesce((public.cost_get('docs:' || (d->'src'->>'id'))->'lc'->>(d->'src'->>'i'))::numeric, av);
    else
      c := av;
    end if;
    perform public.cost_put('moves:' || new.id, jsonb_build_object('cost', c) || case when v is not null then jsonb_build_object('val', v) else '{}' end);
    if li is not null and coalesce(d->>'refId', '') <> '' and coalesce(d->>'rev', '') = '' and not (q > 0 and d->>'refType' = 'trf') then
      perform public.cost_put('docs:' || (d->>'refId'), jsonb_build_object('lc', jsonb_build_object(li, c)));
    end if;
    return new;
  end if;

  /* ===== المستندات ===== */
  if new.coll = 'docs' then
    if jsonb_typeof(d->'lines') = 'array' then
      lc := '{}'; i := 0;
      for l in select value from jsonb_array_elements(d->'lines') loop
        if l ? 'cost' then
          if jsonb_typeof(l->'cost') = 'number' then lc := lc || jsonb_build_object(i::text, l->'cost'); end if;
          d := jsonb_set(d, array['lines', i::text], l - 'cost');
        end if;
        i := i + 1;
      end loop;
      new.data := d;
      if not (d ? '_deleted') then
        if costu then perform public.cost_put('docs:' || new.id, jsonb_build_object('lc', lc)) where lc <> '{}';
        elsif d->>'type' = 'inv' then
          -- بنود بيان بيع من إشعار تسليم: تكلفتها تكلفة الإشعار
          i := 0; lc := '{}';
          for l in select value from jsonb_array_elements(d->'lines') loop
            src := l->'src';
            if jsonb_typeof(src) = 'object' then
              c := (public.cost_get('docs:' || (src->>'id'))->'lc'->>(src->>'i'))::numeric;
              if c is not null then lc := lc || jsonb_build_object(i::text, c); end if;
            end if;
            i := i + 1;
          end loop;
          if lc <> '{}' then perform public.cost_put('docs:' || new.id, jsonb_build_object('lc', lc)); end if;
        end if;
      end if;
    end if;
    -- إلغاء من مستخدم لا يرى قيود التكلفة: الخادم يعكسها
    if not costu and tg_op = 'UPDATE' and coalesce(old.data->>'status', '') <> 'cancelled' and coalesce(new.data->>'status', '') = 'cancelled'
       and jsonb_typeof(new.data->'jeIds') = 'array' then
      for li in select jsonb_array_elements_text(new.data->'jeIds') loop
        perform public.cost_reverse(li, 'إلغاء ' || coalesce(new.data->>'no', '') || coalesce(' — ' || nullif(new.data->>'cancelReason', ''), ''));
      end loop;
    end if;
    return new;
  end if;

  /* ===== سجل الأسعار ===== */
  if new.coll = 'priceHist' then
    if d->>'kind' = 'cost' then return new; end if;
    new.data := d - 'cost';
    if d ? '_deleted' then return new; end if;
    if costu then perform public.cost_put('priceHist:' || new.id, jsonb_build_object('cost', d->'cost')) where d ? 'cost';
    elsif isnew then perform public.cost_put('priceHist:' || new.id, jsonb_build_object('cost', public.cost_avg(d->>'itemId')));
    end if;
    return new;
  end if;

  /* ===== الجرد ===== */
  if new.coll = 'counts' then
    ex := '{}';
    for i in 0 .. coalesce(jsonb_array_length(case when jsonb_typeof(d->'snap') = 'array' then d->'snap' end), 0) - 1 loop
      if d->'snap'->i ? 'cost' then
        if costu and jsonb_typeof(d->'snap'->i->'cost') = 'number' then ex := jsonb_set(ex, '{snap}', coalesce(ex->'snap', '{}') || jsonb_build_object(d->'snap'->i->>'key', d->'snap'->i->'cost')); end if;
        new.data := jsonb_set(new.data, array['snap', i::text], (new.data->'snap'->i) - 'cost');
      end if;
    end loop;
    for i in 0 .. coalesce(jsonb_array_length(case when jsonb_typeof(d->'extra') = 'array' then d->'extra' end), 0) - 1 loop
      if d->'extra'->i ? 'cost' then
        if costu and jsonb_typeof(d->'extra'->i->'cost') = 'number' then ex := jsonb_set(ex, '{extra}', coalesce(ex->'extra', '{}') || jsonb_build_object(d->'extra'->i->>'key', d->'extra'->i->'cost')); end if;
        new.data := jsonb_set(new.data, array['extra', i::text], (new.data->'extra'->i) - 'cost');
      end if;
    end loop;
    if costu and not (d ? '_deleted') then perform public.cost_put('counts:' || new.id, ex); end if;
    return new;
  end if;
  return new;
end $$;

drop trigger if exists records_0cost on public.records;
create trigger records_0cost before insert or update on public.records for each row execute function public.records_0cost();

-- فحص البيع تحت التكلفة لمن لا يرى التكلفة: يرجع الأصناف فقط بدون أي رقم
create or replace function public.cost_below(p_lines jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_member() then raise exception 'NOT_MEMBER: الحساب غير مفعّل'; end if;
  return coalesce((select jsonb_agg(distinct x->>'itemId') from jsonb_array_elements(coalesce(p_lines, '[]')) x
    where public.cost_avg(x->>'itemId') > 0 and coalesce((x->>'unit')::numeric, 0) < public.cost_avg(x->>'itemId') - 0.005), '[]');
end $$;

revoke all on function public.records_0cost(), public.cost_get(text), public.cost_put(text, jsonb), public.cost_avg(text), public.cost_qty(text),
  public.cost_je(jsonb), public.cost_fill_je(jsonb), public.cost_insert_je(text, jsonb), public.cost_reverse(text, text) from public, anon, authenticated;
revoke all on function public.cost_below(jsonb), public.can_cost(), public.can_purch() from public, anon;
grant execute on function public.cost_below(jsonb), public.can_cost(), public.can_purch() to authenticated;

/* ---------- نقل التكاليف الحالية إلى الخزنة (المحرك نفسه يفصلها عند إعادة الحفظ بصلاحية النظام) ---------- */
do $$ begin
  perform set_config('app.bypass', 'on', true);
  update public.records set data = data
   where (coll = 'items' and data ?| array['cost', 'lastCost', 'priceCost'])
      or (coll = 'moves' and data ?| array['cost', 'val', 'pc', 'pval'])
      or (coll = 'priceHist' and coalesce(data->>'kind', '') <> 'cost' and data ? 'cost')
      or (coll = 'docs' and jsonb_typeof(data->'lines') = 'array' and exists (select 1 from jsonb_array_elements(data->'lines') l where l ? 'cost'))
      or (coll = 'counts' and (exists (select 1 from jsonb_array_elements(case when jsonb_typeof(data->'snap') = 'array' then data->'snap' else '[]' end) s where s ? 'cost')
                            or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(data->'extra') = 'array' then data->'extra' else '[]' end) s where s ? 'cost')))
      or (coll = 'journals' and not (data ? 'cost') and public.cost_je(data));
  perform set_config('app.bypass', 'off', true);
end $$;
