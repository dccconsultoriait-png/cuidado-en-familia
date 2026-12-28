create table diary (
  id uuid primary key, family_id uuid not null, person_id uuid not null,
  kind text not null check (kind in ('convulsion', 'nota')), happened_at timestamptz not null,
  note text not null default '' check (length(note) <= 2000), created_by uuid not null, created_at timestamptz not null default now(),
  foreign key (person_id, family_id) references people (id, family_id) on delete cascade,
  foreign key (created_by, family_id) references members (id, family_id));
create index on diary (person_id, happened_at desc);
alter table diary enable row level security;
revoke all on diary from anon, authenticated;
grant select on diary to authenticated;
grant all on diary to service_role;
create policy sel on diary for select to authenticated using (can_see(person_id));

-- El celular elige el id: si reenvía lo mismo al recuperar la señal, no se duplica.
create function log_event(event uuid, person uuid, kind text, at timestamptz, note text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare fam uuid; me uuid; d public.diary;
begin
  select p.family_id into fam from public.people p where p.id = person;
  if fam is null or not public.can_see(person) then raise exception 'Sin permiso'; end if;
  if at > now() + interval '5 minutes' then raise exception 'La hora está en el futuro'; end if;
  if kind = 'nota' and btrim(coalesce(note, '')) = '' then raise exception 'Escribí la observación'; end if;
  me := public.my_member(fam);
  insert into public.diary (id, family_id, person_id, kind, happened_at, note, created_by) values (event, fam, person, kind, at, coalesce(note, ''), me) on conflict (id) do nothing;
  if found then return; end if;
  select * into d from public.diary x where x.id = event;
  if d.person_id <> person or d.kind <> kind or not (d.created_by = me or public.has_role(fam, '{gestor}')) then raise exception 'Sin permiso'; end if;
  update public.diary x set happened_at = at, note = coalesce(log_event.note, '') where x.id = event;
end $$;

create function drop_event(event uuid) returns void language plpgsql security definer set search_path = '' as $$
declare d public.diary;
begin
  select * into d from public.diary where id = event;
  if d.id is null then return; end if;
  if not (public.has_role(d.family_id, '{gestor}') or d.created_by is not distinct from public.my_member(d.family_id)) then raise exception 'Sin permiso'; end if;
  delete from public.diary where id = event;
end $$;
revoke execute on function log_event(uuid, uuid, text, timestamptz, text), drop_event(uuid) from public, anon;
grant execute on function log_event(uuid, uuid, text, timestamptz, text), drop_event(uuid) to authenticated, service_role;
