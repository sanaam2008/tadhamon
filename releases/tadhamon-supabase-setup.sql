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


-- =====================================================================
-- تقوية الصلاحيات في الخادم (تدقيق 2026-12-12)
-- 1) المستندات المرحّلة/الملغاة لا تتغير حقولها المالية، والإلغاء يحتاج صلاحية أو موافقة مدير مسجّلة في الخادم
-- 2) القيود: التوازن إلزامي، واليدوية/الإقفال/إعادة التقييم للمحاسبة والإدارة فقط
-- 3) سجل النشاط للإضافة فقط، والخادم يثبّت اسم المستخدم الفعلي
-- 4) عزل الفروع عند التعديل يُفحص على السجل القديم أيضاً
-- 5) الأسعار وحدود الائتمان للأدوار المخولة، والإعدام والتصفيات بصلاحياتها
-- 6) الأرقام السرية في سجل خاص (userPins) لا يقرؤه إلا صاحبه، والتحقق من رقم المدير في الخادم مع قفل
-- 7) سحب صلاحيات الحذف والتفريغ
-- =====================================================================

-- الصلاحية الفعلية لإجراء: تخصيص المستخدم ← تخصيص الدور في الإعدادات ← الافتراضي
create or replace function public.perm_of(p_user jsonb, k text, dflt text[]) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare r text := p_user->>'role'; rx jsonb;
begin
  if r is null then return false; end if;
  if r = 'owner' then return true; end if;
  if (p_user ? 'xperms') and jsonb_typeof(p_user->'xperms') = 'object' and (p_user->'xperms') ? k then
    return coalesce((p_user->'xperms'->>k)::boolean, false);
  end if;
  select data->'roleX'->k into rx from public.records where coll = 'meta' and id = 'settings';
  if rx is not null and jsonb_typeof(rx) = 'array' then return rx ? r; end if;
  return r = any (dflt);
end $$;

create or replace function public.has_perm(k text, dflt text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.perm_of((select data from public.records where coll = 'users' and id = public.app_user_id()), k, dflt), false)
$$;

-- الحقول المالية الثابتة للمستند بعد الترحيل
create or replace function public.doc_core(d jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, d->k), '{}'::jsonb) from unnest(array['type', 'no', 'date', 'branch', 'toBranch', 'lines', 'discount', 'method', 'paid', 'pays', 'amount', 'acc',
    'total', 'subtotal', 'vat', 'jeIds', 'moveIds', 'partyType', 'projectId', 'seller', 'coSeller']) k
  where d ? k
$$;

