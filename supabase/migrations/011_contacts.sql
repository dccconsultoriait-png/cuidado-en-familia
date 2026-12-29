-- Contactos de la familia. "urgent" es el mensaje de pedido urgente; {quien} se reemplaza por quien lo manda.
create table contacts (
  id uuid primary key default gen_random_uuid(), family_id uuid not null references families on delete cascade,
  name text not null check (btrim(name) <> ''), role text not null default '', phone text check (phone ~ '^[0-9]{10}$'),
  detail text not null default '', urgent text not null default '', created_at timestamptz not null default now());
create index on contacts (family_id);
alter table contacts enable row level security;
revoke all on contacts from anon, authenticated;
grant select, insert, update, delete on contacts to authenticated;
grant all on contacts to service_role;
create policy sel on contacts for select to authenticated using (my_member(family_id) is not null);
create policy wr on contacts for all to authenticated using (has_role(family_id, '{gestor}')) with check (has_role(family_id, '{gestor}'));
