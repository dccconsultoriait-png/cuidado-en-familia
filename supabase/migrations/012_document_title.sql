-- Nombre elegido por la persona para encontrar el papel después.
alter table documents add column title text not null default '' check (length(title) <= 120);
grant update (title, kind) on documents to authenticated;
create policy upd on documents for update to authenticated
  using (has_role(family_id, '{gestor}') or (can_see(person_id) and uploaded_by = my_member(family_id)))
  with check (has_role(family_id, '{gestor}') or (can_see(person_id) and uploaded_by = my_member(family_id)));
