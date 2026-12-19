create table public.store_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('super_admin')),
  created_at timestamptz not null default now()
);

alter table public.store_admins enable row level security;

revoke all privileges on table public.store_admins from public, anon, authenticated;
grant select on table public.store_admins to service_role;
