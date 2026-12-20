create table if not exists public.store_owner_emails (
  email text primary key,
  created_at timestamptz not null default now()
);

alter table public.store_owner_emails enable row level security;
revoke all privileges on table public.store_owner_emails from public, anon, authenticated;
grant select, insert on table public.store_owner_emails to service_role;

create or replace function public.grant_store_owner_from_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and exists (
    select 1
    from public.store_owner_emails as allowed_owner
    where lower(allowed_owner.email) = lower(new.email)
  ) then
    insert into public.store_admins (user_id, role)
    values (new.id, 'super_admin')
    on conflict (user_id) do update set role = excluded.role;
  end if;
  return new;
end;
$$;

revoke all on function public.grant_store_owner_from_auth_user() from public, anon, authenticated;

drop trigger if exists grant_store_owner_from_auth_user on auth.users;
create trigger grant_store_owner_from_auth_user
after insert or update of email on auth.users
for each row execute function public.grant_store_owner_from_auth_user();

insert into public.store_owner_emails (email)
values (lower('__STORE_OWNER_EMAIL__'))
on conflict (email) do nothing;

insert into public.store_admins (user_id, role)
select users.id, 'super_admin'
from auth.users as users
where lower(users.email) = lower('__STORE_OWNER_EMAIL__')
on conflict (user_id) do update set role = excluded.role;
