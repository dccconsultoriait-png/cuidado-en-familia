create function my_member(family uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.members where family_id = family and user_id = auth.uid() and active $$;

create function has_role(family uuid, roles text[]) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where family_id = family and user_id = auth.uid() and active and role = any (roles)) $$;

create function can_see(person uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.people p join public.members m on m.family_id = p.family_id
    where p.id = person and m.user_id = auth.uid() and m.active
      and (m.role <> 'cuidadora' or exists (
        select 1 from public.member_people mp where mp.member_id = m.id and mp.person_id = p.id))) $$;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    if t <> 'invites' then execute format('grant select on public.%I to authenticated', t); end if;
  end loop;
end $$;
grant insert, update, delete on people, meds, med_times, appointments, therapies, sessions, procedures, shifts, holidays, tasks to authenticated;
grant insert, delete on documents to authenticated;

create policy sel on families for select to authenticated using (my_member(id) is not null);
create policy sel on members for select to authenticated using (my_member(family_id) is not null);
create policy sel on member_people for select to authenticated using (my_member(family_id) is not null);
create policy sel on holidays for select to authenticated using (my_member(family_id) is not null);
create policy sel on people for select to authenticated using (can_see(id));
create policy sel on meds for select to authenticated using (can_see(person_id));
create policy sel on appointments for select to authenticated using (can_see(person_id));
create policy sel on therapies for select to authenticated using (can_see(person_id));
create policy sel on shifts for select to authenticated using (can_see(person_id));
-- Estas subconsultas pasan por la RLS de la tabla madre.
create policy sel on med_times for select to authenticated using (exists (select 1 from meds where meds.id = med_id));
create policy sel on doses for select to authenticated using (exists (select 1 from meds where meds.id = med_id));
create policy sel on sessions for select to authenticated using (exists (select 1 from therapies t where t.id = therapy_id));
create policy sel on procedures for select to authenticated using (has_role(family_id, '{gestor,familia}'));
create policy sel on procedure_steps for select to authenticated using (has_role(family_id, '{gestor,familia}'));
create policy sel on tasks for select to authenticated using (has_role(family_id, '{gestor,medicacion,familia}'));
create policy sel on documents for select to authenticated using (
  has_role(family_id, '{gestor,familia}') or (can_see(person_id) and uploaded_by = my_member(family_id)));

create policy wr on people for all to authenticated using (has_role(family_id, '{gestor}')) with check (has_role(family_id, '{gestor}'));
create policy wr on procedures for all to authenticated using (has_role(family_id, '{gestor}')) with check (has_role(family_id, '{gestor}'));
create policy wr on shifts for all to authenticated using (has_role(family_id, '{gestor}')) with check (has_role(family_id, '{gestor}'));
create policy wr on holidays for all to authenticated using (has_role(family_id, '{gestor}')) with check (has_role(family_id, '{gestor}'));
create policy wr on meds for all to authenticated using (has_role(family_id, '{gestor,medicacion}')) with check (has_role(family_id, '{gestor,medicacion}'));
create policy wr on med_times for all to authenticated using (has_role(family_id, '{gestor,medicacion}')) with check (has_role(family_id, '{gestor,medicacion}'));
create policy wr on appointments for all to authenticated using (has_role(family_id, '{gestor,medicacion}')) with check (has_role(family_id, '{gestor,medicacion}'));
create policy wr on therapies for all to authenticated using (has_role(family_id, '{gestor,medicacion}')) with check (has_role(family_id, '{gestor,medicacion}'));
create policy wr on tasks for all to authenticated using (has_role(family_id, '{gestor,medicacion,familia}')) with check (has_role(family_id, '{gestor,medicacion,familia}'));
create policy ins on sessions for insert to authenticated with check (exists (select 1 from therapies t where t.id = therapy_id));
create policy del on sessions for delete to authenticated using (exists (select 1 from therapies t where t.id = therapy_id));
create policy ins on documents for insert to authenticated with check (
  can_see(person_id) and uploaded_by = my_member(family_id)
  and (procedure_id is null or has_role(family_id, '{gestor,familia}')));
create policy del on documents for delete to authenticated using (has_role(family_id, '{gestor}'));

revoke execute on all functions in schema public from public, anon;
grant execute on function my_member(uuid), has_role(uuid, text[]), can_see(uuid) to authenticated, service_role;
