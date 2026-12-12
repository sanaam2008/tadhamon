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