create or replace function public.records_guard() returns trigger
language plpgsql set search_path = public as $$
declare priv jsonb; pins jsonb; st_old text; st_new text; dr numeric; cr numeric; ap jsonb; me jsonb;
begin
  -- الأرقام السرية تُفصل دائماً (حتى في التهيئة) في سجل خاص لا يقرؤه إلا صاحبه
  if new.coll = 'users' and new.data ?| array['pinHash', 'salt', 'pinAt', 'fails', 'lockUntil'] then
    select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into pins from jsonb_each(new.data) e(k, v) where k in ('pinHash', 'salt', 'pinAt', 'fails', 'lockUntil');
    if current_setting('app.bypass', true) = 'on' or public.can_write('userPins', new.id, null, null) then
      insert into public.records (coll, id, data) values ('userPins', new.id, pins || jsonb_build_object('id', new.id))
        on conflict (coll, id) do update set data = public.records.data || excluded.data;
    end if;
    new.data := new.data - array['pinHash', 'salt', 'pinAt', 'fails', 'lockUntil'];
  end if;
  if current_setting('app.bypass', true) = 'on' then
    new.updated_at := now(); new.updated_by := auth.uid(); return new;
  end if;
  if new.coll = 'userPins' and tg_op = 'UPDATE' then new.data := old.data || new.data; end if;

  if new.coll = 'users' and not public.is_admin() then
    if tg_op = 'INSERT' and not exists (select 1 from public.records where coll = 'users' and id = new.id) then raise exception 'FORBIDDEN: إضافة المستخدمين للمالك والمدير العام فقط'; end if;
    if tg_op = 'UPDATE' and (new.data - 'signature') is distinct from (old.data - 'signature') then
      raise exception 'FORBIDDEN: لا يمكنك تعديل صلاحياتك';
    end if;
  end if;
  if new.coll = 'employees' and new.data ?| array['salary', 'housing', 'transport', 'otherAllow', 'iban', 'bank', 'idNo', 'gosiNo'] then
    select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into priv from jsonb_each(new.data) e(k, v)
      where k in ('salary', 'housing', 'transport', 'otherAllow', 'iban', 'bank', 'idNo', 'gosiNo');
    if not public.can_write('empPay', new.id, null, null) then raise exception 'FORBIDDEN: الرواتب للموارد البشرية والمحاسبة والإدارة فقط'; end if;
    insert into public.records (coll, id, data) values ('empPay', new.id, priv || jsonb_build_object('id', new.id, 'emp', new.id))
      on conflict (coll, id) do update set data = public.records.data || excluded.data;
    new.data := new.data - array['salary', 'housing', 'transport', 'otherAllow', 'iban', 'bank', 'idNo', 'gosiNo'];
  end if;

  -- سجل النشاط: إضافة فقط، والمستخدم يثبّته الخادم
  if new.coll = 'log' then
    if tg_op = 'UPDATE' then
      if (new.data - 'user' - 'userId' - 'srvAt' - '_deleted') is distinct from (old.data - 'user' - 'userId' - 'srvAt' - '_deleted') or (new.data ? '_deleted') then
        raise exception 'IMMUTABLE: سجل النشاط لا يُعدّل ولا يُحذف';
      end if;
      new.data := old.data;
    else
      select data into me from public.records where coll = 'users' and id = public.app_user_id();
      new.data := new.data || jsonb_build_object('userId', public.app_user_id(), 'user', coalesce(me->>'name', new.data->>'user'), 'srvAt', now());
    end if;
  end if;

  if tg_op = 'UPDATE' and new.coll = 'moves' and new.data is distinct from old.data then
    raise exception 'IMMUTABLE: حركات المخزون لا تُعدّل — الإلغاء بحركة عكسية';
  end if;
  if tg_op = 'UPDATE' and new.coll = 'journals' and (new.data - 'reversedBy') is distinct from (old.data - 'reversedBy') then
    raise exception 'IMMUTABLE: القيود لا تُعدّل — الإلغاء بقيد عكسي';
  end if;
  -- القيد الجديد: متوازن، واليدوي والإقفال والتقييم للمحاسبة والإدارة
  if tg_op = 'INSERT' and new.coll = 'journals' and not (new.data ? '_deleted') then
    select coalesce(sum(coalesce((l->>'dr')::numeric, 0)), 0), coalesce(sum(coalesce((l->>'cr')::numeric, 0)), 0) into dr, cr
      from jsonb_array_elements(coalesce(new.data->'lines', '[]'::jsonb)) l;
    if dr <= 0 or abs(dr - cr) > 0.01 then raise exception 'FORBIDDEN: القيد غير متوازن أو فارغ (مدين % / دائن %)', dr, cr; end if;
    if (coalesce((new.data->>'manual')::boolean, false) or coalesce(new.data->>'refType', '') in ('mj', 'yclose', 'reval', 'nrv', 'obacc', 'recur', 'dep', 'memo'))
       and not public.is_priv() then
      raise exception 'FORBIDDEN: القيود اليدوية والتسويات للمحاسبة والإدارة فقط';
    end if;
  end if;

  -- المستندات المرحّلة: الحقول المالية ثابتة، والإلغاء بصلاحية أو موافقة مدير
  if tg_op = 'UPDATE' and new.coll = 'docs' then
    st_old := coalesce(old.data->>'status', ''); st_new := coalesce(new.data->>'status', '');
    if st_old in ('posted', 'received', 'cancelled') then
      if new.data ? '_deleted' then raise exception 'IMMUTABLE: المستند المرحّل لا يُحذف — الإلغاء بقيد عكسي'; end if;
      if public.doc_core(new.data) is distinct from public.doc_core(old.data)
         or (not public.is_admin() and (new.data->'partner') is distinct from (old.data->'partner')) then
        raise exception 'IMMUTABLE: المستند % مرحّل — لا تتغير بنوده ولا مبالغه ولا طرفه', coalesce(old.data->>'no', '');
      end if;
      if st_old = 'cancelled' and st_new <> 'cancelled' then raise exception 'IMMUTABLE: المستند ملغي'; end if;
      if st_old in ('posted', 'received') and st_new not in (st_old, 'received', 'cancelled') then raise exception 'IMMUTABLE: حالة غير مسموحة للمستند المرحّل'; end if;
      if st_old <> 'cancelled' and st_new = 'cancelled'
         and not public.has_perm('doc_cancel', array['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager']) then
        select data into ap from public.records where coll = 'approvals' and id = coalesce(new.data->>'cancelApproval', '');
        if ap is null or ap->>'perm' <> 'doc_cancel' or ap->>'forId' <> public.app_user_id() or (ap->>'at')::timestamptz < now() - interval '20 minutes' then
          raise exception 'FORBIDDEN: إلغاء المستند يحتاج موافقة مدير مسجّلة';
        end if;
      end if;
    end if;
  end if;

  -- الأسعار وحدود الائتمان
  if new.coll = 'items' and public.app_role() in ('seller', 'cashier', 'hr')
     and tg_op = 'UPDATE' and ((new.data->'price') is distinct from (old.data->'price') or (new.data->'minPrice') is distinct from (old.data->'minPrice')) then
    raise exception 'FORBIDDEN: تعديل أسعار الأصناف غير مسموح لدورك';
  end if;
  if new.coll = 'customers' and coalesce(nullif(new.data->>'limit', '')::numeric, 0) is distinct from coalesce(nullif(case when tg_op = 'UPDATE' then old.data->>'limit' end, '')::numeric, 0)
     and public.app_role() not in ('owner', 'gm', 'accountant', 'branch_manager', 'sales_manager') then
    raise exception 'FORBIDDEN: حد الائتمان يحدده المحاسب أو الإدارة';
  end if;
  -- الإعدام والتصفيات والإشعارات
  if new.coll = 'memos' and coalesce(new.data->>'status', '') = 'posted' and (tg_op = 'INSERT' or coalesce(old.data->>'status', '') <> 'posted') then
    if new.data->>'kind' = 'wo' and not public.has_perm('bad_debt', array['owner', 'gm']) then raise exception 'FORBIDDEN: إعدام الديون للمالك والمدير العام'; end if;
    if new.data->>'kind' <> 'wo' and not public.has_perm('memo_post', array['owner', 'gm', 'accountant']) then raise exception 'FORBIDDEN: الإشعارات للمحاسبة والإدارة'; end if;
  end if;
  if new.coll = 'eosSettles' and coalesce(new.data->>'status', '') = 'posted' and (tg_op = 'INSERT' or coalesce(old.data->>'status', '') <> 'posted')
     and not public.has_perm('hr_eos', array['owner', 'gm', 'hr', 'accountant']) then
    raise exception 'FORBIDDEN: تصفية نهاية الخدمة غير مسموحة لدورك';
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

