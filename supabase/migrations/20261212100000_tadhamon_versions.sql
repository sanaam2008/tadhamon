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
