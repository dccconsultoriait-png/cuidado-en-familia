create function create_invite(family uuid, name text, role text, person_ids uuid[]) returns text
language plpgsql security definer set search_path = '' as $$
declare token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.has_role(family, '{gestor}') then raise exception 'Sin permiso'; end if;
  if (select count(*) from public.people p where p.id = any (create_invite.person_ids) and p.family_id = family) <> cardinality(person_ids)
     or (role = 'cuidadora' and cardinality(person_ids) = 0) then raise exception 'Elegí a qué persona cuida'; end if;
  insert into public.invites (family_id, token_hash, name, role, person_ids, expires_at)
    values (family, encode(sha256(token::bytea), 'hex'), name, role, person_ids, now() + interval '7 days');
  return token;
end $$;

create function accept_invite(token text) returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.invites; m public.members;
begin
  if auth.uid() is null then raise exception 'Sin permiso'; end if;
  select * into i from public.invites where token_hash = encode(sha256(token::bytea), 'hex') for update;
  if i.id is null or i.used_at is not null or i.expires_at < now() then
    raise exception 'Esta invitación ya no sirve. Pedí una nueva.'; end if;
  select * into m from public.members where family_id = i.family_id and user_id = auth.uid();
  if m.active then raise exception 'Ya sos parte de esta familia'; end if;
  insert into public.members (family_id, user_id, name, role) values (i.family_id, auth.uid(), i.name, i.role)
    on conflict (family_id, user_id) do update set name = excluded.name, role = excluded.role, active = true
    returning * into m;
  delete from public.member_people where member_id = m.id;
  insert into public.member_people (family_id, member_id, person_id) select i.family_id, m.id, unnest(i.person_ids);
  update public.invites set used_at = now() where id = i.id;
  return m.id;
end $$;

create function revoke_member(member uuid) returns void language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  select * into m from public.members where id = member;
  if m.id is null or not public.has_role(m.family_id, '{gestor}') then raise exception 'Sin permiso'; end if;
  perform 1 from public.members where family_id = m.family_id and role = 'gestor' for update;
  if m.role = 'gestor' and (select count(*) from public.members where family_id = m.family_id and role = 'gestor' and active) < 2
    then raise exception 'Es la última persona que gestiona. Invitá a otra antes.'; end if;
  update public.members set active = false where id = member;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
