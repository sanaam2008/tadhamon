-- =====================================================================
-- نظام التضامن — المزامنة السحابية (Supabase)
-- جدول سجلات موحد + صلاحيات على مستوى الصفوف + ترحيل ذرّي يمنع بيع نفس الرول مرتين
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;

-- ---------- السجلات: كل عنصر في النظام (مستند، قيد، حركة، صنف...) صف مستقل ----------
create table if not exists public.records (
  coll text not null,
  id text not null,
  data jsonb not null,
  branch text generated always as (data->>'branch') stored,
  to_branch text generated always as (data->>'toBranch') stored,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (coll, id)
);
create index if not exists records_updated_idx on public.records (updated_at);
create index if not exists records_moves_roll on public.records ((data->>'rollId')) where coll = 'moves';
create index if not exists records_moves_item on public.records ((data->>'itemId'), (data->>'branch')) where coll = 'moves';
-- الترقيم لا يتكرر
create unique index if not exists records_doc_no on public.records ((data->>'type'), (data->>'no')) where coll = 'docs' and coalesce(data->>'no', '') <> '';
create unique index if not exists records_je_no on public.records ((data->>'no')) where coll = 'journals';
create unique index if not exists records_req_no on public.records ((data->>'no')) where coll = 'requests' and coalesce(data->>'no', '') <> '';

-- ---------- ربط حسابات الدخول بمستخدمي النظام ----------
create table if not exists public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  app_user_id text not null unique,
  username text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

/* رمز التهيئة لمرة وحدة: إذا وُضع، لا يُنشأ المالك إلا به (يمنع أي أحد يسبقك على قاعدة جديدة) */
create table if not exists public.setup_code (id int primary key default 1 check (id = 1), hash text not null);
alter table public.setup_code enable row level security;
revoke all on public.setup_code from public, anon, authenticated;

-- ---------- دوال الصلاحيات ----------
create or replace function public.app_user_id() returns text
language sql stable security definer set search_path = public as $$
  select app_user_id from public.members where user_id = auth.uid() and active
$$;
create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select r.data->>'role' from public.members m
  join public.records r on r.coll = 'users' and r.id = m.app_user_id
  where m.user_id = auth.uid() and m.active and coalesce((r.data->>'active')::boolean, true)
$$;
create or replace function public.app_branches() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array(select jsonb_array_elements_text(r.data->'branches')), '{}')
  from public.members m join public.records r on r.coll = 'users' and r.id = m.app_user_id
  where m.user_id = auth.uid() and m.active
$$;
create or replace function public.is_member() returns boolean language sql stable as $$ select public.app_role() is not null $$;
create or replace function public.is_admin() returns boolean language sql stable as $$ select coalesce(public.app_role() in ('owner', 'gm'), false) $$;
create or replace function public.is_priv() returns boolean language sql stable as $$ select coalesce(public.app_role() in ('owner', 'gm', 'accountant'), false) $$;

/* من يكتب ماذا: الإدارة والمحاسبة كل شيء، والباقي حسب فروعه (المستلم في التحويل يقدر يستلم) */
create or replace function public.can_write(p_coll text, p_id text, p_branch text, p_to text) returns boolean
language plpgsql stable set search_path = public as $$
declare b text[];
begin
  if not public.is_member() then return false; end if;
  if p_coll = 'meta' then return p_id <> 'settings' or public.is_admin(); end if;
  if p_coll in ('branches', 'accounts') then return public.is_priv(); end if;
  if p_coll = 'users' then return public.is_admin() or p_id = public.app_user_id(); end if;
  if public.is_priv() then return true; end if;
  b := public.app_branches();
  if cardinality(b) = 0 or coalesce(p_branch, '') = '' then return true; end if;
  return p_branch = any (b) or coalesce(p_to, '') = any (b);
end $$;

-- ---------- حماية: لا يعدل أحد صلاحياته، والحركات والقيود لا تُعدّل بعد الترحيل ----------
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
  if new.coll = 'meta' and new.id = 'seq' and tg_op = 'UPDATE' then
    -- الترقيم لا يرجع للخلف أبداً: نأخذ الأكبر لكل بادئة
    select coalesce(jsonb_object_agg(k, greatest(coalesce((old.data->>k)::numeric, 0), coalesce((new.data->>k)::numeric, 0))), '{}'::jsonb)
      into new.data
      from (select jsonb_object_keys(old.data) k union select jsonb_object_keys(new.data)) keys;
  end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists records_guard on public.records;
create trigger records_guard before insert or update on public.records for each row execute function public.records_guard();

