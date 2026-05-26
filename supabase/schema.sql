create extension if not exists "pgcrypto";

do $$
begin
  if not exists (select 1 from pg_type where typname = 'device_status') then
    create type public.device_status as enum ('online', 'offline');
  end if;

  if not exists (select 1 from pg_type where typname = 'remote_session_status') then
    create type public.remote_session_status as enum (
      'requested',
      'accepted',
      'denied',
      'active',
      'ended',
      'expired'
    );
  end if;
end
$$;

create table if not exists public.devices (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  app_version text not null check (char_length(app_version) between 1 and 40),
  status public.device_status not null default 'offline',
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pairing_codes (
  id text primary key,
  code text not null unique check (code ~ '^[0-9]{6}$'),
  device_id text not null references public.devices(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.trusted_devices (
  id text primary key,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  trusted_user_id uuid not null references auth.users(id) on delete cascade,
  owner_device_id text not null references public.devices(id) on delete cascade,
  trusted_device_id text not null references public.devices(id) on delete cascade,
  label text,
  created_at timestamptz not null default now(),
  unique (owner_user_id, trusted_device_id),
  check (owner_device_id <> trusted_device_id)
);

create table if not exists public.remote_sessions (
  id text primary key,
  requester_device_id text not null references public.devices(id) on delete cascade,
  receiver_device_id text not null references public.devices(id) on delete cascade,
  requester_user_id uuid not null references auth.users(id) on delete cascade,
  receiver_user_id uuid not null references auth.users(id) on delete cascade,
  status public.remote_session_status not null default 'requested',
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  ended_at timestamptz,
  check (requester_device_id <> receiver_device_id)
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text references public.devices(id) on delete set null,
  session_id text references public.remote_sessions(id) on delete set null,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists devices_user_id_idx on public.devices(user_id);
create index if not exists devices_status_seen_idx on public.devices(status, last_seen_at desc);
create index if not exists pairing_codes_expires_idx on public.pairing_codes(expires_at);
create index if not exists trusted_devices_owner_idx on public.trusted_devices(owner_user_id);
create index if not exists trusted_devices_target_idx on public.trusted_devices(trusted_device_id);
create index if not exists remote_sessions_requester_idx on public.remote_sessions(requester_user_id, created_at desc);
create index if not exists remote_sessions_receiver_idx on public.remote_sessions(receiver_user_id, created_at desc);
create index if not exists remote_sessions_devices_idx on public.remote_sessions(requester_device_id, receiver_device_id);
create index if not exists audit_logs_user_idx on public.audit_logs(user_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists devices_set_updated_at on public.devices;
create trigger devices_set_updated_at
before update on public.devices
for each row execute function public.set_updated_at();

alter table public.devices enable row level security;
alter table public.pairing_codes enable row level security;
alter table public.trusted_devices enable row level security;
alter table public.remote_sessions enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists "users can read own devices" on public.devices;
create policy "users can read own devices"
on public.devices for select
using (auth.uid() = user_id);

drop policy if exists "users can read own trusted devices" on public.trusted_devices;
create policy "users can read own trusted devices"
on public.trusted_devices for select
using (auth.uid() = owner_user_id);

drop policy if exists "users can read own remote sessions" on public.remote_sessions;
create policy "users can read own remote sessions"
on public.remote_sessions for select
using (auth.uid() = requester_user_id or auth.uid() = receiver_user_id);

drop policy if exists "users can read own audit logs" on public.audit_logs;
create policy "users can read own audit logs"
on public.audit_logs for select
using (auth.uid() = user_id);

drop policy if exists "users can read own pairing codes" on public.pairing_codes;
create policy "users can read own pairing codes"
on public.pairing_codes for select
using (auth.uid() = user_id);
