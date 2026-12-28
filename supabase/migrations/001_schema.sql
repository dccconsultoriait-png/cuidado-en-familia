-- Cada fila pertenece a una familia. Las claves compuestas impiden mezclar familias.
create table families (id uuid primary key default gen_random_uuid(), name text not null);

create table members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  role text not null check (role in ('gestor','medicacion','familia','cuidadora')),
  active boolean not null default true,
  unique (id, family_id), unique (family_id, user_id));

create table people (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  name text not null, emergency jsonb not null default '{}',
  unique (id, family_id));

create table member_people (
  id uuid primary key default gen_random_uuid(), family_id uuid not null,
  member_id uuid not null, person_id uuid not null,
  foreign key (member_id, family_id) references members (id, family_id) on delete cascade,
  foreign key (person_id, family_id) references people (id, family_id) on delete cascade,
  unique (member_id, person_id));

create table invites (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  token_hash text not null unique, name text not null,
  role text not null check (role in ('gestor','medicacion','familia','cuidadora')),
  person_ids uuid[] not null default '{}',
  expires_at timestamptz not null, used_at timestamptz);

create table meds (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, person_id uuid not null,
  name text not null check (btrim(name) <> ''), strength text not null default '', unit text not null,
  stock numeric not null default 0 check (stock >= 0), notes text not null default '',
  active boolean not null default true,
  foreign key (person_id, family_id) references people (id, family_id) on delete cascade,
  unique (id, family_id));

create table med_times (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, med_id uuid not null,
  time time not null, qty numeric not null check (qty > 0),
  foreign key (med_id, family_id) references meds (id, family_id) on delete cascade,
  unique (med_id, time));

-- Guarda hora y cantidad propias: el historial no cambia si después se edita el remedio.
create table doses (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, med_id uuid not null,
  day date not null, time time not null, qty numeric not null,
  stock_taken numeric not null, given_by uuid not null, given_at timestamptz not null,
  foreign key (med_id, family_id) references meds (id, family_id) on delete cascade,
  foreign key (given_by, family_id) references members (id, family_id),
  unique (med_id, day, time));

create table appointments (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, person_id uuid not null,
  title text not null, starts_at timestamptz not null, place text not null default '',
  foreign key (person_id, family_id) references people (id, family_id) on delete cascade);

create table therapies (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, person_id uuid not null,
  name text not null, weekdays int[] not null, time time not null,
  foreign key (person_id, family_id) references people (id, family_id) on delete cascade,
  unique (id, family_id));

create table sessions (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, therapy_id uuid not null,
  day date not null,
  foreign key (therapy_id, family_id) references therapies (id, family_id) on delete cascade,
  unique (therapy_id, day));

create table procedures (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, person_id uuid not null,
  name text not null, ref text not null default '', due date,
  cycle_months int check (cycle_months > 0),
  foreign key (person_id, family_id) references people (id, family_id) on delete cascade,
  unique (id, family_id));

create table procedure_steps (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, procedure_id uuid not null,
  cycle_due date not null, step int not null check (step between 0 and 3), done_on date not null,
  foreign key (procedure_id, family_id) references procedures (id, family_id) on delete cascade,
  unique (procedure_id, cycle_due, step));

create table documents (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, person_id uuid not null,
  procedure_id uuid, kind text not null, filename text not null, path text not null unique,
  uploaded_by uuid not null, created_at timestamptz not null default now(),
  foreign key (person_id, family_id) references people (id, family_id) on delete cascade,
  foreign key (procedure_id, family_id) references procedures (id, family_id) on delete set null (procedure_id),
  foreign key (uploaded_by, family_id) references members (id, family_id));

create table shifts (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, person_id uuid not null,
  member_id uuid not null, weekdays int[] not null, on_holidays boolean not null default false,
  from_time time not null, to_time time not null,
  foreign key (person_id, family_id) references people (id, family_id) on delete cascade,
  foreign key (member_id, family_id) references members (id, family_id) on delete cascade);

create table holidays (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families on delete cascade,
  day date not null, unique (family_id, day));

create table tasks (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, person_id uuid not null,
  title text not null, assigned_to uuid, done_at timestamptz,
  foreign key (person_id, family_id) references people (id, family_id) on delete cascade,
  foreign key (assigned_to, family_id) references members (id, family_id));