-- الكتابة: الأرقام السرية لصاحبها والإدارة، والموافقات من الخادم فقط
create or replace function public.can_write(p_coll text, p_id text, p_branch text, p_to text) returns boolean
language plpgsql stable set search_path = public as $$
declare b text[];
begin
  if not public.is_member() then return false; end if;
  if p_coll = 'approvals' then return false; end if;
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

-- القراءة: سجل النشاط للمخولين (وكل مستخدم يرى سجله)، الأرقام السرية لصاحبها، الموافقات لطالبها والإدارة
create or replace function public.can_read(p_coll text, p_data jsonb) returns boolean
language plpgsql stable set search_path = public as $$
declare r text;
begin
  r := public.app_role();
  if r is null then return false; end if;
  if p_coll = 'userPins' then return public.is_admin() or p_data->>'id' = public.app_user_id(); end if;
  if p_coll = 'approvals' then return r in ('owner', 'gm') or p_data->>'forId' = public.app_user_id(); end if;
  if p_coll = 'log' then return public.has_perm('view_log', array['owner', 'gm', 'accountant']) or p_data->>'userId' = public.app_user_id(); end if;
  if r in ('owner', 'gm', 'accountant') then return true; end if;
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

-- عزل الفروع عند التعديل: يُفحص فرع السجل القديم (ما عدا الرولات المنقولة والطلبات)
drop policy if exists rec_update on public.records;
create policy rec_update on public.records for update to authenticated
  using ((select public.is_member()) and (coll in ('rolls', 'requests') or public.can_write(coll, id, branch, to_branch)))
  with check (public.can_write(coll, id, data->>'branch', data->>'toBranch'));

