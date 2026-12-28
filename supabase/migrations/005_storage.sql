-- Archivos privados. Ruta: familia/persona/uuid.ext
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('papeles', 'papeles', false, 15728640, '{image/jpeg,image/png,image/webp,image/heic,application/pdf}');

create function can_store(path text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.people p
    where p.id::text = split_part(path, '/', 2) and p.family_id::text = split_part(path, '/', 1) and public.can_see(p.id)) $$;
create function manages_file(path text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m
    where m.family_id::text = split_part(path, '/', 1) and m.user_id = auth.uid() and m.active and m.role = 'gestor') $$;
revoke execute on function can_store(text), manages_file(text) from public, anon;
grant execute on function can_store(text), manages_file(text) to authenticated, service_role;

create policy papeles_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'papeles' and public.can_store(name));
-- La subconsulta pasa por la RLS de documents.
create policy papeles_sel on storage.objects for select to authenticated
  using (bucket_id = 'papeles' and (public.manages_file(name) or exists (select 1 from public.documents d where d.path = objects.name)));
create policy papeles_del on storage.objects for delete to authenticated
  using (bucket_id = 'papeles' and public.manages_file(name));
