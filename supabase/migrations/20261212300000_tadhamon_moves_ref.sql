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
