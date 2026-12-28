create table push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/'),
  family_id uuid not null, member_id uuid not null, p256dh text not null, auth text not null, created_at timestamptz not null default now(),
  foreign key (member_id, family_id) references members (id, family_id) on delete cascade);
create index on push_subscriptions (member_id);

create table notification_log (
  key text not null, member_id uuid not null references members on delete cascade, title text not null,
  status text not null default 'enviando' check (status in ('enviando','enviado','reintentar','fallido','sin_celular')),
  attempts int not null default 1, tried_at timestamptz not null default now(), error text,
  primary key (key, member_id));
create index on notification_log (member_id, tried_at desc);

-- Claves del servidor. Una sola fila; ninguna persona puede leerla desde la app.
create table push_config (
  id int primary key default 1 check (id = 1), public_key text, private_key text, last_run timestamptz,
  cron_secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));
insert into push_config default values;

alter table push_subscriptions enable row level security;
alter table notification_log enable row level security;
alter table push_config enable row level security;
revoke all on push_subscriptions, notification_log, push_config from anon, authenticated;
grant all on push_subscriptions, notification_log, push_config to service_role;

-- Desde la app
create function push_key() returns text language sql stable security definer set search_path = '' as $$
  select public_key from public.push_config $$;

create function save_subscription(family uuid, endpoint text, p256dh text, auth text) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare me uuid := public.my_member(family);
begin
  if me is null then raise exception 'Sin permiso'; end if;
  insert into public.push_subscriptions as s (endpoint, family_id, member_id, p256dh, auth) values (endpoint, family, me, p256dh, auth)
    on conflict on constraint push_subscriptions_pkey do update
      set family_id = excluded.family_id, member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

create function drop_subscription(endpoint text) returns void language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions s using public.members m
    where s.endpoint = drop_subscription.endpoint and m.id = s.member_id and m.user_id = auth.uid() $$;

create function push_status(family uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.my_member(family); boss boolean := public.has_role(family, '{gestor}');
begin
  if me is null then raise exception 'Sin permiso'; end if;
  return jsonb_build_object(
    'last_run', (select last_run from public.push_config),
    'last', (select jsonb_build_object('title', title, 'at', tried_at) from public.notification_log where member_id = me and status = 'enviado' order by tried_at desc limit 1),
    'devices', case when boss then (select jsonb_object_agg(m.id, (select count(*) from public.push_subscriptions s where s.member_id = m.id)) from public.members m where m.family_id = family and m.active) end,
    'problems', case when boss then (select coalesce(jsonb_agg(jsonb_build_object('title', l.title, 'member', l.member_id, 'status', l.status, 'at', l.tried_at) order by l.tried_at desc), '[]')
      from public.notification_log l join public.members m on m.id = l.member_id
      where m.family_id = family and m.active and l.status in ('fallido', 'sin_celular') and l.tried_at > now() - interval '1 day') end);
end $$;

create function forget_devices() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_subscriptions where member_id = new.id;
  return new;
end $$;
create trigger forget_devices after update of active on members for each row when (old.active and not new.active) execute function forget_devices();

-- Desde el servidor
create function push_settings() returns jsonb language sql stable set search_path = '' as $$ select to_jsonb(c) from public.push_config c $$;
create function set_push_keys(public_key text, private_key text) returns void language sql set search_path = '' as $$
  update public.push_config c set public_key = set_push_keys.public_key, private_key = set_push_keys.private_key where c.public_key is null $$;
create function notices_ran() returns void language sql set search_path = '' as $$ update public.push_config set last_run = now() where id = 1 $$;
create function member_of(person uuid) returns uuid language sql stable set search_path = '' as $$
  select id from public.members where user_id = person and active order by id limit 1 $$;
create function member_subscriptions(member uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)), '[]') from public.push_subscriptions where member_id = member $$;
create function forget_subscription(endpoint text) returns void language sql set search_path = '' as $$
  delete from public.push_subscriptions s where s.endpoint = forget_subscription.endpoint $$;
create function reset_notices(keys text[]) returns void language sql set search_path = '' as $$
  delete from public.notification_log where key = any (keys) $$;

create function claim_notice(key text, member uuid, title text) returns boolean language plpgsql set search_path = '' as $$
#variable_conflict use_variable
begin
  insert into public.notification_log as l (key, member_id, title) values (key, member, title)
    on conflict on constraint notification_log_pkey do update set status = 'enviando', attempts = l.attempts + 1, tried_at = now()
      where l.attempts < 3 and (l.status = 'reintentar' or (l.status = 'enviando' and l.tried_at < now() - interval '3 minutes'));
  return found;
end $$;
create function finish_notice(key text, member uuid, status text, error text) returns void language sql set search_path = '' as $$
  update public.notification_log l set error = finish_notice.error, tried_at = now(),
    status = case when finish_notice.status = 'reintentar' and l.attempts >= 3 then 'fallido' else finish_notice.status end
    where l.key = finish_notice.key and l.member_id = member $$;

create function notify_state() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'role', role)), '[]') from public.members where family_id = f.id and active),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name)), '[]') from public.people where family_id = f.id),
    'shifts', (select coalesce(jsonb_agg(jsonb_build_object('person_id', person_id, 'member_id', member_id, 'weekdays', weekdays, 'on_holidays', on_holidays,
      'from_time', to_char(from_time, 'HH24:MI'), 'to_time', to_char(to_time, 'HH24:MI'))), '[]') from public.shifts where family_id = f.id),
    'holidays', (select coalesce(jsonb_agg(day), '[]') from public.holidays where family_id = f.id),
    'meds', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'person_id', m.person_id, 'stock', m.stock,
      'times', (select coalesce(jsonb_agg(jsonb_build_object('time', to_char(t.time, 'HH24:MI'), 'qty', t.qty)), '[]') from public.med_times t where t.med_id = m.id))), '[]')
      from public.meds m where m.family_id = f.id and m.active),
    'doses', (select coalesce(jsonb_agg(jsonb_build_object('med_id', med_id, 'day', day, 'time', to_char(time, 'HH24:MI'))), '[]') from public.doses where family_id = f.id and day >= current_date - 2),
    'appointments', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'person_id', person_id, 'starts_at', starts_at)), '[]')
      from public.appointments where family_id = f.id and starts_at between now() - interval '1 day' and now() + interval '9 days'),
    'procedures', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'person_id', p.person_id, 'due', p.due,
      'done', (select coalesce(jsonb_agg(s.done_on), '[]') from public.procedure_steps s where s.procedure_id = p.id and s.cycle = p.cycle))), '[]')
      from public.procedures p where p.family_id = f.id),
    'stock_keys', (select coalesce(jsonb_agg(l.key), '[]') from public.notification_log l join public.members m on m.id = l.member_id where m.family_id = f.id and l.key like 'stock:%')
  )), '[]') from public.families f $$;

do $$ declare f text; begin
  foreach f in array array['push_settings()', 'set_push_keys(text,text)', 'notices_ran()', 'member_of(uuid)', 'member_subscriptions(uuid)', 'forget_subscription(text)',
    'reset_notices(text[])', 'claim_notice(text,uuid,text)', 'finish_notice(text,uuid,text,text)', 'notify_state()', 'forget_devices()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
  foreach f in array array['push_key()', 'save_subscription(uuid,text,text,text)', 'drop_subscription(text)', 'push_status(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
