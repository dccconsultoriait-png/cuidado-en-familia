-- Qué botón del día a día lleva cada persona: convulsión o señal de alarma (deterioro cognitivo).
alter table people add column alert text not null default 'convulsion' check (alert in ('convulsion', 'alerta'));
alter table diary drop constraint diary_kind_check;
alter table diary add constraint diary_kind_check check (kind in ('convulsion', 'alerta', 'nota'));

create or replace function log_event(event uuid, person uuid, kind text, at timestamptz, note text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare fam uuid; me uuid; d public.diary;
begin
  select p.family_id into fam from public.people p where p.id = person;
  if fam is null or not public.can_see(person) then raise exception 'Sin permiso'; end if;
  if at > now() + interval '5 minutes' then raise exception 'La hora está en el futuro'; end if;
  if kind = 'alerta' and btrim(coalesce(note, '')) = '' then raise exception 'Marcá qué viste o escribilo'; end if;
  if kind = 'nota' and btrim(coalesce(note, '')) = '' then raise exception 'Escribí la observación'; end if;
  me := public.my_member(fam);
  insert into public.diary (id, family_id, person_id, kind, happened_at, note, created_by) values (event, fam, person, kind, at, coalesce(note, ''), me) on conflict (id) do nothing;
  if found then return; end if;
  select * into d from public.diary x where x.id = event;
  if d.person_id <> person or d.kind <> kind or not (d.created_by = me or public.has_role(fam, '{gestor}')) then raise exception 'Sin permiso'; end if;
  update public.diary x set happened_at = at, note = coalesce(log_event.note, '') where x.id = event;
end $$;
