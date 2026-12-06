-- =====================================================================
-- فصل الرواتب عن ملف الموظف + الأهداف
-- • الراتب والبدلات والآيبان في سجل empPay: يقرؤه ويكتبه المالك والمدير العام والمحاسب والموارد البشرية فقط
-- • لو وصل ملف موظف فيه راتب (نسخة قديمة من النظام) يُنقل تلقائياً لـ empPay ويُحذف من الملف
-- • الأهداف (targets) تكتبها الإدارة ومدير المبيعات والمحاسب، والبائع يقرأ هدفه الشخصي وأهداف الفرع والقسم والشركة فقط
-- =====================================================================

create or replace function public.can_read(p_coll text, p_data jsonb) returns boolean
language plpgsql stable set search_path = public as $$
declare r text;
begin
  r := public.app_role();
  if r is null then return false; end if;
  if r in ('owner', 'gm', 'accountant') then return true; end if;
  if p_coll in ('payruns', 'empPay') then return r = 'hr'; end if;
  if p_coll in ('loans', 'overtime') then return r in ('hr', 'branch_manager'); end if;
  if p_coll in ('commCycles', 'commLines', 'commPays', 'commAdj') then
    if r in ('hr', 'sales_manager', 'branch_manager') then return true; end if;
    if p_coll = 'commCycles' then return false; end if;
    return coalesce(p_data->>'emp', '') <> '' and p_data->>'emp' = public.app_emp_id();
  end if;
  -- أهداف البائعين الشخصية: البائع يشوف هدفه وأهداف الفرع والقسم والشركة فقط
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
  if p_coll = 'meta' then return p_id <> 'settings' or public.is_admin(); end if;
  if p_coll in ('branches', 'accounts') then return public.is_priv(); end if;
  if p_coll = 'users' then return public.is_admin() or p_id = public.app_user_id(); end if;
  if p_coll = 'empPay' then return coalesce(public.app_role() in ('owner', 'gm', 'accountant', 'hr'), false); end if;
  if p_coll in ('commPlans', 'commCycles', 'commLines', 'commPays', 'commAdj', 'targets') then return coalesce(public.app_role() in ('owner', 'gm', 'accountant', 'sales_manager'), false); end if;
  if public.is_priv() then return true; end if;
  b := public.app_branches();
  if cardinality(b) = 0 or coalesce(p_branch, '') = '' then return true; end if;
  return p_branch = any (b) or coalesce(p_to, '') = any (b);
end $$;

create or replace function public.records_guard() returns trigger
language plpgsql set search_path = public as $$
declare priv jsonb;
begin
  if current_setting('app.bypass', true) = 'on' then
    new.updated_at := now(); new.updated_by := auth.uid(); return new;
  end if;
  if new.coll = 'users' and not public.is_admin() then
    if tg_op = 'INSERT' and not exists (select 1 from public.records where coll = 'users' and id = new.id) then raise exception 'FORBIDDEN: إضافة المستخدمين للمالك والمدير العام فقط'; end if;
    if tg_op = 'UPDATE' and (new.data - 'signature') is distinct from (old.data - 'signature') then
      raise exception 'FORBIDDEN: لا يمكنك تعديل صلاحياتك';
    end if;
  end if;
  -- الراتب لا يُخزن في ملف الموظف: يُنقل لسجل empPay المحمي
  if new.coll = 'employees' and new.data ?| array['salary', 'housing', 'transport', 'otherAllow', 'iban', 'bank', 'idNo', 'gosiNo'] then
    select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into priv from jsonb_each(new.data) e(k, v)
      where k in ('salary', 'housing', 'transport', 'otherAllow', 'iban', 'bank', 'idNo', 'gosiNo');
    if not public.can_write('empPay', new.id, null, null) then raise exception 'FORBIDDEN: الرواتب للموارد البشرية والمحاسبة والإدارة فقط'; end if;
    insert into public.records (coll, id, data) values ('empPay', new.id, priv || jsonb_build_object('id', new.id, 'emp', new.id))
      on conflict (coll, id) do update set data = public.records.data || excluded.data;
    new.data := new.data - array['salary', 'housing', 'transport', 'otherAllow', 'iban', 'bank', 'idNo', 'gosiNo'];
  end if;
  if tg_op = 'UPDATE' and new.coll = 'moves' and new.data is distinct from old.data then
    raise exception 'IMMUTABLE: حركات المخزون لا تُعدّل — الإلغاء بحركة عكسية';
  end if;
  if tg_op = 'UPDATE' and new.coll = 'journals' and (new.data - 'reversedBy') is distinct from (old.data - 'reversedBy') then
    raise exception 'IMMUTABLE: القيود لا تُعدّل — الإلغاء بقيد عكسي';
  end if;
  if tg_op = 'UPDATE' and new.coll in ('commLines', 'commCycles') and old.data->>'status' = 'approved' and new.data is distinct from old.data then
    raise exception 'IMMUTABLE: العمولة المعتمدة لا تُعدّل — استخدم تسوية';
  end if;
  if tg_op = 'UPDATE' and new.coll = 'commPays' and (new.data ? '_deleted' or (old.data->>'status' = 'cancelled' and new.data is distinct from old.data)) then
    raise exception 'IMMUTABLE: سجلات صرف العمولات لا تُحذف — الإلغاء بقيد عكسي';
  end if;
  if tg_op = 'UPDATE' and new.coll = 'commAdj' and old.data->>'status' = 'booked' and new.data is distinct from old.data then
    raise exception 'IMMUTABLE: التسوية المحتسبة في دورة معتمدة لا تُعدّل';
  end if;
  if tg_op = 'UPDATE' and new.coll = 'commPlans' and coalesce(old.data->>'approvedAt', '') <> ''
     and (new.data - 'status' - 'to' - 'stoppedBy' - 'stoppedAt' - 'supersededBy') is distinct from (old.data - 'status' - 'to' - 'stoppedBy' - 'stoppedAt' - 'supersededBy') then
    raise exception 'IMMUTABLE: الخطة المعتمدة لا تتغير — أنشئ نسخة جديدة منها';
  end if;
  if new.coll = 'meta' and new.id = 'seq' and tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(k, greatest(coalesce((old.data->>k)::numeric, 0), coalesce((new.data->>k)::numeric, 0))), '{}'::jsonb)
      into new.data
      from (select jsonb_object_keys(old.data) k union select jsonb_object_keys(new.data)) keys;
  end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;

-- نقل الرواتب الموجودة حالياً في ملفات الموظفين
do $$ begin
  perform set_config('app.bypass', 'on', true);
  insert into public.records (coll, id, data)
    select 'empPay', r.id, coalesce((select jsonb_object_agg(k, v) from jsonb_each(r.data) e(k, v) where k in ('salary', 'housing', 'transport', 'otherAllow', 'iban', 'bank', 'idNo', 'gosiNo')), '{}'::jsonb) || jsonb_build_object('id', r.id, 'emp', r.id)
    from public.records r where r.coll = 'employees' and r.data ?| array['salary', 'housing', 'transport', 'otherAllow', 'iban', 'bank', 'idNo', 'gosiNo']
  on conflict (coll, id) do update set data = public.records.data || excluded.data;
  update public.records set data = data - array['salary', 'housing', 'transport', 'otherAllow', 'iban', 'bank', 'idNo', 'gosiNo']
    where coll = 'employees' and data ?| array['salary', 'housing', 'transport', 'otherAllow', 'iban', 'bank', 'idNo', 'gosiNo'];
  perform set_config('app.bypass', 'off', true);
end $$;