-- التحقق من رقم المدير في الخادم: قفل بعد محاولات خاطئة، وتسجيل موافقة يتحقق منها المشغّل
create or replace function public.grant_approval(p_approver text, p_pin text, p_reason text, p_perm text default null, p_ref text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare u jsonb; pin jsonb; sec jsonb; maxf int; lockm int; h text; f int; aid text; dflt text[]; n text;
begin
  if not public.is_member() then raise exception 'NOT_MEMBER: الحساب غير مفعّل'; end if;
  perform pg_advisory_xact_lock(hashtext('pin:' || coalesce(p_approver, '')));
  select data into u from public.records where coll = 'users' and id = p_approver;
  if u is null or coalesce((u->>'active')::boolean, true) = false then return jsonb_build_object('ok', false, 'msg', 'المدير غير موجود أو موقوف'); end if;
  if p_approver = public.app_user_id() and u->>'role' <> 'owner' then return jsonb_build_object('ok', false, 'msg', 'لا يمكنك اعتماد عمليتك بنفسك'); end if;
  dflt := case p_perm
    when 'doc_cancel' then array['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager']
    when 'price_below' then array['owner', 'gm']
    when 'backdate' then array['owner', 'gm', 'accountant']
    when 'bad_debt' then array['owner', 'gm']
    else array['owner', 'gm', 'accountant', 'branch_manager', 'sales_manager'] end;
  if not public.perm_of(u, coalesce(p_perm, '_approve'), dflt) then return jsonb_build_object('ok', false, 'msg', 'هذا المستخدم لا يملك صلاحية الاعتماد'); end if;
  select data into pin from public.records where coll = 'userPins' and id = p_approver;
  if pin is null or coalesce(pin->>'pinHash', '') = '' then return jsonb_build_object('ok', false, 'msg', 'المدير ليس له رقم سري'); end if;
  if coalesce((pin->>'lockUntil')::numeric, 0) > extract(epoch from now()) * 1000 then return jsonb_build_object('ok', false, 'msg', 'رقم هذا المدير مقفل مؤقتاً بسبب محاولات خاطئة'); end if;
  select data->'sec' into sec from public.records where coll = 'meta' and id = 'settings';
  maxf := coalesce((sec->>'maxFails')::int, 5); lockm := coalesce((sec->>'lockMin')::int, 15);
  n := translate(coalesce(p_pin, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
  h := encode(digest(convert_to(coalesce(pin->>'salt', '') || ':' || n || ':tadhamon', 'UTF8'), 'sha256'), 'hex');
  perform set_config('app.bypass', 'on', true);
  if h <> pin->>'pinHash' then
    f := coalesce((pin->>'fails')::int, 0) + 1;
    if maxf > 0 and f >= maxf then
      update public.records set data = data || jsonb_build_object('fails', 0, 'lockUntil', (extract(epoch from now()) * 1000 + lockm * 60000)::bigint) where coll = 'userPins' and id = p_approver;
      insert into public.records (coll, id, data) values ('log', gen_random_uuid()::text, jsonb_build_object('id', gen_random_uuid()::text, 'at', now(), 'userId', public.app_user_id(), 'action', 'قفل رقم مدير', 'detail', coalesce(u->>'name', ''), 'srv', true));
      return jsonb_build_object('ok', false, 'msg', 'رقم خاطئ — قُفل رقم هذا المدير ' || lockm || ' دقيقة');
    end if;
    update public.records set data = data || jsonb_build_object('fails', f) where coll = 'userPins' and id = p_approver;
    return jsonb_build_object('ok', false, 'msg', 'الرقم السري غير صحيح (' || f || '/' || maxf || ')');
  end if;
  update public.records set data = data || jsonb_build_object('fails', 0) where coll = 'userPins' and id = p_approver;
  aid := gen_random_uuid()::text;
  insert into public.records (coll, id, data) values ('approvals', aid, jsonb_build_object('id', aid, 'perm', coalesce(p_perm, ''), 'ref', coalesce(p_ref, ''), 'reason', left(coalesce(p_reason, ''), 300),
    'approverId', p_approver, 'approver', u->>'name', 'forId', public.app_user_id(), 'at', now()));
  return jsonb_build_object('ok', true, 'id', aid, 'name', u->>'name');
end $$;
revoke all on function public.grant_approval(text, text, text, text, text) from public, anon;
grant execute on function public.grant_approval(text, text, text, text, text) to authenticated;
revoke all on function public.perm_of(jsonb, text, text[]) from public, anon;
revoke all on function public.has_perm(text, text[]) from public, anon;
grant execute on function public.has_perm(text, text[]) to authenticated;
grant execute on function public.perm_of(jsonb, text, text[]) to authenticated;

-- نقل الأرقام السرية الحالية إلى السجل الخاص
do $$
begin
  perform set_config('app.bypass', 'on', true);
  insert into public.records (coll, id, data)
    select 'userPins', id, (select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from jsonb_each(data) e(k, v) where k in ('pinHash', 'salt', 'pinAt', 'fails', 'lockUntil')) || jsonb_build_object('id', id)
    from public.records where coll = 'users' and data ?| array['pinHash', 'salt']
  on conflict (coll, id) do update set data = public.records.data || excluded.data;
  update public.records set data = data - array['pinHash', 'salt', 'pinAt', 'fails', 'lockUntil'] where coll = 'users' and data ?| array['pinHash', 'salt', 'pinAt', 'fails', 'lockUntil'];
  perform set_config('app.bypass', 'off', true);
end $$;

-- لا حذف ولا تفريغ من التطبيق
revoke delete, truncate on public.records from authenticated, anon;
revoke delete, truncate on public.members from authenticated, anon;


-- =====================================================================
-- عدم ضياع التعديلات وتنظيف المحذوفات (تدقيق 2026-12-12)
-- 1) إذا عدّل مستخدم سجلاً آخر من عدّله مستخدم آخر، تُحفظ النسخة السابقة في versions (للإدارة فقط)
-- 2) أرشفة المحذوفات القديمة إلى مخطط backup غير مكشوف (لا حذف نهائي)
-- =====================================================================

create or replace function public.records_versions() returns trigger
language plpgsql security definer set search_path = public as $$
declare vid text;
begin
  if current_setting('app.bypass', true) = 'on' then return new; end if;
  if new.coll in ('customers', 'suppliers', 'items', 'employees', 'empPay', 'docs', 'projects', 'assets', 'promos', 'priceLists', 'branches', 'accounts', 'users', 'commPlans', 'targets', 'clearance', 'crmContacts', 'leads')
     and old.updated_by is not null and old.updated_by is distinct from auth.uid() and new.data is distinct from old.data
     and old.updated_at > now() - interval '30 days' then
    vid := old.coll || '|' || old.id || '|' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSUS');
    perform set_config('app.bypass', 'on', true);
    insert into public.records (coll, id, data) values ('versions', vid, jsonb_build_object('id', vid, 'coll', old.coll, 'recId', old.id, 'data', old.data,
      'prevBy', (select m.app_user_id from public.members m where m.user_id = old.updated_by), 'prevAt', old.updated_at, 'by', public.app_user_id(), 'at', now())) on conflict do nothing;
    perform set_config('app.bypass', 'off', true);
  end if;
  return new;
end $$;
revoke all on function public.records_versions() from public, anon, authenticated;
drop trigger if exists records_versions on public.records;
create trigger records_versions after update on public.records for each row execute function public.records_versions();

-- القراءة: النسخ للمالك والمدير العام فقط، ولا أحد يكتبها من التطبيق
create or replace function public.can_read(p_coll text, p_data jsonb) returns boolean
language plpgsql stable set search_path = public as $$
declare r text;
begin
  r := public.app_role();
  if r is null then return false; end if;
  if p_coll = 'versions' then return r in ('owner', 'gm'); end if;
  if p_coll = 'userPins' then return public.is_admin() or p_data->>'id' = public.app_user_id(); end if;
  if p_coll = 'approvals' then return r in ('owner', 'gm') or p_data->>'forId' = public.app_user_id(); end if;
  if p_coll = 'log' then return public.has_perm('view_log', array['owner', 'gm', 'accountant']) or p_data->>'userId' = public.app_user_id(); end if;
  if r in ('owner', 'gm', 'accountant') then return true; end if;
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

-- أرشفة المحذوفات (soft-delete) الأقدم من عدد أيام إلى backup.records_archive — للمالك فقط
create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;
create table if not exists backup.records_archive (like public.records);
alter table backup.records_archive add column if not exists archived_at timestamptz default now();

create or replace function public.admin_archive_deleted(p_days int default 30)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if public.app_role() is distinct from 'owner' then raise exception 'FORBIDDEN: الأرشفة للمالك فقط'; end if;
  with moved as (
    delete from public.records r
     where r.data ? '_deleted' and r.updated_at < now() - make_interval(days => greatest(p_days, 7))
       and r.coll not in ('moves', 'journals', 'log', 'commPays', 'userPins', 'approvals')
    returning r.*)
  insert into backup.records_archive select m.*, now() from moved m;
  get diagnostics n = row_count;
  insert into public.records (coll, id, data) values ('log', gen_random_uuid()::text, jsonb_build_object('id', gen_random_uuid()::text, 'at', now(), 'userId', public.app_user_id(), 'action', 'أرشفة المحذوفات', 'detail', n || ' سجل', 'srv', true));
  return n;
end $$;
revoke all on function public.admin_archive_deleted(int) from public, anon;
grant execute on function public.admin_archive_deleted(int) to authenticated;

-- ملاحظات فاحص الأمان: تثبيت مسار البحث، وصلاحية الحساب الداخلية لا تُستدعى من التطبيق مباشرة
alter function public.doc_core(jsonb) set search_path = public;
revoke execute on function public.perm_of(jsonb, text, text[]) from authenticated;


/* تدقيق 2: إغلاق ملاحظات التدقيق الأول المتبقية
   1) bootstrap_owner: تُسحب صلاحية التنفيذ من anon/authenticated بعد وجود مالك (الدالة أصلاً ترفض بعد أول عضو — هذا دفاع إضافي)
   2) تقليص قراءة القيود: الموارد البشرية لا تقرأ من القيود إلا قيود الرواتب/السلف/نهاية الخدمة/العمولات
   3) لقطة احتياطية يومية مجدولة داخل مخطط backup مع بصمة checksum */

do $$
begin
  if exists (select 1 from public.members) then
    revoke execute on function public.bootstrap_owner(text, text, jsonb, text) from anon, authenticated, public;
  end if;
end $$;

create or replace function public.can_read(p_coll text, p_data jsonb) returns boolean
language plpgsql stable set search_path = public as $$
declare r text;
begin
  r := public.app_role();
  if r is null then return false; end if;
  if p_coll = 'versions' then return r in ('owner', 'gm'); end if;
  if p_coll = 'userPins' then return public.is_admin() or p_data->>'id' = public.app_user_id(); end if;
  if p_coll = 'approvals' then return r in ('owner', 'gm') or p_data->>'forId' = public.app_user_id(); end if;
  if p_coll = 'log' then return public.has_perm('view_log', array['owner', 'gm', 'accountant']) or p_data->>'userId' = public.app_user_id(); end if;
  if r in ('owner', 'gm', 'accountant') then return true; end if;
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

/* لقطة احتياطية يومية داخل مخطط backup (غير مكشوف للواجهة) مع الاحتفاظ بآخر N لقطة */
create table if not exists backup.snapshots (
  snap date not null, coll text not null, id text not null, data jsonb not null, updated_at timestamptz,
  primary key (snap, coll, id)
);
revoke all on backup.snapshots from anon, authenticated, public;

create or replace function public.admin_snapshot(p_keep int default 7) returns jsonb
language plpgsql security definer set search_path = public, backup as $$
declare n int; d int;
begin
  if auth.uid() is not null and not coalesce(public.app_role() in ('owner', 'gm'), false) then
    raise exception 'صلاحية: اللقطة للمالك/المدير العام فقط';
  end if;
  delete from backup.snapshots where snap = current_date;
  insert into backup.snapshots (snap, coll, id, data, updated_at)
    select current_date, coll, id, data, updated_at from public.records;
  get diagnostics n = row_count;
  delete from backup.snapshots where snap < current_date - greatest(p_keep, 3);
  get diagnostics d = row_count;
  return jsonb_build_object('snap', current_date, 'rows', n, 'purged', d,
    'checksum', (select md5(string_agg(coll || ':' || id || ':' || md5(data::text), ',' order by coll, id)) from backup.snapshots where snap = current_date));
end $$;
revoke execute on function public.admin_snapshot(int) from anon, public;
grant execute on function public.admin_snapshot(int) to authenticated;

/* جدولة يومية (02:47 بتوقيت الرياض) عبر pg_cron إن كان متاحاً */
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'tadhamon-daily-snapshot';
    perform cron.schedule('tadhamon-daily-snapshot', '47 23 * * *', 'select public.admin_snapshot(7)');
  end if;
end $$;


/* تدقيق 2: حركة مخزون جديدة بلا مستند مرجعي تُرفض لغير المحاسبة والإدارة */
create or replace function public.records_moves_ref() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.coll = 'moves' and not (new.data ? '_deleted')
     and (coalesce(new.data->>'refType', '') = '' or coalesce(new.data->>'refId', '') = '')
     and auth.uid() is not null
     and not coalesce(public.app_role() in ('owner', 'gm', 'accountant'), false) then
    raise exception 'FORBIDDEN: حركة المخزون تحتاج مستنداً مرجعياً';
  end if;
  return new;
end $$;
drop trigger if exists records_moves_ref on public.records;
create trigger records_moves_ref before insert on public.records for each row execute function public.records_moves_ref();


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
