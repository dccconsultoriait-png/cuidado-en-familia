-- Seguimiento: novedades de un trámite o pedido, cuándo volver a reclamar y si quedó resuelto.
alter table procedures add column remind_on date, add column closed_at timestamptz;
create table procedure_notes (
  id uuid primary key, family_id uuid not null, procedure_id uuid not null, day date not null,
  note text not null check (btrim(note) <> '' and length(note) <= 2000), created_by uuid not null, created_at timestamptz not null default now(),
  foreign key (procedure_id, family_id) references procedures (id, family_id) on delete cascade,
  foreign key (created_by, family_id) references members (id, family_id));
create index on procedure_notes (procedure_id, day desc);
alter table procedure_notes enable row level security;
revoke all on procedure_notes from anon, authenticated;
grant select, delete on procedure_notes to authenticated;
grant all on procedure_notes to service_role;
create policy sel on procedure_notes for select to authenticated using (has_role(family_id, '{gestor,familia}'));
create policy del on procedure_notes for delete to authenticated using (has_role(family_id, '{gestor}') or (has_role(family_id, '{familia}') and created_by = my_member(family_id)));

create function log_progress(proc uuid, event uuid, day date, note text, remind date, finished boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare p public.procedures;
begin
  select * into p from public.procedures x where x.id = proc for update;
  if p.id is null or not public.has_role(p.family_id, '{gestor,familia}') then raise exception 'Sin permiso'; end if;
  if btrim(coalesce(note, '')) = '' then raise exception 'Escribí qué pasó'; end if;
  if day > (now() at time zone 'America/Argentina/Buenos_Aires')::date then raise exception 'La fecha está en el futuro'; end if;
  if finished and p.due is not null then raise exception 'Este trámite tiene vencimiento: se completa con los pasos'; end if;
  insert into public.procedure_notes (id, family_id, procedure_id, day, note, created_by) values (event, p.family_id, proc, day, note, public.my_member(p.family_id)) on conflict (id) do nothing;
  if not found then return; end if;
  update public.procedures x set remind_on = case when finished then null else remind end, closed_at = case when finished then now() end where x.id = proc;
end $$;
revoke execute on function log_progress(uuid, uuid, date, text, date, boolean) from public, anon;
grant execute on function log_progress(uuid, uuid, date, text, date, boolean) to authenticated, service_role;

create or replace function notify_state() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'role', role)), '[]') from public.members where family_id = f.id and active),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name)), '[]') from public.people where family_id = f.id),
    'shifts', (select coalesce(jsonb_agg(jsonb_build_object('person_id', person_id, 'member_id', member_id, 'weekdays', weekdays, 'on_holidays', on_holidays,
      'from_time', to_char(from_time, 'HH24:MI'), 'to_time', to_char(to_time, 'HH24:MI'))), '[]') from public.shifts where family_id = f.id),
    'holidays', (select coalesce(jsonb_agg(day), '[]') from public.holidays where family_id = f.id),
    'meds', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'person_id', m.person_id, 'stock', m.stock,
      'times', (select coalesce(jsonb_agg(jsonb_build_object('time', to_char(t.time, 'HH24:MI'), 'qty', t.qty)), '[]') from public.med_times t where t.med_id = m.id))), '[]')
      from public.meds m where m.family_id = f.id and m.active),
    'doses', (select coalesce(jsonb_agg(jsonb_build_object('med_id', med_id, 'day', day, 'time', to_char(time, 'HH24:MI'))), '[]') from public.doses where family_id = f.id and day >= current_date - 2),
    'appointments', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'person_id', person_id, 'starts_at', starts_at)), '[]')
      from public.appointments where family_id = f.id and starts_at between now() - interval '1 day' and now() + interval '9 days'),
    'procedures', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'person_id', p.person_id, 'due', p.due, 'remind_on', p.remind_on, 'closed', p.closed_at is not null,
      'done', (select coalesce(jsonb_agg(s.done_on), '[]') from public.procedure_steps s where s.procedure_id = p.id and s.cycle = p.cycle))), '[]')
      from public.procedures p where p.family_id = f.id),
    'stock_keys', (select coalesce(jsonb_agg(l.key), '[]') from public.notification_log l join public.members m on m.id = l.member_id where m.family_id = f.id and l.key like 'stock:%')
  )), '[]') from public.families f $$;
