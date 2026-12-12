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