-- ---------- RLS ----------
alter table public.records enable row level security;
alter table public.members enable row level security;
drop policy if exists rec_select on public.records;
drop policy if exists rec_insert on public.records;
drop policy if exists rec_update on public.records;
create policy rec_select on public.records for select to authenticated using ((select public.is_member()));
create policy rec_insert on public.records for insert to authenticated with check (public.can_write(coll, id, data->>'branch', data->>'toBranch'));
create policy rec_update on public.records for update to authenticated using ((select public.is_member())) with check (public.can_write(coll, id, data->>'branch', data->>'toBranch'));
-- لا يوجد حذف: النظام لا يحذف، والإلغاء يعكس
drop policy if exists mem_select on public.members;
create policy mem_select on public.members for select to authenticated using (user_id = auth.uid() or public.is_admin());
revoke all on public.records from anon;
revoke all on public.members from anon;
grant select, insert, update on public.records to authenticated;
grant select on public.members to authenticated;

-- ---------- الحفظ الذرّي مع فحص المخزون والرولات ----------
create or replace function public.commit_records(p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare k text; bad text;
begin
  if not public.is_member() then raise exception 'NOT_MEMBER: الحساب غير مفعّل'; end if;
  -- أقفال مرتبة على كل رول وصنف/فرع يخرج منه مخزون (تمنع البيع المتزامن لنفس الرول)
  for k in
    select distinct key from (
      select 'roll:' || (x->'data'->>'rollId') as key from jsonb_array_elements(p_rows) x
        where x->>'coll' = 'moves' and coalesce(x->'data'->>'rollId', '') <> '' and (x->'data'->>'qty')::numeric < 0
      union
      select 'stk:' || (x->'data'->>'itemId') || ':' || (x->'data'->>'branch') from jsonb_array_elements(p_rows) x
        where x->>'coll' = 'moves' and (x->'data'->>'qty')::numeric < 0
    ) t order by 1
  loop
    perform pg_advisory_xact_lock(hashtext(k));
  end loop;

  insert into public.records (coll, id, data)
    select x->>'coll', x->>'id', x->'data' from jsonb_array_elements(p_rows) x
  on conflict (coll, id) do update set data = excluded.data;

  select string_agg(msg, ' | ') into bad from (
    select 'الرول ' || coalesce((select r.data->>'no' from public.records r where r.coll = 'rolls' and r.id = m.rid), m.rid) || ' لا يكفي — ينقص ' || round(-m.s, 2) || ' م (بيع من جهاز آخر)' as msg
    from (
      select mv.data->>'rollId' rid, sum((mv.data->>'qty')::numeric) s
      from public.records mv
      where mv.coll = 'moves' and mv.data->>'rollId' in (
        select x->'data'->>'rollId' from jsonb_array_elements(p_rows) x
        where x->>'coll' = 'moves' and coalesce(x->'data'->>'rollId', '') <> '' and (x->'data'->>'qty')::numeric < 0)
      group by mv.data->>'rollId'
    ) m where m.s < -0.0001
    union all
    select 'رصيد غير كافٍ في الفرع للصنف ' || coalesce((select r.data->>'name' from public.records r where r.coll = 'items' and r.id = s.item), s.item)
    from (
      select mv.data->>'itemId' item, mv.data->>'branch' br, sum((mv.data->>'qty')::numeric) s
      from public.records mv
      where mv.coll = 'moves' and (mv.data->>'itemId', mv.data->>'branch') in (
        select x->'data'->>'itemId', x->'data'->>'branch' from jsonb_array_elements(p_rows) x
        where x->>'coll' = 'moves' and (x->'data'->>'qty')::numeric < 0)
      group by 1, 2
    ) s where s.s < -0.0001
  ) problems;
  if bad is not null then raise exception 'STOCK: %', bad; end if;
  return jsonb_build_object('ok', true, 'n', jsonb_array_length(p_rows), 'at', now());
end $$;
grant execute on function public.commit_records(jsonb) to authenticated;

-- ---------- حسابات الدخول (اسم دخول + كلمة مرور، بدون بريد تأكيد) ----------
create or replace function public._create_login(p_username text, p_password text, p_app_user_id text) returns uuid
language plpgsql security definer set search_path = public, extensions, auth as $$
declare uid uuid := gen_random_uuid(); em text := lower(p_username) || '@tadhamon1st.app';
begin
  if p_username !~ '^[A-Za-z0-9._-]{3,30}$' then raise exception 'اسم الدخول بالإنجليزي من 3 إلى 30 حرف'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'كلمة المرور 8 أحرف على الأقل'; end if;
  if exists (select 1 from public.members where username = lower(p_username)) then raise exception 'اسم الدخول مستخدم'; end if;
  if exists (select 1 from public.members where app_user_id = p_app_user_id) then raise exception 'المستخدم له حساب دخول مسبقاً'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em, crypt(p_password, gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true), 'email', now(), now(), now());
  insert into public.members (user_id, app_user_id, username) values (uid, p_app_user_id, lower(p_username));
  return uid;
end $$;
revoke execute on function public._create_login(text, text, text) from public, anon, authenticated;

