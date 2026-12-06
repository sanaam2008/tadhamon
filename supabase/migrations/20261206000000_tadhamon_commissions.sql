-- =====================================================================
-- وحدة العمولات والحوافز + قراءة حسب الدور (إصلاح الأمان 1)
-- • البائع يقرأ سطور عمولاته وصرفه وتسوياته فقط
-- • المسيرات للإدارة والمحاسبة والموارد البشرية فقط
-- • العمولة المعتمدة لا تُعدّل ولا تُحذف، والمصروفة لا تُحذف، والخطة المعتمدة لا تتغير
-- =====================================================================

-- الموظف المرتبط بحساب الدخول الحالي
create or replace function public.app_emp_id() returns text
language sql stable security definer set search_path = public as $$
  select nullif(r.data->>'empId', '') from public.members m
  join public.records r on r.coll = 'users' and r.id = m.app_user_id
  where m.user_id = auth.uid() and m.active
$$;

-- من يقرأ ماذا
create or replace function public.can_read(p_coll text, p_data jsonb) returns boolean
language plpgsql stable set search_path = public as $$
declare r text;
begin
  r := public.app_role();
  if r is null then return false; end if;
  if r in ('owner', 'gm', 'accountant') then return true; end if;
  if p_coll = 'payruns' then return r = 'hr'; end if;
  if p_coll in ('loans', 'overtime') then return r in ('hr', 'branch_manager'); end if;
  if p_coll in ('commCycles', 'commLines', 'commPays', 'commAdj') then
    if r in ('hr', 'sales_manager', 'branch_manager') then return true; end if;
    if p_coll = 'commCycles' then return false; end if;
    return coalesce(p_data->>'emp', '') <> '' and p_data->>'emp' = public.app_emp_id();
  end if;
  return true;
end $$;

-- من يكتب ماذا (نفس القديمة + العمولات للإدارة ومدير المبيعات والمحاسب فقط)
create or replace function public.can_write(p_coll text, p_id text, p_branch text, p_to text) returns boolean
language plpgsql stable set search_path = public as $$
declare b text[];
begin
  if not public.is_member() then return false; end if;
  if p_coll = 'meta' then return p_id <> 'settings' or public.is_admin(); end if;
  if p_coll in ('branches', 'accounts') then return public.is_priv(); end if;
  if p_coll = 'users' then return public.is_admin() or p_id = public.app_user_id(); end if;
  if p_coll in ('commPlans', 'commCycles', 'commLines', 'commPays', 'commAdj') then return coalesce(public.app_role() in ('owner', 'gm', 'accountant', 'sales_manager'), false); end if;
  if public.is_priv() then return true; end if;
  b := public.app_branches();
  if cardinality(b) = 0 or coalesce(p_branch, '') = '' then return true; end if;
  return p_branch = any (b) or coalesce(p_to, '') = any (b);
end $$;

-- الحماية على مستوى السجل
create or replace function public.records_guard() returns trigger
language plpgsql set search_path = public as $$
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
  if tg_op = 'UPDATE' and new.coll = 'moves' and new.data is distinct from old.data then
    raise exception 'IMMUTABLE: حركات المخزون لا تُعدّل — الإلغاء بحركة عكسية';
  end if;
  if tg_op = 'UPDATE' and new.coll = 'journals' and (new.data - 'reversedBy') is distinct from (old.data - 'reversedBy') then
    raise exception 'IMMUTABLE: القيود لا تُعدّل — الإلغاء بقيد عكسي';
  end if;
  -- العمولات: المعتمد لا يتغير، والتعديل بتسوية موثقة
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

drop policy if exists rec_select on public.records;
create policy rec_select on public.records for select to authenticated using ((select public.is_member()) and public.can_read(coll, data));

revoke execute on function public.app_emp_id(), public.can_read(text, jsonb) from public, anon;
grant execute on function public.app_emp_id(), public.can_read(text, jsonb) to authenticated;
