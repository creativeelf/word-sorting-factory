-- Dedicated project for The Last Village. Only service_role can access room state.
create table if not exists public.werewolf_rooms (
  code text primary key check (code ~ '^[A-Z2-9]{6}$'),
  state jsonb not null,
  version bigint not null default 0,
  created_at timestamptz not null default now()
);
alter table public.werewolf_rooms enable row level security;
revoke all on table public.werewolf_rooms from anon, authenticated;
grant select,insert,update,delete on table public.werewolf_rooms to service_role;
-- Optional maintenance after the party:
-- delete from public.werewolf_rooms where created_at < now() - interval '1 day';