create or replace function public.cloud_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('initialized', exists (select 1 from public.members), 'version', 2, 'code', exists (select 1 from public.setup_code))
$$;
grant execute on function public.cloud_status() to anon, authenticated;

/* أول تشغيل فقط: إنشاء المالك (يتعطل تلقائياً بعد أول عضو) */
drop function if exists public.bootstrap_owner(text, text, jsonb);
create or replace function public.bootstrap_owner(p_username text, p_password text, p_user jsonb, p_code text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare h text;
begin
  perform pg_advisory_xact_lock(hashtext('bootstrap'));
  if exists (select 1 from public.members) then raise exception 'FORBIDDEN: النظام مهيأ مسبقاً'; end if;
  select hash into h from public.setup_code where id = 1;
  if h is not null and (coalesce(p_code, '') = '' or crypt(p_code, h) <> h) then raise exception 'FORBIDDEN: رمز التهيئة غير صحيح'; end if;
  if p_user->>'role' <> 'owner' or coalesce(p_user->>'id', '') = '' then raise exception 'بيانات المالك غير صحيحة'; end if;
  perform set_config('app.bypass', 'on', true);
  insert into public.records (coll, id, data) values ('users', p_user->>'id', p_user)
    on conflict (coll, id) do update set data = excluded.data;
  perform public._create_login(p_username, p_password, p_user->>'id');
  delete from public.setup_code where id = 1;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.bootstrap_owner(text, text, jsonb, text) to anon, authenticated;

create or replace function public.admin_create_login(p_username text, p_password text, p_app_user_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN: للمالك والمدير العام فقط'; end if;
  if not exists (select 1 from public.records where coll = 'users' and id = p_app_user_id) then raise exception 'احفظ المستخدم أولاً ثم أنشئ حساب الدخول'; end if;
  perform public._create_login(p_username, p_password, p_app_user_id);
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.admin_create_login(text, text, text) to authenticated;

create or replace function public.admin_set_password(p_app_user_id text, p_password text) returns jsonb
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN: للمالك والمدير العام فقط'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'كلمة المرور 8 أحرف على الأقل'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now()
   where id = (select user_id from public.members where app_user_id = p_app_user_id);
  if not found then raise exception 'المستخدم ليس له حساب دخول'; end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.admin_set_password(text, text) to authenticated;

create or replace function public.admin_set_active(p_app_user_id text, p_active boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN: للمالك والمدير العام فقط'; end if;
  if p_app_user_id = public.app_user_id() and not p_active then raise exception 'لا يمكنك إيقاف حسابك'; end if;
  update public.members set active = p_active where app_user_id = p_app_user_id;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.admin_set_active(text, boolean) to authenticated;

create or replace function public.admin_members() returns table (app_user_id text, username text, active boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select app_user_id, username, active, created_at from public.members where public.is_admin() order by created_at
$$;
grant execute on function public.admin_members() to authenticated;

create or replace function public.whoami() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('app_user_id', public.app_user_id(), 'role', public.app_role())
$$;
grant execute on function public.whoami() to authenticated;

-- ---------- التحديث اللحظي بين الفروع ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'records') then
    alter publication supabase_realtime add table public.records;
  end if;
end $$;

-- ---------- تشديد الصلاحيات (توصيات فاحص Supabase) ----------
alter function public.is_member() set search_path = public;
alter function public.is_admin() set search_path = public;
alter function public.is_priv() set search_path = public;
-- الدوال لا تُستدعى إلا بمن يحتاجها: الزائر يرى حالة التهيئة وإنشاء المالك الأول فقط
revoke execute on all functions in schema public from public, anon;
grant execute on function public.cloud_status() to anon, authenticated;
grant execute on function public.bootstrap_owner(text, text, jsonb, text) to anon, authenticated;
grant execute on function public.app_user_id(), public.app_role(), public.app_branches(), public.is_member(), public.is_admin(), public.is_priv(), public.can_write(text, text, text, text) to authenticated;
grant execute on function public.commit_records(jsonb), public.admin_create_login(text, text, text), public.admin_set_password(text, text), public.admin_set_active(text, boolean), public.admin_members(), public.whoami() to authenticated;
revoke execute on function public._create_login(text, text, text) from authenticated;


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


-- =====================================================================
-- أصناف التصفية: يحددها المالك والمدير العام والمحاسب ومدير الفرع فقط
-- (السعر يتطبق تلقائياً في البيع، فما يصير البائع يحدد تصفية لنفسه)
-- =====================================================================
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
  if p_coll = 'clearance' then return coalesce(public.app_role() in ('owner', 'gm', 'accountant', 'branch_manager'), false); end if;
  if public.is_priv() then return true; end if;
  b := public.app_branches();
  if cardinality(b) = 0 or coalesce(p_branch, '') = '' then return true; end if;
  return p_branch = any (b) or coalesce(p_to, '') = any (b);
end $$;
