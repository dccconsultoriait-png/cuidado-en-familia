-- El número de período ata cada paso a su ciclo aunque se corrija la fecha.
alter table procedures add column cycle int not null default 0;
alter table procedure_steps add column cycle int not null default 0;
alter table procedure_steps drop constraint procedure_steps_procedure_id_cycle_due_step_key;
alter table procedure_steps add unique (procedure_id, cycle, step);

create function give_dose(med uuid, day date, at time, given_at timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare m public.meds; me uuid; q numeric; d public.doses;
begin
  select * into m from public.meds where id = med for update;
  if m.id is null or not public.can_see(m.person_id) then raise exception 'Sin permiso'; end if;
  me := public.my_member(m.family_id);
  if given_at > now() + interval '5 minutes' then raise exception 'La hora está en el futuro'; end if;
  select * into d from public.doses x where x.med_id = med and x.day = give_dose.day and x.time = at;
  if d.id is null then
    select t.qty into q from public.med_times t where t.med_id = med and t.time = at;
    if q is null then raise exception 'Ese horario ya no existe'; end if;
    insert into public.doses (family_id, med_id, day, time, qty, stock_taken, given_by, given_at)
      values (m.family_id, med, day, at, q, least(q, m.stock), me, given_at)
      on conflict (med_id, day, time) do nothing returning * into d;
    if d.id is not null then
      update public.meds set stock = stock - d.stock_taken where id = med;
      return jsonb_build_object('id', d.id, 'given_by', (select name from public.members where id = me), 'given_at', d.given_at, 'already', false);
    end if;
    select * into d from public.doses x where x.med_id = med and x.day = give_dose.day and x.time = at;
  end if;
  return jsonb_build_object('id', d.id, 'given_by', (select name from public.members where id = d.given_by), 'given_at', d.given_at, 'already', true);
end $$;

create function undo_dose(dose uuid) returns void language plpgsql security definer set search_path = '' as $$
declare d public.doses;
begin
  select * into d from public.doses where id = dose;
  if d.id is null then return; end if;
  if not (public.has_role(d.family_id, '{gestor,medicacion}') or d.given_by is not distinct from public.my_member(d.family_id))
    then raise exception 'Sin permiso'; end if;
  delete from public.doses where id = dose;
  if found then update public.meds set stock = stock + d.stock_taken where id = d.med_id; end if;
end $$;

create function add_stock(med uuid, qty numeric) returns numeric language plpgsql security definer set search_path = '' as $$
declare s numeric;
begin
  if not exists (select 1 from public.meds where id = med and public.has_role(family_id, '{gestor,medicacion}')) then raise exception 'Sin permiso'; end if;
  if qty is null or qty <= 0 then raise exception 'La cantidad tiene que ser mayor que cero'; end if;
  update public.meds set stock = stock + qty where id = med returning stock into s;
  return s;
end $$;

create function save_med(payload jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare mid uuid := (payload->>'id')::uuid; fam uuid := (payload->>'family_id')::uuid; ts jsonb := coalesce(payload->'times', '[]');
begin
  if mid is not null then select family_id into fam from public.meds where id = mid; end if;
  if fam is null or not public.has_role(fam, '{gestor,medicacion}') then raise exception 'Sin permiso'; end if;
  if jsonb_array_length(ts) = 0 then raise exception 'Falta al menos un horario'; end if;
  if exists (select 1 from jsonb_array_elements(ts) t where coalesce((t->>'qty')::numeric, 0) <= 0) then raise exception 'La cantidad tiene que ser mayor que cero'; end if;
  if (select count(distinct (t->>'time')::time) from jsonb_array_elements(ts) t) < jsonb_array_length(ts) then raise exception 'Hay un horario repetido'; end if;
  if mid is null then
    insert into public.meds (family_id, person_id, name, strength, unit, stock, notes)
      values (fam, (payload->>'person_id')::uuid, payload->>'name', coalesce(payload->>'strength', ''), payload->>'unit',
              coalesce((payload->>'stock')::numeric, 0), coalesce(payload->>'notes', '')) returning id into mid;
  else
    update public.meds set person_id = (payload->>'person_id')::uuid, name = payload->>'name', strength = coalesce(payload->>'strength', ''),
      unit = payload->>'unit', notes = coalesce(payload->>'notes', ''), stock = coalesce((payload->>'stock')::numeric, stock) where id = mid;
    delete from public.med_times where med_id = mid;
  end if;
  insert into public.med_times (family_id, med_id, time, qty)
    select fam, mid, (t->>'time')::time, (t->>'qty')::numeric from jsonb_array_elements(ts) t;
  return mid;
end $$;

create function complete_step(procedure uuid, done_on date, expected int) returns void language plpgsql security definer set search_path = '' as $$
declare p public.procedures; n int;
begin
  select * into p from public.procedures where id = procedure for update;
  if p.id is null or not public.has_role(p.family_id, '{gestor}') then raise exception 'Sin permiso'; end if;
  if p.due is null then raise exception 'Falta cargar el vencimiento'; end if;
  select count(*) into n from public.procedure_steps where procedure_id = procedure and cycle = p.cycle;
  if n <> expected or n > 3 then raise exception 'El trámite se actualizó recién. Volvé a mirarlo.'; end if;
  insert into public.procedure_steps (family_id, procedure_id, cycle, cycle_due, step, done_on) values (p.family_id, procedure, p.cycle, p.due, n, done_on);
  if n = 3 and p.cycle_months is not null then
    update public.procedures set cycle = cycle + 1, due = (due + make_interval(months => cycle_months))::date where id = procedure;
  end if;
end $$;

create function undo_step(procedure uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.procedures; s public.procedure_steps;
begin
  select * into p from public.procedures where id = procedure for update;
  if p.id is null or not public.has_role(p.family_id, '{gestor}') then raise exception 'Sin permiso'; end if;
  select * into s from public.procedure_steps where procedure_id = procedure order by cycle desc, step desc limit 1;
  if s.id is null then return; end if;
  delete from public.procedure_steps where id = s.id;
  if s.cycle < p.cycle then update public.procedures set cycle = s.cycle, due = s.cycle_due where id = procedure; end if;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
