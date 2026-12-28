alter table meds add column coverage int not null default 100 check (coverage between 0 and 100);

create table purchases (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, person_id uuid not null, med_id uuid not null,
  day date not null, qty numeric not null check (qty > 0),
  price numeric not null check (price >= 0), coverage int not null check (coverage between 0 and 100),
  paid numeric not null check (paid >= 0), bought_by uuid not null,
  foreign key (person_id, family_id) references people (id, family_id) on delete cascade,
  foreign key (med_id, family_id) references meds (id, family_id) on delete cascade,
  foreign key (bought_by, family_id) references members (id, family_id));
alter table purchases enable row level security;
revoke all on purchases from anon, authenticated;
grant select on purchases to authenticated;
grant all on purchases to service_role;
create policy sel on purchases for select to authenticated using (has_role(family_id, '{gestor,medicacion,familia}'));

create function buy_med(med uuid, qty numeric, day date, price numeric, coverage int, paid numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare m public.meds; pid uuid;
begin
  select * into m from public.meds where id = med for update;
  if m.id is null or not public.has_role(m.family_id, '{gestor,medicacion}') then raise exception 'Sin permiso'; end if;
  if qty is null or qty <= 0 then raise exception 'La cantidad tiene que ser mayor que cero'; end if;
  insert into public.purchases (family_id, person_id, med_id, day, qty, price, coverage, paid, bought_by)
    values (m.family_id, m.person_id, med, day, qty, price, coverage, paid, public.my_member(m.family_id)) returning id into pid;
  update public.meds set stock = stock + qty where id = med;
  return pid;
end $$;

create function undo_purchase(purchase uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.purchases;
begin
  select * into p from public.purchases where id = purchase;
  if p.id is null then return; end if;
  if not public.has_role(p.family_id, '{gestor,medicacion}') then raise exception 'Sin permiso'; end if;
  delete from public.purchases where id = purchase;
  if found then update public.meds set stock = greatest(stock - p.qty, 0) where id = p.med_id; end if;
end $$;

create or replace function save_med(payload jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare mid uuid := (payload->>'id')::uuid; fam uuid := (payload->>'family_id')::uuid; ts jsonb := coalesce(payload->'times', '[]');
begin
  if mid is not null then select family_id into fam from public.meds where id = mid; end if;
  if fam is null or not public.has_role(fam, '{gestor,medicacion}') then raise exception 'Sin permiso'; end if;
  if jsonb_array_length(ts) = 0 then raise exception 'Falta al menos un horario'; end if;
  if exists (select 1 from jsonb_array_elements(ts) t where coalesce((t->>'qty')::numeric, 0) <= 0) then raise exception 'La cantidad tiene que ser mayor que cero'; end if;
  if (select count(distinct (t->>'time')::time) from jsonb_array_elements(ts) t) < jsonb_array_length(ts) then raise exception 'Hay un horario repetido'; end if;
  if mid is null then
    insert into public.meds (family_id, person_id, name, strength, unit, stock, notes, coverage)
      values (fam, (payload->>'person_id')::uuid, payload->>'name', coalesce(payload->>'strength', ''), payload->>'unit',
              coalesce((payload->>'stock')::numeric, 0), coalesce(payload->>'notes', ''), coalesce((payload->>'coverage')::int, 100)) returning id into mid;
  else
    update public.meds set person_id = (payload->>'person_id')::uuid, name = payload->>'name', strength = coalesce(payload->>'strength', ''),
      unit = payload->>'unit', notes = coalesce(payload->>'notes', ''), stock = coalesce((payload->>'stock')::numeric, stock),
      coverage = coalesce((payload->>'coverage')::int, coverage) where id = mid;
    delete from public.med_times where med_id = mid;
  end if;
  insert into public.med_times (family_id, med_id, time, qty)
    select fam, mid, (t->>'time')::time, (t->>'qty')::numeric from jsonb_array_elements(ts) t;
  return mid;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
