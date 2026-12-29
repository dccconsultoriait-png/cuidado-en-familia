-- Alimentación: plan de comidas por persona, cuánto comió, vasos y peso.
alter table people add column diet jsonb not null default '{}';
create table diet_items (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, person_id uuid not null,
  time time not null, name text not null check (btrim(name) <> ''), detail text not null default '' check (length(detail) <= 1000),
  foreign key (person_id, family_id) references people (id, family_id) on delete cascade);
create index on diet_items (person_id);
create table intake (
  id uuid primary key, family_id uuid not null, person_id uuid not null, day date not null,
  kind text not null, item_id uuid references diet_items (id) on delete set null, value numeric not null,
  created_by uuid not null, created_at timestamptz not null default now(),
  foreign key (person_id, family_id) references people (id, family_id) on delete cascade,
  foreign key (created_by, family_id) references members (id, family_id),
  check ((kind = 'comida' and value in (0, 0.25, 0.5, 1)) or (kind = 'vaso' and value = 1) or (kind = 'peso' and value between 15 and 250)),
  unique (item_id, day));
create index on intake (person_id, day);
alter table diet_items enable row level security;
alter table intake enable row level security;
revoke all on diet_items, intake from anon, authenticated;
grant select, insert, update, delete on diet_items to authenticated;
grant select, delete on intake to authenticated;
grant all on diet_items, intake to service_role;
create policy sel on diet_items for select to authenticated using (can_see(person_id));
create policy wr on diet_items for all to authenticated using (has_role(family_id, '{gestor,medicacion}')) with check (has_role(family_id, '{gestor,medicacion}'));
create policy sel on intake for select to authenticated using (can_see(person_id));
create policy del on intake for delete to authenticated using (has_role(family_id, '{gestor}') or (can_see(person_id) and created_by = my_member(family_id)));

create function log_intake(event uuid, person uuid, day date, kind text, item uuid, value numeric) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare fam uuid;
begin
  select p.family_id into fam from public.people p where p.id = person;
  if fam is null or not public.can_see(person) then raise exception 'Sin permiso'; end if;
  if day > (now() at time zone 'America/Argentina/Buenos_Aires')::date then raise exception 'La fecha está en el futuro'; end if;
  if kind = 'comida' and not exists (select 1 from public.diet_items i where i.id = item and i.person_id = person) then raise exception 'Esa comida no está en su plan'; end if;
  if kind = 'comida' then
    insert into public.intake (id, family_id, person_id, day, kind, item_id, value, created_by) values (event, fam, person, day, kind, item, value, public.my_member(fam))
      on conflict on constraint intake_item_id_day_key do update set value = excluded.value, created_by = excluded.created_by, created_at = now();
  else
    insert into public.intake (id, family_id, person_id, day, kind, value, created_by) values (event, fam, person, day, kind, value, public.my_member(fam)) on conflict (id) do nothing;
  end if;
end $$;
revoke execute on function log_intake(uuid, uuid, date, text, uuid, numeric) from public, anon;
grant execute on function log_intake(uuid, uuid, date, text, uuid, numeric) to authenticated, service_role;
